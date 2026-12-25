// The sign-in root (PRD-001 §4.5, D-AUTH-PROVIDER): the provider tree for the current server
// (src/connect/current-server.ts, KC4), chosen by src/session/auth-branch.ts. An own server gets
// the paired phone's session (providers/device.ts, bound with bindDeviceProvider so a refusal
// reaches the current server with its reason) and NO ClerkProvider: no Clerk hook runs and nothing
// is asked of Clerk's Frontend API (lead 20 Oct). The built-in hosted server gets ClerkProvider with
// the build's publishable key (EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY only, never the discovery
// document's), the keychain token cache (token-cache.ts) and the native passkeys @clerk/expo-passkeys
// provides, with Clerk's SDK telemetry off (telemetry={false}: on a development key Clerk would
// send SDK usage events to clerk-telemetry.com, R11). A build that cannot sign in to its hosted
// server shows its honest not-configured state on the hosted sign-in only (KC2); Welcome and
// Connect still work. The shell reads the session
// through useAuthSession(). A new server or a new pairing remounts the tree under it, so nothing
// mounted for one server stays for the next. A hosted session also says whether Clerk could be
// reached, and how to try again (clerk-session.ts). Logic lives in the .ts files beside it, tested.

import { ClerkProvider } from '@clerk/expo';
import { passkeys } from '@clerk/expo-passkeys';
import { useSegments } from 'expo-router';
import KeyRound from 'lucide-react-native/icons/key-round';
import LockKeyhole from 'lucide-react-native/icons/lock-keyhole';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { currentServers, type OwnServer } from '../connect/current-server';
import { deviceStore } from '../connect/device-store';
import { useCurrentServer } from '../connect/use-current-server';
import { env } from '../lib/env';
import { secureKeys } from '../lib/secure-store';
import { authBranch, hostedSignInConfigured } from '../session/auth-branch';
import { SESSION_COPY } from '../session/strings';
import { EmptyState, Screen } from '../ui';
import type { SessionReach } from './clerk-session';
import { bindProvider, type ClientAuth } from './providers/binding';
import { createClerkProvider } from './providers/clerk';
import { bindDeviceProvider } from './providers/device';
import type { AuthProvider } from './providers/types';
import { AUTH_COPY } from './strings';
import { createTokenCache } from './token-cache';
import { useClerkSession } from './use-clerk-session';

const tokenCache = createTokenCache(secureKeys);

/** The route group of the hosted sign-in screens (app/(auth)). */
const HOSTED_SIGN_IN_GROUP = '(auth)';

export type AuthSession = {
  /**
   * false until the app knows whether someone is signed in (the shell waits meanwhile). A phone that
   * holds no hosted sign-in knows without Clerk: loaded, signed out, whatever `reach` says.
   */
  readonly isLoaded: boolean;
  readonly isSignedIn: boolean;
  /** Whose session it is (Clerk's user id, or the paired device's id): the persisted cache's owner. */
  readonly ownerId: string | null;
  /**
   * Whether the sign-in service has been reached: 'ready' for a paired phone, which needs none. The
   * hosted sign-in screens need 'ready'; a screen that waits for isLoaded shows the rest
   * (src/app-state/SessionWait.tsx).
   */
  readonly reach: SessionReach;
  /** Tries to reach it again; does nothing unless it could not be reached. */
  readonly retry: () => void;
  readonly provider: AuthProvider;
  /** Spread into createApiClient's options: the bearer and the 401 → onExpired binding. */
  readonly clientAuth: ClientAuth;
};

const AuthSessionContext = createContext<AuthSession | null>(null);

/** The active sign-in session; only under AuthRoot. */
export function useAuthSession(): AuthSession {
  const session = useContext(AuthSessionContext);
  if (!session) throw new Error('useAuthSession must be used within AuthRoot');
  return session;
}

/** The provider (and the listeners on its expiry signal) is built once, over a port that stays. */
function ClerkSession({ children }: { readonly children: ReactNode }) {
  const { view, retry, port } = useClerkSession();
  const [binding] = useState(() =>
    bindProvider((expiry) => createClerkProvider(port, { expiry, secureKeys })),
  );
  const session = useMemo<AuthSession>(
    () => ({ ...view, retry, ...binding }),
    [view, retry, binding],
  );
  return <AuthSessionContext.Provider value={session}>{children}</AuthSessionContext.Provider>;
}

function HostedSession({ children }: { readonly children: ReactNode }) {
  return (
    <ClerkProvider
      publishableKey={env.clerkPublishableKey}
      tokenCache={tokenCache}
      __experimental_passkeys={passkeys}
      telemetry={false}
    >
      <ClerkSession>{children}</ClerkSession>
    </ClerkProvider>
  );
}

/** A session that needs no sign-in service: there is nothing to reach, or to wait for. */
const NO_SERVICE = Object.freeze({
  isLoaded: true,
  reach: 'ready',
  retry: () => undefined,
} as const);

/** A paired phone's session, one per pairing (the caller keys it): the provider serves that one. */
function DeviceSession({
  own,
  children,
}: {
  readonly own: OwnServer;
  readonly children: ReactNode;
}) {
  const [binding] = useState(() =>
    bindDeviceProvider({ store: deviceStore, onRefused: currentServers.refused }),
  );
  const session = useMemo<AuthSession>(
    () => ({ ...NO_SERVICE, isSignedIn: true, ownerId: own.deviceId, ...binding }),
    [own.deviceId, binding],
  );
  return <AuthSessionContext.Provider value={session}>{children}</AuthSessionContext.Provider>;
}

/** No hosted sign-in in this build: signed out, holding nothing. */
const NO_HOSTED_SIGN_IN: AuthProvider = Object.freeze({
  kind: 'clerk' as const,
  getToken: async () => null,
  signOut: async () => undefined,
  onExpired: () => () => undefined,
});

const SIGNED_OUT: AuthSession = Object.freeze({
  ...NO_SERVICE,
  isSignedIn: false,
  ownerId: null,
  provider: NO_HOSTED_SIGN_IN,
  clientAuth: Object.freeze({ getToken: async () => null, onAuthExpired: () => undefined }),
});

function SignInNotConfigured() {
  return (
    <Screen scroll>
      <EmptyState
        icon={KeyRound}
        title={AUTH_COPY.notConfiguredTitle}
        message={AUTH_COPY.notConfiguredMessage}
      />
    </Screen>
  );
}

/** The not-configured state blocks the hosted sign-in screens only (KC2). */
function HostedSignInOff({ children }: { readonly children: ReactNode }) {
  const onHostedSignIn = useSegments()[0] === HOSTED_SIGN_IN_GROUP;
  return (
    <AuthSessionContext.Provider value={SIGNED_OUT}>
      {onHostedSignIn ? <SignInNotConfigured /> : children}
    </AuthSessionContext.Provider>
  );
}

function ServerUnreadable() {
  const retry = { label: SESSION_COPY.retry, onPress: () => void currentServers.load(deviceStore) };
  return (
    <Screen scroll>
      <EmptyState
        icon={LockKeyhole}
        title={SESSION_COPY.unreadableTitle}
        message={SESSION_COPY.unreadableMessage}
        action={retry}
      />
    </Screen>
  );
}

export function AuthRoot({ children }: { readonly children: ReactNode }) {
  const snapshot = useCurrentServer();
  useEffect(() => {
    void currentServers.load(deviceStore);
  }, []);
  const branch = authBranch(snapshot, hostedSignInConfigured(env));
  switch (branch.kind) {
    case 'own':
      return (
        <DeviceSession key={branch.own.pairing} own={branch.own}>
          {children}
        </DeviceSession>
      );
    case 'hosted':
      return <HostedSession>{children}</HostedSession>;
    case 'hosted_off':
      return <HostedSignInOff>{children}</HostedSignInOff>;
    case 'unreadable':
      return <ServerUnreadable />;
    default:
      // the keychain is being read: a few calls, as the reinstall check before it
      return null;
  }
}
