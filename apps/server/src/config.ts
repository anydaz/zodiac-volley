import { z } from 'zod';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

/** `https://*.example.com`: any one subdomain (see lib/origin.ts). */
const wildcardOrigin = /^https?:\/\/\*(?:\.[a-z0-9-]+)+(?::\d+)?$/;

/**
 * Comma-separated origins, e.g. `https://zodiac.example,https://*.zodiac.pages.dev`.
 */
const originList = z
  .string()
  .transform((raw) =>
    raw
      .split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0),
  )
  .pipe(
    z.array(
      z.union([
        z.literal('*'),
        z.string().regex(wildcardOrigin),
        z
          .url({ protocol: /^https?$/ })
          .refine((url) => new URL(url).origin === url && !url.includes('*'), {
            message:
              'must be an origin (scheme, host and port only, no path or trailing slash), ' +
              'or https://*.host for any one subdomain',
          }),
      ]),
    ),
  );

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(0).max(65_535).default(2567),
  LOG_LEVEL: z.enum(LOG_LEVELS).optional(),
  ALLOWED_ORIGINS: originList.default(['http://localhost:5173', 'http://127.0.0.1:5173']),
  SHUTDOWN_DRAIN_MS: z.coerce.number().int().min(0).max(3_600_000).default(240_000),
  SUPABASE_URL: z.url({ protocol: /^https?$/ }).optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  SUPABASE_JWT_SECRET: z.string().min(1).optional(),
});

/** Everything the server reads from the environment. Nothing else touches `process.env`. */
export type Config = {
  readonly env: 'development' | 'test' | 'production';
  readonly host: string;
  readonly port: number;
  readonly logLevel: (typeof LOG_LEVELS)[number];
  /** Browser origins allowed to open sockets and call matchmaking; `*` allows any. */
  readonly allowedOrigins: readonly string[];
  /** On SIGTERM, how long running matches get to finish before the server closes them. */
  readonly shutdownDrainMs: number;
  /**
   * The Supabase project; null runs without accounts or saved results. The URL alone is enough
   * to check access tokens; saving results needs the service-role key. `jwtSecret` checks tokens
   * with the legacy shared secret instead of the project's published signing keys.
   */
  readonly supabase: {
    readonly url: string;
    readonly serviceRoleKey: string | null;
    readonly jwtSecret: string | null;
  } | null;
};

/** Thrown at startup when the environment is invalid; lists every bad variable. */
export class ConfigError extends Error {
  override name = 'ConfigError';
}

/** Parses and checks `env` (normally `process.env`). Throws `ConfigError` if anything is wrong. */
export function loadConfig(env: Readonly<Record<string, string | undefined>>): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    throw new ConfigError(`Invalid server environment:\n${z.prettifyError(parsed.error)}`);
  }
  const vars = parsed.data;
  if (vars.NODE_ENV === 'production' && vars.ALLOWED_ORIGINS.includes('*')) {
    throw new ConfigError('Invalid server environment: ALLOWED_ORIGINS may not be * in production');
  }
  if (vars.SUPABASE_URL === undefined && vars.SUPABASE_SERVICE_ROLE_KEY !== undefined) {
    throw new ConfigError(
      'Invalid server environment: SUPABASE_SERVICE_ROLE_KEY needs SUPABASE_URL',
    );
  }
  return {
    env: vars.NODE_ENV,
    host: vars.HOST,
    port: vars.PORT,
    logLevel: vars.LOG_LEVEL ?? (vars.NODE_ENV === 'development' ? 'debug' : 'info'),
    allowedOrigins: vars.ALLOWED_ORIGINS,
    shutdownDrainMs: vars.SHUTDOWN_DRAIN_MS,
    supabase:
      vars.SUPABASE_URL === undefined
        ? null
        : {
            url: vars.SUPABASE_URL,
            serviceRoleKey: vars.SUPABASE_SERVICE_ROLE_KEY ?? null,
            jwtSecret: vars.SUPABASE_JWT_SECRET ?? null,
          },
  };
}
