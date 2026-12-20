import { describe, expect, it } from 'vitest';

import { ConfigError, loadConfig } from './config.ts';

describe('loadConfig', () => {
  it('runs locally with no environment at all', () => {
    expect(loadConfig({})).toEqual({
      env: 'development',
      host: '0.0.0.0',
      port: 2567,
      logLevel: 'debug',
      allowedOrigins: ['http://localhost:5173', 'http://127.0.0.1:5173'],
      shutdownDrainMs: 240_000,
      supabase: null,
    });
  });

  it('reads every variable', () => {
    expect(
      loadConfig({
        NODE_ENV: 'production',
        HOST: '::',
        PORT: '8080',
        LOG_LEVEL: 'warn',
        ALLOWED_ORIGINS: ' https://zodiac.example , https://pr-3.zodiac.pages.dev,',
        SHUTDOWN_DRAIN_MS: '5000',
        SUPABASE_URL: 'https://abc.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'service-key',
      }),
    ).toEqual({
      env: 'production',
      host: '::',
      port: 8080,
      logLevel: 'warn',
      allowedOrigins: ['https://zodiac.example', 'https://pr-3.zodiac.pages.dev'],
      shutdownDrainMs: 5000,
      supabase: { url: 'https://abc.supabase.co', serviceRoleKey: 'service-key', jwtSecret: null },
    });
  });

  it('logs at info outside development unless told otherwise', () => {
    expect(
      loadConfig({ NODE_ENV: 'production', ALLOWED_ORIGINS: 'https://a.example' }).logLevel,
    ).toBe('info');
  });

  it('names every bad variable in one error', () => {
    let error: unknown;
    try {
      loadConfig({ PORT: 'eighty', LOG_LEVEL: 'loud', ALLOWED_ORIGINS: 'https://a.example/path' });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(ConfigError);
    const message = (error as Error).message;
    expect(message).toContain('PORT');
    expect(message).toContain('LOG_LEVEL');
    expect(message).toContain('ALLOWED_ORIGINS');
  });

  it('accepts one-subdomain wildcards, even in production', () => {
    const config = loadConfig({
      NODE_ENV: 'production',
      ALLOWED_ORIGINS: 'https://zodiac.pages.dev,https://*.zodiac.pages.dev',
    });
    expect(config.allowedOrigins).toEqual([
      'https://zodiac.pages.dev',
      'https://*.zodiac.pages.dev',
    ]);
    expect(() => loadConfig({ ALLOWED_ORIGINS: 'https://*' })).toThrow(ConfigError);
    expect(() => loadConfig({ ALLOWED_ORIGINS: 'https://*.example.com/x' })).toThrow(ConfigError);
  });

  it('refuses an origin wildcard in production', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', ALLOWED_ORIGINS: '*' })).toThrow(ConfigError);
    expect(loadConfig({ ALLOWED_ORIGINS: '*' }).allowedOrigins).toEqual(['*']);
  });

  it('takes the Supabase URL alone, but not the service-role key without it', () => {
    expect(loadConfig({ SUPABASE_URL: 'https://abc.supabase.co' }).supabase).toEqual({
      url: 'https://abc.supabase.co',
      serviceRoleKey: null,
      jwtSecret: null,
    });
    expect(() => loadConfig({ SUPABASE_SERVICE_ROLE_KEY: 'service-key' })).toThrow(ConfigError);
  });
});
