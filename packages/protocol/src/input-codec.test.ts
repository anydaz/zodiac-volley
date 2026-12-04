import { describe, expect, it } from 'vitest';

import {
  decodeInputPacket,
  encodeInputPacket,
  MAX_INPUT_BITS,
  MAX_INPUT_PACKET_BYTES,
  MAX_INPUTS_PER_PACKET,
  type InputPacket,
} from './input-codec.ts';

const packet: InputPacket = {
  startFrame: 1200,
  inputs: [0, 1, 0b10_0001, MAX_INPUT_BITS],
  ackFrame: 1195,
  frame: 1203,
  advantageFrames: -1.5,
  tick: 1210,
  echoTick: 1190,
  echoHeldTicks: 2,
  checkpoint: { frame: 1140, hash: 0xdead_beef },
};

function decoded(bytes: Uint8Array): InputPacket {
  const result = decodeInputPacket(bytes);
  if (!result.ok) throw new Error(`Expected a packet, got ${result.error}`);
  return result.value;
}

describe('input packet codec', () => {
  it('round-trips a packet with a checkpoint', () => {
    expect(decoded(encodeInputPacket(packet))).toEqual(packet);
  });

  it('round-trips the first packet of a match: nothing acknowledged, no checkpoint', () => {
    const first: InputPacket = {
      ...packet,
      startFrame: 0,
      inputs: [],
      ackFrame: -1,
      frame: 0,
      advantageFrames: 0,
      tick: 0,
      echoTick: -1,
      echoHeldTicks: 0,
      checkpoint: null,
    };
    const bytes = encodeInputPacket(first);
    expect(bytes.length).toBe(29);
    expect(decoded(bytes)).toEqual(first);
  });

  it('round-trips the largest packet at exactly the size limit', () => {
    const full = { ...packet, inputs: Array.from({ length: MAX_INPUTS_PER_PACKET }, (_, i) => i) };
    const bytes = encodeInputPacket(full);
    expect(bytes.length).toBe(MAX_INPUT_PACKET_BYTES);
    expect(decoded(bytes)).toEqual(full);
  });

  it('keeps frames and hashes at the top of their range', () => {
    const top = {
      ...packet,
      startFrame: 0xffff_ffff,
      frame: 0xffff_ffff,
      tick: 0xffff_ffff,
      ackFrame: 0x7fff_ffff,
      checkpoint: { frame: 0xffff_ffff, hash: 0xffff_ffff },
    };
    expect(decoded(encodeInputPacket(top))).toEqual(top);
  });

  it('rounds the advantage to float32, which time sync tolerates', () => {
    expect(decoded(encodeInputPacket({ ...packet, advantageFrames: 0.1 })).advantageFrames).toBe(
      Math.fround(0.1),
    );
  });

  it('decodes from a view into a larger buffer, as WebSocket libraries hand them out', () => {
    const bytes = encodeInputPacket(packet);
    const larger = new Uint8Array(bytes.length + 10);
    larger.set(bytes, 7);
    expect(decoded(larger.subarray(7, 7 + bytes.length))).toEqual(packet);
  });

  it('refuses to encode values the layout cannot hold', () => {
    expect(() => encodeInputPacket({ ...packet, inputs: [MAX_INPUT_BITS + 1] })).toThrow(
      RangeError,
    );
    expect(() => encodeInputPacket({ ...packet, startFrame: -1 })).toThrow(RangeError);
    expect(() => encodeInputPacket({ ...packet, ackFrame: -2 })).toThrow(RangeError);
    expect(() => encodeInputPacket({ ...packet, frame: 1.5 })).toThrow(RangeError);
    expect(() => encodeInputPacket({ ...packet, echoHeldTicks: 0x1_0000 })).toThrow(RangeError);
    expect(() => encodeInputPacket({ ...packet, advantageFrames: Number.NaN })).toThrow(RangeError);
    expect(() =>
      encodeInputPacket({
        ...packet,
        inputs: new Array<number>(MAX_INPUTS_PER_PACKET + 1).fill(0),
      }),
    ).toThrow(RangeError);
  });

  describe('rejects malformed bytes without throwing', () => {
    const valid = (): Uint8Array => encodeInputPacket(packet);
    const errorOf = (bytes: Uint8Array): string | undefined => {
      const result = decodeInputPacket(bytes);
      return result.ok ? undefined : result.error;
    };

    it('empty or truncated', () => {
      expect(errorOf(new Uint8Array(0))).toBe('too-short');
      expect(errorOf(valid().subarray(0, 20))).toBe('too-short');
      expect(errorOf(valid().subarray(0, valid().length - 1))).toBe('length-mismatch');
    });

    it('trailing bytes', () => {
      const bytes = new Uint8Array(valid().length + 1);
      bytes.set(valid());
      expect(errorOf(bytes)).toBe('length-mismatch');
    });

    it('over the size limit', () => {
      expect(errorOf(new Uint8Array(MAX_INPUT_PACKET_BYTES + 1))).toBe('too-long');
    });

    it('an unknown tag or flag', () => {
      const tagged = valid();
      tagged[0] = 0x02;
      expect(errorOf(tagged)).toBe('bad-tag');
      const flagged = valid();
      flagged[27] = 0b11;
      expect(errorOf(flagged)).toBe('bad-flags');
    });

    it('a count over the limit', () => {
      const bytes = encodeInputPacket({ ...packet, checkpoint: null, inputs: [] });
      bytes[28] = MAX_INPUTS_PER_PACKET + 1;
      expect(errorOf(bytes)).toBe('too-many-inputs');
    });

    it('an input with bits beyond the six buttons', () => {
      const bytes = valid();
      bytes[bytes.length - 1] = MAX_INPUT_BITS + 1;
      expect(errorOf(bytes)).toBe('bad-input');
    });

    it('frames below -1 and a non-finite advantage', () => {
      const ack = valid();
      new DataView(ack.buffer).setInt32(5, -2);
      expect(errorOf(ack)).toBe('bad-value');
      const advantage = valid();
      new DataView(advantage.buffer).setFloat32(13, Number.POSITIVE_INFINITY);
      expect(errorOf(advantage)).toBe('bad-value');
    });
  });
});
