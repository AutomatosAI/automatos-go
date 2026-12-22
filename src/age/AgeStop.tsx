// While the store's answer stops the app (R16), "Automatos Go is for 18 and over" stands in place of
// what this wraps: Welcome, and, through AgeStep, hosted sign-in and Connect. In place, not another
// route, so there is nothing to go back to and a link into the app meets it too.

import type { ReactNode } from 'react';

import { AdultsOnlyScreen } from './AdultsOnlyScreen';
import { useUnder18 } from './use-age';

export function AgeStop({ children }: { readonly children: ReactNode }) {
  return useUnder18() ? <AdultsOnlyScreen /> : <>{children}</>;
}
