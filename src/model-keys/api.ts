// The key card's two calls, through the foundation's client (D-ONE-CLIENT). Each is sent once per
// press and never retried or queued (D-WRITES); the key rides in the save's body and nowhere else: the
// client logs a refusal's kind, status and code only, never a body. A refusal is the client's ApiError.

import type { ApiClient } from '../api/client';
import { KeySavedSchema, MoveAnswerSchema, type KeySaved, type MoveAnswer } from './answers';
import { MOVE_TO_DEFAULT } from './config';
import { MODEL_KEY_ROUTES } from './routes';

type Requester = Pick<ApiClient, 'request'>;

/** POST /api/keys's body: the address only for a provider whose key is saved with one; no key only for your own model server. */
export type KeySaveBody = Readonly<{ provider: string; api_key?: string; base_url?: string }>;

/** POST /api/keys: saves the key to the workspace. */
export function saveKey(client: Requester, body: KeySaveBody): Promise<KeySaved> {
  return client.request(MODEL_KEY_ROUTES.save, { body, schema: KeySavedSchema });
}

/** POST /api/models/agents/move: "Move them too", each named agent to the workspace's default. */
export function moveAgents(client: Requester, agentIds: readonly number[]): Promise<MoveAnswer> {
  return client.request(MODEL_KEY_ROUTES.moveAgents, {
    body: { agent_ids: agentIds, to: MOVE_TO_DEFAULT },
    schema: MoveAnswerSchema,
  });
}
