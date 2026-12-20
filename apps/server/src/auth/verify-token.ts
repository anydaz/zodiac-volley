import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

/** Who a verified access token belongs to. */
export type Identity = { readonly userId: string; readonly isGuest: boolean };

/** Checks a Supabase access token; null when it is invalid, expired or not a user's. */
export type VerifyToken = (token: string) => Promise<Identity | null>;

/** Why a join was refused. */
export type JoinRefusal = 'auth-failed' | 'account-required';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Verifies tokens signed with `key` and issued by `issuer` to signed-in users. */
export function createTokenVerifier(
  key: JWTVerifyGetKey | Uint8Array,
  issuer: string,
): VerifyToken {
  // Pin the algorithm family to the key type, so a token can't pick a weaker check.
  const algorithms = key instanceof Uint8Array ? ['HS256'] : ['ES256', 'RS256'];
  return async (token) => {
    try {
      const { payload } = await jwtVerify(token, key as JWTVerifyGetKey, {
        issuer,
        audience: 'authenticated',
        algorithms,
      });
      if (typeof payload.sub !== 'string' || !UUID.test(payload.sub)) return null;
      return { userId: payload.sub, isGuest: payload['is_anonymous'] === true };
    } catch {
      return null;
    }
  };
}

/**
 * Supabase's verifier: the legacy shared secret when given (local stack, older projects),
 * otherwise the project's published signing keys (cached; `jose` refetches on an unknown kid).
 */
export function createSupabaseTokenVerifier(
  supabaseUrl: string,
  jwtSecret: string | null,
): VerifyToken {
  const auth = `${supabaseUrl.replace(/\/+$/, '')}/auth/v1`;
  return createTokenVerifier(
    jwtSecret === null
      ? createRemoteJWKSet(new URL(`${auth}/.well-known/jwks.json`))
      : new TextEncoder().encode(jwtSecret),
    auth,
  );
}

/**
 * Decides who is joining; the user id comes from a verified token only. A join without a token
 * is an anonymous player with no account (offline/dev servers, and clients released before
 * P5.3), so it's refused only where an account is required. A token that fails the check is
 * always refused.
 */
export async function authorizeJoin(
  token: string | undefined,
  verify: VerifyToken | null,
  options: { readonly requiresAccount: boolean },
): Promise<{ ok: true; identity: Identity | null } | { ok: false; refusal: JoinRefusal }> {
  // Without accounts configured a token can't be checked, so it proves nothing.
  const identity = token && verify ? await verify(token) : null;
  if (token && verify && !identity) return { ok: false, refusal: 'auth-failed' };
  if (options.requiresAccount && (identity === null || identity.isGuest)) {
    return { ok: false, refusal: 'account-required' };
  }
  return { ok: true, identity };
}
