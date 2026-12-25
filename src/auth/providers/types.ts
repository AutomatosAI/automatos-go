// The sign-in provider seam (D-AUTH-PROVIDER, PRD-001 §4.11): one file per provider behind this
// small interface. clerk.ts is the hosted sign-in; device.ts (a paired self-hosted install, US-006)
// and oidc.ts (enterprise sign-in, PRD-257) arrive later as added files, registered in registry.ts.
// The discovery document's auth.modes picks one (select.ts).

import type { TokenOptions } from '../../api/auth-headers';

export const AUTH_MODES = ['clerk', 'device', 'oidc'] as const;
export type AuthMode = (typeof AUTH_MODES)[number];

export type ExpiredListener = () => void;

export interface AuthProvider {
  readonly kind: AuthMode;
  /**
   * The bearer for the next call, or null when signed out; a failure is an ApiError. Asked for a
   * fresh one (the server has just refused the last), a provider that can make another does; one
   * that cannot answers what it holds.
   */
  getToken(options?: TokenOptions): Promise<string | null>;
  /**
   * The session getToken answers for at this moment, null when signed out: a refused call is sent
   * again only in the session it began in. A provider with one session for life leaves it out.
   */
  readonly getSessionId?: () => string | null;
  /** Ends the session and deletes what this phone holds for it. */
  signOut(): Promise<void>;
  /**
   * Called when the session is over (the provider's own service refused it, or the server refused
   * its token and the provider has no other); returns the unsubscribe. The provider only reports
   * it: the shell's listener calls signOut() (which clears the keychain) and goes back to sign-in.
   */
  onExpired(listener: ExpiredListener): () => void;
}
