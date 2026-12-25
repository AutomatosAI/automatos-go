// The hosted sign-in provider (D-AUTH-PROVIDER): Clerk's session behind the AuthProvider seam. Pure
// over a port (AuthRoot.tsx adapts @clerk/expo's useAuth to it), so its contract runs in vitest.
//
// getToken asks for the "mobile" JWT template and only that one (D39, src/auth/config.ts); it never
// retries without a template. Clerk only calls the template endpoint for a live session (signed
// out, getToken answers null without a request), so a 404 there means the server's Clerk has no
// "mobile" template yet: an auth error whose words say sign-in is not set up for Automatos Go on
// this server. A 401 means Clerk no longer accepts the session: the expiry signal hears it. Every
// failure leaves as an ApiError of the taxonomy (src/api/errors.ts).
//
// Asked for a fresh token (the server refused the last, src/api/token-retry.ts), it has Clerk make
// one, past the copy Clerk keeps: Clerk alone says whether a hosted session is over. Calls refused
// together share the one being made.

import { z } from 'zod';

import type { TokenOptions } from '../../api/auth-headers';
import { ApiError, APP_ERROR_CODES, isApiError } from '../../api/errors';
import type { SecureKeyRegistry } from '../../lib/secure-keys';
import { clearUserKeys } from '../../storage/secure-registry';
import { MOBILE_TOKEN_TEMPLATE } from '../config';
import type { ExpirySignal } from './expiry';
import type { AuthProvider } from './types';

const NOT_FOUND = 404;
const UNAUTHORIZED = 401;

type ClerkTokenOptions = { readonly template: string; readonly skipCache?: true };

const TOKEN_OPTIONS: ClerkTokenOptions = Object.freeze({ template: MOBILE_TOKEN_TEMPLATE });
const FRESH_TOKEN_OPTIONS: ClerkTokenOptions = Object.freeze({ ...TOKEN_OPTIONS, skipCache: true });

/** What the provider needs of @clerk/expo: useAuth's two calls, and the session Clerk is in. */
export type ClerkSessionPort = {
  readonly getToken: (options: ClerkTokenOptions) => Promise<string | null>;
  /** Clerk's active session now, not the last render's; null when signed out. */
  readonly getSessionId: () => string | null;
  readonly signOut: () => Promise<void>;
};

export type ClerkProviderDeps = {
  readonly expiry: ExpirySignal;
  /**
   * Sign-out deletes every keychain item that is the person's (src/storage/secure-registry.ts
   * clearUserKeys), never the encrypted store's key or the install id.
   */
  readonly secureKeys: Pick<SecureKeyRegistry, 'keys' | 'remove'>;
};

/** A ClerkAPIResponseError carries the FAPI status; a ClerkRuntimeError (offline) has none. */
const ClerkFailureSchema = z.object({ status: z.number().int() });

function statusOf(error: unknown): number | undefined {
  const parsed = ClerkFailureSchema.safeParse(error);
  return parsed.success ? parsed.data.status : undefined;
}

/** Clerk unreachable: network; Clerk refusing the session: auth; any other refusal: server. */
function clerkFailure(error: unknown): ApiError {
  if (isApiError(error)) return error;
  const status = statusOf(error);
  if (status === undefined) return new ApiError('network', { cause: error });
  return new ApiError(status === UNAUTHORIZED ? 'auth' : 'server', { cause: error });
}

function tokenFailure(error: unknown, expiry: ExpirySignal): ApiError {
  const status = statusOf(error);
  if (status === NOT_FOUND) {
    return new ApiError('auth', { code: APP_ERROR_CODES.signInNotSetUp, cause: error });
  }
  if (status === UNAUTHORIZED) expiry.notify();
  return clerkFailure(error);
}

/** One ask in flight at a time: whoever asks meanwhile gets its answer. forget() ends the sharing. */
function shared(ask: () => Promise<string | null>) {
  let running: Promise<string | null> | undefined;
  return Object.freeze({
    ask: (): Promise<string | null> => {
      if (running) return running;
      const mine = ask().finally(() => {
        if (running === mine) running = undefined;
      });
      running = mine;
      return mine;
    },
    forget: () => {
      running = undefined;
    },
  });
}

export function createClerkProvider(
  clerk: ClerkSessionPort,
  { expiry, secureKeys }: ClerkProviderDeps,
): AuthProvider {
  const ask = async (options: ClerkTokenOptions): Promise<string | null> => {
    try {
      return await clerk.getToken(options);
    } catch (error) {
      throw tokenFailure(error, expiry);
    }
  };
  const fresh = shared(() => ask(FRESH_TOKEN_OPTIONS));
  return Object.freeze({
    kind: 'clerk' as const,
    getToken: (options?: TokenOptions) => (options?.fresh ? fresh.ask() : ask(TOKEN_OPTIONS)),
    getSessionId: clerk.getSessionId,
    /** Clerk first (it still needs its client item); the person's items go only once it is done. */
    signOut: async () => {
      // a token still being made is this session's: the next one never shares it
      fresh.forget();
      try {
        await clerk.signOut();
      } catch (error) {
        throw clerkFailure(error);
      }
      // nor one asked for while Clerk was signing out
      fresh.forget();
      await clearUserKeys(secureKeys);
    },
    onExpired: expiry.subscribe,
  });
}
