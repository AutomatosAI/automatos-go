// Every way in reads the store's age signal first (R16), read from the source (vitest runs no React
// Native renderer): Welcome's two buttons go on only through useAgeBefore, Welcome is drawn inside
// AgeStop, and the signed-out group and Connect, which a link or the gate can open first, sit inside
// AgeStep. The screen a stopped person sees has no way on, no Back and no question, in every style.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { ADULTS_ONLY_COPY } from '../strings';

const ROOT = path.resolve(__dirname, '../../..');
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');

describe('the ways in', () => {
  const welcome = read('src/connect/screens/WelcomeScreen.tsx');

  it('Welcome goes on to sign-in and to Connect only once the store has answered', () => {
    expect(welcome).toContain('age.go(() => router.push(routes.signIn))');
    expect(welcome).toContain('age.go(() => router.push(routes.connect))');
    expect(welcome.match(/router\.push\(/g)).toHaveLength(2);
    expect(welcome).toMatch(/<AgeStop>\s*<Welcome \/>\s*<\/AgeStop>/);
  });

  it.each(['app/(auth)/_layout.tsx', 'app/connect/_layout.tsx'])(
    '%s holds its screens inside the step, for a link that opens it first',
    (file) => {
      expect(read(file)).toMatch(
        /<AgeStep>\s*<Stack screenOptions=\{\{ headerShown: false \}\} \/>\s*<\/AgeStep>/,
      );
    },
  );
});

describe('"Automatos Go is for 18 and over"', () => {
  const screen = read('src/age/AdultsOnlyScreen.tsx');

  it('offers nothing to press: no way on, no Back', () => {
    expect(screen).not.toMatch(/Button|EdgeAction|onPress|useRouter|Redirect/);
  });

  it("is drawn by the edge screens' parts, which carry every style", () => {
    expect(screen).toContain('<EdgePanel');
    expect(screen).toContain('<EdgeBrand');
  });

  it('asks nothing', () => {
    for (const words of Object.values(ADULTS_ONLY_COPY)) expect(words).not.toMatch(/\?|your age/i);
  });
});
