// The store's age signal is never sent, not to an Automatos server either, and never logged (R16).
// Three holds: (1) nothing in src/age can reach a request or a log: it imports neither src/api, the
// logger, the sign-in nor fetch, and the only files that import it are the ways in and the gate,
// which act on it by what they draw; (2) hosted sign-in, right after the signal is read, sends Clerk
// exactly the address and what was typed; and (3) pairing a phone, the other way in, sends exactly
// the code, the install id and what the phone calls itself, with no key about a person's age
// (AGE_WORDS).

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { fakeTransport, jsonReply } from '../../api/__tests__/fake-transport';
import { EMAIL, fakeClerk, PASSWORD, run } from '../../auth/__tests__/fake-sign-in';
import { pairDevice } from '../../connect/api';

const SRC = path.resolve(__dirname, '..', '..');
const ROOT = path.resolve(SRC, '..');
const AGE_DIR = path.join(SRC, 'age');

/** The files that may import src/age: the ways in and the gate, which only draw or navigate. */
const IMPORTERS = [
  'app/(auth)/_layout.tsx',
  'app/connect/_layout.tsx',
  'src/app-state/AppGate.tsx',
  'src/connect/scanner/PairLinkScreen.tsx',
  'src/connect/screens/WelcomeScreen.tsx',
].sort();

/** Words no request body may hold in a key, about the person's age ("ageRange", "under_18"). */
const AGE_WORDS = new Set(['age', 'ages', 'birth', 'birthday', 'dob', 'adult', 'minor', '18']);

const wordsOf = (key: string): readonly string[] =>
  key
    .replace(/([a-z])([A-Z0-9])/g, '$1 $2')
    .split(/[\s_\-.]+/)
    .map((word) => word.toLowerCase());

function filesUnder(dir: string): readonly string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'node_modules' || entry.name === '__tests__' ? [] : filesUnder(full);
    }
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

const importsOf = (file: string): readonly string[] =>
  [...readFileSync(file, 'utf8').matchAll(/from '([^']+)'/g)].map((match) => match[1] ?? '');

describe('the age signal reaches no request and no log (R16)', () => {
  const ageFiles = filesUnder(AGE_DIR);

  it('src/age imports nothing that sends or logs', () => {
    expect(ageFiles.length).toBeGreaterThan(8);
    const reaching = ageFiles.flatMap((file) =>
      importsOf(file)
        .filter((from) => /\/api\/|\/lib\/logger|\/auth\/|\/observability|^@clerk\//.test(from))
        .map((from) => `${path.relative(ROOT, file)} → ${from}`),
    );
    expect(reaching).toEqual([]);
    for (const file of ageFiles) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(/\bfetch\(|console\.|logger\./);
    }
  });

  it('only the ways in and the gate import it', () => {
    const product = [...filesUnder(path.join(ROOT, 'app')), ...filesUnder(SRC)];
    const importers = product
      .filter((file) => !file.startsWith(AGE_DIR))
      .filter((file) => importsOf(file).some((from) => /(^|\/)age\//.test(from)))
      .map((file) => path.relative(ROOT, file))
      .sort();
    expect(importers).toEqual(IMPORTERS);
  });

  it('hosted sign-in, right after the signal is read, sends Clerk the address and the password only', async () => {
    const clerk = fakeClerk();
    await run(clerk, PASSWORD);
    expect(clerk.password.mock.calls).toEqual([[{ identifier: EMAIL, password: ' s3cret pass ' }]]);
  });

  it('pairing, the other way in, sends no key about a person’s age', async () => {
    const transport = fakeTransport(() => jsonReply(401, {}));
    await pairDevice(
      {
        origin: 'https://automatos.example.test',
        code: 'ABCD-EFGH',
        installId: 'AAECAwQFBgcICQoLDA0ODw',
        name: 'Automatos Go on iPhone',
        platform: 'ios',
        appVersion: '1.0.0',
      },
      { transport },
    );
    const keys = Object.keys(JSON.parse(String(transport.calls[0]?.body)) as object);
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.filter((key) => wordsOf(key).some((word) => AGE_WORDS.has(word)))).toEqual([]);
    expect(wordsOf('ageRange')).toContain('age');
    expect(wordsOf('under_18')).toContain('18');
  });
});
