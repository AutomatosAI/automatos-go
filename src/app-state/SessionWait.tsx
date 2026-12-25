// Shown wherever a screen cannot go on until the app knows who is signed in (AuthSession's isLoaded,
// or its reach for the hosted sign-in): the gate, Welcome, Connect, a pairing link and the
// signed-out group's layout. Loading while the sign-in service is being tried; once it could not be
// reached, the style's Not running screen for the hosted server, whose Check again tries again
// behind it, as its quiet check every 5 seconds does once the hosted server answers (with that
// server down the app has nothing to open): it stays until the service has been reached, and then
// the app opens in place, so the route and any link being opened are kept.
// There is no Sign out on it: Clerk cannot hear one now. A screen that has somewhere to go back to
// passes onBack.

import { createContext, useContext } from 'react';

import { ApiError } from '../api/errors';
import { useAuthSession } from '../auth/AuthRoot';
import { hostedServer } from '../connect/current-server';
import { ShellEdgeScreen } from '../styles/edges/ShellEdgeScreen';
import { serverLabel } from './account';
import type { GateEdgeView, GateLeaveProps } from './AppGate';
import { GateLoading, GateUnreachable } from './GateStates';
import { SHELL_COPY } from './strings';

const BackContext = createContext<(() => void) | null>(null);

/** The edge screen's second way forward: Back where the screen has one, else nothing. */
function BackInstead({ children }: GateLeaveProps) {
  const onBack = useContext(BackContext);
  if (!onBack) return null;
  return <>{children({ signOut: onBack, busy: false, label: SHELL_COPY.back })}</>;
}

/** No answer from the sign-in service: what the gate shows when the server gives none. */
const UNREACHABLE: GateEdgeView = Object.freeze({
  kind: 'error',
  step: 'discovery',
  error: new ApiError('network', { cause: new Error('the sign-in service did not answer') }),
});

export type SessionWaitProps = {
  readonly onBack?: () => void;
};

export function SessionWait({ onBack }: SessionWaitProps) {
  const { reach, retry } = useAuthSession();
  const server = hostedServer();
  if (reach !== 'unreachable' || !server) return <GateLoading />;
  return (
    <BackContext.Provider value={onBack ?? null}>
      <ShellEdgeScreen
        view={UNREACHABLE}
        server={server}
        serverName={serverLabel(server)}
        onRetry={retry}
        leave={BackInstead}
        fallback={<GateUnreachable onRetry={retry} />}
      />
    </BackContext.Provider>
  );
}
