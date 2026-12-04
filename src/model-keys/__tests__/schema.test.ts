// PRD-287 US-407: the model_key@1 part as the phone reads it. A saved reply's part parses into the
// message's structured parts and becomes one key card under the reply's words, one per provider; a part
// without a provider slug or a label is not drawn; one that carries a key (a field named as one, or a
// string shaped like one) is refused whole, and an unknown field is never kept. HUD offers the card of
// Auto's newest reply only. Key-shaped strings here are built when the test runs, never written whole.

import { describe, expect, it } from 'vitest';

import { StoredMessageSchema } from '../../chat/schemas';
import { opened, autoRows } from '../../chat/__tests__/view-model-fixtures';
import { threadRows } from '../../chat/view-model';
import { MODEL_KEY_PART_TYPE } from '../config';
import { carriesAKey, isKeyFieldName, looksLikeAKey } from '../key-shape';
import { hudKeyCard, isKeyCard, keyCardRows } from '../rows';
import { ModelKeyPartSchema } from '../schema';
import { AZURE_PART, MADE_UP_KEY, PART, reply } from './fixtures';

/** A string shaped like a key, built at run time. */
const keyShaped = (opening: string) => `${opening}${'a1'.repeat(6)}`;
const LONG_MIXED_RUN = 'ab12'.repeat(5);

const parse = (parts: readonly unknown[], id?: string) =>
  StoredMessageSchema.parse(reply(parts, id));

describe('the part', () => {
  it('reads core’s part as it is', () => {
    expect(ModelKeyPartSchema.parse(PART)).toEqual(PART);
    expect(ModelKeyPartSchema.parse(AZURE_PART)).toEqual(AZURE_PART);
  });

  it('keeps no unknown field', () => {
    const parsed = ModelKeyPartSchema.parse({ ...PART, display: 'big', extra: { a: 1 } });
    expect(Object.keys(parsed).sort()).toEqual([
      'label',
      'needs_address',
      'provider',
      'reason',
      'type',
    ]);
  });

  it.each([
    ['no provider', { ...PART, provider: undefined }],
    ['a provider that is not a string', { ...PART, provider: 7 }],
    ['a provider that is not a slug', { ...PART, provider: 'Open AI' }],
    ['no label', { ...PART, label: undefined }],
    ['a blank label', { ...PART, label: '   ' }],
    ['a label over 80 characters', { ...PART, label: 'L'.repeat(81) }],
    ['a label shaped like a key', { ...PART, label: keyShaped('sk-') }],
    ['a reason shaped like a key', { ...PART, reason: `Use ${LONG_MIXED_RUN} now.` }],
  ])('refuses %s', (_name, raw) => {
    expect(ModelKeyPartSchema.safeParse(raw).success).toBe(false);
  });

  it('reads no reason and a needs_address of the wrong type as none', () => {
    const parsed = ModelKeyPartSchema.parse({ ...PART, reason: undefined, needs_address: 'yes' });
    expect(parsed.needs_address).toBe(false);
    expect(parsed.reason).toBeUndefined();
  });
});

describe('what a key looks like', () => {
  it.each(['sk-', 'sk_', 'AIza', 'xai-', 'hf_', 'gsk_', 'ghp_', 'AKIA'])(
    'an opening %s and a body is a key',
    (opening) => {
      expect(looksLikeAKey(keyShaped(opening))).toBe(true);
      expect(looksLikeAKey(`Here: ${keyShaped(opening)}`)).toBe(true);
    },
  );

  it('a long run mixing letters and digits is a key; words, slugs and model ids are not', () => {
    expect(looksLikeAKey(LONG_MIXED_RUN)).toBe(true);
    for (const text of [
      'So Writer can run on gpt-x.',
      'claude-sonnet-4-5-20250929',
      'aws_bedrock',
      'OpenAI',
      'a'.repeat(30),
      MADE_UP_KEY,
      '',
    ]) {
      expect(looksLikeAKey(text)).toBe(false);
    }
    expect(looksLikeAKey(null)).toBe(false);
    expect(looksLikeAKey(42)).toBe(false);
  });

  it('a field named as a key carries one, whatever it holds', () => {
    expect(isKeyFieldName('api_key')).toBe(true);
    expect(isKeyFieldName('API-Key')).toBe(true);
    expect(isKeyFieldName('masked_key')).toBe(true);
    expect(isKeyFieldName('provider')).toBe(false);
    expect(carriesAKey({ ...PART, api_key: MADE_UP_KEY })).toBe(true);
    expect(carriesAKey({ ...PART, note: keyShaped('sk-') })).toBe(true);
    expect(carriesAKey(PART)).toBe(false);
  });
});

describe('a saved reply carrying it', () => {
  it('keeps the part beside the text, out of the core’s parts', () => {
    const message = parse([PART]);
    expect(message.parts).toEqual([{ type: 'text', text: 'Your OpenAI key stopped working.' }]);
    expect(message.structured).toEqual([PART]);
  });

  it.each([
    ['no provider', { ...PART, provider: undefined }],
    ['a key in a field of its own', { ...PART, api_key: MADE_UP_KEY }],
    ['a key-shaped extra field', { ...PART, hint: keyShaped('sk-') }],
    ['a masked key', { ...PART, masked_key: 'zq-...tst' }],
  ])('drops a part with %s, as an unknown part is dropped, and keeps the rest', (_name, part) => {
    const message = parse([part, AZURE_PART]);
    expect(message.parts).toHaveLength(1);
    expect(message.structured).toEqual([AZURE_PART]);
    expect(JSON.stringify(message)).not.toContain(MADE_UP_KEY);
  });

  it('a message whose only extra part was refused has no structured parts', () => {
    expect(parse([{ ...PART, api_key: MADE_UP_KEY }]).structured).toBeUndefined();
  });
});

describe('keyCardRows', () => {
  it('one card per provider, the first part winning, in order', () => {
    const second = { ...PART, label: 'OpenAI again', reason: 'Twice.' };
    const rows = keyCardRows(parse([PART, AZURE_PART, second]));
    expect(rows).toEqual([
      {
        kind: 'model_key',
        key: 'm-7-model-key-openai',
        provider: 'openai',
        label: 'OpenAI',
        needsAddress: false,
        reason: 'So Writer can run on gpt-x.',
      },
      {
        kind: 'model_key',
        key: 'm-7-model-key-azure_openai',
        provider: 'azure_openai',
        label: 'Azure OpenAI',
        needsAddress: true,
        reason: null,
      },
    ]);
    expect(rows.every((row) => Object.isFrozen(row))).toBe(true);
  });

  it('the reason on one line; a blank one is none', () => {
    const [row] = keyCardRows(parse([{ ...PART, reason: '  So Writer\n can   run.  ' }]));
    expect(row?.reason).toBe('So Writer can run.');
    const [blank] = keyCardRows(parse([{ ...PART, reason: '   ' }]));
    expect(blank?.reason).toBeNull();
  });

  it('a user’s message never carries one', () => {
    const message = { ...parse([PART]), role: 'user' as const };
    expect(keyCardRows(message)).toEqual([]);
  });

  it('names the part type core writes', () => {
    expect(MODEL_KEY_PART_TYPE).toBe('model_key@1');
  });
});

describe('in the thread', () => {
  const older = parse([PART], 'm-1');
  const user = StoredMessageSchema.parse({
    ...reply([]),
    id: 'm-2',
    role: 'user',
    parts: [{ type: 'text', text: 'Which key?' }],
  });
  const newest = parse([AZURE_PART], 'm-3');

  it('a reply’s key card sits among its cards, after the words', () => {
    const [auto] = autoRows(threadRows(opened([older])));
    expect(auto?.answer).toBe('Your OpenAI key stopped working.');
    expect(auto?.cards.filter(isKeyCard).map((card) => card.provider)).toEqual(['openai']);
  });

  it('a reply with only the card is still drawn', () => {
    const only = StoredMessageSchema.parse({ ...reply([PART]), parts: [PART] });
    const [auto] = autoRows(threadRows(opened([only])));
    expect(auto?.answer).toBe('');
    expect(auto?.cards).toHaveLength(1);
  });

  it('HUD offers the newest reply’s card only', () => {
    expect(hudKeyCard(threadRows(opened([older, user, newest])))?.provider).toBe('azure_openai');
    const answeredSince = parse([], 'm-4');
    expect(hudKeyCard(threadRows(opened([older, answeredSince])))).toBeNull();
    expect(hudKeyCard([])).toBeNull();
  });
});
