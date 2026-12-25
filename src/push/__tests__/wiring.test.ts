// One session's push, wired (US-014g): the session's two views (registration, responses) and its
// key, the registrar that reports every run's outcome to PushRoot, and pushWiringFor over fakes —
// ONE handled store shared by the responses and the teardown, the clock in seconds for the
// signature, the ask through the port's permission request (badge included), a refresh that
// invalidates the needs-you and questions families, and a registrar bound to this server and
// workspace that waits at 'ask' until a person's tap, sending nothing. Then a push handled from the
// launch on, with the workspace the shell's bootstrap read and no workspace named anywhere else: a
// tap opens its record, a Mission plan's opens its chat with its plan's sheet over it, a Reply is
// sent, another workspace's push is not followed.

import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AuthProvider } from '../../auth/providers/types';
import { SERVER, fakeTransport, jsonReply } from '../../api/__tests__/fake-transport';
import { createQueryClient } from '../../api/query-client';
import { queryKeys } from '../../api/query-keys';
import { createLaunchClient } from '../../app-state/launch-client';
import { launchBootstrap } from '../../app-state/session-cache';
import { routes } from '../../navigation/routes';
import { createWorkspaceIdRegistry } from '../../session/workspace-ids';
import { DEFAULT_ACTION_ID, REPLY_ACTION_ID } from '../config';
import { handleResponse } from '../inbound/handler';
import { inboxRoute } from '../nav';
import type { RegistrationOutcome } from '../registration/register';
import type { Registrar } from '../registration/registrar';
import {
  registrationSessionOf,
  responseSessionOf,
  sessionKeyOf,
  type PushSession,
} from '../session';
import { pushQueryKeys } from '../query-keys';
import { PUSH_ACTION_COPY } from '../strings';
import { pushWiringFor, reportingRegistrar, type PushNatives } from '../wiring';
import { DEVICE_ID, WS, sent } from './data-fixtures';
import {
  ANSWER_PATH,
  CARD_CHAT_ID,
  QUESTION_FIELDS,
  READ_PATH,
  REPLY_TEXT,
  REVIEW_FIELDS,
  answeredWith,
  memoryStorage,
  nodeSha256,
  phoneRecord,
  readOk,
  response,
  scripted,
  signed,
  type Script,
} from './handler-fixtures';
import {
  GRANTED,
  INSTALL_ID,
  ORIGIN,
  OTHER_WORKSPACE,
  T0,
  UNDETERMINED,
  facts,
  holding,
  setup,
  storedRecord,
} from './registration-fixtures';

// The registration fixtures build the real key store over a fake SecureStore.
vi.mock('expo-secure-store', () => ({ AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 7 }));

const provider: AuthProvider = {
  kind: 'clerk',
  getToken: async () => null,
  signOut: async () => undefined,
  onExpired: () => () => undefined,
};

const SESSION: PushSession = Object.freeze({
  serverOrigin: ORIGIN,
  serverName: 'Automatos',
  source: 'hosted',
  getInstallId: async () => INSTALL_ID,
  pushExpo: true,
  capabilities: Object.freeze(['push', 'digest']),
  provider,
});

const OUTCOME: RegistrationOutcome = Object.freeze({
  step: 'none',
  status: Object.freeze({ kind: 'ask' }),
  facts: facts(),
});

afterEach(() => vi.restoreAllMocks());

describe("the session's views", () => {
  it('registration: this server and workspace, the push capability and push.expo', () => {
    expect(registrationSessionOf(SESSION, WS)).toEqual({
      source: 'hosted',
      serverOrigin: ORIGIN,
      workspaceId: WS,
      capabilityPush: true,
      pushExpo: true,
      getInstallId: SESSION.getInstallId,
    });
    const own = { ...SESSION, source: 'own' as const, capabilities: ['digest'], pushExpo: false };
    expect(registrationSessionOf(own, WS)).toMatchObject({
      source: 'own',
      capabilityPush: false,
      pushExpo: false,
    });
  });

  it('a rebuilt session with the same server and gates keeps its key; a change makes another', () => {
    const rebuilt = {
      ...SESSION,
      capabilities: ['digest', 'push'],
      getInstallId: async () => INSTALL_ID,
    };
    expect(sessionKeyOf(rebuilt)).toBe(sessionKeyOf(SESSION));
    expect(sessionKeyOf({ ...SESSION, pushExpo: false })).not.toBe(sessionKeyOf(SESSION));
    expect(sessionKeyOf({ ...SESSION, capabilities: ['digest'] })).not.toBe(sessionKeyOf(SESSION));
    expect(sessionKeyOf({ ...SESSION, source: 'own' })).not.toBe(sessionKeyOf(SESSION));
    expect(sessionKeyOf({ ...SESSION, serverOrigin: 'https://own.example.test' })).not.toBe(
      sessionKeyOf(SESSION),
    );
  });

  it('responses: the workspace and role read when a response arrives', () => {
    let workspaceId: string | null = WS;
    const view = responseSessionOf(
      SESSION,
      () => workspaceId,
      () => 'editor',
    );
    expect(view.serverOrigin).toBe(ORIGIN);
    workspaceId = null;
    expect(view.workspaceId()).toBeNull();
    expect(view.role()).toBe('editor');
  });
});

function fakeRegistrar(answer: RegistrationOutcome | null): Registrar {
  return {
    run: vi.fn(async () => answer),
    latest: () => answer,
    close: vi.fn(async () => undefined),
    exclusive: <T>(task: () => Promise<T>) => task(),
  };
}

describe('reportingRegistrar', () => {
  it('reports each run, passes its options and outcome on, and shares latest, close and exclusive', async () => {
    const inner = fakeRegistrar(OUTCOME);
    const report = vi.fn();
    const registrar = reportingRegistrar(inner, report);
    expect(await registrar.run({ force: true })).toBe(OUTCOME);
    expect(inner.run).toHaveBeenCalledWith({ force: true });
    expect(report).toHaveBeenCalledWith(OUTCOME);
    expect(registrar.latest()).toBe(OUTCOME);
    await registrar.close();
    expect(inner.close).toHaveBeenCalledTimes(1);
    expect(registrar.exclusive).toBe(inner.exclusive);
    expect(await registrar.exclusive(async () => 'done')).toBe('done');
    expect(report).toHaveBeenCalledTimes(1);
  });

  it('reports nothing for a run that answered nothing; a report that throws changes nothing', async () => {
    const quiet = vi.fn();
    expect(await reportingRegistrar(fakeRegistrar(null), quiet).run()).toBeNull();
    expect(quiet).not.toHaveBeenCalled();
    const throwing = reportingRegistrar(fakeRegistrar(OUTCOME), () => {
      throw new Error('unmounted');
    });
    expect(await throwing.run()).toBe(OUTCOME);
  });
});

function wired(permission = UNDETERMINED) {
  const env = setup({ permission });
  const storage = memoryStorage();
  const requests: unknown[] = [];
  const port = {
    ...env.deps.port,
    requestPermissionsAsync: async (request: unknown) => {
      requests.push(request);
      return GRANTED;
    },
  } as unknown as PushNatives['port'];
  const natives: PushNatives = {
    port,
    store: env.keys.store,
    storage: () => storage,
    device: env.device.source,
    sha256: nodeSha256,
    now: () => T0 + 999,
  };
  const invalidateQueries = vi.fn(async () => undefined);
  const outcomes: RegistrationOutcome[] = [];
  const wiring = pushWiringFor(
    {
      session: SESSION,
      workspaceId: WS,
      role: () => 'editor',
      client: env.api.client,
      queryClient: { invalidateQueries },
      currentRoute: () => '/',
      onOutcome: (outcome) => void outcomes.push(outcome),
    },
    natives,
  );
  return { env, wiring, requests, invalidateQueries, outcomes };
}

describe('pushWiringFor', () => {
  it('shares ONE handled store between the responses and the teardown', () => {
    const { wiring } = wired();
    expect(wiring.responses.handled.claim('a|open')).toBe(true);
    expect(wiring.responses.handled.claim('a|open')).toBe(false);
    wiring.teardown.handled.clear();
    expect(wiring.responses.handled.claim('a|open')).toBe(true);
    expect(wiring.teardown.prompt).toBe(wiring.prompt);
  });

  it('reads the clock in epoch seconds and binds the response session', () => {
    const { wiring } = wired();
    expect(wiring.responses.nowSeconds()).toBe(T0 / 1000);
    expect(wiring.incoming.nowSeconds()).toBe(T0 / 1000);
    expect(wiring.responses.session.serverOrigin).toBe(ORIGIN);
    expect(wiring.responses.session.workspaceId()).toBe(WS);
    expect(wiring.incoming.currentRoute()).toBe('/');
  });

  it('a refresh invalidates the needs-you and questions families, and the inbox', async () => {
    const { wiring, invalidateQueries } = wired();
    wiring.incoming.refresh();
    wiring.responses.refresh?.();
    // each refresh: the two families (one predicate) and the inbox (its key)
    expect(invalidateQueries).toHaveBeenCalledTimes(4);
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: pushQueryKeys.inbox() });
    const [[filters]] = invalidateQueries.mock.calls as unknown as [
      [{ predicate: (query: { queryKey: readonly unknown[] }) => boolean }],
    ];
    expect(filters.predicate({ queryKey: queryKeys.needsYou() })).toBe(true);
    expect(filters.predicate({ queryKey: queryKeys.questions() })).toBe(true);
    expect(filters.predicate({ queryKey: queryKeys.board() })).toBe(false);
  });

  it('asks the OS through the port, for alerts, the badge and sounds', async () => {
    const { wiring, requests } = wired();
    expect(await wiring.askPermission()).toBe('granted');
    expect(requests).toEqual([{ ios: { allowAlert: true, allowBadge: true, allowSound: true } }]);
  });

  it("registers in this server and workspace: at 'ask' it sends nothing and reports the status", async () => {
    const { wiring, env, outcomes } = wired();
    const outcome = await wiring.registrar.run();
    expect(outcome?.status).toEqual({ kind: 'ask' });
    expect(outcomes).toEqual([outcome]);
    expect(env.api.routes()).toEqual([]);
    expect(env.device.state.tokenReads).toBe(0);
  });

  it('binds the leave and the leftover check to this server, workspace and client (US-014i)', async () => {
    const { wiring, env } = wired();
    await env.keys.store.save(storedRecord());
    expect(await wiring.clearLeftover()).toBe(false);
    await wiring.leave();
    expect(env.api.routes()).toEqual([`DELETE /api/v1/mobile/devices/${DEVICE_ID}`]);
    expect(await env.keys.store.load()).toBeNull();
    // the registrar is closed: a resume after the leave sends nothing
    await wiring.registrar.run();
    expect(env.api.calls).toHaveLength(1);
  });
});

const TICKET_PATH = '/api/v1/tasks/8812';
const MISSION_ID = '0d9f2c51-7a43-4b8e-9c61-2e5f7a1b3c4d';
/** A Mission plan's push (mission_plan_ready): its link names the Mission. */
const PLAN_FIELDS = { ...REVIEW_FIELDS, link_type: 'mission', link_id: MISSION_ID };

/**
 * The phone from its launch to a push, as the shell does it: this server's own workspace-id holder,
 * the launch's bootstrap over it, then push wired for the workspace the bootstrap read. What was
 * asked of the server is counted from after the launch.
 */
async function launched(script: Script = {}) {
  const transport = fakeTransport(
    scripted({
      'GET /api/workspaces/current': () =>
        jsonReply(200, { id: WS, name: 'Workspace', role: 'editor' }),
      [`POST ${READ_PATH}`]: readOk,
      ...script,
    }),
  );
  const ids = createWorkspaceIdRegistry().forServer(SERVER);
  const client = createLaunchClient({
    server: SERVER,
    clientAuth: { getToken: async () => 'jwt.token.value', onAuthExpired: () => undefined },
    workspaceIds: ids,
    transport,
  });
  const workspace = await launchBootstrap(client, createQueryClient(), { store: ids });
  const atLaunch = transport.calls.length;
  const env = setup({ stored: holding(phoneRecord()) });
  const storage = memoryStorage();
  const seen = { routes: [] as string[], toasts: [] as string[], dismissed: [] as string[] };
  const sheets: string[] = [];
  const { responses } = pushWiringFor(
    {
      session: SESSION,
      workspaceId: workspace.id,
      role: () => workspace.role,
      client,
      queryClient: { invalidateQueries: async () => undefined },
      currentRoute: () => '/',
      onOutcome: () => undefined,
      approvals: {
        offered: () => true,
        open: (id, kind = 'tool') => void sheets.push(`${kind} ${id}`),
      },
    },
    {
      port: {
        ...env.deps.port,
        dismissNotificationAsync: async (id: string) => void seen.dismissed.push(id),
      } as PushNatives['port'],
      store: env.keys.store,
      storage: () => storage,
      device: env.device.source,
      sha256: nodeSha256,
      now: () => T0,
    },
  );
  const deps = {
    ...responses,
    navigate: (route: string) => void seen.routes.push(route),
    notify: (message: string) => void seen.toasts.push(message),
  };
  const calls = () => transport.calls.slice(atLaunch);
  return {
    seen,
    sheets,
    handle: (tapped: unknown) => handleResponse(tapped, deps),
    requests: () => calls().map((call) => `${call.method} ${sent(call).path}`),
    workspacesSent: () => calls().map((call) => call.headers['X-Workspace-ID']),
  };
}

describe('a push handled in the workspace the launch read', () => {
  it("a tap on 'ready for review' opens its ticket: read once, its row marked read once", async () => {
    const phone = await launched({
      [`GET ${TICKET_PATH}`]: () => jsonReply(200, { id: 8812, status: 'review' }),
    });
    const outcome = await phone.handle(response(signed(REVIEW_FIELDS), DEFAULT_ACTION_ID));
    expect(outcome).toEqual({ route: routes.cc.ticket('8812') });
    expect(phone.seen.routes).toEqual([routes.cc.ticket('8812')]);
    expect(phone.sheets).toEqual([]);
    expect(phone.seen.toasts).toEqual([]);
    expect(phone.requests()).toEqual([`GET ${TICKET_PATH}`, `POST ${READ_PATH}`]);
    expect(phone.workspacesSent()).toEqual([WS, WS]);
  });

  it("a tap on 'Mission plan is ready' opens the chat it came from, its plan's sheet over it", async () => {
    const config = { origin_chat_id: CARD_CHAT_ID };
    const waiting = () => jsonReply(200, { id: MISSION_ID, state: 'awaiting_approval', config });
    const phone = await launched({ [`GET /api/missions/${MISSION_ID}`]: waiting });
    await phone.handle(response(signed(PLAN_FIELDS), DEFAULT_ACTION_ID));
    expect(phone.seen.routes).toEqual([routes.chat(CARD_CHAT_ID)]);
    expect(phone.sheets).toEqual([`plan ${MISSION_ID}`]);
  });

  it('a Reply from the lock screen sends its answer, once', async () => {
    const phone = await launched({ [`POST ${ANSWER_PATH}`]: answeredWith(REPLY_TEXT) });
    const reply = response(signed(QUESTION_FIELDS), REPLY_ACTION_ID, { userText: REPLY_TEXT });
    expect(await phone.handle(reply)).toEqual({
      route: routes.cc.questions,
      toast: 'Answered #0419.',
    });
    expect(phone.requests()).toEqual([`POST ${ANSWER_PATH}`, `POST ${READ_PATH}`]);
    expect(await phone.handle(reply)).toBeNull();
    expect(phone.requests()).toHaveLength(2);
  });

  it('a push signed for another workspace is not followed: the inbox, its line, nothing sent', async () => {
    const phone = await launched();
    const theirs = signed({ ...REVIEW_FIELDS, workspace_id: OTHER_WORKSPACE });
    expect(await phone.handle(response(theirs, DEFAULT_ACTION_ID))).toEqual({
      route: inboxRoute(),
      toast: PUSH_ACTION_COPY.otherWorkspace,
    });
    expect(phone.requests()).toEqual([]);
  });
});
