// The approval sheet a notification opens (push-sheet.ts), in node: the store (each opening a new
// one that closes itself only, the record kept while its sheet slides away, nothing left after a
// reset), then the sheet's one read and the lines it closes with, on the app's own QueryClient
// while the phone goes away and comes back. mountSheet holds the sheet as PushApprovalSheet.tsx
// does: an observer per opening, given the component's own options on every change, and the closing
// line said when it changes. The component's wiring of the same functions is read from its source.

import {
  focusManager,
  notifyManager,
  onlineManager,
  QueryObserver,
  type QueryClient,
} from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { followAppFocus } from '../../api/app-focus';
import type { ApiClient } from '../../api/client';
import { ApiError } from '../../api/errors';
import { createQueryClient } from '../../api/query-client';
import { queryKeys } from '../../api/query-keys';
import type { StreamingResponse } from '../../api/transport-types';
import { fakeAppState } from '../../api/__tests__/fake-app-state';
import { flush, jsonReply } from '../../api/__tests__/fake-transport';
import { CARD_COPY } from '../../chat/strings';
import { harness } from '../../push/__tests__/data-fixtures';
import { readRepoFile } from '../../release/__tests__/support/tree';
import {
  approvalViewKey,
  changedByAnswer,
  closingLine,
  createPushApprovals,
  sheetViewQuery,
} from '../push-sheet';
import type { SheetKind } from '../sheet-view';
import { APPROVAL_SHEET_COPY } from '../strings';
import { VIEW } from './fixtures';

const TOOL = VIEW.grant_id;
/** A Mission plan's view carries the Mission's id. */
const PLAN = '0d9f2c51-7a43-4b8e-9c61-2e5f7a1b3c4d';

type Answer = () => StreamingResponse | Promise<StreamingResponse>;

const toolWaits: Answer = () => jsonReply(200, VIEW);
const planWaits: Answer = () => jsonReply(200, { ...VIEW, grant_id: PLAN });
/** What core answers for a record that stopped waiting: its view, with no answers. */
const planDecided: Answer = () => jsonReply(200, { ...VIEW, grant_id: PLAN, answers: [] });
const toolDecided: Answer = () => jsonReply(200, { ...VIEW, answers: [] });
const noConnection: Answer = () => Promise.reject(new Error('no connection'));

let mounted: QueryClient | null = null;

afterEach(() => {
  mounted?.unmount();
  mounted?.clear();
  mounted = null;
  focusManager.setEventListener(() => undefined);
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
});

/** Turns enough for a read that is answered at once to be sent, parsed and drawn. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 10; turn += 1) await flush();
}

const observe = (queryClient: QueryClient, options: ReturnType<typeof sheetViewQuery>) =>
  new QueryObserver(queryClient, options);

type Held = {
  readonly opening: number;
  readonly observer: ReturnType<typeof observe>;
  readonly leave: () => void;
  /** The closing line as it was last drawn. */
  readonly line: string | null;
};

/** The mounted sheet, over a store of its own; `said` is each line it closed with, in order. */
function mountSheet(queryClient: QueryClient, api: Pick<ApiClient, 'request'>) {
  const sheets = createPushApprovals();
  const said: string[] = [];
  let held: Held | null = null;
  let busy = false;
  const draw = () => {
    const { grantId, kind, opening, visible } = sheets.current();
    if (grantId === null) return;
    const options = sheetViewQuery(api, { grantId, opening, visible });
    if (held?.opening !== opening) {
      held?.leave();
      const observer = observe(queryClient, options);
      const leave = observer.subscribe(notifyManager.batchCalls(draw));
      held = { opening, observer, leave, line: null };
    }
    held.observer.setOptions(options);
    const before = held.line;
    const line = closingLine({ kind, visible, busy, ...held.observer.getCurrentResult() });
    held = { ...held, line };
    if (line === null || line === before) return;
    said.push(line);
    sheets.close(opening);
  };
  sheets.subscribe(draw);
  /** An answer pressed on it goes out, or is back. */
  const answering = (out: boolean) => {
    busy = out;
    draw();
  };
  return { sheets, said, answering, view: () => held?.observer.getCurrentResult().data };
}

/** The app's QueryClient, mounted as its provider mounts it, on a phone that leaves and returns. */
function startPhone(first: Answer) {
  let answer = first;
  const app = fakeAppState('active');
  followAppFocus(app.source);
  const queryClient = createQueryClient();
  queryClient.mount();
  mounted = queryClient;
  // no answer comes in the turn it was asked in, so a read that is out is drawn as one
  const { client, calls } = harness(() => flush().then(() => answer()));
  const { sheets, said, answering, view } = mountSheet(queryClient, client);
  const serve = (next: Answer) => {
    answer = next;
  };
  const comeBack = async () => {
    app.go('inactive', 'background', 'active');
    await settle();
  };
  /** Every read sent and every line said so far. */
  const seen = () => ({ reads: calls.length, said: [...said] });
  return { sheets, view, serve, comeBack, answering, seen };
}

/** That phone once a sheet was opened on it and its read answered. */
async function opened(first: Answer, grantId: string, kind?: SheetKind) {
  const phone = startPhone(first);
  phone.sheets.open(grantId, kind);
  await settle();
  return phone;
}

describe('the store: one sheet at a time, each opening a new one', () => {
  it('counts an opening for another record, and for the same one once its sheet closed', () => {
    const sheets = createPushApprovals();
    expect(sheets.current()).toEqual({ grantId: null, kind: 'tool', visible: false, opening: 0 });
    sheets.open(TOOL);
    expect(sheets.current()).toEqual({ grantId: TOOL, kind: 'tool', visible: true, opening: 1 });
    sheets.open(PLAN, 'plan');
    expect(sheets.current()).toEqual({ grantId: PLAN, kind: 'plan', visible: true, opening: 2 });
    sheets.close();
    expect(sheets.current()).toEqual({ grantId: PLAN, kind: 'plan', visible: false, opening: 2 });
    sheets.open(PLAN, 'plan');
    expect(sheets.current()).toEqual({ grantId: PLAN, kind: 'plan', visible: true, opening: 3 });
  });

  it('changes nothing when the record that is up is opened again', () => {
    const sheets = createPushApprovals();
    sheets.open(PLAN, 'plan');
    const up = sheets.current();
    const told = vi.fn();
    sheets.subscribe(told);
    sheets.open(PLAN, 'plan');
    expect(sheets.current()).toBe(up);
    expect(told).not.toHaveBeenCalled();
  });

  it('closes the opening it is asked to: one that gave way to a newer closes nothing', () => {
    const sheets = createPushApprovals();
    sheets.open(TOOL);
    const first = sheets.current().opening;
    sheets.open(PLAN, 'plan');
    const up = sheets.current();
    sheets.close(first);
    expect(sheets.current()).toBe(up);
    sheets.close(up.opening);
    expect(sheets.current()).toEqual({ ...up, visible: false });
  });

  it('keeps no record after a reset, and the next opening is still a new one', () => {
    const sheets = createPushApprovals();
    sheets.open(TOOL);
    const told = vi.fn();
    sheets.subscribe(told);
    sheets.reset();
    expect(sheets.current()).toEqual({ grantId: null, kind: 'tool', visible: false, opening: 1 });
    sheets.reset();
    expect(told).toHaveBeenCalledTimes(1);
    sheets.open(TOOL);
    expect(sheets.current()).toEqual({ grantId: TOOL, kind: 'tool', visible: true, opening: 2 });
  });
});

describe('a closed sheet reads nothing and says nothing', () => {
  it('after its plan was answered, on two returns to the front', async () => {
    const phone = await opened(planWaits, PLAN, 'plan');
    phone.serve(planDecided);
    phone.sheets.close();
    await phone.comeBack();
    await phone.comeBack();
    expect(phone.seen()).toEqual({ reads: 1, said: [] });
    // what it read stays with it, to slide away with
    expect(phone.view()?.answers).toEqual(VIEW.answers);
  });

  it('after it said its plan was already decided, on two returns to the front', async () => {
    const phone = await opened(planDecided, PLAN, 'plan');
    expect(phone.seen()).toEqual({ reads: 1, said: [CARD_COPY.alreadyDecided] });
    expect(phone.sheets.current().visible).toBe(false);
    await phone.comeBack();
    await phone.comeBack();
    expect(phone.seen()).toEqual({ reads: 1, said: [CARD_COPY.alreadyDecided] });
  });

  it('after a tool approval was closed, on a return with no connection', async () => {
    const phone = await opened(toolWaits, TOOL);
    phone.serve(noConnection);
    phone.sheets.close();
    await phone.comeBack();
    expect(phone.seen()).toEqual({ reads: 1, said: [] });
  });

  it('when the connection comes back', async () => {
    const phone = await opened(planWaits, PLAN, 'plan');
    phone.serve(planDecided);
    phone.sheets.close();
    onlineManager.setOnline(false);
    onlineManager.setOnline(true);
    await settle();
    expect(phone.seen()).toEqual({ reads: 1, said: [] });
  });

  it.each([
    ['finds the plan decided', planDecided],
    ['fails', noConnection],
  ])('when a read it still had out %s', async (_outcome, outcome) => {
    let arrive: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      arrive = resolve;
    });
    const phone = await opened(() => gate.then(outcome), PLAN, 'plan');
    phone.sheets.close();
    arrive();
    await settle();
    expect(phone.seen()).toEqual({ reads: 1, said: [] });
  });
});

describe('a sheet that is up', () => {
  it('opened again after a read that failed, reads afresh and stays up', async () => {
    const failed = { reads: 1, said: [APPROVAL_SHEET_COPY.pushPlanUnreadable] };
    const phone = await opened(noConnection, PLAN, 'plan');
    expect(phone.seen()).toEqual(failed);
    expect(phone.sheets.current().visible).toBe(false);
    phone.serve(planWaits);
    phone.sheets.open(PLAN, 'plan');
    await settle();
    expect(phone.seen()).toEqual({ ...failed, reads: 2 });
    expect(phone.sheets.current().visible).toBe(true);
    expect(phone.view()?.grant_id).toBe(PLAN);
  });

  it.each<[string, Answer, Answer, string, SheetKind, string]>([
    ['plan', planWaits, planDecided, PLAN, 'plan', CARD_COPY.alreadyDecided],
    ['tool approval', toolWaits, toolDecided, TOOL, 'tool', APPROVAL_SHEET_COPY.pushGone],
  ])(
    'reads again on a return: a %s decided elsewhere meanwhile says so and closes',
    async (_name, waits, decided, id, kind, line) => {
      const phone = await opened(waits, id, kind);
      phone.serve(decided);
      await phone.comeBack();
      expect(phone.seen()).toEqual({ reads: 2, said: [line] });
      expect(phone.sheets.current().visible).toBe(false);
    },
  );

  it('offers nothing on a tool approval decided before its first read', async () => {
    const phone = await opened(toolDecided, TOOL);
    expect(phone.seen()).toEqual({ reads: 1, said: [APPROVAL_SHEET_COPY.pushGone] });
    expect(phone.sheets.current().visible).toBe(false);
  });

  it('says nothing of its own answer read back while that answer is out: the answer says it', async () => {
    const phone = await opened(toolWaits, TOOL);
    phone.answering(true);
    phone.serve(toolDecided);
    await phone.comeBack();
    expect(phone.seen()).toEqual({ reads: 2, said: [] });
    expect(phone.sheets.current().visible).toBe(true);
    phone.sheets.close();
    phone.answering(false);
    expect(phone.seen()).toEqual({ reads: 2, said: [] });
  });

  it('says so once an answer was refused because the record had been decided', async () => {
    const phone = await opened(toolWaits, TOOL);
    phone.answering(true);
    phone.serve(toolDecided);
    await phone.comeBack();
    phone.answering(false);
    expect(phone.seen()).toEqual({ reads: 2, said: [APPROVAL_SHEET_COPY.pushGone] });
    expect(phone.sheets.current().visible).toBe(false);
  });
});

describe('the line a sheet closes with', () => {
  const up = { kind: 'plan', visible: true, busy: false, isFetching: false } as const;
  const failed = { ...up, isError: true, error: new ApiError('network'), data: undefined };
  const decided = { ...up, isError: false, error: null, data: { answers: [] } };

  it('waits for a read that is out, whatever the one before it found', () => {
    expect(closingLine(failed)).toBe(APPROVAL_SHEET_COPY.pushPlanUnreadable);
    expect(closingLine(decided)).toBe(CARD_COPY.alreadyDecided);
    expect(closingLine({ ...failed, isFetching: true })).toBeNull();
    expect(closingLine({ ...decided, isFetching: true })).toBeNull();
  });

  it('waits for an answer that is out, and is never said by a closed sheet', () => {
    for (const read of [failed, decided]) {
      expect(closingLine({ ...read, busy: true })).toBeNull();
      expect(closingLine({ ...read, visible: false })).toBeNull();
    }
  });
});

describe('what an answer reads again', () => {
  it('needs-you, the questions, the chats, the Board and an open ticket, and nothing else', async () => {
    const changed = [
      queryKeys.needsYou(),
      queryKeys.questions('pending'),
      queryKeys.chat.messages('c-1'),
      queryKeys.board(),
      queryKeys.ticket('17'),
    ];
    const kept = [queryKeys.workspace(), queryKeys.schedule('7d'), approvalViewKey(PLAN, 1)];
    const client = createQueryClient();
    client.mount();
    mounted = client;
    [...changed, ...kept].forEach((key) => client.setQueryData(key, {}));
    await client.invalidateQueries({ predicate: (query) => changedByAnswer(query.queryKey) });
    const stale = [...changed, ...kept].filter((key) => client.getQueryState(key)?.isInvalidated);
    expect(stale).toEqual(changed);
  });
});

describe('PushApprovalSheet, read from its source', () => {
  const source = readRepoFile('src/approvals/PushApprovalSheet.tsx');

  it('hands useQuery these options and says this line, with a new sheet for each opening', () => {
    expect(source).toContain('useQuery(sheetViewQuery(client, { grantId, opening, visible }))');
    expect(source).toContain(
      'closingLine({ kind, visible, busy, isFetching, isError, error, data })',
    );
    expect(source).toContain('key={sheet.opening}');
    expect(source).toContain('changedByAnswer(query.queryKey)');
  });

  it('is drawn once it was read and no other sheet is up: one can open while it is read', () => {
    expect(source).toContain('const room = useRoomForSheet(view !== undefined);');
    expect(source).toContain('if (!view || !room) return null;');
  });

  it('closes its own opening and no other: an answer can come back once a newer one is up', () => {
    expect(source.match(/pushApprovals\.close\(opening\)/g)).toHaveLength(3);
    expect(source).not.toMatch(/pushApprovals\.close\(\)/);
  });

  it('leaves nothing for the next session: the store emptied, an earlier opening never drawn', () => {
    expect(source).toContain('useEffect(() => () => pushApprovals.reset(), [])');
    expect(source).toContain('useState(() => pushApprovals.current().opening)');
    expect(source).toMatch(/if \(sheet\.grantId === null \|\| sheet\.opening <= earlier \|\| /);
  });
});
