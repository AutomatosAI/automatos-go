// Shared by the key card's tests: the model_key@1 part as core saves it on Auto's reply
// (consumers/chatbot/turn_parts.py), a saved reply carrying it, and POST /api/keys's and the move's
// answers (api/user_api_keys.py ApiKeyOut, api/agent_model_moves.py MoveOut). The made-up key is
// short and shaped like no real one.

import type { KeyCardRow } from '../rows';

export const MADE_UP_KEY = 'zq-7k-tst';
export const AT = '2026-12-03T09:00:00Z';

export const PART = {
  type: 'model_key@1',
  provider: 'openai',
  label: 'OpenAI',
  needs_address: false,
  reason: 'So Writer can run on gpt-x.',
};

export const AZURE_PART = {
  type: 'model_key@1',
  provider: 'azure_openai',
  label: 'Azure OpenAI',
  needs_address: true,
  reason: null,
};

export function reply(parts: readonly unknown[], id = 'm-7') {
  return {
    id,
    role: 'assistant',
    parts: [{ type: 'text', text: 'Your OpenAI key stopped working.' }, ...parts],
    attachments: [],
    source: null,
    createdAt: AT,
  };
}

export const CARD: KeyCardRow = Object.freeze({
  kind: 'model_key',
  key: 'm-7-model-key-openai',
  provider: 'openai',
  label: 'OpenAI',
  needsAddress: false,
  reason: 'So Writer can run on gpt-x.',
});

export const AZURE_CARD: KeyCardRow = Object.freeze({
  kind: 'model_key',
  key: 'm-7-model-key-azure_openai',
  provider: 'azure_openai',
  label: 'Azure OpenAI',
  needsAddress: true,
  reason: null,
});

export const OWN_SERVER_CARD: KeyCardRow = Object.freeze({
  kind: 'model_key',
  key: 'm-7-model-key-own_server',
  provider: 'own_server',
  label: 'Your model server',
  needsAddress: true,
  reason: null,
});

const KEY_ROW = {
  id: 12,
  provider: 'openai',
  display_name: 'OpenAI',
  masked_key: 'zq-...tst',
  is_active: true,
  last_used_at: null,
  usage_count: 0,
  created_at: AT,
  checked_at: AT,
  check_message: null,
  base_url: null,
};

export const WRITER = {
  agent_id: 7,
  name: 'Writer',
  provider: 'openai',
  provider_label: 'OpenAI',
  model_id: 'gpt-x',
  is_auto: false,
  reason: { code: 'not_callable', message: 'Its model cannot be called.' },
};

export const READER = { ...WRITER, agent_id: 9, name: 'Reader' };

/** A key that passed, Auto moved, and two agents still on a model that cannot run. */
export const SAVED_BODY = {
  ...KEY_ROW,
  validation: { valid: true, message: 'The key works.' },
  check_status: 'works',
  auto_move: {
    moved: true,
    code: 'moved',
    provider: 'anthropic',
    model_id: 'claude-s',
    reason: null,
  },
  agents_to_move: {
    agents: [WRITER, READER],
    total: 2,
    more: 0,
    listed_max: 50,
    error: null,
  },
};

/** A key the provider refused: saved inactive, nothing followed. */
export const REFUSED_BODY = {
  ...KEY_ROW,
  is_active: false,
  validation: { valid: false, message: 'OpenAI refused this key as invalid.' },
  check_status: 'refused',
};

export const MOVE_BODY = {
  moved: [
    {
      agent_id: 7,
      name: 'Writer',
      provider: 'anthropic',
      provider_label: 'Anthropic',
      model_id: 'claude-s',
    },
  ],
  not_moved: [{ agent_id: 9, name: 'Reader', reason: 'Its model is held by the owner’s limit.' }],
};
