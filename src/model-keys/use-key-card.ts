// One key card, wired (PRD-287 US-407): its state (card-state.ts, held by this hook alone, in memory)
// and its two calls through the one client. Save sends once per press and never while a call is out;
// the key goes into the request's body and the card's state, and nowhere else. The logs carry the
// refusal's kind only. "Move them too" posts the listed agents' ids only when pressed.

import { useCallback, useMemo, useReducer, useRef } from 'react';

import { isApiError } from '../api/errors';
import { useApiClient, useAppSession } from '../app-state/session';
import { logger } from '../lib/logger';
import { moveAgents, saveKey } from './api';
import { KEY_CARD_START, agentIdsToMove, keyCardReducer, saveBody } from './card-state';
import type { KeyCardRow } from './rows';
import { keyCardView, type KeyCardView } from './view';

export type KeyCardControls = {
  readonly view: KeyCardView;
  readonly setKey: (value: string) => void;
  readonly setAddress: (value: string) => void;
  readonly save: () => void;
  readonly moveThem: () => void;
};

function kindOf(error: unknown): string {
  return isApiError(error) ? error.kind : 'unknown';
}

export function useKeyCard(card: KeyCardRow): KeyCardControls {
  const client = useApiClient();
  const { role } = useAppSession().workspace;
  const [state, dispatch] = useReducer(keyCardReducer, KEY_CARD_START);
  // a second press while a call is out sends nothing
  const out = useRef(false);
  const save = useCallback(() => {
    const body = saveBody(card, state);
    if (!body || out.current) return;
    out.current = true;
    dispatch({ type: 'send' });
    saveKey(client, body)
      .then((saved) => dispatch({ type: 'answered', saved, label: card.label }))
      .catch((error: unknown) => {
        logger.warn('[model-keys] a key was not saved', kindOf(error));
        dispatch({ type: 'failed', error });
      })
      .finally(() => {
        out.current = false;
      });
  }, [card, client, state]);
  const moveThem = useCallback(() => {
    const ids = agentIdsToMove(state);
    if (ids.length === 0 || out.current) return;
    out.current = true;
    dispatch({ type: 'move' });
    moveAgents(client, ids)
      .then((answer) => dispatch({ type: 'moved', answer }))
      .catch((error: unknown) => {
        logger.warn('[model-keys] the agents were not moved', kindOf(error));
        dispatch({ type: 'moveFailed', error });
      })
      .finally(() => {
        out.current = false;
      });
  }, [client, state]);
  const setKey = useCallback((value: string) => dispatch({ type: 'key', value }), []);
  const setAddress = useCallback((value: string) => dispatch({ type: 'address', value }), []);
  const view = useMemo(() => keyCardView(card, state, role), [card, state, role]);
  return { view, setKey, setAddress, save, moveThem };
}
