// Every hosted sign-in starts from a cleared phone, as a new pairing does (switch.ts connectTo): the
// step machine runs this before the first call of a sign-in (src/auth/sign-in-machine.ts). It is the
// switch's endSession, the one clearing every way of leaving runs, then what push shows (the badge
// and the delivered notifications). Nobody is signed in then, so push has no registrar to close and
// no row to revoke; its record goes with the keychain's items, and this phone registers afresh for
// whoever signs in. It rejects when something could not be cleared: nobody signs in over it.

import { useCallback } from 'react';

import { useServerSwitch } from '../connect/use-server-switch';
import { pushNatives } from '../push/natives';
import { clearShownForNext } from '../push/teardown';

export function useClearLastSession(): () => Promise<void> {
  const { endSession } = useServerSwitch();
  return useCallback(async () => {
    await endSession();
    await clearShownForNext({ port: pushNatives.port });
  }, [endSession]);
}
