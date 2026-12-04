// The thread as rows (US-008c), pure: what MessageList draws for a ThreadState. A saved message is
// one row (the user's bubble, or Auto's message with its receipts); a live turn is the user's draft
// and Auto's reply so far (text with narration already taken out by turnReducer, tool lines, the
// receipts, the limit and attachment notices); then 'Auto is thinking' while a turn runs and one
// notice for a turn that failed, stopped or could not be stopped. A turn the server still runs
// (being read, or 'working': a read that broke mid-turn, a Stop the server never heard) keeps its
// running calls running; only a stopped or failed turn reads them 'Stopped: …'. Receipts and tool
// lines are built by lines.ts; every notice's mark has a word for screen readers (§4.6). Every
// failure says the kit's own words (strings.ts): the server's may name a plan (D-NO-BILLING).
// Auto's cards sit inside the reply that raised them (cards/view.ts places them), and the tickets a
// reply filed or checked are its own (a saved task_card part, or the live turn's). Auto's answer is
// kept as its markdown (OT-C8), lexed by markdown/blocks.ts where it is drawn; the user's words stay
// plain. A saved message carrying the day's brief (a brief@1 part, PRD-268 §6.11.2) keeps it on its
// row where the caller says briefs are drawn (discovery lists `brief`): the layouts then draw the
// brief card in place of the answer, which stays the row's text for everything else (Report this,
// HUD's transcript, an older server). Where the caller says suggestions are drawn, a suggestion's
// post is a 'suggestion' row carrying its Auto row (suggestion-row.ts). A saved reply's model_key@1
// parts (PRD-287 US-407) are key cards after its other cards (src/model-keys/rows.ts), in every
// layout that draws a reply's cards. The components only draw these rows.

import { ApiError } from '../api/errors';
import { boundedRetryAfterSeconds } from '../api/retry-after';
import {
  STOPPED_TURN_CODE,
  TURN_ERROR_CODES,
  turnErrorCode,
  type TurnErrorCode,
  type TurnState,
} from '../core/turn-reducer';
import { MARK_FAILED, MARK_MUTED, type LineTone } from '../core/frozen/components/play/chat/labels';
import { messageText, savedTurnError } from '../core/web/lib/chat/message-text';
import { receiptsOf } from '../core/web/lib/chat/receipts';
import { lastTurn } from '../core/web/lib/chat/retry';
import { joinLabel } from '../ui/paint';
import { errorCopy } from '../ui/variants';
import { briefOf } from '../brief/model';
import type { Brief } from '../brief/schema';
import { keyCardRows } from '../model-keys/rows';
import { placedCards, type CardRow, type PlacedCards, type TicketRow } from './cards/view';
import { ticketRows } from './cards/view-tools';
import { canSend, shownMessages, type ThreadFailure, type ThreadState } from './controller/thread';
import {
  receiptsView,
  toolLineRows,
  type LineOptions,
  type ReceiptsView,
  type ToolLineRow,
} from './lines';
import type { ChatFile } from './request';
import type { StoredMessage } from './schemas';
import { CHAT_COPY, NOTICE_WORDS, TURN_ERROR_COPY, type FailureCopy } from './strings';
import { suggestionRowOf, type ThreadSuggestionRow } from './suggestion-row';

export type { ThreadSuggestionRow } from './suggestion-row';

export {
  MARK_COLOURS,
  MARK_TONES,
  receiptBadge,
  receiptsView,
  toolLineRows,
  toolMarkColour,
  type ReceiptRow,
  type ReceiptsView,
  type ToolLineRow,
} from './lines';

export type NoticeKind = keyof typeof NOTICE_WORDS;

export type Notice = {
  readonly key: string;
  readonly kind: NoticeKind;
  readonly mark: string;
  readonly tone: LineTone;
  readonly text: string;
  readonly accessibilityLabel: string;
  /** Only the newest failure the user can ask again offers Try again. */
  readonly retry: boolean;
};

export type UserRow = {
  readonly type: 'user';
  readonly key: string;
  readonly text: string;
  readonly files: readonly string[];
  readonly accessibilityLabel: string;
};

export type AutoRow = {
  readonly type: 'auto';
  readonly key: string;
  /** The saved message's id (Report this); null for the reply still being written. */
  readonly messageId: string | null;
  /** Auto's answer as markdown (OT-C8; markdown/Markdown.tsx draws it); '' for none. */
  readonly answer: string;
  readonly toolLines: readonly ToolLineRow[];
  readonly receipts: ReceiptsView | null;
  readonly notices: readonly Notice[];
  /** The tickets this reply filed or checked ('#0431: filed to Inbox'). */
  readonly tickets: readonly TicketRow[];
  /** Auto's cards this reply raised (a Mission suggestion, a plan or a tool to approve, …). */
  readonly cards: readonly CardRow[];
  /** The day's brief this message carries, where briefs are drawn (ViewOptions.briefs); else null. */
  readonly brief: Brief | null;
};

export type ChatRow =
  | UserRow
  | AutoRow
  /** A suggestion Auto posted (ViewOptions.suggestions): its card while open, else its text. */
  | ThreadSuggestionRow
  | { readonly type: 'working'; readonly key: string }
  | { readonly type: 'notice'; readonly key: string; readonly notice: Notice }
  /** Cards whose reply was never saved (a stopped or failed turn): after the saved messages. */
  | { readonly type: 'cards'; readonly key: string; readonly cards: readonly CardRow[] };

export type ViewOptions = LineOptions & {
  /** Draw the brief@1 card (discovery lists `brief`, canBrief); off, the text part as before. */
  readonly briefs?: boolean;
  /** A suggestion's post is a 'suggestion' row (suggestion-row.ts); off, its Auto row as before. */
  readonly suggestions?: boolean;
};

export const LIVE_USER_KEY = 'live-user';
export const LIVE_AUTO_KEY = 'live-auto';
export const WORKING_KEY = 'working';
export const TURN_NOTICE_KEY = 'turn-notice';
export const LOOSE_CARDS_KEY = 'loose-cards';

const KNOWN_TURN_CODES: ReadonlySet<string> = new Set(TURN_ERROR_CODES);
/** Blank lines before the first words (a first line's indent is markdown: it stays). */
const LEADING_BLANK_LINES = /^(?:[ \t]*\r?\n)+/;
const BLOCK_BREAK = '\n\n';
/** A last line of only '-', '=', '*' or '+' (a list or a setext underline just begun). */
const UNFINISHED_LAST_LINE = /(?:^|\r?\n)[ \t]*(?:-+|=+|[*+])[ \t]*$/;

/**
 * A reply's words while they stream, its last line held back while it is only a list marker or a
 * setext underline ('-', '- ', '=', '*'): marked reads 'found:\n-' as the line above it made a
 * heading, and a lone '-' as an empty bullet, until the next character arrives. The line shows as
 * soon as a word or a newline follows it; a saved reply is never cut.
 */
export function streamingText(text: string): string {
  return text.replace(UNFINISHED_LAST_LINE, '');
}

/**
 * Auto's answer as markdown (OT-C8): the platform's lines above a live reply, then its words, each
 * its own block, as the saved message holds them (the vendored receipts.ts: saved, they are the
 * top of the reply's text). Blank parts are left out; '' when nothing is left.
 */
export function answerMarkdown(above: readonly string[], text: string): string {
  return [...above, text]
    .map((part) => part.replace(LEADING_BLANK_LINES, '').trimEnd())
    .filter(Boolean)
    .join(BLOCK_BREAK);
}

/** A failure is marked ✕; a limit, a file Auto could not open and a stop are muted. */
const NOTICE_LOOK: Readonly<
  Record<NoticeKind, { readonly mark: string; readonly tone: LineTone }>
> = Object.freeze({
  failed: { mark: MARK_FAILED, tone: 'failed' },
  stopFailed: { mark: MARK_FAILED, tone: 'failed' },
  limit: { mark: MARK_MUTED, tone: 'muted' },
  attachment: { mark: MARK_MUTED, tone: 'muted' },
  stopped: { mark: MARK_MUTED, tone: 'muted' },
});

function notice(key: string, kind: NoticeKind, text: string, retry = false): Notice {
  const label = joinLabel(NOTICE_WORDS[kind], text);
  return { key, kind, ...NOTICE_LOOK[kind], text, accessibilityLabel: label, retry };
}

/** A failed turn in the kit's words: by its turn code, else by the client's error kind. */
export function failureCopy(failure: ThreadFailure): FailureCopy {
  if (failure.kind === 'turn') return TURN_ERROR_COPY[failure.code];
  if (failure.code !== null && KNOWN_TURN_CODES.has(failure.code))
    return TURN_ERROR_COPY[failure.code as TurnErrorCode];
  // never the server's words: the error carries the kind, the code and a limit's wait only,
  // bounded as every limit's wait is (src/api/retry-after.ts)
  const code = failure.code ? { code: failure.code } : {};
  const wait = boundedRetryAfterSeconds(failure.retryAfterSeconds);
  const copy = errorCopy(
    new ApiError(failure.kind, wait === null ? code : { ...code, retryAfterSeconds: wait }),
  );
  return { text: copy.message, canRetry: copy.canRetry };
}

/** A saved failure by its code, as a turn's (an unknown or missing one is turn_failed). */
function savedFailureCopy(message: StoredMessage): FailureCopy {
  return failureCopy({ kind: 'turn', code: turnErrorCode(message.source?.code ?? null) });
}

/** A turn the person stopped (turn_stopped) reads as a live Stop does: muted, never a failure. */
function failureKind(code: string | null): 'failed' | 'stopped' {
  return code === STOPPED_TURN_CODE ? 'stopped' : 'failed';
}

function filesOf(message: StoredMessage): string[] {
  const named = [
    ...message.parts.flatMap((part) => (part.type === 'file' ? [part.filename] : [])),
    ...message.attachments.map((attachment) => attachment.filename),
  ].filter(Boolean);
  return [...new Set(named)];
}

function userRow(key: string, text: string, files: readonly string[]): UserRow | null {
  const words = text.trim();
  if (!words && files.length === 0) return null;
  const attached = files.length > 0 ? `${CHAT_COPY.attached}: ${files.join(', ')}` : null;
  return {
    type: 'user',
    key,
    text: words,
    files,
    accessibilityLabel: joinLabel(CHAT_COPY.youSaid, words, attached),
  };
}

function autoRow(row: Omit<AutoRow, 'type'>): AutoRow | null {
  const empty =
    row.answer === '' &&
    row.toolLines.length === 0 &&
    row.receipts === null &&
    row.notices.length === 0 &&
    row.tickets.length === 0 &&
    row.cards.length === 0 &&
    row.brief === null;
  return empty ? null : { type: 'auto', ...row };
}

/** A saved message; `newest`: the thread's last, which alone may offer Try again. */
function storedRow(
  message: StoredMessage,
  newest: boolean,
  cards: readonly CardRow[],
  options: ViewOptions,
): ChatRow | null {
  if (message.role === 'user') return userRow(message.id, messageText(message), filesOf(message));
  const base = { key: message.id, messageId: message.id, toolLines: [], receipts: null, cards };
  if (savedTurnError(message) !== null) {
    const copy = savedFailureCopy(message);
    const kind = failureKind(message.source?.code ?? null);
    const note = notice(`${message.id}-${kind}`, kind, copy.text, newest && copy.canRetry);
    return autoRow({ ...base, answer: '', notices: [note], tickets: [], brief: null });
  }
  const row = autoRow({
    ...base,
    cards: [...cards, ...keyCardRows(message)],
    brief: options.briefs ? briefOf(message) : null,
    tickets: ticketRows(
      message.parts.flatMap((part) => (part.type === 'task_card' ? [part.card] : [])),
    ),
    answer: answerMarkdown([], messageText(message)),
    receipts: receiptsView(receiptsOf(message), options),
    notices: [],
  });
  return options.suggestions && row ? (suggestionRowOf(message, row) ?? row) : row;
}

function turnNotices(turn: TurnState): Notice[] {
  const limit = turn.limitReached ? [notice('limit', 'limit', CHAT_COPY.limit)] : [];
  const files = turn.attachmentsUnavailable.map((file, index) =>
    notice(`attachment-${index}`, 'attachment', CHAT_COPY.attachmentUnavailable(file.filename)),
  );
  return [...limit, ...files];
}

/** The reply being written (or the one a stopped or failed turn left). */
function liveAutoRow(
  turn: TurnState,
  streaming: boolean,
  cards: readonly CardRow[],
  options: ViewOptions,
): AutoRow | null {
  return autoRow({
    key: LIVE_AUTO_KEY,
    messageId: null,
    answer: answerMarkdown(
      turn.receiptsAbove ?? [],
      streaming ? streamingText(turn.text) : turn.text,
    ),
    toolLines: toolLineRows(turn.toolCalls, streaming),
    receipts: receiptsView(turn.receipts, options),
    notices: turnNotices(turn),
    tickets: ticketRows(turn.taskCards),
    cards,
    brief: null,
  });
}

function isRow(row: ChatRow | null): row is ChatRow {
  return row !== null;
}

/** The server still runs the turn: read as it streams, or 'working' (detached, or Stop unheard). */
function turnRuns(state: ThreadState): boolean {
  return state.status === 'streaming' || state.status === 'working';
}

function liveRows(state: ThreadState, cards: PlacedCards, options: ViewOptions): ChatRow[] {
  const { live } = state;
  if (!live) return [];
  const { draft } = live;
  const user = draft
    ? userRow(
        LIVE_USER_KEY,
        draft.text,
        draft.files.map((file) => file.filename),
      )
    : null;
  const rows: (ChatRow | null)[] = [
    user,
    liveAutoRow(live.turn, turnRuns(state), cards.live, options),
  ];
  return rows.filter(isRow);
}

/** 'Auto is thinking' while a turn runs and its answer has not started (a held-back line aside). */
export function isWorking(state: ThreadState): boolean {
  return turnRuns(state) && !streamingText(state.live?.turn.text ?? '').trim();
}

/** The one notice under the thread: a stop, a stop that did not reach the server, or a failure. */
export function turnNotice(state: ThreadState): Notice | null {
  if (state.status === 'stopped') return notice(TURN_NOTICE_KEY, 'stopped', CHAT_COPY.stopped);
  if (!state.failure) return null;
  if (state.status === 'working')
    return notice(TURN_NOTICE_KEY, 'stopFailed', CHAT_COPY.stopFailed);
  if (state.status !== 'failed') return null;
  const copy = failureCopy(state.failure);
  const retry = copy.canRetry && canSend(state) && retryInput(state) !== null;
  return notice(TURN_NOTICE_KEY, failureKind(state.failure.code), copy.text, retry);
}

function looseRow(cards: readonly CardRow[]): ChatRow {
  return { type: 'cards', key: LOOSE_CARDS_KEY, cards };
}

/** Every row of the thread, oldest first; nothing while the chat is still being checked. */
export function threadRows(state: ThreadState, options: ViewOptions = {}): ChatRow[] {
  if (state.status === 'loading') return [];
  const messages = shownMessages(state);
  const askable = state.live === null && canSend(state) && retryInput(state) !== null;
  const cards = placedCards(state, options.webUrl);
  const saved = messages.map((message, index) =>
    storedRow(message, askable && index === messages.length - 1, cards.at(index), options),
  );
  const loose = cards.loose.length > 0 ? [looseRow(cards.loose)] : [];
  const pending = turnNotice(state);
  return [
    ...saved.filter(isRow),
    ...loose,
    ...liveRows(state, cards, options),
    ...(isWorking(state) ? [{ type: 'working' as const, key: WORKING_KEY }] : []),
    ...(pending ? [{ type: 'notice' as const, key: pending.key, notice: pending }] : []),
  ];
}

/** What Try again sends: the failed message's words and files (files only: blank words). */
export type RetryInput = { readonly text: string; readonly files: readonly ChatFile[] };

/**
 * Try again's message (the vendored retry.ts rule: the user's last message, asked anew): the live
 * turn's draft whenever it has one, its words AND its files (each keeps its attachment_id, which
 * the server resolves, so nothing uploads again); with no live draft (a saved turn_error), the
 * newest saved message of the user's, its words only. null when there is nothing to ask again.
 */
export function retryInput(state: ThreadState): RetryInput | null {
  const draft = state.live?.draft;
  if (draft) {
    const text = draft.text.trim();
    return text || draft.files.length > 0 ? { text, files: draft.files } : null;
  }
  const words = lastTurn(state.messages)?.content.trim();
  return words ? { text: words, files: [] } : null;
}

/** MessageList scrolls to the end only when a row is added, never as a reply grows. */
export function shouldScrollToEnd(previousCount: number, nextCount: number): boolean {
  return nextCount > previousCount;
}

/** The handoff's pulse (opacity 1 → 0.35 → 1 over 1.4 s); none under Reduce Motion (§4.6). */
export const WORKING_PULSE = Object.freeze({ dimmest: 0.35, periodMs: 1400 });

export function workingMotion(reduceMotion: boolean): { readonly pulse: boolean } {
  return { pulse: !reduceMotion };
}
