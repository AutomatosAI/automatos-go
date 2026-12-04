// PRD-287 US-407: the key card's two calls through the one client, over a fake transport. Save sends
// one POST /api/keys with the provider and the key (the address only where the provider needs one) and
// reads what it did next; a 403 carries its sentence to the card; "Move them too" posts the listed
// ids with to 'default'. The save is on the pin; the move waits for core's PRD-287 US-403.

import { describe, expect, it } from 'vitest';

import { createApiClient } from '../../api/client';
import type { TransportRequest } from '../../api/transport-types';
import { SERVER, fakeTransport, jsonReply } from '../../api/__tests__/fake-transport';
import { servedAtPin } from '../../api/__tests__/served';
import { moveAgents, saveKey } from '../api';
import { KEY_CARD_START, keyCardReducer, saveBody, type KeyCardEvent } from '../card-state';
import { MODEL_KEY_ROUTES } from '../routes';
import { AZURE_CARD, CARD, MADE_UP_KEY, MOVE_BODY, SAVED_BODY } from './fixtures';

const WORKSPACE_ID = '7f1c2a54-0000-4000-8000-000000000001';
const ADDRESS = 'https://models.example.test';

function clientFor(answer: () => ReturnType<typeof jsonReply>) {
  const transport = fakeTransport(answer);
  const client = createApiClient({
    server: SERVER,
    getToken: async () => 'token',
    getWorkspaceId: () => WORKSPACE_ID,
    transport,
  });
  return { client, transport };
}

const sent = (call: TransportRequest | undefined): unknown => JSON.parse(String(call?.body));

const typedAndSent = (card: typeof CARD, ...events: KeyCardEvent[]) => {
  const state = events.reduce(keyCardReducer, KEY_CARD_START);
  return { state, body: saveBody(card, state) };
};

describe('saveKey', () => {
  it('one POST /api/keys with the provider and the key, no address', async () => {
    const { client, transport } = clientFor(() => jsonReply(201, SAVED_BODY));
    const { body } = typedAndSent(
      CARD,
      { type: 'key', value: MADE_UP_KEY },
      { type: 'address', value: ADDRESS },
    );
    if (!body) throw new Error('Save could not be pressed');
    const saved = await saveKey(client, body);
    expect(transport.calls).toHaveLength(1);
    const [call] = transport.calls;
    expect(`${call?.method} ${call?.url}`).toBe(`POST ${SERVER.apiUrl}/api/keys`);
    expect(sent(call)).toEqual({ provider: 'openai', api_key: MADE_UP_KEY });
    expect(saved.validation).toEqual({ valid: true, message: 'The key works.' });
    expect(saved.auto_move?.model_id).toBe('claude-s');
    expect(saved.agents_to_move?.agents.map((agent) => agent.name)).toEqual(['Writer', 'Reader']);
  });

  it('the address where the provider needs one', async () => {
    const { client, transport } = clientFor(() => jsonReply(201, SAVED_BODY));
    const { body } = typedAndSent(
      AZURE_CARD,
      { type: 'key', value: MADE_UP_KEY },
      { type: 'address', value: ADDRESS },
    );
    if (!body) throw new Error('Save could not be pressed');
    await saveKey(client, body);
    expect(sent(transport.calls[0])).toEqual({
      provider: 'azure_openai',
      api_key: MADE_UP_KEY,
      base_url: ADDRESS,
    });
  });

  it('keeps nothing of the key from the answer', async () => {
    const { client } = clientFor(() => jsonReply(201, SAVED_BODY));
    const saved = await saveKey(client, { provider: 'openai', api_key: MADE_UP_KEY });
    expect(saved).not.toHaveProperty('masked_key');
    expect(saved).not.toHaveProperty('id');
    expect(JSON.stringify(saved)).not.toContain('zq-');
  });

  it('an older server’s answer, without the follow-ups, still reads', async () => {
    const { validation, check_status } = SAVED_BODY;
    const { client } = clientFor(() => jsonReply(201, { validation, check_status }));
    const saved = await saveKey(client, { provider: 'openai', api_key: MADE_UP_KEY });
    expect(saved.auto_move).toBeNull();
    expect(saved.agents_to_move).toBeNull();
  });

  it('a 403 reaches the card as its sentence, with no form and no key', async () => {
    const detail = 'Only owners and admins can manage keys.';
    const { client } = clientFor(() => jsonReply(403, { detail }));
    const { state, body } = typedAndSent(
      CARD,
      { type: 'key', value: MADE_UP_KEY },
      { type: 'send' },
    );
    const error = await saveKey(client, { provider: 'openai', api_key: MADE_UP_KEY }).catch(
      (failure: unknown) => failure,
    );
    expect(body).toBeNull();
    const after = keyCardReducer(state, { type: 'failed', error });
    expect(after).toEqual({ phase: 'forbidden', sentence: detail });
    expect(JSON.stringify(after)).not.toContain(MADE_UP_KEY);
  });

  it('is served at the core pin', () => {
    expect(servedAtPin(MODEL_KEY_ROUTES.save)).toBe(true);
    expect(MODEL_KEY_ROUTES.save).not.toHaveProperty('pendingUpstream');
  });
});

describe('moveAgents', () => {
  it('posts the ids with to default and reads who moved', async () => {
    const { client, transport } = clientFor(() => jsonReply(200, MOVE_BODY));
    const answer = await moveAgents(client, [7, 9]);
    expect(transport.calls).toHaveLength(1);
    const [call] = transport.calls;
    expect(`${call?.method} ${call?.url}`).toBe(`POST ${SERVER.apiUrl}/api/models/agents/move`);
    expect(sent(call)).toEqual({ agent_ids: [7, 9], to: 'default' });
    expect(answer.moved.map((agent) => agent.name)).toEqual(['Writer']);
    expect(answer.not_moved).toEqual([
      { agent_id: 9, name: 'Reader', reason: 'Its model is held by the owner’s limit.' },
    ]);
  });

  it('waits for core’s move route (PRD-287 US-403)', () => {
    expect(servedAtPin(MODEL_KEY_ROUTES.moveAgents)).toBe(false);
    expect(MODEL_KEY_ROUTES.moveAgents.pendingUpstream).toBe('PRD-287 US-403');
  });
});
