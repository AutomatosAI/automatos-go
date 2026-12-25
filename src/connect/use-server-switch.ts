// The switch (switch.ts) wired to the app: its one query cache and persister, the per-server
// workspace ids, the session's active provider, the session's memory (today's brief's wait), the
// keychain's paired record and key registry, the encrypted store, the person's files in the cache
// (user-files.ts: the Deliverable viewer's copies and the theme's files) and the current server.
// Screens and hooks only call signOut() (the hosted Sign out), forgetServer(), connectTo(record)
// and endSession() (the expiry listener, and before every hosted sign-in: use-clear-last-session.ts).
// Forget this server is Remove this phone first (remove-device.ts, US-006i): the server revokes this
// phone's row, then the switch forgets it here; when the server couldn't be told, a toast says
// Studio may still list the phone.

import { useMemo } from 'react';

import { expoTransport } from '../api/transport';
import { appPersister, appQueryClient } from '../app-state/query-root';
import { useAuthSession } from '../auth/AuthRoot';
import { consentMemory } from '../consent/app-store';
import { digestNow } from '../push/settings/digest-now-store';
import { secureKeys } from '../lib/secure-store';
import { workspaceIds } from '../session/workspace-ids';
import { appStorage, isStoragePersistent } from '../storage/mmkv';
import { useToast } from '../ui';
import { currentServers } from './current-server';
import { deviceStore } from './device-store';
import { removeThisPhone } from './remove-device';
import { REMOVE_DEVICE_COPY } from './strings';
import { createServerSwitch, type ConsentPort, type ServerSwitch } from './switch';
import { clearUserFiles } from './user-files';

/**
 * The consent step's memory is dropped, and the consent records of a server left behind go with it,
 * from the store and then from memory (US-007b, US-007c: src/consent/memory.ts).
 */
const CONSENT: ConsentPort = Object.freeze({
  resetMemory: () => consentMemory.resetMemory(),
  forgetServer: (origin: string) => consentMemory.forgetServer(origin),
});

export function useServerSwitch(): ServerSwitch {
  const { provider } = useAuthSession();
  const toast = useToast();
  return useMemo(() => {
    const serverSwitch = createServerSwitch({
      queryClient: appQueryClient,
      persister: appPersister(),
      workspaceIds,
      provider,
      consent: CONSENT,
      sessionMemory: digestNow.reset,
      keys: secureKeys,
      storage: appStorage,
      storagePersistent: isStoragePersistent,
      files: clearUserFiles,
      deviceStore,
      servers: currentServers,
    });
    const forgetServer = async () => {
      const result = await removeThisPhone({
        store: deviceStore,
        transport: expoTransport,
        forget: serverSwitch.forgetServer,
      });
      if (!result.removed && result.server)
        toast.show(REMOVE_DEVICE_COPY.notRemoved(result.server));
    };
    return Object.freeze({ ...serverSwitch, forgetServer });
  }, [provider, toast]);
}
