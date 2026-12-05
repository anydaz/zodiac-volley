import { pino, type Logger } from 'pino';

import type { Config } from '../config.ts';

export type { Logger };

/**
 * The process logger: JSON lines in production (Fly collects stdout), pretty-printed in
 * development. Rooms and services take child loggers with `roomId`, `matchId`, `userId`.
 */
export function createLogger(config: Pick<Config, 'env' | 'logLevel'>): Logger {
  return pino({
    level: config.logLevel,
    base: { service: 'zodiac-server' },
    // Tokens must never reach the logs (docs/guidelines/backend.md → Trust & security).
    redact: {
      paths: ['token', '*.token', 'authorization', '*.authorization', '*.headers.authorization'],
      censor: '[redacted]',
    },
    ...(config.env === 'development'
      ? { transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss.l' } } }
      : {}),
  });
}

/** Colyseus logs through `console`-style calls; route them into pino under `module: colyseus`. */
export function colyseusLogger(
  logger: Logger,
): Record<'debug' | 'info' | 'warn' | 'error' | 'trace', (...args: unknown[]) => void> {
  const child = logger.child({ module: 'colyseus' });
  const forward =
    (level: 'debug' | 'info' | 'warn' | 'error' | 'trace') =>
    (...args: unknown[]): void => {
      const [first, ...rest] = args;
      if (first instanceof Error) child[level]({ err: first }, rest.map(String).join(' '));
      else child[level](args.map(String).join(' '));
    };
  return {
    debug: forward('debug'),
    info: forward('info'),
    warn: forward('warn'),
    error: forward('error'),
    trace: forward('trace'),
  };
}
