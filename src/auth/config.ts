// Sign-in contracts with the server (D-NO-HARDCODE): every name the server must also know is here,
// and the sign-in's own waits.

/**
 * The Clerk JWT template every Automatos Go session token is minted from (D39). It carries the
 * native-app marker the server's azp check accepts in place of a browser origin, so the app never
 * falls back to a template-less token: one would pass today and fail once CLERK_AZP_REQUIRED is on.
 */
export const MOBILE_TOKEN_TEMPLATE = 'mobile';

/**
 * Clerk has this long to load what it holds before the app says it can't be reached, with a way to
 * try again (clerk-session.ts). On a network that drops requests instead of refusing them, Clerk's
 * own answer can take minutes. A load that ends later still opens the app.
 */
export const CLERK_PATIENCE_MS = 10_000;
