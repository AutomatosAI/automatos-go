// The two headers every call carries (D-ONE-CLIENT): `Authorization: Bearer <token>` from the active
// sign-in provider and `X-Workspace-ID` once the workspace is known. The client sends them, and
// headersFor(url) hands the same pair to a native load that cannot go through the client's fetch
// (an expo-image source), and only for an address on the client's own server (url.ts isOnServer,
// the test the transfer module uses): for any other address, nothing. Signed out, there are none:
// a workspace id without a credential means nothing to the server.
//
// The provider's token is waited for under its own cap (TOKEN_TIMEOUT_MS), and the caller's abort
// ends the wait: a provider that cannot answer (Clerk offline retries for minutes) is a network
// failure while the person is still looking, and nothing is sent once it has been given up.

import { logger } from '../lib/logger';
import { TOKEN_TIMEOUT_MS } from './config';
import { callFailure, startDeadline } from './deadline';
import { abortError, ApiError } from './errors';
import { isOnServer } from './url';

export const AUTHORIZATION_HEADER = 'Authorization';
export const WORKSPACE_HEADER = 'X-Workspace-ID';

export type TokenOptions = {
  /** One made now, never the provider's kept copy: the server has just refused the last. */
  readonly fresh?: boolean;
};
export type TokenGetter = (options?: TokenOptions) => Promise<string | null>;
export type SessionIdGetter = () => string | null;
export type WorkspaceIdGetter = () => string | null;
export type AuthHeaders = Readonly<Record<string, string>>;

/** Visible ASCII, no spaces: anything else (CR, LF) could split or forge a header. */
const HEADER_SAFE = /^[\x21-\x7E]+$/;

export type TokenWait = TokenOptions & {
  /** The caller's: aborted, the wait ends with an AbortError. */
  readonly signal?: AbortSignal;
  /** TOKEN_TIMEOUT_MS when not given. */
  readonly timeoutMs?: number;
};

/** Rejects once `signal` aborts; never settles otherwise. */
function untilAborted(signal: AbortSignal): Promise<never> {
  return new Promise<never>((_resolve, reject) => {
    if (signal.aborted) reject(abortError());
    else signal.addEventListener('abort', () => reject(abortError()));
  });
}

/**
 * The provider's token, or the end of the wait for it: the cap is a network failure, the caller's
 * abort an AbortError, and a getter that fails without an ApiError of its own is the network.
 */
export async function resolveToken(
  getToken: TokenGetter,
  { signal, fresh = false, timeoutMs = TOKEN_TIMEOUT_MS }: TokenWait = {},
): Promise<string | null> {
  const deadline = startDeadline(timeoutMs, signal);
  try {
    // the abort first: a caller already gone is never handed a token to send
    const gone = untilAborted(deadline.signal);
    return await Promise.race([gone, fresh ? getToken({ fresh }) : getToken()]);
  } catch (error) {
    throw callFailure(error, deadline, signal, timeoutMs);
  } finally {
    deadline.dispose();
  }
}

export function buildAuthHeaders(token: string | null, workspaceId: string | null): AuthHeaders {
  if (!token) return {};
  if (!HEADER_SAFE.test(token)) throw new ApiError('auth', { cause: new Error('unusable token') });
  const bearer = { [AUTHORIZATION_HEADER]: `Bearer ${token}` };
  if (!workspaceId) return bearer;
  if (!HEADER_SAFE.test(workspaceId)) {
    logger.warn('[api] workspace id is not header-safe; the server will resolve the workspace');
    return bearer;
  }
  return { ...bearer, [WORKSPACE_HEADER]: workspaceId };
}

/**
 * headersFor(url) over the same server, provider getToken and workspace the client uses: the
 * headers for an address on that server, and none for any other (no token is even asked for).
 */
export function createHeadersFor(
  apiUrl: string,
  getToken: TokenGetter,
  getWorkspaceId: WorkspaceIdGetter,
  timeoutMs?: number,
): (url: string) => Promise<AuthHeaders> {
  return async (url) => {
    if (!isOnServer(apiUrl, url)) return {};
    return buildAuthHeaders(await resolveToken(getToken, { timeoutMs }), getWorkspaceId());
  };
}
