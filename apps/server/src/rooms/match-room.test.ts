import { Client, type Room } from '@colyseus/sdk';
import { encodeInputPacket, Msg, PROTOCOL_VERSION } from '@zodiac/protocol';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createGameServer, type GameServer } from '../app.ts';
import { loadConfig } from '../config.ts';
import { DEFAULT_FLOW_SETTINGS } from '../services/match-flow.ts';
import { MATCH_ROOM } from './match-room.ts';

let server: GameServer;
let base: string;

beforeAll(async () => {
  server = createGameServer({
    config: loadConfig({ NODE_ENV: 'test', HOST: '127.0.0.1', PORT: '0', SHUTDOWN_DRAIN_MS: '0' }),
    logger: pino({ level: process.env.TEST_LOG ?? 'silent' }),
    flowSettings: { ...DEFAULT_FLOW_SETTINGS, countdownMs: 50, reconnectWindowMs: 3000 },
  });
  base = `http://127.0.0.1:${await server.listen()}`;
});

afterAll(async () => {
  await server.shutdown();
});

/** Resolves with the next payload of `name` on `room` (registered before it can arrive). */
function next<T = unknown>(room: Room, name: string, timeoutMs = 3000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error(`no ${name} within ${timeoutMs} ms`)),
      timeoutMs,
    );
    const off = room.onMessage(name, (payload: T) => {
      clearTimeout(timeout);
      off();
      resolve(payload);
    });
  });
}

const join = (mode: 'quick' | 'private' = 'quick') =>
  new Client(base).joinOrCreate(MATCH_ROOM, { protocolVersion: PROTOCOL_VERSION, mode });

/** Two players through select and countdown into a running match. */
async function startMatch(): Promise<[Room, Room]> {
  const a = await join();
  const b = await join();
  expect(b.roomId).toBe(a.roomId);
  const starts = [next(a, Msg.MatchStart), next(b, Msg.MatchStart)];
  a.send(Msg.RoomReady, {});
  b.send(Msg.RoomReady, {});
  a.send(Msg.SelectCharacter, { character: 'ox' });
  b.send(Msg.SelectCharacter, { character: 'dragon' });
  a.send(Msg.SelectLock, {});
  b.send(Msg.SelectLock, {});
  const [startA, startB] = await Promise.all(starts);
  expect(startA).toEqual(startB);
  expect(startA).toMatchObject({ characters: ['ox', 'dragon'], startFrame: 0 });
  return [a, b];
}

const inputBytes = (startFrame: number, inputs: number[]): Uint8Array =>
  encodeInputPacket({
    startFrame,
    inputs,
    ackFrame: -1,
    frame: startFrame,
    advantageFrames: 0,
    tick: startFrame,
    echoTick: -1,
    echoHeldTicks: 0,
    checkpoint: null,
  });

describe('match room over real sockets', () => {
  it('pairs two quick-match players and relays input packets between them', async () => {
    const [a, b] = await startMatch();
    const received = next<Uint8Array>(b, Msg.NetInput);
    const bytes = inputBytes(0, [0, 0, 4]);
    a.sendBytes(Msg.NetInput, bytes);
    expect([...(await received)]).toEqual([...bytes]);
    await a.leave();
    await b.leave();
  });

  it('turns away clients on another protocol version with a clear code', async () => {
    await expect(
      new Client(base).joinOrCreate(MATCH_ROOM, {
        protocolVersion: PROTOCOL_VERSION + 1,
        mode: 'quick',
      }),
    ).rejects.toThrow('protocol-mismatch');
  });

  it('lets a friend into a private room by its code, and keeps strangers out', async () => {
    const host = await join('private');
    const welcome = next<{ code: string }>(host, Msg.RoomWelcome);
    host.send(Msg.RoomReady, {});
    const { code } = await welcome;
    expect(code).toMatch(/^[A-Z2-9]{6}$/);

    const stranger = await join();
    expect(stranger.roomId).not.toBe(code);
    const friend = await new Client(base).joinById(code, {
      protocolVersion: PROTOCOL_VERSION,
      mode: 'private',
    });
    expect(friend.roomId).toBe(code);
    await stranger.leave();
    await friend.leave();
    await host.leave();
  });

  it('brings a dropped player back with the match so far', async () => {
    const [a, b] = await startMatch();
    b.reconnection.minUptime = 0;
    // The SDK calls onReconnect before acknowledging the rejoin; the server ignores messages
    // until then, so ready goes out a tick later.
    b.onReconnect(() => setTimeout(() => b.send(Msg.RoomReady, {}), 0));
    const relayed = next(b, Msg.NetInput);
    a.sendBytes(Msg.NetInput, inputBytes(0, [0, 0, 9, 9]));
    await relayed;

    const away = next(a, Msg.OpponentStatus);
    const resume = next<{ inputs: unknown }>(b, Msg.MatchResume, 5000);
    // A drop, not a goodbye: the SDK reconnects on its own (so this never settles).
    void b.leave(false);
    expect(await away).toEqual({ isConnected: false, reconnectWindowMs: 3000 });
    const back = next(a, Msg.OpponentStatus, 5000);
    expect((await resume).inputs).toEqual([
      [
        [2, 0],
        [2, 9],
      ],
      [],
    ]);
    expect(await back).toEqual({ isConnected: true, reconnectWindowMs: null });

    const end = next(b, Msg.MatchEnd);
    await a.leave();
    expect(await end).toEqual({ winner: 1, reason: 'forfeit', score: [0, 0] });
    await b.leave();
  });
});
