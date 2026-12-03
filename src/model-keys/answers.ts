// What the key card's two calls answer (PRD-287 R16, US-402, US-403), as core writes them
// (orchestrator/api/user_api_keys.py ApiKeyOut, api/model_moves_out.py, api/agent_model_moves.py).
// zod keeps only what the card shows: the key row's id, masked key, address and dates are dropped, so
// nothing of a key is ever held from the answer. An item of a list this version cannot read is left
// out and the rest kept; a follow-up field of the wrong shape reads as none.

import { z } from 'zod';

import { logger } from '../lib/logger';

const Text = z.string().nullable().catch(null);
const Words = z.string().catch('');
const Count = z.number().int().nonnegative().catch(0);

/** The items that parse; the rest are left out with a debug line (never their content). */
function list<S extends z.ZodTypeAny>(item: S, what: string) {
  return z
    .array(z.unknown())
    .catch([])
    .transform((items): z.output<S>[] =>
      items.flatMap((value) => {
        const parsed = item.safeParse(value);
        if (parsed.success) return [parsed.data as z.output<S>];
        logger.debug(`[model-keys] left out a ${what} this version cannot read`);
        return [];
      }),
    );
}

/** The provider's check of the key, run on the save (ApiKeyValidation). */
const ValidationSchema = z.object({ valid: z.boolean(), message: Words });

/** What a passing key did to Auto (AutoMoveOut): `reason` says why Auto, which cannot run, did not move. */
const AutoMoveSchema = z.object({
  moved: z.boolean(),
  /** moved | auto_can_run | no_suggested_model | refused | no_auto | failed */
  code: Words,
  provider: Text,
  model_id: Text,
  reason: Text,
});

/** An agent whose model still cannot be called (AgentNotCallableOut). */
const AgentToMoveSchema = z.object({
  agent_id: z.number().int(),
  name: z.string(),
  provider_label: Words,
  model_id: Words,
  is_auto: z.boolean().catch(false),
});

/** The agents a passing key leaves on a model that cannot be called, for "Move them too". */
const AgentsToMoveSchema = z.object({
  agents: list(AgentToMoveSchema, 'agent to move'),
  total: Count,
  /** How many were not listed (at most listed_max are). */
  more: Count,
  /** The list could not be read; the key is saved all the same. */
  error: Text,
});

/** POST /api/keys: the saved key's check and, for a key that passed, what it did next. */
export const KeySavedSchema = z.object({
  validation: ValidationSchema.nullable().catch(null),
  check_status: Words,
  auto_move: AutoMoveSchema.nullable().catch(null),
  agents_to_move: AgentsToMoveSchema.nullable().catch(null),
});

export type KeySaved = Readonly<z.output<typeof KeySavedSchema>>;
export type AgentToMove = Readonly<z.output<typeof AgentToMoveSchema>>;

const MovedSchema = z.object({
  agent_id: z.number().int(),
  name: Words,
  provider_label: Words,
  model_id: Words,
});

const NotMovedSchema = z.object({
  agent_id: z.number().int(),
  /** null: no agent of this id in the caller's workspace. */
  name: Text,
  reason: Words,
});

/** POST /api/models/agents/move: who moved, and who did not with why. */
export const MoveAnswerSchema = z.object({
  moved: list(MovedSchema, 'moved agent'),
  not_moved: list(NotMovedSchema, 'agent not moved'),
});

export type MoveAnswer = Readonly<z.output<typeof MoveAnswerSchema>>;
