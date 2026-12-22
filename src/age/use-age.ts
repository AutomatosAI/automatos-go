// The store's age signal wired to the app (R16): one AgeCheck over the platform's reader (native.ts)
// and the encrypted store (src/storage/mmkv.ts), its answer as React state. check.ts holds the
// rules; this file only wires. The gate reads the same answer (src/app-state/AppGate.tsx).

import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { appStorage } from '../storage/mmkv';
import { createAgeCheck } from './check';
import { readAgeSignal } from './native';
import { mayCarryOn } from './signal';

const appAgeCheck = createAgeCheck({ read: readAgeSignal, storage: appStorage });

let listeners: readonly (() => void)[] = [];

function subscribe(listener: () => void): () => void {
  listeners = [...listeners, listener];
  return () => {
    listeners = listeners.filter((listed) => listed !== listener);
  };
}

/** The one read of this launch, then every screen that shows its answer. */
async function decide(): Promise<boolean> {
  const decision = await appAgeCheck.decide();
  for (const listener of listeners) listener();
  return mayCarryOn(decision);
}

/** True while the store's answer stops the app: every way in, and the gate, give way. */
export function useUnder18(): boolean {
  return useSyncExternalStore(subscribe, appAgeCheck.stopped);
}

/** True once this launch's answer lets the person carry on; reads it when nothing has yet. */
export function useAgePassed(): boolean {
  const passed = useSyncExternalStore(subscribe, appAgeCheck.passed);
  useEffect(() => {
    if (!passed) void decide();
  }, [passed]);
  return passed;
}

/**
 * Welcome's two buttons: the read first, then the way on, unless the answer stops the app. A tap
 * counts only while Welcome is on top: a link opened during the read is where the person now is.
 */
export function useAgeBefore(): {
  readonly checking: boolean;
  readonly go: (goOn: () => void) => void;
} {
  const [checking, setChecking] = useState(false);
  const onTop = useRef(false);
  useFocusEffect(
    useCallback(() => {
      onTop.current = true;
      return () => {
        onTop.current = false;
      };
    }, []),
  );
  const go = useCallback((goOn: () => void) => {
    setChecking(true);
    void decide().then((mayGoOn) => {
      setChecking(false);
      if (mayGoOn && onTop.current) goOn();
    });
  }, []);
  return { checking, go };
}

/** "Automatos Go is for 18 and over", opened on a phone that held the mark: one read this launch. */
export function useReadAgainAtOpen(): void {
  useEffect(() => {
    void decide();
  }, []);
}
