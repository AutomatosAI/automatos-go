// One key card's state, pure (PRD-287 US-407). The key lives here and nowhere else: never in a chat
// message, the composer, a store, persisted storage, a log or an event. It is held while it is typed
// and while its save is out, and dropped the moment the save answers, whatever the answer. The address
// stays (it is not a secret), so a refused key is typed again beside it.
//   form → saving → saved (the key passed: what it did next, then "Move them too") | unchecked (the
//   key is saved and could not be checked just now: no form) | form again (the provider refused the
//   key, or the save failed: the words why) | forbidden (403: the sentence, no form). Nothing is moved without the press: the move is its own event.

import { isApiError } from '../api/errors';
import { isUserSentence, refusalText } from '../chat/cards/actions';
import type { KeySaveBody } from './api';
import type { KeySaved, MoveAnswer } from './answers';
import {
  KEY_ADDRESS_MAX_CHARS,
  KEY_MAX_CHARS,
  KEY_NOT_CHECKED,
  KEY_WORKS,
  OWN_SERVER_PROVIDER,
  SERVER_LINE_MAX_CHARS,
} from './config';
import type { KeyCardRow } from './rows';
import { KEY_CARD_COPY } from './strings';

export type MoveState =
  | { readonly kind: 'offered' }
  | { readonly kind: 'moving' }
  /** The move was refused or failed: the words why; the button is offered again. */
  | { readonly kind: 'refused'; readonly words: string }
  | { readonly kind: 'done'; readonly answer: MoveAnswer };

export type KeyCardState =
  | {
      readonly phase: 'form';
      readonly key: string;
      readonly address: string;
      /** Why the last save did not take: the provider's refusal or the failure's words. */
      readonly refusal: string | null;
    }
  | { readonly phase: 'saving'; readonly key: string; readonly address: string }
  | { readonly phase: 'forbidden'; readonly sentence: string }
  /** The key is saved and could not be checked just now: no form, the key cleared. */
  | { readonly phase: 'unchecked' }
  | { readonly phase: 'saved'; readonly saved: KeySaved; readonly move: MoveState };

export type KeyCardEvent =
  | { readonly type: 'key'; readonly value: string }
  | { readonly type: 'address'; readonly value: string }
  | { readonly type: 'send' }
  | { readonly type: 'answered'; readonly saved: KeySaved; readonly label: string }
  | { readonly type: 'failed'; readonly error: unknown }
  | { readonly type: 'move' }
  | { readonly type: 'moved'; readonly answer: MoveAnswer }
  | { readonly type: 'moveFailed'; readonly error: unknown };

export const KEY_CARD_START: KeyCardState = Object.freeze({
  phase: 'form',
  key: '',
  address: '',
  refusal: null,
});

const OFFERED: MoveState = Object.freeze({ kind: 'offered' });

/** A server's sentence on one line, cut to SERVER_LINE_MAX_CHARS; null when it is not one to show. */
export function shownSentence(text: string | null | undefined): string | null {
  const line = (text ?? '').split(/\s+/).filter(Boolean).join(' ');
  if (!isUserSentence(line)) return null;
  return line.length > SERVER_LINE_MAX_CHARS ? `${line.slice(0, SERVER_LINE_MAX_CHARS - 1)}…` : line;
}

/** The key passed its provider's check: the check's word, else the key's state. */
export function keyPassed(saved: KeySaved): boolean {
  return saved.validation ? saved.validation.valid : saved.check_status === KEY_WORKS;
}

/** The key was saved and the provider's check could not run just now: neither passed nor refused. */
export function keyUnchecked(saved: KeySaved): boolean {
  return !saved.validation && saved.check_status === KEY_NOT_CHECKED;
}

/** Save can be pressed: a key typed, and the address where the provider needs one. */
export function canSave(
  card: Pick<KeyCardRow, 'provider' | 'needsAddress'>,
  state: KeyCardState,
): boolean {
  if (state.phase !== 'form') return false;
  const key = state.key.trim();
  const address = state.address.trim();
  if (key.length > KEY_MAX_CHARS || address.length > KEY_ADDRESS_MAX_CHARS) return false;
  if (card.needsAddress && address === '') return false;
  // only your own model server is saved with an address and no key; every other provider needs a key
  return key !== '' || card.provider === OWN_SERVER_PROVIDER;
}

/** POST /api/keys's body for the form as it stands; null while Save cannot be pressed. */
export function saveBody(
  card: Pick<KeyCardRow, 'provider' | 'needsAddress'>,
  state: KeyCardState,
): KeySaveBody | null {
  if (state.phase !== 'form' || !canSave(card, state)) return null;
  const key = state.key.trim();
  const keyed = key === '' ? { provider: card.provider } : { provider: card.provider, api_key: key };
  return card.needsAddress ? { ...keyed, base_url: state.address.trim() } : keyed;
}

function answered(state: KeyCardState, saved: KeySaved, label: string): KeyCardState {
  if (state.phase !== 'saving') return state;
  if (keyPassed(saved)) return { phase: 'saved', saved, move: OFFERED };
  if (keyUnchecked(saved)) return { phase: 'unchecked' };
  const refusal = shownSentence(saved.validation?.message) ?? KEY_CARD_COPY.refused(label);
  return { phase: 'form', key: '', address: state.address, refusal };
}

/** A save that failed: a 403's sentence with no form, else the words why with the form kept. */
function failed(state: KeyCardState, error: unknown): KeyCardState {
  if (state.phase !== 'saving') return state;
  if (isApiError(error) && error.kind === 'forbidden') {
    const sentence = shownSentence(error.serverMessage) ?? KEY_CARD_COPY.forbidden;
    return { phase: 'forbidden', sentence };
  }
  return { phase: 'form', key: '', address: state.address, refusal: refusalText(error) };
}

function withMove(state: KeyCardState, move: MoveState): KeyCardState {
  return state.phase === 'saved' ? { ...state, move } : state;
}

function typed(
  state: KeyCardState,
  event: Extract<KeyCardEvent, { type: 'key' | 'address' }>,
): KeyCardState {
  if (state.phase !== 'form') return state;
  return event.type === 'key'
    ? { ...state, key: event.value }
    : { ...state, address: event.value };
}

export function keyCardReducer(state: KeyCardState, event: KeyCardEvent): KeyCardState {
  switch (event.type) {
    case 'key':
    case 'address':
      return typed(state, event);
    case 'send':
      return state.phase === 'form'
        ? { phase: 'saving', key: state.key, address: state.address }
        : state;
    case 'answered':
      return answered(state, event.saved, event.label);
    case 'failed':
      return failed(state, event.error);
    case 'move':
      return withMove(state, { kind: 'moving' });
    case 'moved':
      return withMove(state, { kind: 'done', answer: event.answer });
    case 'moveFailed':
      return withMove(state, { kind: 'refused', words: refusalText(event.error) });
  }
}

/** The agents "Move them too" would post: those the save's answer listed, once the key passed. */
export function agentIdsToMove(state: KeyCardState): readonly number[] {
  if (state.phase !== 'saved') return [];
  if (state.move.kind === 'moving' || state.move.kind === 'done') return [];
  return (state.saved.agents_to_move?.agents ?? []).map((agent) => agent.agent_id);
}
