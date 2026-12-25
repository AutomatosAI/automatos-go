// Clerk's session as the app reads it (clerk-session.ts), in React: what the keychain says of a held
// sign-in, the wait for Clerk's load and the retry, and the port the provider signs out through.
// Only under ClerkProvider (AuthRoot.tsx).

import { useAuth, useClerk } from '@clerk/expo';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { secureKeys } from '../lib/secure-store';
import {
  clerkSessionView,
  createClerkWait,
  leaveClerk,
  unusedSignIn,
  type ClerkSessionView,
  type LoadingClerk,
} from './clerk-session';
import type { ClerkSessionPort } from './providers/clerk';
import { dropSignIn, signInHeld, type SignInHeld } from './token-cache';

/** What the keychain says of a hosted sign-in, read once: null until it has answered. */
function useSignInHeld(): SignInHeld | null {
  const [held, setHeld] = useState<SignInHeld | null>(null);
  useEffect(() => {
    let gone = false;
    void signInHeld(secureKeys).then((answer) => {
      if (!gone) setHeld(answer);
    });
    return () => {
      gone = true;
    };
  }, []);
  return held;
}

/** Looks at Clerk's item once, when it is first known who is signed in (unusedSignIn). */
function useDropUnusedSignIn(held: SignInHeld | null, view: ClerkSessionView) {
  const looked = useRef(false);
  const verdict = unusedSignIn(held, view);
  useEffect(() => {
    if (verdict === null || looked.current) return;
    looked.current = true;
    if (verdict === 'drop') void dropSignIn(secureKeys);
  }, [verdict]);
}

/** true from the first time Clerk says it has loaded, for the rest of the launch. */
function useHasLoaded(isLoaded: boolean): boolean {
  const [loaded, setLoaded] = useState(isLoaded);
  // state from the render before, put right during this one, so no screen sees the old answer
  if (isLoaded && !loaded) setLoaded(true);
  return loaded || isLoaded;
}

export type ClerkSessionBinding = {
  readonly view: ClerkSessionView;
  /** Tries to reach Clerk again, once it could not be reached. */
  readonly retry: () => void;
  /** useAuth hands out new calls every render; the port always runs the latest. */
  readonly port: ClerkSessionPort;
};

export function useClerkSession(): ClerkSessionBinding {
  const { getToken, signOut, isLoaded, isSignedIn, userId } = useAuth();
  const clerk = useClerk() as LoadingClerk;
  const held = useSignInHeld();
  const loadedBefore = useHasLoaded(isLoaded);
  const [wait] = useState(() => createClerkWait(clerk));
  useEffect(() => wait.start(), [wait]);
  const gaveUp = useSyncExternalStore(wait.subscribe, wait.gaveUp, wait.gaveUp);

  const latest = useRef<Pick<ClerkSessionPort, 'getToken' | 'signOut'>>({
    getToken,
    signOut: () => leaveClerk({ isLoaded: loadedBefore, held, signOut }),
  });
  useEffect(() => {
    latest.current = {
      getToken,
      signOut: () => leaveClerk({ isLoaded: loadedBefore, held, signOut }),
    };
  }, [getToken, signOut, loadedBefore, held]);
  const [port] = useState<ClerkSessionPort>(() => ({
    getToken: (options) => latest.current.getToken(options),
    getSessionId: () => clerk.session?.id ?? null,
    signOut: () => latest.current.signOut(),
  }));

  const view = useMemo(
    () =>
      clerkSessionView({
        clerk: { isLoaded, isSignedIn: isSignedIn === true, ownerId: userId ?? null },
        held,
        loadedBefore,
        gaveUp,
      }),
    [isLoaded, isSignedIn, userId, held, loadedBefore, gaveUp],
  );
  useDropUnusedSignIn(held, view);
  return { view, retry: wait.retry, port };
}
