import type { Result } from './result.ts';

/**
 * The hot-path message: one peer's recent inputs plus the timing data rollback needs, relayed by
 * the server to the opponent about 60 times a second. Mirrors netcode's `InputMessage`, which the
 * client transport (P4.9) converts to and from.
 */
export type InputPacket = {
  /** Frame of `inputs[0]`. */
  readonly startFrame: number;
  /** The sender's held-button bits for `startFrame`, `startFrame + 1`, … (6 bits each). */
  readonly inputs: readonly number[];
  /** Last frame through which the sender has all of the receiver's inputs; -1 for none. */
  readonly ackFrame: number;
  /** The sender's present frame, for time sync. */
  readonly frame: number;
  /** How many frames the sender thinks it's ahead (smoothed, fractional; sent as float32). */
  readonly advantageFrames: number;
  /** The sender's tick count when it sent this; echoed back to measure round-trip time. */
  readonly tick: number;
  /** The newest `tick` the sender has received from the receiver; -1 for none. */
  readonly echoTick: number;
  /** Ticks the sender held `echoTick` before sending it back. */
  readonly echoHeldTicks: number;
  /** The sender's newest state hash on a confirmed frame; `null` before the first. */
  readonly checkpoint: { readonly frame: number; readonly hash: number } | null;
};

/**
 * Most inputs one packet carries. Must equal netcode's `MAX_INPUTS_PER_MESSAGE`: unacknowledged
 * inputs are resent until acknowledged, so this bounds how far a peer can run ahead of the acks.
 */
export const MAX_INPUTS_PER_PACKET = 64;

/** Highest valid input byte: six button bits. */
export const MAX_INPUT_BITS = 0b11_1111;

/** First byte of every binary packet; other values are reserved for future packet kinds. */
export const INPUT_PACKET_TAG = 0x01;

const FLAG_HAS_CHECKPOINT = 0b1;

/*
 * Byte layout, big-endian (network order):
 *
 *   offset  size  field
 *   0       1     tag = 0x01
 *   1       4     startFrame       uint32
 *   5       4     ackFrame         int32 (-1 = none)
 *   9       4     frame            uint32
 *   13      4     advantageFrames  float32
 *   17      4     tick             uint32
 *   21      4     echoTick         int32 (-1 = none)
 *   25      2     echoHeldTicks    uint16
 *   27      1     flags            bit 0: checkpoint follows
 *   28      8     checkpoint       uint32 frame, uint32 hash (only if flag bit 0)
 *   28|36   1     count            uint8, 0..MAX_INPUTS_PER_PACKET
 *   +1      count inputs           uint8 each, 0..MAX_INPUT_BITS
 *
 * 29 bytes with no checkpoint and no inputs; 101 bytes at most.
 */
const HEADER_BYTES = 28;
const CHECKPOINT_BYTES = 8;

/** Largest valid encoded packet; the server can reject anything bigger before decoding. */
export const MAX_INPUT_PACKET_BYTES = HEADER_BYTES + CHECKPOINT_BYTES + 1 + MAX_INPUTS_PER_PACKET;

const UINT16_MAX = 0xffff;
const UINT32_MAX = 0xffff_ffff;
const INT32_MAX = 0x7fff_ffff;

/** Encodes `packet` to bytes. Throws RangeError on a value its field can't hold (a caller bug). */
export function encodeInputPacket(packet: InputPacket): Uint8Array<ArrayBuffer> {
  const { inputs, checkpoint } = packet;
  checkInt('startFrame', packet.startFrame, 0, UINT32_MAX);
  checkInt('ackFrame', packet.ackFrame, -1, INT32_MAX);
  checkInt('frame', packet.frame, 0, UINT32_MAX);
  checkInt('tick', packet.tick, 0, UINT32_MAX);
  checkInt('echoTick', packet.echoTick, -1, INT32_MAX);
  checkInt('echoHeldTicks', packet.echoHeldTicks, 0, UINT16_MAX);
  if (!Number.isFinite(packet.advantageFrames)) {
    throw new RangeError(`advantageFrames must be finite, got ${packet.advantageFrames}`);
  }
  if (inputs.length > MAX_INPUTS_PER_PACKET) {
    throw new RangeError(
      `At most ${MAX_INPUTS_PER_PACKET} inputs per packet, got ${inputs.length}`,
    );
  }
  if (checkpoint !== null) {
    checkInt('checkpoint.frame', checkpoint.frame, 0, UINT32_MAX);
    checkInt('checkpoint.hash', checkpoint.hash, 0, UINT32_MAX);
  }

  const size = HEADER_BYTES + (checkpoint === null ? 0 : CHECKPOINT_BYTES) + 1 + inputs.length;
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, INPUT_PACKET_TAG);
  view.setUint32(1, packet.startFrame);
  view.setInt32(5, packet.ackFrame);
  view.setUint32(9, packet.frame);
  view.setFloat32(13, packet.advantageFrames);
  view.setUint32(17, packet.tick);
  view.setInt32(21, packet.echoTick);
  view.setUint16(25, packet.echoHeldTicks);
  view.setUint8(27, checkpoint === null ? 0 : FLAG_HAS_CHECKPOINT);
  let offset = HEADER_BYTES;
  if (checkpoint !== null) {
    view.setUint32(offset, checkpoint.frame);
    view.setUint32(offset + 4, checkpoint.hash);
    offset += CHECKPOINT_BYTES;
  }
  view.setUint8(offset, inputs.length);
  offset += 1;
  for (const [i, input] of inputs.entries()) {
    checkInt(`inputs[${i}]`, input, 0, MAX_INPUT_BITS);
    view.setUint8(offset + i, input);
  }
  return bytes;
}

/** Why bytes from the network were not a valid input packet. */
export type InputPacketError =
  | 'too-short'
  | 'too-long'
  | 'bad-tag'
  | 'bad-flags'
  | 'bad-value'
  | 'too-many-inputs'
  | 'bad-input'
  | 'length-mismatch';

/** Decodes bytes from the network. Never throws: anything malformed is an error result. */
export function decodeInputPacket(bytes: Uint8Array): Result<InputPacket, InputPacketError> {
  if (bytes.length > MAX_INPUT_PACKET_BYTES) return fail('too-long');
  if (bytes.length < HEADER_BYTES + 1) return fail('too-short');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint8(0) !== INPUT_PACKET_TAG) return fail('bad-tag');

  const flags = view.getUint8(27);
  if ((flags & ~FLAG_HAS_CHECKPOINT) !== 0) return fail('bad-flags');
  const hasCheckpoint = (flags & FLAG_HAS_CHECKPOINT) !== 0;
  const countOffset = HEADER_BYTES + (hasCheckpoint ? CHECKPOINT_BYTES : 0);
  if (bytes.length < countOffset + 1) return fail('too-short');

  const ackFrame = view.getInt32(5);
  const echoTick = view.getInt32(21);
  const advantageFrames = view.getFloat32(13);
  if (ackFrame < -1 || echoTick < -1 || !Number.isFinite(advantageFrames)) {
    return fail('bad-value');
  }

  const count = view.getUint8(countOffset);
  if (count > MAX_INPUTS_PER_PACKET) return fail('too-many-inputs');
  if (bytes.length !== countOffset + 1 + count) return fail('length-mismatch');
  const inputs: number[] = [];
  for (let i = 0; i < count; i++) {
    const input = view.getUint8(countOffset + 1 + i);
    if (input > MAX_INPUT_BITS) return fail('bad-input');
    inputs.push(input);
  }

  return {
    ok: true,
    value: {
      startFrame: view.getUint32(1),
      inputs,
      ackFrame,
      frame: view.getUint32(9),
      advantageFrames,
      tick: view.getUint32(17),
      echoTick,
      echoHeldTicks: view.getUint16(25),
      checkpoint: hasCheckpoint
        ? { frame: view.getUint32(HEADER_BYTES), hash: view.getUint32(HEADER_BYTES + 4) }
        : null,
    },
  };
}

function checkInt(field: string, value: number, min: number, max: number): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${field} must be an integer in ${min}..${max}, got ${value}`);
  }
}

function fail(error: InputPacketError): Result<never, InputPacketError> {
  return { ok: false, error };
}
