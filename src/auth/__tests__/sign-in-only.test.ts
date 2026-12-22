// No account can be made in the app (D-SIGNIN, D63, D64; US-SR-03), which is why it has no account to
// delete. Held here: no product file reaches for Clerk's sign-up, its ready-made screens or the
// option that makes an account out of a sign-in; and the screens a signed-out person sees open no
// page in the browser but the privacy policy and the Terms. docs/release/app-review-notes.md,
// "Where an account can be made", walks each way on.

import { describe, expect, it } from 'vitest';

import { productFiles, readRepoFile } from '../../release/__tests__/support/tree';

const product = productFiles().map((file) => ({ file, text: readRepoFile(file) }));

/** Clerk's names for making an account, and its own screens, which offer it. */
const MAKES_AN_ACCOUNT = /\b(?:useSignUp|SignUp|signUp\w*|AuthView|createOrganization)\b/;
/** The folders of the screens before sign-in: Welcome, Connect, the scanner and sign-in. */
const SIGNED_OUT = /^(?:src\/(?:auth|connect)\/|app\/(?:\(auth\)|connect|go)\/|app\/welcome\.tsx$)/;
/** What opens a page or another app: React Native's Linking, and the two openers over it. */
const OPENS_A_PAGE =
  /\b(?:openURL|openBrowserAsync|openAuthSessionAsync|openInBrowser|useFollowLink)\b/;

const filesWith = (pattern: RegExp, files = product) =>
  files.filter(({ text }) => pattern.test(text)).map(({ file }) => file);
const signedOut = product.filter(({ file }) => SIGNED_OUT.test(file));

describe('the app only signs in (US-SR-03)', () => {
  it('no product file makes an account through Clerk', () => {
    expect(MAKES_AN_ACCOUNT.test("import { useSignUp } from '@clerk/expo'")).toBe(true);
    expect(MAKES_AN_ACCOUNT.test('signIn.create({ signUpIfMissing: true })')).toBe(true);
    expect(filesWith(MAKES_AN_ACCOUNT)).toEqual([]);
  });

  it('reads the screens before sign-in: Welcome, Connect, the scanner and sign-in', () => {
    expect(signedOut.map(({ file }) => file)).toEqual(
      expect.arrayContaining([
        'src/connect/screens/WelcomeScreen.tsx',
        'src/connect/screens/ConnectScreen.tsx',
        'src/connect/scanner/QrScanner.tsx',
        'src/auth/screens/SignInScreen.tsx',
      ]),
    );
  });

  it('those screens open no page themselves; Welcome has the privacy policy and the Terms', () => {
    expect(filesWith(OPENS_A_PAGE, signedOut)).toEqual([]);
    expect(filesWith(/\bLegalLine\b/, signedOut)).toEqual([
      'src/connect/screens/WelcomeScreen.tsx',
    ]);
    const welcome = readRepoFile('src/connect/screens/WelcomeScreen.tsx');
    expect(welcome).toContain('<LegalLine privacyUrl={PRIVACY_POLICY_URL} termsUrl={TERMS_URL} />');
  });
});
