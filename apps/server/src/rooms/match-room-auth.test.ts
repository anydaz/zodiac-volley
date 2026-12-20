import { Client } from '@colyseus/sdk';
import { PROTOCOL_VERSION } from '@zodiac/protocol';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createGameServer, type GameServer } from '../app.ts';
import type { VerifyToken } from '../auth/verify-token.ts';
import { loadConfig } from '../config.ts';
import { MATCH_ROOM } from './match-room.ts';

// Token checks themselves are in auth/verify-token.test.ts; this proves the room uses them.
const verifyToken: VerifyToken = (token) =>
  Promise.resolve(token === 'good' ? { userId: 'u1', isGuest: true } : null);

let server: GameServer;
let base: string;

beforeAll(async () => {
  server = createGameServer({
    config: loadConfig({ NODE_ENV: 'test', HOST: '127.0.0.1', PORT: '0', SHUTDOWN_DRAIN_MS: '0' }),
    logger: pino({ level: process.env.TEST_LOG ?? 'silent' }),
    verifyToken,
  });
  base = `http://127.0.0.1:${await server.listen()}`;
});

afterAll(async () => {
  await server.shutdown();
});

const join = (token?: string) =>
  new Client(
    base,
    token ? { headers: { authorization: `Bearer ${token}` } } : undefined,
  ).joinOrCreate(MATCH_ROOM, { protocolVersion: PROTOCOL_VERSION, mode: 'quick' });

describe('joining with accounts configured', () => {
  it('accepts a verified token, guests included', async () => {
    const room = await join('good');
    expect(room.roomId).toBeTruthy();
    await room.leave();
  });

  it('still lets in clients that send no token (released before P5.3)', async () => {
    const room = await join();
    expect(room.roomId).toBeTruthy();
    await room.leave();
  });

  it('refuses an invalid token', async () => {
    await expect(join('bad')).rejects.toThrow('auth-failed');
  });
});
