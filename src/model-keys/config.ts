// The key card's named constants (PRD-287 US-407, D-SHAPE): the wire values the phone holds to, in one
// place. Each mirrors core's own (orchestrator/modules/tools/execution/key_card.py, api/user_api_keys.py,
// api/agent_model_moves.py); no module of src/model-keys carries a bare literal for them.

/** The part on Auto's reply that asks for a provider's key (key_card.py MODEL_KEY_PART). */
export const MODEL_KEY_PART_TYPE = 'model_key@1';

/**
 * A provider's slug as core's registry writes it (key_card.py _SLUG: openai, aws_bedrock, own_server).
 * The push alert's link_id is the same slug (src/push/config.ts re-exports this).
 */
export const PROVIDER_SLUG_PATTERN = /^[a-z][a-z0-9_]{1,39}$/;

/** The provider's label on the part: at most this many characters (key_card.py LABEL_MAX). */
export const KEY_CARD_LABEL_MAX = 80;

/** The longest key the field takes (user_api_keys.py KEY_MAX_LENGTH): room for any provider's key. */
export const KEY_MAX_CHARS = 4096;

/** The longest address the field takes (ApiKeyCreate.base_url max_length). */
export const KEY_ADDRESS_MAX_CHARS = 2048;

/** "Move them too" moves every agent listed to the workspace's default (agent_model_moves.py TO_DEFAULT). */
export const MOVE_TO_DEFAULT = 'default';

/** A key's state once a check passed (PRD-287 R4: works | refused | not_checked). */
export const KEY_WORKS = 'works';

/** A server's sentence shown on the card is one line, cut to at most this many characters. */
export const SERVER_LINE_MAX_CHARS = 300;
