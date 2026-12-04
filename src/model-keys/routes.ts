// The key card's route table (K4): every server path the card calls, as {method, path}, beside the
// foundation's src/api/routes.ts. scripts/check-routes.ts reads it against src/core/route-manifest.json
// at the pinned automatos-ai SHA. POST /api/keys is the Settings form's own route, served at the pin
// (PRD-287 adds `auto_move` and `agents_to_move` to its answer, which the card reads when present).
// The move is PRD-287 Wave 4's (api/agent_model_moves.py), not at the pin yet: pendingUpstream until
// the pin moves past it.

import type { Route } from '../api/routes';

export const MODEL_KEY_ROUTES = Object.freeze({
  /**
   * {provider, api_key, display_name?, base_url?}: the key, checked with its provider before it is
   * trusted; 201 with the key row, its `validation` {valid, message}, `check_status`, and for a key
   * that passed `auto_move` and `agents_to_move`. Owners and admins only (workspace:manage): anyone
   * else is 403 with a sentence in `detail`.
   */
  save: { method: 'POST', path: '/api/keys' },
  /**
   * {agent_ids, to: 'default'}: "Move them too" → {moved, not_moved}. Needs agents:update.
   */
  moveAgents: {
    method: 'POST',
    path: '/api/models/agents/move',
    pendingUpstream: 'PRD-287 US-403',
  },
} as const satisfies Record<string, Route>);
