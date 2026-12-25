// The approval sheet from push (PRD-268 US-G08, §6.12.5 'the card or the push opens a bottom
// sheet'): a verified tap on an approval's push names its signed grant_id; where the caller offers
// the sheet (discovery lists approval_view, core W3's US-C24, and the role may approve) the tap
// opens the chat its card is in, or the inbox when it has none, and the sheet over it. A ticket is
// drawn as a sheet itself and the phone shows one at a time, so an approval on a ticket opens over
// the inbox. A Mission plan that waits for approval opens the same way, in its plan's sheet.
// Elsewhere, or for a decided approval, a question or an unverified push, a tap opens the record's
// own screen alone. The sheet reads the grant's ApprovalView@1.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { canApprovalView } from '../../api/capabilities';
import { ApiError } from '../../api/errors';
import { fetchApprovalView } from '../../approvals/api';
import { VIEW } from '../../approvals/__tests__/fixtures';
import {
  createPushApprovals,
  nothingToAnswer,
  settledLine,
  viewFailureLine,
} from '../../approvals/push-sheet';
import { APPROVAL_ROUTES } from '../../approvals/routes';
import { APPROVAL_SHEET_COPY } from '../../approvals/strings';
import { CARD_COPY } from '../../chat/strings';
import { jsonReply } from '../../api/__tests__/fake-transport';
import { routes } from '../../navigation/routes';
import { DEFAULT_ACTION_ID } from '../config';
import { handleResponse, type HandlerDeps } from '../inbound/handler';
import { intentFor } from '../inbound/intent';
import type { TapReport } from '../inbound/tap-log';
import type { GrantPlace } from '../inbox/schemas';
import { parsePushData } from '../schemas/payload';
import { inboxRoute } from '../nav';
import { PUSH_LINK_COPY } from '../strings';
import { NOTIFICATION_ID, POST_ID, WS, harness } from './data-fixtures';
import {
  CARD_CHAT_ID,
  NOW_S,
  OTHER_KEY,
  QUESTION_FIELDS,
  REVIEW_FIELDS,
  response,
  signed,
  world,
  type WorldOptions,
} from './handler-fixtures';

const APPROVAL_FIELDS = Object.freeze({
  v: 2,
  type: 'needs_answer',
  workspace_id: WS,
  notification_id: NOTIFICATION_ID,
  grant_id: '77',
  link_type: 'approval_grant',
  link_id: '77',
  iat: NOW_S,
});

const tap = (data: unknown) => response(data, DEFAULT_ACTION_ID);

/**
 * The handler's deps with a sheet port: offered or not, what it was asked to open (and as what),
 * and all the tap put on screen, in order: each route, and each approval sheet.
 */
function withSheet(offered: boolean, base = world()) {
  const opened: string[] = [];
  const kinds: string[] = [];
  const shown: string[] = [];
  const deps: HandlerDeps = {
    ...base.deps,
    navigate: (route) => {
      shown.push(route);
      base.deps.navigate(route);
    },
    approvals: {
      offered: () => offered,
      open: (grantId, kind = 'tool') => {
        shown.push(`${kind} sheet ${grantId}`);
        opened.push(grantId);
        kinds.push(kind);
      },
    },
  };
  return { ...base, deps, opened, kinds, shown };
}

/** A Mission plan's push (mission_plan_ready): its link names the Mission; it carries no grant. */
const MISSION_FIELDS = Object.freeze({
  v: 2,
  type: 'needs_answer',
  workspace_id: WS,
  notification_id: NOTIFICATION_ID,
  link_type: 'mission',
  link_id: POST_ID,
  iat: NOW_S,
});

describe('the push names its approval', () => {
  const intentOf = (fields: Parameters<typeof signed>[0]) =>
    intentFor({
      event: {
        action: DEFAULT_ACTION_ID,
        userText: null,
        shown: { title: null, subtitle: null, body: null, attachments: 0 },
      },
      verified: true,
      payload: parsePushData(signed(fields)),
      currentWorkspaceId: WS,
      role: 'editor',
    });

  it("a tap carries the approval's signed grant_id", () => {
    expect(intentOf(APPROVAL_FIELDS)).toMatchObject({ kind: 'open', grantId: '77' });
  });

  it("carries none for a question's grant, a grant that is not a row id, or none sent", () => {
    expect(intentOf(QUESTION_FIELDS)).toMatchObject({ kind: 'open' });
    expect(intentOf(QUESTION_FIELDS)).not.toHaveProperty('grantId');
    expect(intentOf({ ...APPROVAL_FIELDS, grant_id: '7x' })).not.toHaveProperty('grantId');
    const { grant_id: _decided, ...noGrant } = APPROVAL_FIELDS;
    expect(intentOf(noGrant)).toMatchObject({
      kind: 'open',
      link: { link_type: 'approval_grant' },
    });
    expect(intentOf(noGrant)).not.toHaveProperty('grantId');
  });
});

describe('a verified tap on an approval', () => {
  it('opens the chat its card is in, as before, and the sheet over it where it is offered', async () => {
    const run = withSheet(true);
    const outcome = await handleResponse(tap(signed(APPROVAL_FIELDS)), run.deps);
    expect(outcome).toEqual({ route: routes.chat(CARD_CHAT_ID) });
    expect(run.shown).toEqual([routes.chat(CARD_CHAT_ID), 'tool sheet 77']);
  });

  it('opens exactly what it opened before where the server lists no approval_view', async () => {
    const run = withSheet(false);
    const outcome = await handleResponse(tap(signed(APPROVAL_FIELDS)), run.deps);
    expect(outcome).toEqual({ route: routes.chat(CARD_CHAT_ID) });
    expect(run.opened).toEqual([]);
  });

  it('opens no sheet for an approval already decided: the inbox says so', async () => {
    const run = withSheet(true, world({ checks: { grantPlaces: async () => [] } }));
    const outcome = await handleResponse(tap(signed(APPROVAL_FIELDS)), run.deps);
    expect(outcome?.toast).toBe(PUSH_LINK_COPY.approvalGone);
    expect(run.opened).toEqual([]);
  });

  it('opens no sheet for an unverified push, or a question', async () => {
    const forged = withSheet(true);
    await handleResponse(tap(signed(APPROVAL_FIELDS, OTHER_KEY)), forged.deps);
    expect(forged.opened).toEqual([]);
    const question = withSheet(true);
    await handleResponse(tap(signed(QUESTION_FIELDS)), question.deps);
    expect(question.opened).toEqual([]);
  });

  it('still opens the screen when the sheet cannot be opened', async () => {
    const run = world();
    const deps: HandlerDeps = {
      ...run.deps,
      approvals: {
        offered: () => true,
        open: () => {
          throw new Error('no sheet');
        },
      },
    };
    expect(await handleResponse(tap(signed(APPROVAL_FIELDS)), deps)).toEqual({
      route: routes.chat(CARD_CHAT_ID),
    });
  });
});

/** Where an open grant's card is, as the server lists it: grant 77 with these fields. */
const granted = (place: Omit<GrantPlace, 'id'>): WorldOptions => ({
  checks: { grantPlaces: async () => [{ id: 77, ...place }] },
});

const RAISED_BY_A_TICKET = granted({ details: { board_task_id: 17 } });
const FOR_A_HELD_TICKET = granted({ details: null, subject_type: 'board_task', subject_id: '17' });

describe('a verified tap on an approval on a ticket (a sheet itself)', () => {
  const ON_A_TICKET: [string, WorldOptions][] = [
    ['raised by the ticket (board_task_id)', RAISED_BY_A_TICKET],
    ['for the ticket the board held (its subject)', FOR_A_HELD_TICKET],
  ];

  it.each(ON_A_TICKET)(
    '%s: the inbox, its own row first, with the approval sheet over it',
    async (_name, options) => {
      const run = withSheet(true, world(options));
      const outcome = await handleResponse(tap(signed(APPROVAL_FIELDS)), run.deps);
      expect(outcome).toEqual({ route: inboxRoute(NOTIFICATION_ID) });
      expect(run.shown).toEqual([inboxRoute(NOTIFICATION_ID), 'tool sheet 77']);
    },
  );

  it.each(ON_A_TICKET)(
    '%s, where the sheet is not offered: the ticket, and no approval sheet',
    async (_name, options) => {
      const run = withSheet(false, world(options));
      const outcome = await handleResponse(tap(signed(APPROVAL_FIELDS)), run.deps);
      expect(outcome).toEqual({ route: routes.cc.ticket('17') });
      expect(run.shown).toEqual([routes.cc.ticket('17')]);
    },
  );

  it('a port that cannot say whether the sheet is offered reads as not offered: the ticket', async () => {
    const run = withSheet(true, world(RAISED_BY_A_TICKET));
    const offered = () => {
      throw new Error('no session');
    };
    const approvals = { offered, open: () => void run.shown.push('a sheet') };
    const outcome = await handleResponse(tap(signed(APPROVAL_FIELDS)), { ...run.deps, approvals });
    expect(outcome).toEqual({ route: routes.cc.ticket('17') });
    expect(run.shown).toEqual([routes.cc.ticket('17')]);
  });

  it('the tap diagnostics name the screen it opened: the inbox, or its own', async () => {
    const reasons: unknown[] = [];
    const taps = { record: ({ reason }: TapReport) => void reasons.push(reason) };
    const run = async (offered: boolean, options?: WorldOptions) =>
      handleResponse(tap(signed(APPROVAL_FIELDS)), {
        ...withSheet(offered, world(options)).deps,
        taps,
      });
    await run(true, RAISED_BY_A_TICKET);
    await run(false, RAISED_BY_A_TICKET);
    await run(true);
    expect(reasons).toEqual(['inbox', 'screen', 'screen']);
  });
});

describe('a verified tap on a Mission plan', () => {
  it("opens a Mission plan awaiting approval with no chat in its plan's sheet over the inbox, never Studio", async () => {
    const waiting = async (id: string) => ({ id, state: 'awaiting_approval', config: null });
    const noChat = world({ checks: { missionPlace: waiting } });
    const run = withSheet(true, noChat);
    const outcome = await handleResponse(tap(signed(MISSION_FIELDS)), run.deps);
    expect(outcome).toEqual({ route: inboxRoute(NOTIFICATION_ID) });
    expect(run.opened).toEqual([POST_ID]);
    expect(run.kinds).toEqual(['plan']);
  });

  it("opens a Mission plan awaiting approval in the chat it was launched from, its plan's sheet over it", async () => {
    const run = withSheet(true);
    const outcome = await handleResponse(tap(signed(MISSION_FIELDS)), run.deps);
    expect(outcome).toEqual({ route: routes.chat(CARD_CHAT_ID) });
    expect(run.shown).toEqual([routes.chat(CARD_CHAT_ID), `plan sheet ${POST_ID}`]);
    const off = withSheet(false);
    await handleResponse(tap(signed(MISSION_FIELDS)), off.deps);
    expect(off.shown).toEqual([routes.chat(CARD_CHAT_ID)]);
  });

  it('opens a Mission with a chat that has moved on in that chat, with no sheet to answer', async () => {
    const config = { origin_chat_id: CARD_CHAT_ID };
    for (const state of ['running', 'completed', 'failed', null]) {
      const moved = async (id: string) => ({ id, state, config });
      const run = withSheet(true, world({ checks: { missionPlace: moved } }));
      await handleResponse(tap(signed(MISSION_FIELDS)), run.deps);
      expect(run.shown).toEqual([routes.chat(CARD_CHAT_ID)]);
    }
  });

  it('opens a Mission that has moved on (running, done) on the Board, with no sheet to answer', async () => {
    for (const state of ['running', 'completed', 'failed']) {
      const moved = async (id: string) => ({ id, state, config: null });
      const run = withSheet(true, world({ checks: { missionPlace: moved } }));
      const outcome = await handleResponse(tap(signed(MISSION_FIELDS)), run.deps);
      expect(outcome).toEqual({ route: routes.cc.board });
      expect(run.opened).toEqual([]);
    }
  });

  it('opens no plan sheet for a Mission that is gone, one whose state is unknown, or where the sheet is not offered', async () => {
    const missing = () => Promise.reject(new ApiError('not_found', { status: 404 }));
    const gone = withSheet(true, world({ checks: { missionPlace: missing } }));
    await handleResponse(tap(signed(MISSION_FIELDS)), gone.deps);
    expect(gone.opened).toEqual([]);
    const unknown = world({ checks: { missionPlace: async (id) => ({ id, config: null }) } });
    const noState = withSheet(true, unknown);
    expect(await handleResponse(tap(signed(MISSION_FIELDS)), noState.deps)).toEqual({
      route: inboxRoute(NOTIFICATION_ID),
    });
    expect(noState.opened).toEqual([]);
    const waiting = async (id: string) => ({ id, state: 'awaiting_approval', config: null });
    const off = withSheet(false, world({ checks: { missionPlace: waiting } }));
    await handleResponse(tap(signed(MISSION_FIELDS)), off.deps);
    expect(off.opened).toEqual([]);
  });
});

describe('one tap raises one sheet: the phone shows one at a time', () => {
  /** The sheets on screen: an approval's, and a ticket's or a post's own route. */
  const sheetsIn = (shown: readonly string[]) =>
    shown.filter((what) => / sheet |^\/cc\/(?:ticket|social)\//.test(what));
  const POST_FIELDS = { ...REVIEW_FIELDS, link_type: 'social_post', link_id: POST_ID };
  const noChat = async (id: string) => ({ id, state: 'awaiting_approval', config: null });

  it.each<[string, Parameters<typeof signed>[0], WorldOptions]>([
    ['an approval in a chat', APPROVAL_FIELDS, {}],
    ['an approval raised by a ticket', APPROVAL_FIELDS, RAISED_BY_A_TICKET],
    ['an approval for a held ticket', APPROVAL_FIELDS, FOR_A_HELD_TICKET],
    ['an approval with no card on the phone', APPROVAL_FIELDS, granted({ details: null })],
    ['a Mission plan with a chat', MISSION_FIELDS, {}],
    ['a Mission plan with no chat', MISSION_FIELDS, { checks: { missionPlace: noChat } }],
    ['a ticket to review', REVIEW_FIELDS, {}],
    ['a post to approve', POST_FIELDS, {}],
  ])('%s', async (_name, fields, options) => {
    const run = withSheet(true, world(options));
    await handleResponse(tap(signed(fields)), run.deps);
    expect(run.seen.routes).toHaveLength(1);
    expect(sheetsIn(run.shown)).toHaveLength(1);
  });
});

describe('the sheet', () => {
  it("reads the grant's ApprovalView@1 from core's view route, in the pinned manifest", async () => {
    const api = harness(() => jsonReply(200, { ...VIEW, grant_id: 77 }));
    const view = await fetchApprovalView(api.client, '77');
    expect(view.rule.sentence).toBe(VIEW.rule.sentence);
    expect(new URL(api.calls[0]?.url ?? '').pathname).toBe('/api/v1/approval-grants/77/view');
    expect(APPROVAL_ROUTES.view).toEqual({
      method: 'GET',
      path: '/api/v1/approval-grants/{grant_id}/view',
    });
    const manifest = readFileSync(
      path.resolve(__dirname, '../../core/route-manifest.json'),
      'utf8',
    );
    expect(manifest).toContain('"/api/v1/approval-grants/{grant_id}/view"');
  });

  it('refuses a view that names another grant', async () => {
    const api = harness(() => jsonReply(200, VIEW));
    await expect(fetchApprovalView(api.client, '77')).rejects.toBeInstanceOf(ApiError);
  });

  it('says one line when the view cannot be read: decided or lapsed, or anything else', () => {
    const gone = new ApiError('not_found', { status: 404 });
    const unread = new ApiError('network');
    expect(viewFailureLine('tool', gone)).toBe(APPROVAL_SHEET_COPY.pushGone);
    expect(viewFailureLine('plan', gone)).toBe(APPROVAL_SHEET_COPY.pushGone);
    expect(viewFailureLine('tool', unread)).toBe(APPROVAL_SHEET_COPY.pushUnreadable);
    expect(viewFailureLine('plan', unread)).toBe(APPROVAL_SHEET_COPY.pushPlanUnreadable);
  });

  it('one sheet at a time: a newer tap replaces it; closing keeps it while it slides away', () => {
    const sheets = createPushApprovals();
    const told = vi.fn();
    sheets.subscribe(told);
    expect(sheets.current()).toEqual({ grantId: null, kind: 'tool', visible: false, opening: 0 });
    sheets.open('77');
    sheets.open('78');
    expect(sheets.current()).toEqual({ grantId: '78', kind: 'tool', visible: true, opening: 2 });
    sheets.close();
    expect(sheets.current()).toEqual({ grantId: '78', kind: 'tool', visible: false, opening: 2 });
    sheets.close();
    expect(told).toHaveBeenCalledTimes(3);
  });

  it("opens a Mission plan's sheet as a plan, and says the plan card's words once answered", () => {
    const sheets = createPushApprovals();
    sheets.open('77');
    sheets.open(POST_ID, 'plan');
    expect(sheets.current()).toEqual({ grantId: POST_ID, kind: 'plan', visible: true, opening: 2 });
    expect(settledLine('plan', { state: 'approved' })).toBe(CARD_COPY.approved);
    expect(settledLine('plan', { state: 'rejected' })).toBe(CARD_COPY.rejected);
    expect(settledLine('tool', { state: 'denied' })).not.toBe(CARD_COPY.rejected);
  });

  it('has nothing to answer once the view offers no answers: the record stopped waiting', () => {
    expect(nothingToAnswer({ answers: [] })).toBe(true);
    expect(nothingToAnswer({ answers: ['allow_once', 'refuse'] })).toBe(false);
    // one that can only be refused here still waits for that
    expect(nothingToAnswer({ answers: ['refuse'] })).toBe(false);
    expect(nothingToAnswer(undefined)).toBe(false);
  });

  it('is offered by PushRoot only with approval_view and a role that may approve', () => {
    expect(canApprovalView({ capabilities: ['approval_view'], push: { expo: true } })).toBe(true);
    expect(canApprovalView({ capabilities: [], push: { expo: true } })).toBe(false);
    const root = readFileSync(path.resolve(__dirname, '../PushRoot.tsx'), 'utf8');
    expect(root).toMatch(/canApprovalView\(discovery\) && roleCan\(workspace\.role, 'approve'\)/);
    expect(root).toMatch(/<PushApprovalSheet \/>/);
    expect(root).toMatch(/approvals,\n/);
  });
});
