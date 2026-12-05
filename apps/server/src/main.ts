import { createGameServer } from './app.ts';
import { ConfigError, loadConfig } from './config.ts';
import { createLogger } from './lib/logger.ts';

/** If shutdown itself hangs past the drain window, exit anyway after this much longer. */
const SHUTDOWN_GRACE_MS = 10_000;

function readConfig(): ReturnType<typeof loadConfig> {
  try {
    return loadConfig(process.env);
  } catch (error) {
    if (error instanceof ConfigError) {
      // No logger yet: the log level is part of the config that failed.
      process.stderr.write(`${error.message}\n`);
      process.exit(1);
    }
    throw error;
  }
}

const config = readConfig();
const logger = createLogger(config);
const server = createGameServer({ config, logger });

let exitCode = 0;
const stop = (reason: string): void => {
  if (server.isDraining) {
    logger.warn({ reason }, 'second stop request: exiting without waiting for matches');
    process.exit(exitCode === 0 ? 1 : exitCode);
  }
  logger.info({ reason }, 'stopping');
  setTimeout(() => {
    logger.error('shutdown did not finish in time, exiting');
    process.exit(1);
  }, config.shutdownDrainMs + SHUTDOWN_GRACE_MS).unref();
  server.shutdown().then(
    () => process.exit(exitCode),
    (error: unknown) => {
      logger.error({ err: error }, 'shutdown failed');
      process.exit(1);
    },
  );
};

process.on('SIGTERM', () => stop('SIGTERM'));
process.on('SIGINT', () => stop('SIGINT'));
process.on('uncaughtException', (error) => {
  // Rooms catch their own errors (backend guidelines); reaching here means the process is unsafe.
  logger.fatal({ err: error }, 'uncaught exception');
  exitCode = 1;
  stop('uncaughtException');
});
process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'unhandled promise rejection');
});

try {
  await server.listen();
} catch (error) {
  logger.fatal({ err: error }, 'could not start the server');
  process.exit(1);
}
