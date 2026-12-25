import { describe, expect, it, vi } from 'vitest';

import {
  AUTHORIZATION_HEADER,
  buildAuthHeaders,
  createHeadersFor,
  resolveToken,
  WORKSPACE_HEADER,
} from '../auth-headers';
import { TOKEN_TIMEOUT_MS } from '../config';
import { ApiError, isAbortError } from '../errors';

describe('buildAuthHeaders', () => {
  it('gives the bearer and the workspace header', () => {
    expect(buildAuthHeaders('jwt.token', 'ws-1')).toEqual({
      [AUTHORIZATION_HEADER]: 'Bearer jwt.token',
      [WORKSPACE_HEADER]: 'ws-1',
    });
    expect(AUTHORIZATION_HEADER).toBe('Authorization');
    expect(WORKSPACE_HEADER).toBe('X-Workspace-ID');
  });

  it('gives only the bearer until the workspace is known', () => {
    expect(buildAuthHeaders('jwt.token', null)).toEqual({ Authorization: 'Bearer jwt.token' });
  });

  it('gives none when signed out, even with a workspace id', () => {
    expect(buildAuthHeaders(null, 'ws-1')).toEqual({});
    expect(buildAuthHeaders('', 'ws-1')).toEqual({});
  });

  it('refuses a token with a space, CR or LF', () => {
    for (const token of ['two words', 'a\r\nX-Injected: 1', 'tab\there']) {
      expect(() => buildAuthHeaders(token, null)).toThrow(ApiError);
    }
  });

  it('drops a workspace id that is not header-safe, keeping the bearer', () => {
    expect(buildAuthHeaders('jwt.token', 'ws\r\nX-Injected: 1')).toEqual({
      Authorization: 'Bearer jwt.token',
    });
  });
});

describe('resolveToken', () => {
  it('keeps an ApiError from the provider and wraps anything else as network', async () => {
    await expect(resolveToken(() => Promise.reject(new ApiError('auth')))).rejects.toMatchObject({
      kind: 'auth',
    });
    await expect(resolveToken(() => Promise.reject(new Error('offline')))).rejects.toMatchObject({
      kind: 'network',
    });
  });

  it('asks for a fresh token only when told to', async () => {
    const getToken = vi.fn(async () => 'jwt.token');
    expect(await resolveToken(getToken)).toBe('jwt.token');
    expect(await resolveToken(getToken, { fresh: true })).toBe('jwt.token');
    expect(getToken.mock.calls).toEqual([[], [{ fresh: true }]]);
  });

  it('gives up at its cap, ten seconds unless told, and drops an answer that comes later', async () => {
    vi.useFakeTimers();
    try {
      let answer: (token: string) => void = () => undefined;
      const late = new Promise<string>((resolve) => {
        answer = resolve;
      });
      const waited = resolveToken(() => late).catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(TOKEN_TIMEOUT_MS - 1);
      const early = await Promise.race([waited, Promise.resolve('still waiting')]);
      expect(early).toBe('still waiting');
      await vi.advanceTimersByTimeAsync(1);
      expect(await waited).toMatchObject({ kind: 'network' });
      answer('too.late');
      expect(TOKEN_TIMEOUT_MS).toBe(10_000);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a provider that fails after the wait is over leaves nothing unhandled', async () => {
    let fail: (error: Error) => void = () => undefined;
    const late = new Promise<string>((_resolve, reject) => {
      fail = reject;
    });
    const waited = resolveToken(() => late, { timeoutMs: 1 });
    await expect(waited).rejects.toMatchObject({ kind: 'network' });
    // vitest fails the run on an unhandled rejection
    fail(new Error('offline, at last'));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  it("ends with the caller's abort, before or during the wait, even with a token in hand", async () => {
    const gone = new AbortController();
    gone.abort();
    const before = resolveToken(async () => 'jwt.token', { signal: gone.signal });
    expect(isAbortError(await before.catch((error: unknown) => error))).toBe(true);
    const leaving = new AbortController();
    const during = resolveToken(() => new Promise(() => undefined), { signal: leaving.signal });
    leaving.abort();
    expect(isAbortError(await during.catch((error: unknown) => error))).toBe(true);
  });
});

describe('createHeadersFor', () => {
  const API = 'https://api.example.test';

  it('asks the provider each time, so a refreshed token is used', async () => {
    let token: string | null = 'first';
    const headersFor = createHeadersFor(
      API,
      async () => token,
      () => 'ws-1',
    );
    expect(await headersFor(`${API}/x`)).toEqual({
      Authorization: 'Bearer first',
      'X-Workspace-ID': 'ws-1',
    });
    token = null;
    expect(await headersFor(`${API}/x`)).toEqual({});
  });

  it('gives nothing for another host, a look-alike, another scheme or a relative address', async () => {
    const headersFor = createHeadersFor(
      API,
      async () => 'tok',
      () => 'ws-1',
    );
    for (const url of [
      'https://elsewhere.example.test/x',
      'https://api.example.test.evil.example/x',
      'https://api.example.testx/x',
      'http://api.example.test/x',
      '/x',
      'api.example.test/x',
    ]) {
      expect(await headersFor(url), url).toEqual({});
    }
  });
});
