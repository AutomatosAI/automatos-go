// The hosted session while Clerk cannot be reached (clerk-session.ts): what the app may say of it
// without Clerk, how long it waits, how it tries again, and a leaving that never hangs. Over a fake
// Clerk with the installed one's behaviour (clerk-load-contract.test.ts holds the real one to it).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clerkSessionView,
  createClerkWait,
  leaveClerk,
  unusedSignIn,
  type ClerkState,
  type LoadingClerk,
} from '../clerk-session';
import { CLERK_PATIENCE_MS } from '../config';
import type { SignInHeld } from '../token-cache';

const FIRST = { loadedBefore: false } as const;
const NOT_LOADED: ClerkState = { isLoaded: false, isSignedIn: false, ownerId: null };
const SIGNED_IN: ClerkState = { isLoaded: true, isSignedIn: true, ownerId: 'user_1' };
const SIGNED_OUT: ClerkState = { isLoaded: true, isSignedIn: false, ownerId: null };

describe('what the app reads of the session', () => {
  it("is Clerk's own word once Clerk has loaded, whatever the keychain or the wait said", () => {
    for (const held of [null, 'held', 'none', 'unreadable'] as const) {
      for (const gaveUp of [true, false]) {
        for (const clerk of [SIGNED_IN, SIGNED_OUT]) {
          const view = clerkSessionView({ clerk, held, loadedBefore: true, gaveUp });
          expect(view).toEqual({ ...clerk, reach: 'ready' });
        }
      }
    }
  });

  it('a phone that holds no sign-in is signed out without Clerk; only the sign-in still waits', () => {
    const view = clerkSessionView({ ...FIRST, clerk: NOT_LOADED, held: 'none', gaveUp: false });
    expect(view).toEqual({ isLoaded: true, isSignedIn: false, ownerId: null, reach: 'trying' });
    const offline = clerkSessionView({ ...FIRST, clerk: NOT_LOADED, held: 'none', gaveUp: true });
    expect(offline).toMatchObject({ isLoaded: true, reach: 'unreachable' });
  });

  it('a phone that holds one, or may, waits, then says Clerk cannot be reached', () => {
    for (const held of [null, 'held', 'unreadable'] as const) {
      const waiting = clerkSessionView({ ...FIRST, clerk: NOT_LOADED, held, gaveUp: false });
      expect(waiting, String(held)).toMatchObject({ isLoaded: false, reach: 'trying' });
      const offline = clerkSessionView({ ...FIRST, clerk: NOT_LOADED, held, gaveUp: true });
      expect(offline, String(held)).toMatchObject({ isLoaded: false, reach: 'unreachable' });
    }
  });

  it('once Clerk has loaded, what the keychain said at the start no longer speaks for it', () => {
    // signed in and out again in one launch: Clerk does not say who is signed in while it signs out
    const leaving = { clerk: NOT_LOADED, held: 'none', loadedBefore: true, gaveUp: false } as const;
    expect(clerkSessionView(leaving)).toMatchObject({ isLoaded: false, reach: 'trying' });
  });
});

describe("Clerk's item, once it is known who is signed in", () => {
  const loaded = (clerk: ClerkState, held: SignInHeld) =>
    clerkSessionView({ clerk, held, loadedBefore: true, gaveUp: false });

  it('is looked at only once Clerk has loaded, on a phone that held none too', () => {
    for (const held of ['none', 'held', 'unreadable'] as const) {
      const waiting = clerkSessionView({ ...FIRST, clerk: NOT_LOADED, held, gaveUp: false });
      expect(unusedSignIn(held, waiting), held).toBeNull();
    }
    expect(unusedSignIn(null, loaded(SIGNED_OUT, 'none'))).toBeNull();
    // Clerk stores one as it loads, so a phone that held none may hold one now
    expect(unusedSignIn('none', loaded(SIGNED_OUT, 'none'))).toBe('drop');
    expect(unusedSignIn('held', loaded(SIGNED_OUT, 'held'))).toBe('drop');
  });

  it('is kept for a person who is signed in, and after a keychain that refused the read', () => {
    for (const held of ['none', 'held', 'unreadable'] as const) {
      expect(unusedSignIn(held, loaded(SIGNED_IN, held)), held).toBe('keep');
    }
    expect(unusedSignIn('unreadable', loaded(SIGNED_OUT, 'unreadable'))).toBe('keep');
  });
});

describe('leaving a hosted session', () => {
  const never = () => new Promise<never>(() => undefined);

  it('is Clerk’s sign-out once Clerk has loaded, its failure kept', async () => {
    const signOut = vi.fn(async () => undefined);
    await leaveClerk({ isLoaded: true, held: 'held', signOut });
    expect(signOut).toHaveBeenCalledTimes(1);
    const refused = async () => Promise.reject(new Error('refused'));
    await expect(leaveClerk({ isLoaded: true, held: 'held', signOut: refused })).rejects.toThrow(
      'refused',
    );
  });

  it('has nothing to sign out of on a phone that holds no sign-in', async () => {
    await expect(
      leaveClerk({ isLoaded: false, held: 'none', signOut: never }),
    ).resolves.toBeUndefined();
  });

  it('fails as the network, at once, while a sign-in is held and Clerk has not loaded', async () => {
    for (const held of [null, 'held', 'unreadable'] satisfies readonly (SignInHeld | null)[]) {
      await expect(leaveClerk({ isLoaded: false, held, signOut: never })).rejects.toMatchObject({
        kind: 'network',
      });
    }
  });
});

/** The installed Clerk's status: told again on notify, and a failed load stays 'error'. */
function fakeClerk(initial = 'loading') {
  let status = initial;
  const listeners = new Set<(status: string) => void>();
  const loads = vi.fn();
  const clerk: LoadingClerk = {
    on: (_event, listener, options) => {
      listeners.add(listener);
      if (options?.notify) listener(status);
    },
    off: (_event, listener) => void listeners.delete(listener),
    loadHeadlessClerk: loads,
  };
  const says = (next: string) => {
    status = next;
    for (const listener of [...listeners]) listener(next);
  };
  return { clerk, loads, says, listeners };
}

describe("the wait for Clerk's load", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('gives up when Clerk says its load failed, and tells who listens', () => {
    const { clerk, says } = fakeClerk();
    const wait = createClerkWait(clerk);
    const listener = vi.fn();
    wait.subscribe(listener);
    wait.start();
    expect(wait.gaveUp()).toBe(false);
    says('error');
    expect(wait.gaveUp()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('hears a load that failed before it started listening', () => {
    const wait = createClerkWait(fakeClerk('error').clerk);
    wait.start();
    expect(wait.gaveUp()).toBe(true);
  });

  it('gives up after ten seconds of no answer, and a load that ends later still counts', () => {
    const { clerk, says } = fakeClerk();
    const wait = createClerkWait(clerk);
    wait.start();
    vi.advanceTimersByTime(CLERK_PATIENCE_MS - 1);
    expect(wait.gaveUp()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(wait.gaveUp()).toBe(true);
    expect(CLERK_PATIENCE_MS).toBe(10_000);
    says('ready');
    expect(wait.gaveUp()).toBe(false);
  });

  it.each(['ready', 'degraded'])("stops counting once Clerk says '%s'", (status) => {
    const { clerk, says } = fakeClerk();
    const wait = createClerkWait(clerk);
    wait.start();
    says(status);
    vi.advanceTimersByTime(CLERK_PATIENCE_MS * 2);
    expect(wait.gaveUp()).toBe(false);
  });

  it("a retry loads the same Clerk again; it can't be reached until it has loaded", () => {
    const { clerk, loads, says } = fakeClerk();
    const wait = createClerkWait(clerk);
    const listener = vi.fn();
    wait.start();
    says('error');
    wait.subscribe(listener);
    wait.retry();
    expect(loads).toHaveBeenCalledTimes(1);
    says('error');
    wait.retry();
    expect(loads).toHaveBeenCalledTimes(2);
    // the screen that says so stays put through every try: nothing flashes
    expect(wait.gaveUp()).toBe(true);
    expect(listener).not.toHaveBeenCalled();
    says('ready');
    expect(wait.gaveUp()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('never starts a load over one still under way, the first or a later one', () => {
    const { clerk, loads, says } = fakeClerk();
    const wait = createClerkWait(clerk);
    wait.start();
    vi.advanceTimersByTime(CLERK_PATIENCE_MS);
    wait.retry(); // the first load still hangs
    expect(loads).not.toHaveBeenCalled();
    says('error');
    wait.retry();
    wait.retry(); // Clerk's status still reads 'error' while the second load runs
    expect(loads).toHaveBeenCalledTimes(1);
    says('error');
    wait.retry();
    expect(loads).toHaveBeenCalledTimes(2);
  });

  it('a retry before it gave up does nothing', () => {
    const { clerk, loads } = fakeClerk();
    const wait = createClerkWait(clerk);
    wait.start();
    wait.retry();
    expect(loads).not.toHaveBeenCalled();
  });

  it('a Clerk that fails again at once can be tried again at once', () => {
    const { clerk, loads, says } = fakeClerk('error');
    loads.mockImplementation(() => says('error'));
    const wait = createClerkWait(clerk);
    wait.start();
    wait.retry();
    wait.retry();
    expect(loads).toHaveBeenCalledTimes(2);
    expect(wait.gaveUp()).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('stopped, it listens to nothing and counts nothing', () => {
    const { clerk, listeners } = fakeClerk();
    const wait = createClerkWait(clerk);
    const stop = wait.start();
    stop();
    expect(listeners.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
