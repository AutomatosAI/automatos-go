// A refused call and its one more try (token-retry.ts), through the real client and every kind of
// call it makes: a new token is asked for and the call sent once more; only a provider with no
// other token ends the session; a server that refuses the new one too is at fault, not the person.
// And the wait for a token has an end of its own, whatever the provider does.

import { describe, expect, it, vi } from 'vitest';

import type { TokenOptions } from '../auth-headers';
import { createApiClient, type ApiClient, type ApiClientOptions } from '../client';
import { ApiError, isAbortError, userMessage } from '../errors';
import type { Route } from '../routes';
import { API_ERROR_COPY } from '../strings';
import type { TransportRequest } from '../transport-types';
import { SERVER, fakeTransport, jsonReply, reply, type FakeTransport } from './fake-transport';

const APPROVE: Route = { method: 'POST', path: '/api/approvals' };
const FILE_URL = `${SERVER.apiUrl}/api/documents/generated/q3.pdf`;
const OLD = 'old.session.jwt';
const NEW = 'new.session.jwt';
const CAP_MS = 10;
const never = () => new Promise<never>(() => undefined);

type Refuses = (request: TransportRequest) => boolean;
const bearerIs = (token: string): Refuses => {
  return ({ headers }) => headers.Authorization === `Bearer ${token}`;
};

/** A server that answers 401 to the requests `refuses` names, and 204 to the rest. */
function serverRefusing(refuses: Refuses, code?: string): FakeTransport {
  const refusal = { detail: code ? { code } : 'Invalid token' };
  return fakeTransport((request) => (refuses(request) ? jsonReply(401, refusal) : reply(204)));
}

/** The provider: its kept token, and what it makes when asked for a fresh one. */
function tokens(fresh: () => Promise<string | null>) {
  return vi.fn(async (options?: TokenOptions) => (options?.fresh ? fresh() : OLD));
}

function clientOver(transport: FakeTransport, overrides: Partial<ApiClientOptions> = {}) {
  const onAuthExpired = vi.fn();
  const client = createApiClient({
    server: SERVER,
    getToken: tokens(async () => NEW),
    getWorkspaceId: () => 'ws-1',
    transport,
    onAuthExpired,
    tokenTimeoutMs: CAP_MS,
    ...overrides,
  });
  return { client, onAuthExpired };
}

const bearers = (transport: FakeTransport) =>
  transport.calls.map(({ headers }) => headers.Authorization);

async function failureOf(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => {
      throw new Error('expected the call to fail');
    },
    (caught: unknown) => caught,
  );
}

type Call = (client: ApiClient, signal?: AbortSignal) => Promise<unknown>;
const CALLS: readonly (readonly [string, Call])[] = [
  [
    'request',
    (client, signal) => client.request(APPROVE, { body: { decision: 'approve' }, signal }),
  ],
  ['stream', (client, signal) => client.stream(APPROVE, { body: { message: 'hi' }, signal })],
  ['binary', (client, signal) => client.binary(APPROVE, { body: { text: 'hi' }, signal })],
  ['file', (client, signal) => client.file(FILE_URL, { signal })],
];

describe.each(CALLS)('a refused %s', (_name, call) => {
  it('is sent once more with a new token, and nobody is signed out', async () => {
    const transport = serverRefusing(bearerIs(OLD));
    const { client, onAuthExpired } = clientOver(transport);
    await call(client);
    expect(bearers(transport)).toEqual([`Bearer ${OLD}`, `Bearer ${NEW}`]);
    const [first, second] = transport.calls;
    expect(second).toMatchObject({ url: first?.url, method: first?.method });
    expect(second?.body).toBe(first?.body);
    expect(second?.signal).not.toBe(first?.signal);
    expect(onAuthExpired).not.toHaveBeenCalled();
  });

  it("refused with the new token too is the server's fault: no third try, no sign-out", async () => {
    const transport = serverRefusing(() => true, 'no_keys');
    const { client, onAuthExpired } = clientOver(transport);
    const error = await failureOf(call(client));
    expect(error).toMatchObject({ kind: 'server', status: 401, code: 'no_keys' });
    expect(userMessage(error)).toBe(API_ERROR_COPY.server);
    expect(transport.calls).toHaveLength(2);
    expect(onAuthExpired).not.toHaveBeenCalled();
  });

  it.each([
    ['none (signed out)', null],
    ['the same one again (a paired phone)', OLD],
  ])('ends the session when the provider has %s', async (_what, answer) => {
    const transport = serverRefusing(() => true, 'device_revoked');
    const getToken = tokens(async () => answer);
    const { client, onAuthExpired } = clientOver(transport, { getToken });
    const error = await failureOf(call(client));
    expect(error).toMatchObject({ kind: 'auth', status: 401, code: 'device_revoked' });
    expect(transport.calls).toHaveLength(1);
    expect(onAuthExpired).toHaveBeenCalledTimes(1);
    expect(onAuthExpired).toHaveBeenCalledWith(error);
  });

  it.each([
    ['before the refusal came', 'refusal'],
    ['while the new token was made', 'fresh'],
  ])('is never sent as somebody who signed in %s, and says nothing of them', async (_when, at) => {
    let session: string | null = 'sess_1';
    const signIn = (step: string) => {
      if (step === at) session = 'sess_2';
    };
    const transport = serverRefusing((request) => {
      signIn('refusal');
      return bearerIs(OLD)(request);
    });
    const getToken = tokens(async () => {
      signIn('fresh');
      return NEW;
    });
    const { client, onAuthExpired } = clientOver(transport, {
      getToken,
      getSessionId: () => session,
    });
    expect(await failureOf(call(client))).toMatchObject({ kind: 'auth', status: 401 });
    expect(session).toBe('sess_2');
    expect(bearers(transport)).toEqual([`Bearer ${OLD}`]);
    expect(onAuthExpired).not.toHaveBeenCalled();
  });

  it('is never sent when the provider does not answer: the network, at the cap', async () => {
    const transport = serverRefusing(() => false);
    const { client } = clientOver(transport, { getToken: never });
    const error = await failureOf(call(client));
    expect(error).toMatchObject({ kind: 'network' });
    expect(String((error as ApiError).cause)).toContain(`no answer within ${CAP_MS} ms`);
    expect(transport.calls).toHaveLength(0);
  });

  it("is never sent once the caller has gone: the caller's abort", async () => {
    const transport = serverRefusing(() => false);
    const controller = new AbortController();
    const { client } = clientOver(transport, { getToken: never, tokenTimeoutMs: undefined });
    const failed = failureOf(call(client, controller.signal));
    controller.abort();
    expect(isAbortError(await failed)).toBe(true);
    expect(transport.calls).toHaveLength(0);
  });
});

describe('when the provider cannot make a new token', () => {
  it('and says why, the call fails with its reason and the client reports nothing', async () => {
    const reasons = [
      [new Error('offline'), 'network'],
      [new ApiError('auth'), 'auth'],
    ] as const;
    for (const [reason, kind] of reasons) {
      const transport = serverRefusing(() => true);
      const getToken = tokens(() => Promise.reject(reason));
      const { client, onAuthExpired } = clientOver(transport, { getToken });
      expect(await failureOf(client.request(APPROVE))).toMatchObject({ kind });
      expect(transport.calls).toHaveLength(1);
      expect(onAuthExpired).not.toHaveBeenCalled();
    }
  });

  it('and never answers, the call is the network at the cap, and nobody is signed out', async () => {
    const transport = serverRefusing(() => true);
    const { client, onAuthExpired } = clientOver(transport, { getToken: tokens(never) });
    expect(await failureOf(client.request(APPROVE))).toMatchObject({ kind: 'network' });
    expect(transport.calls).toHaveLength(1);
    expect(onAuthExpired).not.toHaveBeenCalled();
  });
});

describe('the session a call began in', () => {
  it('still open, the call is sent again', async () => {
    const transport = serverRefusing(bearerIs(OLD));
    const { client } = clientOver(transport, { getSessionId: () => 'sess_1' });
    await client.request(APPROVE);
    expect(bearers(transport)).toEqual([`Bearer ${OLD}`, `Bearer ${NEW}`]);
  });

  it('over, with nobody signed in since: the session has ended', async () => {
    let session: string | null = 'sess_1';
    const transport = serverRefusing(() => {
      session = null;
      return true;
    });
    const { client, onAuthExpired } = clientOver(transport, {
      getToken: tokens(async () => null),
      getSessionId: () => session,
    });
    expect(await failureOf(client.request(APPROVE))).toMatchObject({ kind: 'auth', status: 401 });
    expect(transport.calls).toHaveLength(1);
    expect(onAuthExpired).toHaveBeenCalledTimes(1);
  });
});

describe('what is not a refused token', () => {
  it.each([403, 404, 409, 429, 500, 503])('a %s is never sent again', async (status) => {
    const transport = fakeTransport(() => reply(status));
    const { client, onAuthExpired } = clientOver(transport);
    expect(await failureOf(client.request(APPROVE))).toMatchObject({ status });
    expect(transport.calls).toHaveLength(1);
    expect(onAuthExpired).not.toHaveBeenCalled();
  });

  it('a second try that fails another way is that failure', async () => {
    const transport = fakeTransport((request) => reply(bearerIs(OLD)(request) ? 401 : 503));
    const { client } = clientOver(transport);
    const error = await failureOf(client.request(APPROVE));
    expect(error).toMatchObject({ kind: 'server', status: 503 });
  });

  it('a bad path parameter stays a TypeError, before a token is asked for', async () => {
    const getToken = tokens(async () => NEW);
    const { client } = clientOver(
      serverRefusing(() => false),
      { getToken },
    );
    await expect(client.request({ method: 'GET', path: '/api/chat/{chatId}' })).rejects.toThrow(
      TypeError,
    );
    expect(getToken).not.toHaveBeenCalled();
  });
});

describe('headersFor', () => {
  it('gives up at the cap too: the network', async () => {
    const { client } = clientOver(
      serverRefusing(() => false),
      { getToken: never },
    );
    expect(await failureOf(client.headersFor(FILE_URL))).toMatchObject({ kind: 'network' });
  });
});
