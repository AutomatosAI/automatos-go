// PRD-287 US-407: the key card, pure. Its state through each step (form, saving, refused, forbidden,
// saved, Auto moved, agents listed, moved and not moved), what it draws in words at each, the body
// Save sends (the address only where the provider needs one), and the key gone from every state once
// the save answers, whatever the answer.

import { describe, expect, it } from 'vitest';

import { ApiError } from '../../api/errors';
import type { WorkspaceRole } from '../../api/workspace';
import { KeySavedSchema, MoveAnswerSchema, type KeySaved } from '../answers';
import {
  KEY_CARD_START,
  agentIdsToMove,
  canSave,
  keyCardReducer,
  saveBody,
  shownSentence,
  type KeyCardEvent,
  type KeyCardState,
} from '../card-state';
import type { KeyCardRow } from '../rows';
import { KEY_CARD_COPY } from '../strings';
import { autoLine, keyCardView as viewOf } from '../view';
import {
  AZURE_CARD,
  CARD,
  MADE_UP_KEY,
  MOVE_BODY,
  OWN_SERVER_CARD,
  REFUSED_BODY,
  SAVED_BODY,
} from './fixtures';

const SAVED = KeySavedSchema.parse(SAVED_BODY);
const REFUSED = KeySavedSchema.parse(REFUSED_BODY);
const MOVED = MoveAnswerSchema.parse(MOVE_BODY);
const ADDRESS = 'https://models.example.test';

/** The card as an owner sees it, unless a test names another role (or none yet). */
const keyCardView = (
  card: KeyCardRow,
  state: KeyCardState,
  role: WorkspaceRole | null | undefined = 'owner',
) => viewOf(card, state, role);

const run = (...events: KeyCardEvent[]): KeyCardState =>
  events.reduce(keyCardReducer, KEY_CARD_START);

const typed: KeyCardEvent = { type: 'key', value: ` ${MADE_UP_KEY} ` };
const send: KeyCardEvent = { type: 'send' };
const answered = (saved: KeySaved): KeyCardEvent => ({ type: 'answered', saved, label: 'OpenAI' });
const failed = (error: unknown): KeyCardEvent => ({ type: 'failed', error });
const savedState = (saved: KeySaved = SAVED) => run(typed, send, answered(saved));
const pressMove: KeyCardEvent = { type: 'move' };
const movedAnswer: KeyCardEvent = { type: 'moved', answer: MOVED };

describe('the form', () => {
  it('asks for the key under the provider’s label and reason; Save waits for a key', () => {
    const view = keyCardView(CARD, KEY_CARD_START);
    expect(view.eyebrow).toBe('Model key');
    expect(view.title).toBe('OpenAI key');
    expect(view.reason).toBe('So Writer can run on gpt-x.');
    expect(view.form).toEqual({
      keyLabel: 'OpenAI key',
      key: '',
      address: null,
      editable: true,
      save: {
        label: 'Save',
        accessibilityLabel: 'Save the OpenAI key',
        busy: false,
        disabled: true,
      },
    });
    expect(view.refusal).toBeNull();
    expect(view.result).toBeNull();
    expect(keyCardView(CARD, run(typed)).form?.save.disabled).toBe(false);
    expect(keyCardView(CARD, run({ type: 'key', value: '   ' })).form?.save.disabled).toBe(true);
  });

  it('shows the address only where the provider needs one, and Save waits for it', () => {
    expect(keyCardView(AZURE_CARD, KEY_CARD_START).form?.address).toBe('');
    expect(canSave(AZURE_CARD, run(typed))).toBe(false);
    expect(canSave(AZURE_CARD, run(typed, { type: 'address', value: ADDRESS }))).toBe(true);
    // a provider that needs a key is not saved without one, address or not
    expect(canSave(AZURE_CARD, run({ type: 'address', value: ADDRESS }))).toBe(false);
  });

  it('your own model server alone is saved with an address and no key', () => {
    const address: KeyCardEvent = { type: 'address', value: ADDRESS };
    expect(canSave(OWN_SERVER_CARD, run(address))).toBe(true);
    expect(canSave(OWN_SERVER_CARD, run(typed))).toBe(false);
    expect(canSave(OWN_SERVER_CARD, run(typed, address))).toBe(true);
  });

  it('refuses a key longer than any key', () => {
    expect(canSave(CARD, run({ type: 'key', value: 'k'.repeat(4097) }))).toBe(false);
  });
});

describe('saveBody', () => {
  it('the provider and the key, trimmed, without an address where none is needed', () => {
    const state = run(typed, { type: 'address', value: ADDRESS });
    expect(saveBody(CARD, state)).toEqual({ provider: 'openai', api_key: MADE_UP_KEY });
  });

  it('the address where the provider needs one', () => {
    const state = run(typed, { type: 'address', value: ` ${ADDRESS} ` });
    expect(saveBody(AZURE_CARD, state)).toEqual({
      provider: 'azure_openai',
      api_key: MADE_UP_KEY,
      base_url: ADDRESS,
    });
  });

  it('leaves api_key out when no key is typed, for your own model server only', () => {
    const state = run({ type: 'address', value: ADDRESS });
    const body = saveBody(OWN_SERVER_CARD, state);
    expect(body).toEqual({ provider: 'own_server', base_url: ADDRESS });
    expect(body).not.toHaveProperty('api_key');
    expect(saveBody(AZURE_CARD, state)).toBeNull();
    expect(saveBody(OWN_SERVER_CARD, run(typed, { type: 'address', value: ADDRESS }))).toEqual({
      provider: 'own_server',
      api_key: MADE_UP_KEY,
      base_url: ADDRESS,
    });
  });

  it('nothing while Save cannot be pressed or the save is out', () => {
    expect(saveBody(CARD, KEY_CARD_START)).toBeNull();
    expect(saveBody(CARD, run(typed, send))).toBeNull();
  });
});

describe('saving', () => {
  it('Save says so, takes no press and the fields are locked', () => {
    const view = keyCardView(CARD, run(typed, send));
    expect(view.form?.editable).toBe(false);
    expect(view.form?.save).toEqual({
      label: 'Saving…',
      accessibilityLabel: 'Saving the OpenAI key',
      busy: true,
      disabled: true,
    });
  });

  it('a second send, or typing, changes nothing', () => {
    const saving = run(typed, send);
    expect(keyCardReducer(saving, send)).toBe(saving);
    expect(keyCardReducer(saving, { type: 'key', value: 'other' })).toBe(saving);
  });
});

describe('refused', () => {
  it('keeps the form, empties the key and says the provider’s words', () => {
    const state = run(typed, { type: 'address', value: ADDRESS }, send, answered(REFUSED));
    expect(state).toEqual({
      phase: 'form',
      key: '',
      address: ADDRESS,
      refusal: 'OpenAI refused this key as invalid.',
    });
    const view = keyCardView(CARD, state);
    expect(view.form?.editable).toBe(true);
    expect(view.refusal).toBe('OpenAI refused this key as invalid.');
    expect(view.result).toBeNull();
  });

  it('the card’s own words where the provider’s are not a sentence to show', () => {
    for (const message of ['', 'invalid_api_key', 'You exceeded your current quota.']) {
      const saved = { ...REFUSED, validation: { valid: false, message } };
      expect(savedState(saved)).toMatchObject({
        refusal: 'OpenAI did not accept this key. Check it and try again.',
      });
    }
  });

  it('with no check, the key’s state decides', () => {
    const unchecked = { ...SAVED, validation: null, check_status: 'refused' };
    expect(savedState(unchecked).phase).toBe('form');
    expect(savedState({ ...unchecked, check_status: 'works' }).phase).toBe('saved');
  });
});

describe('saved but not checked', () => {
  const unchecked = { ...SAVED, validation: null, check_status: 'not_checked' };

  it('is its own result: no form, no refusal, the key cleared, told where to test it', () => {
    const state = savedState(unchecked);
    expect(state).toEqual({ phase: 'unchecked' });
    const view = keyCardView(CARD, state);
    expect(view.form).toBeNull();
    expect(view.refusal).toBeNull();
    expect(view.result).toBeNull();
    expect(view.unchecked).toBe(
      'The OpenAI key is saved. It could not be checked just now. You can test it in Settings → Models on the web.',
    );
    expect(JSON.stringify(state)).not.toContain(MADE_UP_KEY);
  });

  it('offers no move, and a refused key is still refused', () => {
    expect(agentIdsToMove(savedState(unchecked))).toEqual([]);
    expect(savedState({ ...unchecked, check_status: 'refused' }).phase).toBe('form');
    expect(keyCardView(CARD, savedState()).unchecked).toBeNull();
  });
});

describe('who is shown the form', () => {
  it.each<WorkspaceRole>(['owner', 'admin'])('%s gets the form', (role) => {
    const view = keyCardView(CARD, KEY_CARD_START, role);
    expect(view.form).not.toBeNull();
    expect(view.refusal).toBeNull();
  });

  it.each<WorkspaceRole>(['editor', 'viewer'])('%s gets the sentence and no field', (role) => {
    const view = keyCardView(CARD, KEY_CARD_START, role);
    expect(view.form).toBeNull();
    expect(view.refusal).toBe(KEY_CARD_COPY.forbidden);
  });

  it('an unknown role gets no field', () => {
    for (const role of [null, undefined]) {
      const view = viewOf(CARD, KEY_CARD_START, role);
      expect(view.form).toBeNull();
      expect(view.refusal).toBeNull();
    }
  });
});

describe('a save that failed', () => {
  it('a 403: the server’s sentence and no form', () => {
    const error = new ApiError('forbidden', {
      status: 403,
      serverMessage: 'Only owners and admins can manage keys.',
    });
    const state = run(typed, send, failed(error));
    expect(state).toEqual({
      phase: 'forbidden',
      sentence: 'Only owners and admins can manage keys.',
    });
    const view = keyCardView(CARD, state);
    expect(view.form).toBeNull();
    expect(view.refusal).toBe('Only owners and admins can manage keys.');
  });

  it('a 403 without a sentence: the card’s own words', () => {
    const state = run(typed, send, failed(new ApiError('forbidden', { status: 403 })));
    expect(keyCardView(CARD, state).refusal).toBe(KEY_CARD_COPY.forbidden);
  });

  it('anything else: one plain sentence, the form kept, the key emptied', () => {
    const state = run(typed, send, failed(new ApiError('network')));
    expect(state).toEqual({
      phase: 'form',
      key: '',
      address: '',
      refusal: "Can't reach Automatos. Check your connection and try again.",
    });
    expect(keyCardView(CARD, state).form?.save.disabled).toBe(true);
  });
});

describe('saved', () => {
  it('says the key works and that Auto now runs on the new model', () => {
    const view = keyCardView(CARD, savedState());
    expect(view.form).toBeNull();
    expect(view.refusal).toBeNull();
    expect(view.result?.works).toBe('OpenAI has a key that works.');
    expect(view.result?.auto).toBe('Auto now runs on claude-s.');
  });

  it('Auto not moved: the reason where it still cannot run, nothing where it can', () => {
    const notMoved = (reason: string | null): KeySaved => ({
      ...SAVED,
      auto_move: {
        moved: false,
        code: 'no_suggested_model',
        provider: null,
        model_id: null,
        reason,
      },
    });
    expect(autoLine(notMoved('No model of a working provider can run Auto yet.'))).toBe(
      'No model of a working provider can run Auto yet.',
    );
    expect(autoLine(notMoved('no_suggested_model'))).toBe('Auto still needs a model.');
    expect(autoLine(notMoved(null))).toBeNull();
    expect(autoLine({ ...SAVED, auto_move: null })).toBeNull();
  });

  it('lists the agents still on a model that cannot run, by name, with one Move them too', () => {
    const move = keyCardView(CARD, savedState()).result?.agents;
    expect(move?.heading).toBe('These agents still cannot run on their models:');
    expect(move?.agents.map((line) => line.text)).toEqual([
      'Writer: gpt-x (OpenAI)',
      'Reader: gpt-x (OpenAI)',
    ]);
    expect(move?.action?.label).toBe('Move them too');
    expect(move?.action?.hint).toContain('Nothing moves until you press it.');
    expect(move?.moved).toEqual([]);
    expect(move?.notMoved).toEqual([]);
  });

  it('nothing is offered where no agent is listed; an unread list says so', () => {
    const none = { ...SAVED, agents_to_move: null };
    expect(keyCardView(CARD, savedState(none)).result?.agents).toBeNull();
    const unread: KeySaved = {
      ...SAVED,
      agents_to_move: { agents: [], total: 0, more: 0, error: 'lookup_failed' },
    };
    const result = keyCardView(CARD, savedState(unread)).result;
    expect(result?.agents).toBeNull();
    expect(result?.agentsUnread).toBe(KEY_CARD_COPY.agentsUnread);
  });

  it('says how many more were not listed', () => {
    const more = KeySavedSchema.parse({
      ...SAVED_BODY,
      agents_to_move: { ...SAVED_BODY.agents_to_move, total: 5, more: 3 },
    });
    expect(keyCardView(CARD, savedState(more)).result?.agents?.more).toBe(
      'And 3 more not listed here.',
    );
  });
});

describe('Move them too', () => {
  it('posts the listed agents’ ids, only from a passing key, once', () => {
    expect(agentIdsToMove(KEY_CARD_START)).toEqual([]);
    expect(agentIdsToMove(savedState())).toEqual([7, 9]);
    expect(agentIdsToMove(keyCardReducer(savedState(), pressMove))).toEqual([]);
  });

  it('while moving, the button says so', () => {
    const action = keyCardView(CARD, keyCardReducer(savedState(), pressMove)).result?.agents
      ?.action;
    expect(action).toMatchObject({ label: 'Moving…', busy: true });
  });

  it('then who moved and who did not, with why, and no button', () => {
    const state = run(typed, send, answered(SAVED), pressMove, movedAnswer);
    const view = keyCardView(CARD, state).result?.agents;
    // the offer is gone: only the outcome is drawn
    expect(view?.heading).toBeNull();
    expect(view?.agents).toEqual([]);
    expect(view?.more).toBeNull();
    expect(view?.refusal).toBeNull();
    expect(view?.action).toBeNull();
    expect(view?.moved.map((line) => line.text)).toEqual(['Writer: now on claude-s']);
    expect(view?.notMoved.map((line) => line.text)).toEqual([
      'Reader: Its model is held by the owner’s limit.',
    ]);
    expect(agentIdsToMove(state)).toEqual([]);
  });

  it('an agent named by its id only, and a reason that is not a sentence', () => {
    const answer = MoveAnswerSchema.parse({
      moved: [],
      not_moved: [{ agent_id: 41, name: null, reason: 'not_found' }],
    });
    const state = keyCardReducer(savedState(), { type: 'moved', answer });
    expect(keyCardView(CARD, state).result?.agents?.notMoved[0]?.text).toBe(
      'Agent 41: It could not be moved.',
    );
  });

  it('a move that failed says why and offers the button again', () => {
    const state = run(
      typed,
      send,
      answered(SAVED),
      pressMove,
      { type: 'moveFailed', error: new ApiError('server', { status: 503 }) },
    );
    const move = keyCardView(CARD, state).result?.agents;
    expect(move?.refusal).toBe("Automatos couldn't finish that. Try again in a moment.");
    expect(move?.action?.label).toBe('Move them too');
    expect(agentIdsToMove(state)).toEqual([7, 9]);
  });
});

describe('the key is never kept', () => {
  const after: ReadonlyArray<readonly [string, KeyCardState]> = [
    ['passed', savedState()],
    ['refused', savedState(REFUSED)],
    ['forbidden', run(typed, send, failed(new ApiError('forbidden', { status: 403 })))],
    ['failed', run(typed, send, failed(new ApiError('network')))],
    ['was not checked', savedState({ ...SAVED, validation: null, check_status: 'not_checked' })],
    ['moved', run(typed, send, answered(SAVED), pressMove, movedAnswer)],
  ];

  it.each(after)('not in the state or what it draws once the save %s', (_name, state) => {
    expect(JSON.stringify(state)).not.toContain(MADE_UP_KEY);
    expect(JSON.stringify(keyCardView(CARD, state))).not.toContain(MADE_UP_KEY);
  });

  it('nor in what the save answered: the masked key is dropped', () => {
    expect(JSON.stringify(SAVED)).not.toContain('zq-');
    expect(SAVED).not.toHaveProperty('masked_key');
  });
});

describe('shownSentence', () => {
  it('a server sentence on one line, clipped; never identifiers or money', () => {
    expect(shownSentence('  Only owners\n can do this.  ')).toBe('Only owners can do this.');
    expect(shownSentence('x'.repeat(10))).toBeNull();
    expect(shownSentence('Your credit balance is too low.')).toBeNull();
    expect(shownSentence(null)).toBeNull();
    const long = shownSentence(`A${' word'.repeat(100)}.`);
    expect(long?.length).toBe(300);
    expect(long?.endsWith('…')).toBe(true);
  });
});
