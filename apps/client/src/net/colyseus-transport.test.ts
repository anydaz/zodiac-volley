import { MAX_INPUTS_PER_MESSAGE, type InputMessage } from '@zodiac/netcode';
import { MAX_INPUTS_PER_PACKET, Msg } from '@zodiac/protocol';
import { describe, expect, it } from 'vitest';

import { createColyseusTransport } from './colyseus-transport';

const input: InputMessage = {
  type: 'input',
  startFrame: 300,
  inputs: [0, 17, 17, 63],
  ackFrame: 290,
  frame: 302,
  advantageFrames: 0.5,
  tick: 310,
  echoTick: 305,
  echoHeldTicks: 1,
  checkpoint: { frame: 240, hash: 123_456 },
};

/** Two transports wired back to back, as the relay server would. */
function pair() {
  const sent: { type: string; payload: unknown }[] = [];
  let b: ReturnType<typeof createColyseusTransport> | null = null;
  const a = createColyseusTransport({
    send: (type, payload) => {
      sent.push({ type, payload });
      if (type === Msg.NetDesync) b?.deliverDesync(payload);
    },
    sendBytes: (_type, bytes) => b?.deliverInput(bytes),
  });
  b = createColyseusTransport({ send: () => undefined, sendBytes: () => undefined });
  return { a, b, sent };
}

describe('colyseus transport', () => {
  it('carries input messages across as binary packets, unchanged', () => {
    const { a, b } = pair();
    a.send(input);
    expect(b.receive()).toEqual([input]);
    expect(b.receive()).toEqual([]);
  });

  it('sends desync reports as JSON', () => {
    const { a, b, sent } = pair();
    const snapshot = { frame: 240 } as never;
    a.send({ type: 'desync', frame: 240, snapshot });
    expect(sent).toEqual([{ type: Msg.NetDesync, payload: { frame: 240, snapshot } }]);
    expect(b.receive()).toEqual([{ type: 'desync', frame: 240, snapshot }]);
  });

  it('drops malformed packets instead of passing them to the session', () => {
    const { b } = pair();
    b.deliverInput(new Uint8Array([1, 2, 3]));
    b.deliverDesync({ frame: -1 });
    expect(b.receive()).toEqual([]);
  });

  it('clamps an echo held too long for the wire', () => {
    const { a, b } = pair();
    a.send({ ...input, echoHeldTicks: 100_000 });
    expect(b.receive()[0]).toMatchObject({ echoHeldTicks: 0xffff });
  });

  it('agrees with netcode on the most inputs per message', () => {
    expect(MAX_INPUTS_PER_PACKET).toBe(MAX_INPUTS_PER_MESSAGE);
  });
});
