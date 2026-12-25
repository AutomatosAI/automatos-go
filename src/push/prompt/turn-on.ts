// What 'Turn on' in the ask does (KP11): the system's question, from the person's tap, then the
// registration. The sheet waits for the person's answer only: the registration goes on behind it,
// because on a bad network it can take PUSH_TOKEN_TIMEOUT_MS and more. A no to the system's
// question counts as a decline, like 'Not now' (docs/app-standard.md rule 7.3): Android lets an app
// ask again after the first no, and the ask must not come straight back. A question the system
// could not show (null) was answered by nobody, and counts as nothing. PushRoot binds both. Pure:
// no React.

import type { Registrar } from '../registration/registrar';
import type { PermissionState } from '../registration/state';

const FORCED = Object.freeze({ force: true });

/** Resolves on the person's answer; the registration it starts, whatever the answer, goes on. */
export async function askThenRegister(
  ask: () => Promise<PermissionState | null>,
  registrar: Pick<Registrar, 'run'>,
): Promise<void> {
  await ask();
  void registrar.run(FORCED); // never rejects (registrar.ts)
}

/** The same ask, with `refused` called once each time the person's answer is not a yes. */
export function countingRefusals(
  ask: () => Promise<PermissionState | null>,
  refused: () => void,
): () => Promise<PermissionState | null> {
  return async () => {
    const answer = await ask();
    if (answer !== null && answer !== 'granted') refused();
    return answer;
  };
}
