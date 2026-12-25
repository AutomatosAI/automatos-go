// A push's signed link → the screen it opens (PRD-001 §4.8, KP9, KP17), pure. link_type picks the
// screen and link_id the record: 'question' → the Questions list (there is no route to one
// question), 'task' → the ticket, 'social_post' → the post as it will publish, 'chat' → the
// conversation. 'approval_grant' and 'mission' name a record with no fixed screen on the phone (D3):
// its card sits in the chat it was raised in (D30), so where it opens is looked up first
// (links/stale.ts). 'model_key' and 'model' (PRD-287 US-406, D19) name a provider by its slug: a key
// that stopped working or a model that was retired, fixed by the key card Auto offers in its chat, so
// both open Auto's chat (home, the Auto thread). Anything else or nothing is 'none', which opens the
// notifications inbox. A signed link is authentic, not necessarily well formed: a link_id reaches a
// route builder only once it has its record's shape (a grant: a positive row id; a ticket: the
// board's row id, digits; a post, a chat and a Mission: a UUID; a provider: its slug), else 'none'. Every route comes from the foundation's
// builders (src/navigation/routes.ts), never a path written here; whether the record is still there
// is src/push/links/stale.ts's question.

import { isTaskId, routes } from '../../navigation/routes';
import {
  APPROVAL_LINK_TYPE,
  CHAT_LINK_TYPE,
  MISSION_LINK_TYPE,
  MODEL_KEY_LINK_TYPE,
  MODEL_LINK_TYPE,
  PROVIDER_SLUG_PATTERN,
  QUESTION_LINK_TYPE,
  ROW_ID_PATTERN,
  SOCIAL_POST_LINK_TYPE,
  TASK_LINK_TYPE,
  UUID_PATTERN,
} from '../config';
import type { PushLink } from '../inbound/intent';

/** A record a push can open; 'provider' is a provider whose key or model stopped working. */
export type RecordKind =
  | 'question'
  | 'ticket'
  | 'social'
  | 'chat'
  | 'approval'
  | 'mission'
  | 'provider';

export type LinkTarget = Readonly<{ kind: RecordKind; id: string }> | Readonly<{ kind: 'home' }>;

type LinkRule = Readonly<{ kind: RecordKind; fits: (id: string) => boolean }>;

const isRowId = (id: string) => ROW_ID_PATTERN.test(id);
const isUuid = (id: string) => UUID_PATTERN.test(id);
const isProviderSlug = (id: string) => PROVIDER_SLUG_PATTERN.test(id);

const RULES: ReadonlyMap<string, LinkRule> = new Map<string, LinkRule>([
  [QUESTION_LINK_TYPE, { kind: 'question', fits: isRowId }],
  [TASK_LINK_TYPE, { kind: 'ticket', fits: isTaskId }],
  [SOCIAL_POST_LINK_TYPE, { kind: 'social', fits: isUuid }],
  [CHAT_LINK_TYPE, { kind: 'chat', fits: isUuid }],
  [APPROVAL_LINK_TYPE, { kind: 'approval', fits: isRowId }],
  [MISSION_LINK_TYPE, { kind: 'mission', fits: isUuid }],
  [MODEL_KEY_LINK_TYPE, { kind: 'provider', fits: isProviderSlug }],
  [MODEL_LINK_TYPE, { kind: 'provider', fits: isProviderSlug }],
]);

/** No record the phone can open: no link, a type with no screen, or an id of the wrong shape. */
export const HOME_TARGET: LinkTarget = Object.freeze({ kind: 'home' });

/** The record a link names, or HOME_TARGET (no link, a type the phone has no screen for, a bad id). */
export function targetFor(link: PushLink): LinkTarget {
  const rule = link.link_type ? RULES.get(link.link_type) : undefined;
  const id = link.link_id;
  if (!rule || !id || !rule.fits(id)) return HOME_TARGET;
  return Object.freeze({ kind: rule.kind, id });
}

/**
 * The target's own fixed screen, through the foundation's builders only; null when it has none
 * (an approval and a Mission plan are looked up first, HOME_TARGET has nothing to open).
 */
export function routeFor(target: LinkTarget): string | null {
  switch (target.kind) {
    case 'question':
      return routes.cc.questions;
    case 'ticket':
      return routes.cc.ticket(target.id);
    case 'social':
      return routes.cc.social(target.id);
    case 'chat':
      return routes.chat(target.id);
    case 'provider':
      return routes.home;
    case 'approval':
    case 'mission':
    case 'home':
      return null;
  }
}

/**
 * The approval sheet a record that waits is answered in, on the phone instead of in Studio: an open
 * grant with no card on the phone in its own, a Mission plan awaiting approval in its plan's, over
 * its chat when it has one (core's ApprovalView@1 reads either id). links/stale.ts sets it, only
 * once the record is known to wait.
 */
export type SheetTarget = Readonly<{ id: string; kind: 'tool' | 'plan' }>;
