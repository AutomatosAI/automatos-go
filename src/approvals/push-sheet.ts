// The approval sheet a push opens (PRD-268 §6.11.4, §6.12.5 'the card or the push opens a bottom
// sheet', US-G08), pure: which grant's sheet is up, its one read, and what it says. The push
// handler opens it for a verified tap on an approval's push whose grant still waits
// (src/push/inbound/handler.ts, only where discovery lists approval_view); PushApprovalSheet.tsx
// draws it over whatever screen the tap opened, in every layout (HUD's too, which draws no thread
// cards). Its id is a tool approval's grant, or a Mission plan's id (`kind` 'plan': core's view
// reads either, approval_views.py view_of), so a Mission plan's push or inbox row opens its plan
// here rather than Studio's page. One at a time: a newer tap replaces it. Each opening is a new
// sheet with a read of its own, so none sees an earlier one's answer or error, and it closes only
// itself. Closing keeps the grant while the sheet slides away, and a closed sheet reads nothing and
// says nothing; when the signed-in session goes, so does the grant (reset). A sheet that is up with
// nothing to answer says one line and closes (closingLine): its view could not be read, or its
// record stopped waiting. Memory only.

import { queryOptions, type QueryKey } from '@tanstack/react-query';

import type { ApiClient } from '../api/client';
import { isApiError } from '../api/errors';
import { matchesFamily, type KeyFamilyName } from '../api/query-keys';
import type { ApprovalView } from '../core/approval-view';
import { toolLine } from '../chat/cards/grants';
import type { CardOutcome } from '../chat/cards/model';
import { CARD_COPY } from '../chat/strings';
import { fetchApprovalView } from './api';
import type { SheetKind } from './sheet-view';
import { APPROVAL_SHEET_COPY } from './strings';

export type PushSheetState = {
  /** The grant (or Mission plan) whose sheet is up or sliding away; null before any tap. */
  readonly grantId: string | null;
  /** A tool approval's answers, or a Mission plan's. */
  readonly kind: SheetKind;
  readonly visible: boolean;
  /** Goes up each time a sheet opens, and never back: it names this opening's sheet and read. */
  readonly opening: number;
};

export type PushApprovals = {
  /** `kind` defaults to a tool approval's sheet. What is up already stays as it is. */
  readonly open: (grantId: string, kind?: SheetKind) => void;
  /** The sheet that is up; given an opening, only that one: a newer one in its place stays. */
  readonly close: (opening?: number) => void;
  /** Closed, with no grant: the signed-in session it was opened in has gone. */
  readonly reset: () => void;
  readonly current: () => PushSheetState;
  readonly subscribe: (listener: () => void) => () => void;
};

const CLOSED: PushSheetState = Object.freeze({
  grantId: null,
  kind: 'tool',
  visible: false,
  opening: 0,
});

export function createPushApprovals(): PushApprovals {
  let state: PushSheetState = CLOSED;
  let listeners: ReadonlySet<() => void> = new Set();
  const set = (next: PushSheetState) => {
    // the record that is up, opened again, is no change: it keeps its opening
    const same =
      next.grantId === state.grantId && next.kind === state.kind && next.visible === state.visible;
    if (same) return;
    state = Object.freeze(next);
    listeners.forEach((listener) => listener());
  };
  return Object.freeze({
    open: (grantId: string, kind: SheetKind = 'tool') =>
      set({ grantId, kind, visible: true, opening: state.opening + 1 }),
    close: (opening: number = state.opening) => {
      if (opening === state.opening) set({ ...state, visible: false });
    },
    reset: () => set({ ...CLOSED, opening: state.opening }),
    current: () => state,
    subscribe: (listener: () => void) => {
      listeners = new Set([...listeners, listener]);
      return () => {
        listeners = new Set([...listeners].filter((each) => each !== listener));
      };
    },
  });
}

/** The app's one: the push handler opens it, PushApprovalSheet draws it. */
export const pushApprovals: PushApprovals = createPushApprovals();

/**
 * The view's query key, one for each opening. No family in src/api/query-keys.ts claims it, so it
 * is memory only and no other screen's invalidation refetches it under the open sheet.
 */
export function approvalViewKey(grantId: string, opening: number) {
  return ['approval-view', grantId, opening] as const;
}

/**
 * An opening's one read, on only while its sheet is up: a return to the front or a reconnect then
 * reads it again, and once the sheet closes nothing does. What it read stays for the slide away.
 */
export function sheetViewQuery(
  client: Pick<ApiClient, 'request'>,
  sheet: Pick<PushSheetState, 'opening' | 'visible'> & { readonly grantId: string },
) {
  const { grantId, opening, visible } = sheet;
  return queryOptions({
    queryKey: approvalViewKey(grantId, opening),
    queryFn: ({ signal }) => fetchApprovalView(client, grantId, signal),
    enabled: visible,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
}

/**
 * The line a push's sheet says when its view cannot be read; never the server's words. The record's
 * row in Notifications opens it again.
 */
export function viewFailureLine(kind: SheetKind, error: unknown): string {
  if (isApiError(error) && error.kind === 'not_found') return APPROVAL_SHEET_COPY.pushGone;
  return kind === 'plan'
    ? APPROVAL_SHEET_COPY.pushPlanUnreadable
    : APPROVAL_SHEET_COPY.pushUnreadable;
}

/** What the sheet says once the server agreed: a tool approval's line, or the plan card's words. */
export function settledLine(kind: SheetKind, outcome: CardOutcome): string {
  if (kind === 'tool') return toolLine(outcome).text;
  return outcome.state === 'rejected' ? CARD_COPY.rejected : CARD_COPY.approved;
}

/**
 * A view that offers no answers: the record stopped waiting (decided, or lapsed) between the tap and
 * the read, or while its sheet was up. Core answers it all the same (approval_views.py), and names
 * at least one answer while it waits.
 */
export function nothingToAnswer(view: Pick<ApprovalView, 'answers'> | undefined): boolean {
  return view !== undefined && view.answers.length === 0;
}

/** The sheet and its read, as useQuery gives it. */
type SheetRead = Pick<PushSheetState, 'kind' | 'visible'> & {
  /** An answer pressed on this sheet is out: it says itself what came of it. */
  readonly busy: boolean;
  readonly isFetching: boolean;
  readonly isError: boolean;
  readonly error: unknown;
  readonly data: Pick<ApprovalView, 'answers'> | undefined;
};

/**
 * What a sheet that is up says as it closes itself: its view could not be read, or its record
 * stopped waiting. Null when it has something to answer, while a read or its own answer is out, and
 * always once it is closed.
 */
export function closingLine(read: SheetRead): string | null {
  const { kind, visible, busy, isFetching, isError, error, data } = read;
  if (!visible || busy || isFetching) return null;
  if (isError) return viewFailureLine(kind, error);
  if (!nothingToAnswer(data)) return null;
  return kind === 'plan' ? CARD_COPY.alreadyDecided : APPROVAL_SHEET_COPY.pushGone;
}

/**
 * What an answer changes: what counts it, the questions list, the chats it was asked in, and the
 * Board and an open ticket, where the work it held moves on.
 */
const AFTER_ANSWER: readonly KeyFamilyName[] = [
  'needsYou',
  'questions',
  'chat.messages',
  'board',
  'ticket',
];

/** Whether an answer changed what this key holds, so it is read again. */
export function changedByAnswer(key: QueryKey): boolean {
  return AFTER_ANSWER.some((name) => matchesFamily(name, key));
}
