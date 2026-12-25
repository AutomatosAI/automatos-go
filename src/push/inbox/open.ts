// Where an inbox row opens, pure over the stale checks (links/stale.ts): its record's own screen (a
// ticket, a chat, Questions, a social post; an approval in the chat its card sits in, D30, else on
// its ticket; a Mission plan in the chat it was launched from), checked first, with the same notice
// as its push when the record has moved on. Where the approval sheet is offered (discovery's
// approval_view and a role that may answer), a record that waits for an answer is answered on the
// phone: a Mission plan in its plan's sheet, over that chat, and one with no screen on the phone in
// its sheet over the inbox (an open grant, a Mission plan with no chat). An approval in a chat or
// on a ticket opens with no sheet over it, and a Mission that has moved on opens its chat or the
// Board (links/stale.ts). Only where the sheet is not offered (an older server, a role that cannot
// answer) does a record with no screen open Studio's page in the system browser (an approval: the
// governance tab; a Mission: its page). A row that names nothing says so. Never throws: a failed
// check opens the target unchecked, as a push does.

import { missionHref } from '../../core/web/lib/ticket-links';
import { GOVERNANCE_HREF } from '../../chat/home/needs-strip';
import { studioUrl } from '../../navigation/web-links';
import { resolveTarget, type StaleChecks } from '../links/stale';
import { targetFor, type LinkTarget, type SheetTarget } from '../links/targets';
import { PUSH_INBOX_COPY } from '../strings';
import type { InboxNotification } from './schemas';

export type InboxOpen =
  /** `sheet`: the one to raise over the screen, once it is open. */
  | Readonly<{ kind: 'route'; route: string; notice?: string; sheet?: SheetTarget }>
  | Readonly<{ kind: 'sheet'; sheet: SheetTarget }>
  | Readonly<{ kind: 'studio'; url: string }>
  | Readonly<{ kind: 'none'; notice: string }>;

/** The row's link as a push's (an absent or blank field left out). */
export function linkOf(row: Pick<InboxNotification, 'link_type' | 'link_id'>): LinkTarget {
  const link_type = row.link_type?.trim() || undefined;
  const link_id = row.link_id?.trim() || undefined;
  return targetFor({ ...(link_type && { link_type }), ...(link_id && { link_id }) });
}

/** Studio's page for a record the phone has no screen for; null for any other. */
function studioPathOf(target: LinkTarget): string | null {
  if (target.kind === 'approval') return GOVERNANCE_HREF;
  if (target.kind === 'mission') return missionHref(target.id);
  return null;
}

/** `sheetOffered`: the approval sheet can open here (approval_view listed, a role that may answer). */
export async function inboxOpenFor(
  row: Pick<InboxNotification, 'link_type' | 'link_id'>,
  checks: StaleChecks,
  webUrl?: string,
  sheetOffered = false,
): Promise<InboxOpen> {
  const target = linkOf(row);
  const resolved = await resolveTarget(target, checks);
  const sheet = sheetOffered ? resolved.sheet : undefined;
  if (resolved.route !== null) {
    return Object.freeze({
      kind: 'route',
      route: resolved.route,
      ...(resolved.notice && { notice: resolved.notice }),
      ...(sheet && { sheet }),
    });
  }
  if (resolved.notice) return Object.freeze({ kind: 'none', notice: resolved.notice });
  if (sheet) return Object.freeze({ kind: 'sheet', sheet });
  const path = studioPathOf(target);
  const url = path === null ? null : studioUrl(path, webUrl);
  if (url) return Object.freeze({ kind: 'studio', url });
  return Object.freeze({ kind: 'none', notice: PUSH_INBOX_COPY.nothingToOpen });
}
