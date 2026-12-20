import { createClient, isAuthImplicitGrantRedirectError, type User } from '@supabase/supabase-js';

export type OAuthProvider = 'google' | 'discord';

export type AuthUser = { readonly id: string; readonly isGuest: boolean };

export type Result<T, E> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E };

/** Why a sign-in redirect came back without signing in. */
export type RedirectError = 'already-linked' | 'sign-in-failed';
export type RenameError = 'invalid' | 'taken' | 'not-allowed' | 'network';

/** The auth backend (Supabase) behind a small interface, so tests use a fake. */
export interface AuthProvider {
  /** The stored session (after finishing an OAuth redirect, if this page load is one). */
  restore(): Promise<{ user: AuthUser | null; redirectError: RedirectError | null }>;
  signInAsGuest(): Promise<Result<AuthUser, 'network'>>;
  /** Leaves the page to add `provider` to the guest; the user id and data stay the same. */
  linkGuest(provider: OAuthProvider): Promise<Result<void, 'network'>>;
  /** Leaves the page to sign in to an existing account. */
  signIn(provider: OAuthProvider): Promise<Result<void, 'network'>>;
  signOut(): Promise<void>;
  displayName(userId: string): Promise<Result<string, 'network'>>;
  rename(userId: string, name: string): Promise<Result<void, RenameError>>;
  /** The session's current access token (refreshed when it's about to expire), if any. */
  accessToken(): Promise<string | null>;
}

const toUser = (user: User): AuthUser => ({ id: user.id, isGuest: user.is_anonymous ?? false });

/** Postgres error codes a rename can hit. */
const RENAME_ERRORS: Readonly<Record<string, RenameError>> = {
  '23505': 'taken', // unique index on lower(display_name)
  '23514': 'invalid', // profiles_display_name_format
  '42501': 'not-allowed',
};

/** Supabase Auth and the `profiles` table. The session persists in localStorage. */
export function createSupabaseAuth(url: string, anonKey: string): AuthProvider {
  const client = createClient(url, anonKey);
  // OAuth comes back to this page. Must be in the project's redirect URL allow-list.
  const redirectTo = `${location.origin}${location.pathname}`;

  return {
    restore: async () => {
      const { error } = await client.auth.initialize();
      let redirectError: RedirectError | null = null;
      // Only errors from an OAuth redirect: other ones (offline refresh) surface on the next call.
      if (isAuthImplicitGrantRedirectError(error)) {
        const code = error.details?.code;
        console.warn('Sign-in redirect failed:', code, error.message);
        redirectError = code === 'identity_already_exists' ? 'already-linked' : 'sign-in-failed';
        history.replaceState(null, '', redirectTo);
      }
      const { data } = await client.auth.getSession();
      return { user: data.session ? toUser(data.session.user) : null, redirectError };
    },
    signInAsGuest: async () => {
      const { data, error } = await client.auth.signInAnonymously();
      if (error || !data.user) {
        console.warn('Guest sign-in failed:', error?.message);
        return { ok: false, error: 'network' };
      }
      return { ok: true, value: toUser(data.user) };
    },
    linkGuest: async (provider) => {
      const { error } = await client.auth.linkIdentity({ provider, options: { redirectTo } });
      if (error) console.warn('Linking failed:', error.message);
      return error ? { ok: false, error: 'network' } : { ok: true, value: undefined };
    },
    signIn: async (provider) => {
      const { error } = await client.auth.signInWithOAuth({ provider, options: { redirectTo } });
      if (error) console.warn('Sign-in failed:', error.message);
      return error ? { ok: false, error: 'network' } : { ok: true, value: undefined };
    },
    signOut: async () => {
      const { error } = await client.auth.signOut();
      // The local session is gone either way; a failed server revoke only matters to logs.
      if (error) console.warn('Sign-out failed:', error.message);
    },
    displayName: async (userId) => {
      const { data, error } = await client
        .from('profiles')
        .select('display_name')
        .eq('id', userId)
        .single<{ display_name: string }>();
      if (error) {
        console.warn('Loading the profile failed:', error.message);
        return { ok: false, error: 'network' };
      }
      return { ok: true, value: data.display_name };
    },
    rename: async (userId, name) => {
      const { data, error } = await client
        .from('profiles')
        .update({ display_name: name })
        .eq('id', userId)
        .select('id');
      if (error) {
        const known = RENAME_ERRORS[error.code];
        if (!known) console.warn('Rename failed:', error.code, error.message);
        return { ok: false, error: known ?? 'network' };
      }
      // RLS hides the row from guests' updates instead of raising an error.
      return data.length === 0
        ? { ok: false, error: 'not-allowed' }
        : { ok: true, value: undefined };
    },
    accessToken: async () => {
      const { data } = await client.auth.getSession();
      return data.session?.access_token ?? null;
    },
  };
}
