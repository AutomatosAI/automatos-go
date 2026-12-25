// How a notification's screen opens, and the approval sheet over it (handler.ts's navigate, sheetUp
// and approvals). With a Command Centre sheet route open (a ticket, a social post), a screen pushed
// at once would sit under the route's invisible full-screen modal (src/cc/use-sheet-route.ts), so
// the route is handed to the open sheet (src/cc/open-sheet.ts), which slides away, leaves its route
// and only then pushes it; with none open, the push is the router's. Any other sheet (the menu, a
// report) cannot be left that way, and an iPhone shows one at a time (src/ui/sheets-up.ts). So a
// ticket or a post, a sheet itself, does not open over one (otherSheetUp), and the approval sheet
// waits until none is on screen: the person finds it once they close what is in the way. Pure:
// use-notification-responses.ts passes router.push, PushRoot and the inbox whether the approval
// sheet is offered.

import { pushApprovals, type PushApprovals } from '../../approvals/push-sheet';
import { openSheets, type OpenSheetStore } from '../../cc/open-sheet';
import { sheetsUp, type SheetsUp } from '../../ui/sheets-up';
import type { PushApprovalSheet } from './handler';

/** Opens a route past an open sheet route: through its leaving push, else with push. */
export function navigateFor(
  push: (route: string) => void,
  sheets: Pick<OpenSheetStore, 'current'> = openSheets,
): (route: string) => void {
  return (route: string) => {
    const sheet = sheets.current();
    if (sheet) sheet.leaveFor(route);
    else push(route);
  };
}

/** Whether a sheet is on screen that a route would open over: an open sheet route is left first. */
export function otherSheetUp(
  routesOpen: Pick<OpenSheetStore, 'current'> = openSheets,
  sheets: Pick<SheetsUp, 'any'> = sheetsUp,
): boolean {
  return routesOpen.current() === null && sheets.any();
}

/**
 * The approval sheet as a tap raises it. One already up goes first, the same record's too: what the
 * phone refused to show can be asked for again. `offered` is asked again as the sheet rises, which
 * can be long after the tap.
 */
export function approvalSheetPort(
  offered: () => boolean,
  approvals: Pick<PushApprovals, 'open' | 'reset'> = pushApprovals,
  sheets: Pick<SheetsUp, 'whenNone'> = sheetsUp,
): PushApprovalSheet {
  return Object.freeze({
    offered,
    open: (grantId, kind) => {
      approvals.reset();
      sheets.whenNone(() => {
        if (offered()) approvals.open(grantId, kind);
      });
    },
  });
}
