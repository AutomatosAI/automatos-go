// A call and its token (D-ONE-CLIENT): every call the client makes asks the provider for a token, is
// sent with it, and has one more try when the server refuses it (401). Only the provider says a
// session is over: a server also answers 401 when a token ran out on the way, or when it could not
// check one, and neither is a reason to sign a person out. So a refused call asks the provider for
// a token made now:
//   - none, or the same one again (a paired phone's, or signed out): the refusal stands, and the
//     client's onAuthExpired hears it;
//   - a new one: the call is sent once more with it, under a deadline of its own. Refused again, it
//     is the server's fault ('server', its 401 and code kept) and nobody is signed out: the
//     provider vouched for the session a moment ago;
//   - it cannot say (no connection, its own refusal): that failure is the call's. A provider that
//     says the session is over has told its onExpired listeners itself.
// A call belongs to the session it began in: refused once somebody has signed in since, it is never
// sent as them, and their session does not hear of it.
// A write is as safe to send again as a read: the server checks the token before the route runs, so
// a refused call has done nothing.

import { resolveToken, type SessionIdGetter, type TokenGetter } from './auth-headers';
import { ApiError, isApiError } from './errors';

const UNAUTHORIZED = 401;

export type TokenPort = {
  readonly getToken: TokenGetter;
  /** The session a token asked for now would be of; null signed out. None: it has only the one. */
  readonly getSessionId?: SessionIdGetter;
  /** How long each ask may take (TOKEN_TIMEOUT_MS when not given). */
  readonly tokenTimeoutMs?: number;
  /** The session's token was refused and the provider has no other. */
  readonly expired: (token: string | null, error: ApiError) => void;
};

/** The server's 401: an 'auth' the app raised itself (an unusable token) has no status. */
function isRefusal(error: unknown): error is ApiError {
  return isApiError(error) && error.kind === 'auth' && error.status === UNAUTHORIZED;
}

/** Sent again with a token made a moment ago: a second refusal is the server's fault. */
async function sendAgain<T>(attempt: (token: string) => Promise<T>, token: string): Promise<T> {
  try {
    return await attempt(token);
  } catch (error) {
    if (!isRefusal(error)) throw error;
    throw new ApiError('server', { status: error.status, code: error.code, cause: error });
  }
}

/** Answers whether somebody has signed in since now. */
function sessionWatch({ getSessionId }: TokenPort): () => boolean {
  if (!getSessionId) return () => false;
  const began = getSessionId();
  return () => {
    const current = getSessionId();
    return current !== null && current !== began;
  };
}

/** Runs `attempt` with the provider's token, and once more with a new one if it is refused. */
export async function withToken<T>(
  port: TokenPort,
  signal: AbortSignal | undefined,
  attempt: (token: string | null) => Promise<T>,
): Promise<T> {
  const wait = { signal, timeoutMs: port.tokenTimeoutMs };
  const anotherSession = sessionWatch(port);
  const token = await resolveToken(port.getToken, wait);
  try {
    return await attempt(token);
  } catch (error) {
    if (!isRefusal(error) || anotherSession()) throw error;
    const fresh = await resolveToken(port.getToken, { ...wait, fresh: true });
    if (anotherSession()) throw error;
    if (fresh !== null && fresh !== token) return sendAgain(attempt, fresh);
    port.expired(token, error);
    throw error;
  }
}
