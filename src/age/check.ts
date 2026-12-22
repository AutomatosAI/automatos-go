// When the store's age signal is read, and what follows (R16). Pure over its ports: the platform's
// reader (native.ts) and the encrypted store. Read at most once a launch: on the way to sign-in or
// Connect, or, on a phone that already holds the mark, as the app opens. Two screens that ask at
// once share the one read, so the person never sees Apple's sheet twice. Under 18 keeps the phone's
// mark (mark.ts) and the app goes no further; at the next open a phone with the mark reads again,
// and only a clear 18 or over takes the mark away. Never throws.

import type { KeyValueStorage } from '../storage/encrypted-storage';
import { keepUnder18, readUnder18 } from './mark';
import { decideWithMark, mayCarryOn, type AgeDecision, type AgeReading } from './signal';

export type AgeCheckDeps = {
  readonly read: () => Promise<AgeReading>;
  readonly storage: () => KeyValueStorage;
};

export type AgeCheck = {
  /** The decision, read at most once a launch; a later call answers the first one's. */
  readonly decide: () => Promise<AgeDecision>;
  /** This launch has an answer that lets the person carry on (no answer is one). */
  readonly passed: () => boolean;
  /** The app stops here: this launch's answer was under 18, or the phone holds the mark. */
  readonly stopped: () => boolean;
};

async function readSafely(read: AgeCheckDeps['read']): Promise<AgeReading> {
  try {
    return await read();
  } catch {
    // a reader that throws despite its contract is a failure, and a failure is no answer
    return { kind: 'failed' };
  }
}

/** Reads, decides and keeps the mark, or takes it away at a clear 18 or over. */
async function decideAndKeep(deps: AgeCheckDeps): Promise<AgeDecision> {
  const reading = await readSafely(deps.read);
  const decision = decideWithMark(reading, readUnder18(deps.storage()));
  keepUnder18(deps.storage(), decision === 'under-18');
  return decision;
}

export function createAgeCheck(deps: AgeCheckDeps): AgeCheck {
  let decided: AgeDecision | null = null;
  let running: Promise<AgeDecision> | null = null;
  return Object.freeze({
    decide: () => {
      running ??= decideAndKeep(deps).then((decision) => {
        decided = decision;
        return decision;
      });
      return running;
    },
    passed: () => decided !== null && mayCarryOn(decided),
    // this launch's answer first: a store that refused the mark still stops the person here
    stopped: () => (decided === null ? readUnder18(deps.storage()) : !mayCarryOn(decided)),
  });
}
