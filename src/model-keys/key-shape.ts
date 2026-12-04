// What a key looks like, pure (PRD-287 D12: no key passes through the chat). core checks every key card
// part it builds with the same test (orchestrator/modules/tools/execution/key_card.py looks_like_a_key);
// the phone checks again, so a part that somehow carries a key is never drawn or kept. A key: one of
// the usual openings followed by a key's body, or a run of twenty or more letters and digits that mixes
// both (no word, sentence or model id holds one without a break).

/** A key's usual openings, then its body (no letter or digit just before the opening). */
const KEY_OPENING =
  /(?:^|[^A-Za-z0-9])(?:sk-|sk_|AIza|xai-|nvapi-|hf_|gsk_|ghp_|AKIA|ASIA|r8_)[A-Za-z0-9_-]{10,}/;
const LONG_RUN = /[A-Za-z0-9]{20,}/g;
const LETTER = /[A-Za-z]/g;
const MIN_LETTERS = 2;
const MIN_DIGITS = 2;

/** A field a key card part never has: a key by its name, or any part of one. */
const KEY_FIELD_NAMES: ReadonlySet<string> = new Set([
  'api_key',
  'apikey',
  'key',
  'masked_key',
  'secret',
  'token',
  'password',
]);

function mixed(run: string): boolean {
  const letters = run.match(LETTER)?.length ?? 0;
  return letters >= MIN_LETTERS && run.length - letters >= MIN_DIGITS;
}

/** Whether `text` holds something shaped like a secret key. */
export function looksLikeAKey(text: unknown): boolean {
  if (typeof text !== 'string' || text === '') return false;
  if (KEY_OPENING.test(text)) return true;
  return (text.match(LONG_RUN) ?? []).some(mixed);
}

/** Whether a field's name is a key's, compared without case, '-' read as '_'. */
export function isKeyFieldName(name: string): boolean {
  return KEY_FIELD_NAMES.has(name.toLowerCase().replace(/-/g, '_'));
}

/** Whether an object carries a key: a field named as one, or any string value shaped like one. */
export function carriesAKey(value: Readonly<Record<string, unknown>>): boolean {
  return Object.entries(value).some(
    ([name, field]) => isKeyFieldName(name) || looksLikeAKey(field) || looksLikeAKey(name),
  );
}
