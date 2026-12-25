// The hosted session while Clerk cannot be reached (PRD-001 §4.5), pure: AuthRoot.tsx's ClerkSession
// reads it (use-clerk-session.ts). Clerk loads what it holds from its own service at every start, so
// with no signal, or on a network that blocks it, it never says who is signed in; and the headless
// Clerk tries once, reports 'error' and stays there with the network back. Three rules keep the app
// moving:
//   - A phone whose keychain holds no Clerk item is signed out, and that needs no answer from Clerk:
//     Welcome opens and pairing with an own server works. Only the hosted sign-in waits for Clerk.
//     Once Clerk has loaded it alone says who is signed in, so what the keychain said at the start
//     never speaks for a session that came after.
//   - Where an item is held (or the keychain would not say), the app waits, for CLERK_PATIENCE_MS or
//     until Clerk fails; then it says it can't be reached and offers another try. That stays on
//     screen until Clerk has loaded, however many tries it takes, and a load that ends late counts.
//   - Leaving never hangs on a Clerk that has not loaded: with nothing held there is nothing to sign
//     out of; with something held the leaving fails, as it does when Clerk is offline, and the
//     person stays signed in.
// Another try is loadHeadlessClerk() on the same Clerk instance, so nothing remounts and a link
// being opened is kept. It is not in Clerk's types: clerk-load-contract.test.ts holds the installed
// version to it. Two loads never run at once: a first one that fails late would mark a session the
// second has opened as not loaded.

import { ApiError } from '../api/errors';
import { logger } from '../lib/logger';
import { CLERK_PATIENCE_MS } from './config';
import type { SignInHeld } from './token-cache';

/** Whether Clerk has loaded, is still being tried, or could not be reached. */
export type SessionReach = 'ready' | 'trying' | 'unreachable';

/** What Clerk says (useAuth). */
export type ClerkState = {
  readonly isLoaded: boolean;
  readonly isSignedIn: boolean;
  readonly ownerId: string | null;
};

export type ClerkSessionInput = {
  readonly clerk: ClerkState;
  /** null while the keychain is being read. */
  readonly held: SignInHeld | null;
  /** Clerk has loaded in this launch, though it may not say so now (it signs out, say). */
  readonly loadedBefore: boolean;
  /** Clerk's load failed, or has taken longer than CLERK_PATIENCE_MS. */
  readonly gaveUp: boolean;
};

export type ClerkSessionView = ClerkState & { readonly reach: SessionReach };

/** The session the app reads: who is signed in is Clerk's to say, that nobody is the keychain's too. */
export function clerkSessionView(input: ClerkSessionInput): ClerkSessionView {
  const { clerk, held, loadedBefore, gaveUp } = input;
  if (clerk.isLoaded) return Object.freeze({ ...clerk, reach: 'ready' });
  return Object.freeze({
    isLoaded: held === 'none' && !loadedBefore,
    isSignedIn: false,
    ownerId: null,
    reach: gaveUp ? 'unreachable' : 'trying',
  });
}

/**
 * What becomes of Clerk's item once it is known who is signed in (null until then). Clerk stores one
 * for a person who has not signed in too, so with nobody signed in it is deleted: the next launch
 * then knows without Clerk that this phone is signed out. Never after a keychain that refused the
 * read: Clerk reads as signed out then, with a sign-in still in it.
 */
export function unusedSignIn(
  held: SignInHeld | null,
  { reach, isSignedIn }: Pick<ClerkSessionView, 'reach' | 'isSignedIn'>,
): 'drop' | 'keep' | null {
  if (reach !== 'ready' || held === null) return null;
  return isSignedIn || held === 'unreadable' ? 'keep' : 'drop';
}

export type LeaveClerkInput = {
  /** Clerk has loaded in this launch: its sign-out answers. */
  readonly isLoaded: boolean;
  readonly held: SignInHeld | null;
  /** Clerk's own sign-out, which waits for Clerk to load. */
  readonly signOut: () => Promise<void>;
};

/** Signs out of Clerk, or says at once that it can't: it never waits for a Clerk not loaded. */
export async function leaveClerk({ isLoaded, held, signOut }: LeaveClerkInput): Promise<void> {
  if (isLoaded) return signOut();
  if (held === 'none') return;
  throw new ApiError('network', { cause: new Error('Clerk has not loaded') });
}

type StatusListener = (status: string) => void;

/** What the wait and the session's port need of @clerk/react's Clerk (useClerk). */
export type LoadingClerk = {
  /** The active session, read live: none when signed out or before Clerk has loaded. */
  readonly session?: { readonly id: string } | null;
  readonly on: (event: 'status', listener: StatusListener, options?: { notify: boolean }) => void;
  readonly off: (event: 'status', listener: StatusListener) => void;
  /** Loads the same instance again; not in Clerk's types. */
  readonly loadHeadlessClerk?: () => void;
};

export type ClerkWait = {
  /** true once Clerk could not be reached, until it has loaded. */
  readonly gaveUp: () => boolean;
  readonly subscribe: (listener: () => void) => () => void;
  /** Starts listening to Clerk and counting the wait; answers how to stop. */
  readonly start: () => () => void;
  /** Tries again; does nothing unless it gave up, or while a load is under way. */
  readonly retry: () => void;
};

const LOADED: ReadonlySet<string> = new Set(['ready', 'degraded']);
const FAILED = 'error';

function loadAgain(clerk: LoadingClerk): void {
  if (clerk.loadHeadlessClerk) clerk.loadHeadlessClerk();
  else logger.error('[auth] this Clerk cannot be loaded again; open the app again');
}

/** The wait for Clerk's load: see the top of this file. */
export function createClerkWait(clerk: LoadingClerk, patienceMs = CLERK_PATIENCE_MS): ClerkWait {
  let gaveUp = false;
  /** A load is under way: never start another over it. */
  let loading = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let listeners: readonly (() => void)[] = [];

  const settle = (next: boolean) => {
    clearTimeout(timer);
    if (next === gaveUp) return;
    gaveUp = next;
    for (const listener of listeners) listener();
  };
  const onStatus = (status: string) => {
    if (status !== FAILED && !LOADED.has(status)) return;
    loading = false;
    settle(status === FAILED);
  };

  return Object.freeze({
    gaveUp: () => gaveUp,
    subscribe: (listener: () => void) => {
      listeners = [...listeners, listener];
      return () => {
        listeners = listeners.filter((listed) => listed !== listener);
      };
    },
    start: () => {
      timer = setTimeout(() => settle(true), patienceMs);
      // told the status it has now, too: a load that failed before this ran is heard
      clerk.on('status', onStatus, { notify: true });
      return () => {
        clearTimeout(timer);
        clerk.off('status', onStatus);
      };
    },
    retry: () => {
      if (!gaveUp || loading) return;
      loading = true;
      loadAgain(clerk);
    },
  });
}
