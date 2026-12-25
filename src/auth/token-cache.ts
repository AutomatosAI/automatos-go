// Clerk's token cache (US-005a, release audit 20 Oct): @clerk/expo keeps its client JWT here between
// launches. Every item goes through the app's secure-key registry (src/lib/secure-keys.ts), which
// writes it with the keychain's options (this phone only, after first unlock; secure-store.ts) and
// names its key in the ONE index item first, so sign-out and a reinstall wipe can always find it.
//
// Clerk calls saveToken inside every one of its requests, so a keychain failure is logged and the
// session carries on in Clerk's memory for this launch (signing in again next launch), rather than
// failing Clerk's request. A read failure is NOT a reason to delete the item (Clerk's own cache
// does): before the first unlock the keychain refuses reads, and deleting then would sign the user
// out of a background launch.
//
// The one item Clerk's sign-in lives in also says, without asking Clerk, whether this phone can be
// signed in to the hosted server at all (signInHeld): without it, it is signed out, offline too
// (clerk-session.ts). dropSignIn keeps that true: Clerk also stores a client for a person who never
// finished signing in, which is deleted once Clerk has said that nobody is signed in.

import type { TokenCache } from '@clerk/expo';

import { logger } from '../lib/logger';
import type { SecureKeyRegistry } from '../lib/secure-keys';
import { CLERK_CLIENT_ITEM } from '../storage/secure-registry';

export function createTokenCache(
  registry: Pick<SecureKeyRegistry, 'read' | 'write' | 'remove'>,
): TokenCache {
  return Object.freeze({
    getToken: async (key: string) => {
      try {
        return await registry.read(key);
      } catch (error) {
        logger.warn('[auth] the keychain refused a sign-in read; Clerk starts signed out', error);
        return null;
      }
    },
    saveToken: async (key: string, token: string) => {
      try {
        await registry.write(key, token);
      } catch (error) {
        logger.warn(
          '[auth] could not keep the sign-in in the keychain; it lasts this launch',
          error,
        );
      }
    },
    clearToken: (key: string) => {
      registry.remove(key).catch((error: unknown) => {
        logger.warn('[auth] could not clear a sign-in item; it stays listed for sign-out', error);
      });
    },
  });
}

/** Whether the keychain holds Clerk's sign-in item; 'unreadable' when it refused to say. */
export type SignInHeld = 'held' | 'none' | 'unreadable';

export async function signInHeld(registry: Pick<SecureKeyRegistry, 'read'>): Promise<SignInHeld> {
  try {
    return (await registry.read(CLERK_CLIENT_ITEM)) === null ? 'none' : 'held';
  } catch (error) {
    logger.warn('[auth] the keychain would not say whether a sign-in is held', error);
    return 'unreadable';
  }
}

/** Deletes Clerk's sign-in item: nobody is signed in with it. Never rejects. */
export async function dropSignIn(registry: Pick<SecureKeyRegistry, 'remove'>): Promise<void> {
  try {
    await registry.remove(CLERK_CLIENT_ITEM);
  } catch (error) {
    logger.warn('[auth] could not delete an unused sign-in item; it stays listed', error);
  }
}
