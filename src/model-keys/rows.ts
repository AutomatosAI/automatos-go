// The key cards a saved reply of Auto's carries, as the thread draws them (PRD-287 US-407), pure. Each
// model_key@1 part (schema.ts) of an assistant message is one card under the reply's words, inside the
// reply's own cards (src/chat/view-model.ts), so every layout that draws a reply's cards draws it
// (Studio, Play, Candy, Arcade: ThreadCards). At most one per provider per reply: the first wins. HUD
// draws no thread cards, so it offers the newest reply's card from a line under its chip
// (HudKeyCard.tsx over hudKeyCard). The row holds the part's words only; never a key.

import type { StoredMessage } from '../chat/schemas';
import type { ChatRow } from '../chat/view-model';
import { MODEL_KEY_PART_TYPE } from './config';
import type { ModelKeyPart } from './schema';

export type KeyCardRow = {
  readonly kind: 'model_key';
  /** The message's id and the provider: one card per provider per reply. */
  readonly key: string;
  readonly provider: string;
  readonly label: string;
  readonly needsAddress: boolean;
  /** The reason line, on one line; null for none. */
  readonly reason: string | null;
};

function oneLine(text: string | null | undefined): string | null {
  const words = (text ?? '').split(/\s+/).filter(Boolean).join(' ');
  return words === '' ? null : words;
}

function rowOf(messageId: string, part: ModelKeyPart): KeyCardRow {
  return Object.freeze({
    kind: 'model_key',
    key: `${messageId}-model-key-${part.provider}`,
    provider: part.provider,
    label: part.label,
    needsAddress: part.needs_address,
    reason: oneLine(part.reason),
  });
}

/** The key cards of a saved message: an assistant's model_key@1 parts, one per provider, in order. */
export function keyCardRows(
  message: Pick<StoredMessage, 'id' | 'role' | 'structured'>,
): readonly KeyCardRow[] {
  if (message.role !== 'assistant') return [];
  const parts = (message.structured ?? []).flatMap((part) =>
    part.type === MODEL_KEY_PART_TYPE ? [part] : [],
  );
  const first = parts.filter(
    (part, index) => parts.findIndex((other) => other.provider === part.provider) === index,
  );
  return first.map((part) => rowOf(message.id, part));
}

/** Whether a reply's card is a key card. */
export function isKeyCard(card: { readonly kind: string }): card is KeyCardRow {
  return card.kind === 'model_key';
}

/**
 * HUD's key card: the first one on the newest of Auto's replies; null when that reply carries none
 * (a new turn, the reply being written, or Auto's next answer, takes it away).
 */
export function hudKeyCard(rows: readonly ChatRow[]): KeyCardRow | null {
  const replies = rows.filter((row) => row.type === 'auto');
  const newest = replies[replies.length - 1];
  if (newest?.type !== 'auto') return null;
  return newest.cards.find(isKeyCard) ?? null;
}
