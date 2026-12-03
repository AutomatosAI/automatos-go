// PRD-287 US-407 (D19): the "stopped working" alert. core sends it as a needs_answer push with
// link_type 'model_key' (a key in use was refused) or 'model' (a model agents are on was retired) and
// link_id the provider's slug. The payload reads as any other; a tap, an Open and its inbox row open
// Auto's chat (home), with nothing read again first; a link_id that is not a slug, and any link type
// the phone does not know, still open the notifications inbox as before; received while the person is
// on home, it keeps its banner; the tap diagnostics name both types.

import { describe, expect, it, vi } from 'vitest';

import { routes } from '../../navigation/routes';
import { DEFAULT_ACTION_ID, MODEL_KEY_LINK_TYPE, MODEL_LINK_TYPE, OPEN_ACTION_ID } from '../config';
import { handleResponse } from '../inbound/handler';
import { handleIncoming, type IncomingDeps } from '../inbound/receive';
import { linkTypeWord } from '../inbound/tap-log';
import { inboxOpenFor } from '../inbox/open';
import { resolveTarget, type StaleChecks } from '../links/stale';
import { HOME_TARGET, routeFor, targetFor } from '../links/targets';
import { inboxRoute } from '../nav';
import { parsePushData } from '../schemas/payload';
import { PUSH_TAPS_COPY } from '../strings';
import { NOTIFICATION_ID, WS } from './data-fixtures';
import {
  NOW_S,
  OPEN_CATEGORY,
  ORIGIN,
  READ_PATH,
  nodeSha256,
  phoneRecord,
  received,
  response,
  signed,
  world,
} from './handler-fixtures';

const PROVIDER = 'openai';

function alertFields(linkType: string, linkId: string = PROVIDER) {
  return {
    v: 2,
    type: 'needs_answer',
    workspace_id: WS,
    notification_id: NOTIFICATION_ID,
    link_type: linkType,
    link_id: linkId,
    iat: NOW_S,
  };
}

/** Checks that fail the test if any is asked: a provider's link reads nothing again. */
function untouchedChecks(): StaleChecks {
  return {
    pendingQuestionIds: vi.fn(async () => []),
    getTicket: vi.fn(async () => ({})),
    getSocialPost: vi.fn(async () => ({ status: null })),
    getChat: vi.fn(async () => ({})),
    grantPlaces: vi.fn(async () => []),
    missionPlace: vi.fn(async (id: string) => ({ id, config: null })),
    askedQuestion: vi.fn(async () => null),
  };
}

function askedNothing(checks: StaleChecks): void {
  for (const check of Object.values(checks)) expect(check).not.toHaveBeenCalled();
}

describe('the alert as the payload carries it', () => {
  it.each([MODEL_KEY_LINK_TYPE, MODEL_LINK_TYPE])('reads a signed %s push as it is', (type) => {
    const push = signed(alertFields(type));
    expect(parsePushData(push)).toEqual(push);
  });

  it('names the two link types core sends', () => {
    expect(MODEL_KEY_LINK_TYPE).toBe('model_key');
    expect(MODEL_LINK_TYPE).toBe('model');
  });
});

describe('targetFor and routeFor: a provider opens Auto’s chat', () => {
  it.each([
    [MODEL_KEY_LINK_TYPE, 'openai'],
    [MODEL_LINK_TYPE, 'aws_bedrock'],
    [MODEL_KEY_LINK_TYPE, 'own_server'],
  ])('%s %s → home, the Auto thread', (type, slug) => {
    const target = targetFor({ link_type: type, link_id: slug });
    expect(target).toEqual({ kind: 'provider', id: slug });
    expect(routeFor(target)).toBe(routes.home);
    expect(Object.isFrozen(target)).toBe(true);
  });

  it.each([
    ['OpenAI'],
    ['o'],
    ['1openai'],
    ['open-ai'],
    ['../settings'],
    [' openai'],
    ['a'.repeat(41)],
    [''],
  ])('a link_id that is not a slug (%j) → no target (the inbox)', (slug) => {
    expect(targetFor({ link_type: MODEL_KEY_LINK_TYPE, link_id: slug })).toBe(HOME_TARGET);
    expect(targetFor({ link_type: MODEL_LINK_TYPE, link_id: slug })).toBe(HOME_TARGET);
  });

  it('an unknown link type with a slug for its id still has no target, as before', () => {
    expect(targetFor({ link_type: 'model_keys', link_id: PROVIDER })).toBe(HOME_TARGET);
    expect(targetFor({ link_type: 'provider', link_id: PROVIDER })).toBe(HOME_TARGET);
  });
});

describe('resolveTarget: a provider asks the server nothing', () => {
  it('opens home with no notice and no check', async () => {
    const checks = untouchedChecks();
    await expect(resolveTarget({ kind: 'provider', id: PROVIDER }, checks)).resolves.toEqual({
      route: routes.home,
    });
    askedNothing(checks);
  });
});

describe('handleResponse: a tap or Open on the alert', () => {
  it.each([
    [MODEL_KEY_LINK_TYPE, DEFAULT_ACTION_ID],
    [MODEL_LINK_TYPE, OPEN_ACTION_ID],
  ])('%s (%s) → Auto’s chat, then the bell row marked read', async (type, action) => {
    const run = world();
    const outcome = await handleResponse(response(signed(alertFields(type)), action), run.deps);
    expect(outcome).toEqual({ route: routes.home });
    expect(run.seen.routes).toEqual([routes.home]);
    expect(run.seen.toasts).toEqual([]);
    expect(run.requests()).toEqual([expect.objectContaining({ method: 'POST', path: READ_PATH })]);
  });

  it('a link_id that is not a slug → the inbox with the push first, as any other', async () => {
    const run = world();
    const push = signed(alertFields(MODEL_KEY_LINK_TYPE, 'Not a slug'));
    expect(await handleResponse(response(push, DEFAULT_ACTION_ID), run.deps)).toEqual({
      route: inboxRoute(NOTIFICATION_ID),
    });
  });

  it('an unknown link type → the inbox, as today', async () => {
    const run = world();
    const push = signed(alertFields('playbook', '5'));
    expect(await handleResponse(response(push, DEFAULT_ACTION_ID), run.deps)).toEqual({
      route: inboxRoute(NOTIFICATION_ID),
    });
  });

  it('an alert that does not verify follows no link', async () => {
    const run = world();
    const forged = { ...signed(alertFields(MODEL_KEY_LINK_TYPE)), link_id: 'anthropic' };
    const outcome = await handleResponse(response(forged, DEFAULT_ACTION_ID), run.deps);
    expect(outcome?.route).toBe(inboxRoute(NOTIFICATION_ID));
    expect(run.requests()).toEqual([]);
  });
});

describe('the inbox row of the alert', () => {
  it('opens Auto’s chat, asking nothing first', async () => {
    const checks = untouchedChecks();
    const row = { link_type: MODEL_LINK_TYPE, link_id: PROVIDER };
    await expect(inboxOpenFor(row, checks)).resolves.toEqual({ kind: 'route', route: routes.home });
    askedNothing(checks);
  });
});

describe('foreground: the alert keeps its banner on home', () => {
  const incoming: IncomingDeps = {
    session: { serverOrigin: ORIGIN },
    store: { load: async () => phoneRecord() },
    sha256: nodeSha256,
    nowSeconds: () => NOW_S,
    currentRoute: () => routes.home,
    refresh: () => undefined,
  };

  it.each([MODEL_KEY_LINK_TYPE, MODEL_LINK_TYPE])('%s on home → banner and list', async (type) => {
    const push = signed(alertFields(type));
    const shown = await handleIncoming(received(push, OPEN_CATEGORY), incoming);
    expect(shown).toMatchObject({ shouldShowBanner: true, shouldShowList: true });
  });
});

describe('the tap diagnostics', () => {
  it('name both link types as they are, each with its words', () => {
    expect(linkTypeWord(MODEL_KEY_LINK_TYPE)).toBe(MODEL_KEY_LINK_TYPE);
    expect(linkTypeWord(MODEL_LINK_TYPE)).toBe(MODEL_LINK_TYPE);
    expect(PUSH_TAPS_COPY.link[MODEL_KEY_LINK_TYPE]).toBe('Model key');
    expect(PUSH_TAPS_COPY.link[MODEL_LINK_TYPE]).toBe('Model');
  });
});
