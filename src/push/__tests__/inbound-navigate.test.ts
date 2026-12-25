// A notification's screen past an open sheet route (inbound/navigate.ts): with a ticket or social
// sheet open, the handler's route goes to that sheet's leaving push and the router's push is never
// called (a screen pushed under the sheet's invisible modal takes no touch); with none open, the
// router pushes it as before. A ticket is a sheet itself: with any other one open (the menu, a
// report), the inbox opens in its place. The approval sheet a tap raises waits until no other sheet
// is on screen (an iPhone presents one at a time, and never the second one later), and one already
// up gives way to it. The hook passes router.push through navigateFor, and PushRoot and the inbox
// raise the approval sheet through approvalSheetPort (read from the source).

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createPushApprovals, type PushSheetState } from '../../approvals/push-sheet';
import { OVER_THE_SHEET, testSheetRoute } from '../../cc/__tests__/sheet-router';
import { createOpenSheetStore } from '../../cc/open-sheet';
import { routes } from '../../navigation/routes';
import { SHEET_DURATION_MS } from '../../ui/overlay';
import { createSheetsUp } from '../../ui/sheets-up';
import { DEFAULT_ACTION_ID } from '../config';
import { handleResponse } from '../inbound/handler';
import { approvalSheetPort, navigateFor, otherSheetUp } from '../inbound/navigate';
import { inboxRoute } from '../nav';
import { NOTIFICATION_ID, POST_ID } from './data-fixtures';
import {
  CARD_CHAT_ID,
  QUESTION_FIELDS,
  REVIEW_FIELDS,
  response,
  signed,
  world,
  type WorldOptions,
} from './handler-fixtures';

const TICKET = routes.cc.ticket('8812');
const TAP = response(signed(REVIEW_FIELDS), DEFAULT_ACTION_ID);
/** The push of approval 77. */
const APPROVAL_LINK = { grant_id: '77', link_type: 'approval_grant', link_id: '77' };
const APPROVAL_TAP = response(signed({ ...REVIEW_FIELDS, ...APPROVAL_LINK }), DEFAULT_ACTION_ID);
const POST_LINK = { link_type: 'social_post', link_id: POST_ID };
const POST_TAP = response(signed({ ...REVIEW_FIELDS, ...POST_LINK }), DEFAULT_ACTION_ID);
const QUESTION_TAP = response(signed(QUESTION_FIELDS), DEFAULT_ACTION_ID);
/** Approval 77 was raised by ticket 8812, so that is where it opens. */
const RAISED_BY_A_TICKET: WorldOptions = {
  checks: { grantPlaces: async () => [{ id: 77, details: { board_task_id: 8812 } }] },
};

afterEach(() => {
  vi.useRealTimers();
});

/** A tap handled with the router's push and the sheet routes; what each was asked. */
function routing(up = createSheetsUp(), options: WorldOptions = {}) {
  const pushed: string[] = [];
  const asked: string[] = [];
  const sheets = createOpenSheetStore(up);
  const run = world(options);
  const navigate = navigateFor((route) => void pushed.push(route), sheets);
  const sheetUp = () => otherSheetUp(sheets, up);
  return { up, pushed, asked, sheets, navigate, deps: { ...run.deps, navigate, sheetUp } };
}

describe('navigateFor', () => {
  it('a sheet open: the sheet is asked to leave for the route; the router never pushes', () => {
    const { pushed, asked, sheets, navigate } = routing();
    sheets.attach({ leaveFor: (route) => void asked.push(route) });
    navigate(TICKET);
    expect(asked).toEqual([TICKET]);
    expect(pushed).toEqual([]);
  });

  it('no sheet open, or the sheet gone: the router pushes the route as before', () => {
    const { pushed, sheets, navigate } = routing();
    navigate(TICKET);
    sheets.attach({ leaveFor: () => undefined })();
    navigate(routes.cc.questions);
    expect(pushed).toEqual([TICKET, routes.cc.questions]);
  });
});

describe("handleResponse with the hook's navigate", () => {
  it("a tap while a sheet is open → the sheet's exit gets the ticket; router.push is not called", async () => {
    const { pushed, asked, sheets, deps } = routing();
    sheets.attach({ leaveFor: (route) => void asked.push(route) });
    expect(await handleResponse(TAP, deps)).toEqual({ route: TICKET });
    expect(asked).toEqual([TICKET]);
    expect(pushed).toEqual([]);
  });

  it('a tap with no sheet open → router.push gets the ticket, as before', async () => {
    const { pushed, deps } = routing();
    expect(await handleResponse(TAP, deps)).toEqual({ route: TICKET });
    expect(pushed).toEqual([TICKET]);
  });

  it.each<[string, unknown, WorldOptions]>([
    ['a ticket', TAP, {}],
    ['a post', POST_TAP, {}],
    ["an approval's ticket, its own sheet not offered", APPROVAL_TAP, RAISED_BY_A_TICKET],
  ])(
    'a tap on %s (a sheet itself) while the menu is up → the inbox, its row first',
    async (_name, tapped, options) => {
      const { up, pushed, deps } = routing(createSheetsUp(), options);
      const menuGone = up.up();
      const inbox = inboxRoute(NOTIFICATION_ID);
      expect(await handleResponse(tapped, deps)).toEqual({ route: inbox });
      menuGone();
      expect(pushed).toEqual([inbox]);
    },
  );

  it.each<[string, unknown, string]>([
    ['a question', QUESTION_TAP, routes.cc.questions],
    ['an approval in a chat', APPROVAL_TAP, routes.chat(CARD_CHAT_ID)],
  ])(
    'a tap on %s (no sheet itself) while the menu is up → its own screen, as before',
    async (_name, tapped, screen) => {
      const { up, pushed, deps } = routing();
      up.up();
      expect(await handleResponse(tapped, deps)).toEqual({ route: screen });
      expect(pushed).toEqual([screen]);
    },
  );

  it("a tap while a ticket's sheet is up → that one leaves first, so the ticket opens", async () => {
    const { up, pushed, asked, sheets, deps } = routing();
    sheets.attach({ leaveFor: (route) => void asked.push(route) });
    up.up();
    expect(await handleResponse(TAP, deps)).toEqual({ route: TICKET });
    expect(asked).toEqual([TICKET]);
    expect(pushed).toEqual([]);
  });

  it('through a sheet route: slide, back, then the push, never over the sheet', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { pushed, sheets, deps } = routing();
    const sheet = testSheetRoute();
    sheets.attach({ leaveFor: sheet.push });
    await handleResponse(TAP, deps);
    expect(sheet.calls).toEqual([]);
    vi.advanceTimersByTime(SHEET_DURATION_MS);
    expect(sheet.calls).toEqual(['back', `push ${TICKET}`]);
    expect(sheet.calls.some((call) => call.endsWith(OVER_THE_SHEET))).toBe(false);
    expect(pushed).toEqual([]);
  });
});

describe('approvalSheetPort', () => {
  /** The approval sheets a port raised over what else is on screen, each as its kind and record. */
  function raising(up = createSheetsUp()) {
    const approvals = createPushApprovals();
    const raised: string[] = [];
    let last: PushSheetState = approvals.current();
    approvals.subscribe(() => {
      const { grantId, kind, visible, opening } = approvals.current();
      if (visible && opening !== last.opening) raised.push(`${kind} ${grantId}`);
      last = approvals.current();
    });
    let offered = true;
    const port = approvalSheetPort(() => offered, approvals, up);
    const withdraw = () => {
      offered = false;
    };
    return { up, approvals, raised, port, withdraw };
  }

  it('with no sheet on screen, raises it at once, as what it was asked to', () => {
    const { raised, port } = raising();
    port.open('77');
    port.open('0d9f2c51', 'plan');
    expect(raised).toEqual(['tool 77', 'plan 0d9f2c51']);
  });

  it('with any other sheet on screen (the menu, a report), raises it once that one has gone', () => {
    const { up, approvals, raised, port } = raising();
    const menuGone = up.up();
    port.open('77');
    expect(raised).toEqual([]);
    expect(approvals.current().visible).toBe(false);
    menuGone();
    expect(raised).toEqual(['tool 77']);
  });

  it('of two taps that waited, the newer one is up', () => {
    const { up, approvals, port } = raising();
    const menuGone = up.up();
    port.open('77');
    port.open('78');
    menuGone();
    expect(approvals.current()).toMatchObject({ grantId: '78', visible: true });
  });

  it('takes the approval sheet that is up away before the newer one rises', () => {
    const { up, approvals, raised, port } = raising();
    port.open('77');
    // drawn, the sheet is on screen itself, until its own store lets it go
    const sheetGone = up.up();
    const stop = approvals.subscribe(() => {
      if (approvals.current().grantId === null) sheetGone();
    });
    port.open('78');
    stop();
    expect(raised).toEqual(['tool 77', 'tool 78']);
    expect(approvals.current()).toMatchObject({ grantId: '78', visible: true });
  });

  it('raises the same record again on another tap: a phone can have refused to show the first', () => {
    const { raised, port } = raising();
    port.open('77');
    port.open('77');
    expect(raised).toEqual(['tool 77', 'tool 77']);
  });

  it('raises nothing once it is no longer offered, however long ago the tap was', () => {
    const { up, raised, port, withdraw } = raising();
    const menuGone = up.up();
    port.open('77');
    withdraw();
    expect(port.offered()).toBe(false);
    menuGone();
    expect(raised).toEqual([]);
  });

  it("a tap while a ticket's sheet is open: its approval sheet rises once the ticket's route has gone", async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { up, raised, port: approvals } = raising();
    const { sheets, deps } = routing(up, RAISED_BY_A_TICKET);
    const ticket = testSheetRoute();
    const blurred = sheets.attach({ leaveFor: ticket.push });
    // the approval that ticket raised: the inbox, then its sheet
    await handleResponse(APPROVAL_TAP, { ...deps, approvals });
    vi.advanceTimersByTime(SHEET_DURATION_MS - 1);
    expect(ticket.calls).toEqual([]);
    expect(raised).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(ticket.calls).toEqual(['back', `push ${inboxRoute(NOTIFICATION_ID)}`]);
    expect(raised).toEqual([]);
    blurred();
    expect(raised).toEqual(['tool 77']);
  });
});

describe('the wiring (read from the source)', () => {
  const source = (file: string) => readFileSync(path.resolve(__dirname, file), 'utf8');

  it('the hook hands the handler router.push through navigateFor, never router.push bare', () => {
    const hook = source('../inbound/use-notification-responses.ts');
    expect(hook).toMatch(/navigate: navigateFor\(\(route: string\) => router\.push\(route\)\),/);
    expect(hook).not.toMatch(/navigate: \(route[^)]*\) => router\.push/);
    expect(hook).toMatch(/\bsheetUp: otherSheetUp,/);
  });

  it('PushRoot and the inbox raise the approval sheet through the port, never at once', () => {
    const root = source('../PushRoot.tsx');
    expect(root).toContain('approvalSheetPort(() => gate.current)');
    const inbox = source('../inbox/use-inbox.ts');
    expect(inbox).toContain('approvalSheetPort(() => sheetOffered)');
    for (const file of [root, inbox]) expect(file).not.toMatch(/\bpushApprovals\b/);
  });
});
