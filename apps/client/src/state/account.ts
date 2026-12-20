import { writable, type Readable } from 'svelte/store';

import type {
  AuthProvider,
  AuthUser,
  OAuthProvider,
  RedirectError,
  RenameError,
} from '../net/auth';

/** What the last account action left to tell the player. */
export type AccountNotice = RedirectError | RenameError | 'renamed' | 'network';

export type AccountView =
  /** No Supabase config: offline play only. */
  | { readonly status: 'off' }
  | { readonly status: 'connecting' }
  /** Supabase can't be reached; offline play still works. */
  | { readonly status: 'unreachable' }
  | {
      readonly status: 'ready';
      readonly user: AuthUser;
      readonly displayName: string;
      /** The provider account already belongs to another player: sign in to it instead. */
      readonly hasLinkConflict: boolean;
      readonly isBusy: boolean;
      readonly notice: AccountNotice | null;
    };

/** Same rule as the `profiles_display_name_format` check in the database. */
export const DISPLAY_NAME_PATTERN = /^[A-Za-z0-9_]{3,16}$/;

export type AccountStore = Readable<AccountView> & {
  get: () => AccountView;
  /** Restores the session, or signs in as a new guest without asking. */
  start: () => Promise<void>;
  /** A guest links the provider; otherwise (or after a link conflict) signs in with it. */
  signIn: (provider: OAuthProvider) => Promise<void>;
  signOut: () => Promise<void>;
  rename: (name: string) => Promise<void>;
  /** Proves who we are to the game server on join; null without a session. */
  accessToken: () => Promise<string | null>;
};

/** The player's account. `provider` is null when accounts aren't configured. */
export function createAccountStore(provider: AuthProvider | null): AccountStore {
  let current: AccountView = provider ? { status: 'connecting' } : { status: 'off' };
  const { subscribe, set } = writable<AccountView>(current);
  const show = (next: AccountView): void => {
    current = next;
    set(next);
  };
  const update = (patch: Partial<Extract<AccountView, { status: 'ready' }>>): void => {
    if (current.status === 'ready') show({ ...current, ...patch });
  };

  const start = async (): Promise<void> => {
    if (!provider) return;
    show({ status: 'connecting' });
    const { user: stored, redirectError } = await provider.restore();
    let user = stored;
    if (!user) {
      const guest = await provider.signInAsGuest();
      if (!guest.ok) return show({ status: 'unreachable' });
      user = guest.value;
    }
    const name = await provider.displayName(user.id);
    if (!name.ok) return show({ status: 'unreachable' });
    show({
      status: 'ready',
      user,
      displayName: name.value,
      hasLinkConflict: redirectError === 'already-linked',
      isBusy: false,
      notice: redirectError,
    });
  };

  return {
    subscribe,
    get: () => current,
    start,
    signIn: async (oauth) => {
      if (!provider || current.status !== 'ready' || current.isBusy) return;
      update({ isBusy: true, notice: null });
      const shouldLink = current.user.isGuest && !current.hasLinkConflict;
      const result = await (shouldLink ? provider.linkGuest(oauth) : provider.signIn(oauth));
      // On success the page is on its way to the provider; stay busy until it unloads.
      if (!result.ok) update({ isBusy: false, notice: result.error });
    },
    signOut: async () => {
      if (!provider || current.status !== 'ready' || current.isBusy) return;
      update({ isBusy: true, notice: null });
      await provider.signOut();
      await start();
    },
    rename: async (name) => {
      if (!provider || current.status !== 'ready' || current.isBusy) return;
      if (current.user.isGuest) return update({ notice: 'not-allowed' });
      if (!DISPLAY_NAME_PATTERN.test(name)) return update({ notice: 'invalid' });
      update({ isBusy: true, notice: null });
      const result = await provider.rename(current.user.id, name);
      if (result.ok) update({ isBusy: false, displayName: name, notice: 'renamed' });
      else update({ isBusy: false, notice: result.error });
    },
    accessToken: () => provider?.accessToken() ?? Promise.resolve(null),
  };
}
