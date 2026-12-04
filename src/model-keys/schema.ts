// The key card's part (PRD-287 US-502, US-407): Auto's reply carries one `model_key@1` part for each
// provider its platform_show_key_card asked about, beside the text, as
// {type, provider, label, needs_address, reason} (core consumers/chatbot/turn_parts.py, built by
// modules/tools/execution/key_card.py key_card_part). `provider` is the registry's slug, `label` at most
// 80 characters, `needs_address` true where the key is saved with an address (Azure OpenAI, your own
// model server), `reason` one line or null. It never carries a key, nor any of one (D12): a part
// without a provider slug or a label, or one with a field named as a key or any string shaped like one
// (key-shape.ts), is refused whole, so the thread drops it as it drops a part type it does not know
// (src/chat/schemas.ts kept()). Any other unknown field is ignored and never kept.

import { z } from 'zod';

import { KEY_CARD_LABEL_MAX, MODEL_KEY_PART_TYPE, PROVIDER_SLUG_PATTERN } from './config';
import { carriesAKey, looksLikeAKey } from './key-shape';

const notAKey = (text: string | null | undefined) => !looksLikeAKey(text);

export const ModelKeyPartSchema = z.object({
  type: z.literal(MODEL_KEY_PART_TYPE),
  provider: z.string().regex(PROVIDER_SLUG_PATTERN),
  label: z.string().trim().min(1).max(KEY_CARD_LABEL_MAX).refine(notAKey),
  needs_address: z.boolean().catch(false),
  reason: z.string().nullable().optional().refine(notAKey),
});

export type ModelKeyPart = Readonly<z.output<typeof ModelKeyPartSchema>>;

function isRecord(raw: unknown): raw is Readonly<Record<string, unknown>> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw);
}

/**
 * A message part as received, or null for a key card part that carries a key (a field named as one,
 * or a string shaped like one), so the part list refuses it whole. Every other part passes as it is.
 */
export function withoutKeyCarrier(raw: unknown): unknown {
  if (!isRecord(raw) || raw.type !== MODEL_KEY_PART_TYPE) return raw;
  return carriesAKey(raw) ? null : raw;
}
