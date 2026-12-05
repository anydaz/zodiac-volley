import type { AddressInfo } from 'node:net';

import {
  createEndpoint,
  createRouter,
  defineServer,
  matchMaker,
  ServerError,
  type RegisteredHandler,
} from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';

import type { Config } from './config.ts';
import { healthResponse } from './http/health.ts';
import { waitForRoomsToDrain, type DrainOutcome } from './lib/drain.ts';
import { colyseusLogger, type Logger } from './lib/logger.ts';
import { isOriginAllowed } from './lib/origin.ts';

export type GameServer = {
  /** Starts accepting connections; resolves with the bound port (useful with port 0). */
  listen: () => Promise<number>;
  /**
   * Stops new matchmaking, lets running rooms finish for up to `shutdownDrainMs`, then closes
   * every connection. Safe to call twice: the second call returns the same promise.
   */
  shutdown: () => Promise<DrainOutcome>;
  readonly isDraining: boolean;
};

export type GameServerDeps = {
  readonly config: Config;
  readonly logger: Logger;
  /** Room types by matchmaking name (P4.3 adds the match room). */
  readonly rooms?: Readonly<Record<string, RegisteredHandler>>;
};

/**
 * Builds the Colyseus server with its HTTP routes. Colyseus keeps the matchmaker in module
 * state, so there is one game server per process (and per test file).
 */
export function createGameServer({ config, logger, rooms = {} }: GameServerDeps): GameServer {
  let isDraining = false;
  let shutdownPromise: Promise<DrainOutcome> | null = null;

  configureMatchmaking(config, () => isDraining);

  const transport = new WebSocketTransport({
    beforeUpgrade: (request) => {
      const origin = request.headers.get('origin');
      if (isOriginAllowed(origin, config.allowedOrigins)) return undefined;
      logger.warn({ origin }, 'socket from a disallowed origin refused');
      return new Response('Origin not allowed', { status: 403 });
    },
  });

  const routes = createRouter({
    healthz: createEndpoint('/healthz', { method: 'GET' }, async () =>
      Response.json(healthResponse(isDraining)),
    ),
  });

  const server = defineServer({
    rooms: { ...rooms },
    routes,
    transport,
    // main.ts owns signals: Colyseus' own handler would close running matches at once.
    gracefullyShutdown: false,
    greet: false,
    logger: colyseusLogger(logger),
  });

  return {
    listen: async () => {
      await server.listen(config.port, config.host);
      const address = transport.server?.address() as AddressInfo | null | undefined;
      const port = address?.port ?? config.port;
      logger.info({ host: config.host, port }, 'server listening');
      return port;
    },
    shutdown: () => {
      shutdownPromise ??= (async () => {
        isDraining = true;
        // TODO(P4.5): rooms still waiting for an opponent should close now instead of draining.
        const activeRooms = (): number => matchMaker.stats.local.roomCount;
        logger.info(
          { activeRooms: activeRooms(), drainMs: config.shutdownDrainMs },
          'draining: no new matches, waiting for running ones',
        );
        const outcome = await waitForRoomsToDrain(activeRooms, config.shutdownDrainMs);
        if (outcome === 'timed-out') {
          logger.warn({ activeRooms: activeRooms() }, 'drain timed out, closing remaining rooms');
        }
        await server.gracefullyShutdown(false);
        logger.info({ outcome }, 'server closed');
        return outcome;
      })();
      return shutdownPromise;
    },
    get isDraining() {
      return isDraining;
    },
  };
}

/**
 * Colyseus' matchmaking controller is module state with no options for these, so they're
 * patched here: CORS limited to the allowed origins, and no new seats while draining.
 */
function configureMatchmaking(config: Config, isDraining: () => boolean): void {
  const { controller } = matchMaker;

  // Browsers preflight the JSON matchmaking POST. Colyseus merges its defaults (which allow any
  // origin) under getCorsHeaders(), so the default allow header has to go too.
  const defaults: Record<string, string> = { ...controller.DEFAULT_CORS_HEADERS };
  delete defaults['Access-Control-Allow-Origin'];
  controller.DEFAULT_CORS_HEADERS = defaults as typeof controller.DEFAULT_CORS_HEADERS;
  controller.getCorsHeaders = (headers: Headers) => {
    const origin = headers.get('origin');
    return origin !== null && isOriginAllowed(origin, config.allowedOrigins)
      ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' }
      : { Vary: 'Origin' };
  };

  // Reconnects stay open so players in a draining match can still come back (P4.6).
  const invoke = controller.invokeMethod.bind(controller);
  controller.invokeMethod = async (method, roomName, clientOptions, authOptions) => {
    if (isDraining() && method !== 'reconnect') {
      throw new ServerError(503, 'server is shutting down');
    }
    return invoke(method, roomName, clientOptions, authOptions);
  };
}
