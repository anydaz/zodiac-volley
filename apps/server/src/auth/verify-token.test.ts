import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTPayload } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';

import { authorizeJoin, createTokenVerifier, type VerifyToken } from './verify-token.ts';

const ISSUER = 'https://abc.supabase.co/auth/v1';
const USER = '6b1f4a52-0c7e-4f5e-9d3a-1a2b3c4d5e6f';

let privateKey: CryptoKey;
let verify: VerifyToken;

beforeAll(async () => {
  const pair = await generateKeyPair('ES256');
  privateKey = pair.privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'ES256' };
  verify = createTokenVerifier(createLocalJWKSet({ keys: [jwk] }), ISSUER);
});

/** A token shaped like Supabase's; `claims` overrides any field. */
function sign(claims: JWTPayload = {}, key: CryptoKey | Uint8Array = privateKey, alg = 'ES256') {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    sub: USER,
    aud: 'authenticated',
    iss: ISSUER,
    role: 'authenticated',
    is_anonymous: false,
    iat: now,
    exp: now + 3600,
    ...claims,
  })
    .setProtectedHeader({ alg, kid: 'k1' })
    .sign(key);
}

describe('createTokenVerifier', () => {
  it('takes the user id from a valid token', async () => {
    expect(await verify(await sign())).toEqual({ userId: USER, isGuest: false });
  });

  it('marks anonymous (guest) tokens', async () => {
    expect(await verify(await sign({ is_anonymous: true }))).toEqual({
      userId: USER,
      isGuest: true,
    });
  });

  it('rejects an expired token', async () => {
    const past = Math.floor(Date.now() / 1000) - 7200;
    expect(await verify(await sign({ iat: past, exp: past + 3600 }))).toBeNull();
  });

  it('rejects a tampered token', async () => {
    const [header, payload, signature] = (await sign()).split('.');
    const claims = JSON.parse(Buffer.from(payload ?? '', 'base64url').toString()) as JWTPayload;
    const forged = Buffer.from(JSON.stringify({ ...claims, sub: crypto.randomUUID() })).toString(
      'base64url',
    );
    expect(await verify(`${header}.${forged}.${signature}`)).toBeNull();
  });

  it('rejects a token signed by another key', async () => {
    const other = await generateKeyPair('ES256');
    expect(await verify(await sign({}, other.privateKey))).toBeNull();
  });

  it('rejects another issuer, audience or a missing user id', async () => {
    expect(await verify(await sign({ iss: 'https://evil.supabase.co/auth/v1' }))).toBeNull();
    expect(await verify(await sign({ aud: 'anon' }))).toBeNull();
    expect(await verify(await sign({ sub: 'not-a-uuid' }))).toBeNull();
  });

  it('rejects garbage', async () => {
    expect(await verify('')).toBeNull();
    expect(await verify('a.b.c')).toBeNull();
  });

  it('checks HS256 tokens against the shared secret, and only those', async () => {
    const secret = new TextEncoder().encode('super-secret-jwt-token-with-at-least-32-chars');
    const verifySecret = createTokenVerifier(secret, ISSUER);
    expect(await verifySecret(await sign({}, secret, 'HS256'))).toEqual({
      userId: USER,
      isGuest: false,
    });
    expect(await verifySecret(await sign())).toBeNull();
    expect(await verify(await sign({}, secret, 'HS256'))).toBeNull();
  });
});

describe('authorizeJoin', () => {
  const quick = { requiresAccount: false };
  const ranked = { requiresAccount: true };

  it('lets anyone in without accounts configured, except where an account is required', async () => {
    expect(await authorizeJoin(undefined, null, quick)).toEqual({ ok: true, identity: null });
    expect(await authorizeJoin('anything', null, quick)).toEqual({ ok: true, identity: null });
    expect(await authorizeJoin(undefined, null, ranked)).toEqual({
      ok: false,
      refusal: 'account-required',
    });
  });

  it('lets clients without a token play as anonymous, but not where an account is required', async () => {
    expect(await authorizeJoin(undefined, verify, quick)).toEqual({ ok: true, identity: null });
    expect(await authorizeJoin(undefined, verify, ranked)).toEqual({
      ok: false,
      refusal: 'account-required',
    });
  });

  it('refuses a token that fails the check, wherever the join goes', async () => {
    const past = Math.floor(Date.now() / 1000) - 7200;
    const expired = await sign({ iat: past, exp: past + 3600 });
    for (const token of ['a.b.c', expired]) {
      expect(await authorizeJoin(token, verify, quick)).toEqual({
        ok: false,
        refusal: 'auth-failed',
      });
    }
  });

  it('lets guests into quick match but not where an account is required', async () => {
    const guest = await sign({ is_anonymous: true });
    expect(await authorizeJoin(guest, verify, quick)).toEqual({
      ok: true,
      identity: { userId: USER, isGuest: true },
    });
    expect(await authorizeJoin(guest, verify, ranked)).toEqual({
      ok: false,
      refusal: 'account-required',
    });
    expect(await authorizeJoin(await sign(), verify, ranked)).toEqual({
      ok: true,
      identity: { userId: USER, isGuest: false },
    });
  });
});
