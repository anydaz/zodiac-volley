import { describe, expect, it } from 'vitest';

import type { AuthProvider, AuthUser, RedirectError } from '../net/auth';
import { createAccountStore } from './account';

const GUEST: AuthUser = { id: 'u1', isGuest: true };
const NAMED: AuthUser = { id: 'u1', isGuest: false };

function fakeProvider(
  options: { stored?: AuthUser | null; redirectError?: RedirectError; isOnline?: boolean } = {},
) {
  const calls: string[] = [];
  let names = 0;
  const isOnline = options.isOnline ?? true;
  const provider: AuthProvider = {
    restore: () =>
      Promise.resolve({
        user: options.stored ?? null,
        redirectError: options.redirectError ?? null,
      }),
    signInAsGuest: () => {
      calls.push('guest');
      names += 1;
      return Promise.resolve(
        isOnline
          ? { ok: true, value: { id: `guest${names}`, isGuest: true } }
          : { ok: false, error: 'network' },
      );
    },
    linkGuest: (p) => {
      calls.push(`link:${p}`);
      return Promise.resolve({ ok: true, value: undefined });
    },
    signIn: (p) => {
      calls.push(`signIn:${p}`);
      return Promise.resolve({ ok: true, value: undefined });
    },
    signOut: () => {
      calls.push('signOut');
      options.stored = null;
      return Promise.resolve();
    },
    displayName: () => Promise.resolve({ ok: true, value: 'Guest-AB12' }),
    accessToken: () => Promise.resolve(null),
    rename: (_id, name) => {
      calls.push(`rename:${name}`);
      return Promise.resolve(
        name === 'Taken' ? { ok: false, error: 'taken' } : { ok: true, value: undefined },
      );
    },
  };
  return { provider, calls };
}

describe('account store', () => {
  it('is off without a provider, so offline play needs no config', async () => {
    const account = createAccountStore(null);
    await account.start();
    expect(account.get()).toEqual({ status: 'off' });
  });

  it('signs a first-time visitor in as a guest without asking', async () => {
    const { provider, calls } = fakeProvider();
    const account = createAccountStore(provider);
    await account.start();
    expect(calls).toEqual(['guest']);
    expect(account.get()).toMatchObject({
      status: 'ready',
      user: { isGuest: true },
      displayName: 'Guest-AB12',
    });
  });

  it('reuses the stored session instead of making a new guest', async () => {
    const { provider, calls } = fakeProvider({ stored: GUEST });
    const account = createAccountStore(provider);
    await account.start();
    expect(calls).toEqual([]);
    expect(account.get()).toMatchObject({ status: 'ready', user: GUEST });
  });

  it('reports unreachable when the network is down', async () => {
    const { provider } = fakeProvider({ isOnline: false });
    const account = createAccountStore(provider);
    await account.start();
    expect(account.get()).toEqual({ status: 'unreachable' });
  });

  it('links a guest to the provider, keeping the same user', async () => {
    const { provider, calls } = fakeProvider({ stored: GUEST });
    const account = createAccountStore(provider);
    await account.start();
    await account.signIn('discord');
    expect(calls).toEqual(['link:discord']);
  });

  it('signs in to the existing account after a link conflict', async () => {
    const { provider, calls } = fakeProvider({ stored: GUEST, redirectError: 'already-linked' });
    const account = createAccountStore(provider);
    await account.start();
    expect(account.get()).toMatchObject({ hasLinkConflict: true, notice: 'already-linked' });
    await account.signIn('google');
    expect(calls).toEqual(['signIn:google']);
  });

  it('does not let a guest rename', async () => {
    const { provider, calls } = fakeProvider({ stored: GUEST });
    const account = createAccountStore(provider);
    await account.start();
    await account.rename('Alice');
    expect(calls).toEqual([]);
    expect(account.get()).toMatchObject({ notice: 'not-allowed' });
  });

  it('checks the name rule before asking the server', async () => {
    const { provider, calls } = fakeProvider({ stored: NAMED });
    const account = createAccountStore(provider);
    await account.start();
    for (const bad of ['ab', 'abcdefghijklmnopq', 'bad name', 'Guest-1234']) {
      await account.rename(bad);
      expect(account.get()).toMatchObject({ notice: 'invalid' });
    }
    expect(calls).toEqual([]);
  });

  it('saves a valid name and reports a taken one', async () => {
    const { provider } = fakeProvider({ stored: NAMED });
    const account = createAccountStore(provider);
    await account.start();
    await account.rename('Taken');
    expect(account.get()).toMatchObject({ displayName: 'Guest-AB12', notice: 'taken' });
    await account.rename('Alice_01');
    expect(account.get()).toMatchObject({ displayName: 'Alice_01', notice: 'renamed' });
  });

  it('starts a fresh guest after signing out', async () => {
    const { provider, calls } = fakeProvider({ stored: NAMED });
    const account = createAccountStore(provider);
    await account.start();
    await account.signOut();
    expect(calls).toEqual(['signOut', 'guest']);
    expect(account.get()).toMatchObject({ status: 'ready', user: { isGuest: true } });
  });
});
