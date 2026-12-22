// The store's age signal before a way in (R16): the signed-out group's layout (hosted sign-in) and
// Connect's wrap their screens in it. Welcome's buttons have already read it (use-age.ts
// useAgeBefore), so the wait shows only when a link or the gate opens the screen first.

import type { ReactNode } from 'react';

import { LoadingState, Screen } from '../ui';
import { AgeStop } from './AgeStop';
import { useAgePassed } from './use-age';

function OncePassed({ children }: { readonly children: ReactNode }) {
  if (useAgePassed()) return <>{children}</>;
  return (
    <Screen>
      <LoadingState />
    </Screen>
  );
}

export function AgeStep({ children }: { readonly children: ReactNode }) {
  return (
    <AgeStop>
      <OncePassed>{children}</OncePassed>
    </AgeStop>
  );
}
