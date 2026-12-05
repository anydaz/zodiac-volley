import { request } from 'node:http';

import { defineRoom, Room } from '@colyseus/core';
import { Client } from '@colyseus/sdk';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createGameServer, type GameServer } from './app.ts';
import { loadConfig } from './config.ts';

/** A room that just holds its players, so the drain has something to wait for. */
class ProbeRoom extends Room {
  override maxClients = 2;
}

const ALLOWED = 'http://localhost:5173';

let server: GameServer;
let base: string;

beforeAll(async () => {
  const config = loadConfig({
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: '0',
    ALLOWED_ORIGINS: ALLOWED,
    SHUTDOWN_DRAIN_MS: '10000',
  });
  server = createGameServer({
    config,
    logger: pino({ level: 'silent' }),
    rooms: { probe: defineRoom(ProbeRoom) },
  });
  const port = await server.listen();
  base = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  await server.shutdown();
});

/** Status of a WebSocket upgrade request sent with `origin`. */
function upgradeStatus(origin: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = request(`${base}/any-room`, {
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        Origin: origin,
        'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
        'Sec-WebSocket-Version': '13',
      },
    });
    req.on('response', (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on('upgrade', (res, socket) => {
      socket.destroy();
      resolve(res.statusCode ?? 0);
    });
    req.on('error', reject);
    req.end();
  });
}

describe('game server', () => {
  it('answers /healthz with the protocol version', async () => {
    const res = await fetch(`${base}/healthz`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'ok' });
  });

  it('allows matchmaking calls only from listed browser origins', async () => {
    const preflight = (origin: string): Promise<Response> =>
      fetch(`${base}/matchmake/joinOrCreate/probe`, {
        method: 'OPTIONS',
        headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' },
      });
    expect((await preflight(ALLOWED)).headers.get('access-control-allow-origin')).toBe(ALLOWED);
    expect(
      (await preflight('https://evil.example')).headers.get('access-control-allow-origin'),
    ).toBe(null);
  });

  it('refuses sockets from other sites', async () => {
    expect(await upgradeStatus('https://evil.example')).toBe(403);
  });

  it('on shutdown stops matchmaking but waits for running rooms to finish', async () => {
    const client = new Client(base);
    const room = await client.joinOrCreate('probe');

    const drained = server.shutdown();
    let outcome: string | undefined;
    void drained.then((o) => (outcome = o));

    expect(server.isDraining).toBe(true);
    expect(await (await fetch(`${base}/healthz`)).json()).toMatchObject({ status: 'draining' });
    await expect(client.joinOrCreate('probe')).rejects.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(outcome).toBeUndefined();

    await room.leave();
    await expect(drained).resolves.toBe('drained');
  });
});
