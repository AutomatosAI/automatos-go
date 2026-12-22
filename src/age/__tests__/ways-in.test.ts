// Every way in reads the store's age signal first (R16), read from the source (vitest runs no React
// Native renderer): Welcome's two buttons go on only through useAgeBefore, Welcome is drawn inside
// AgeStop, and the signed-out group and Connect, which a link or the gate can open first, sit inside
// AgeStep, and so does the Connect a pairing link opens in place. The screen a stopped person sees has no way on, no Back and no question, in every style.

import { readdirSync, readFileSync } from 'node:fs';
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

  it('a tap goes on only while Welcome is still on top, so a link opened during the read stays', () => {
    const hook = read('src/age/use-age.ts');
    expect(hook).toContain('if (mayGoOn && onTop.current) goOn();');
    expect(hook).toMatch(
      /useFocusEffect\([\s\S]*?onTop\.current = true;[\s\S]*?onTop\.current = false;/,
    );
  });

  it.each(['app/(auth)/_layout.tsx', 'app/connect/_layout.tsx'])(
    '%s holds its screens inside the step, for a link that opens it first',
    (file) => {
      expect(read(file)).toMatch(
        /<AgeStep>\s*<Stack screenOptions=\{\{ headerShown: false \}\} \/>\s*<\/AgeStep>/,
      );
    },
  );

  it('a pairing link on a phone that already uses a server opens Connect inside the step too', () => {
    const link = read('src/connect/scanner/PairLinkScreen.tsx');
    expect(link.match(/<ConnectScreen\b/g)).toHaveLength(1);
    expect(link).toMatch(/<AgeStep>\s*<ConnectScreen [^>]*\/>\s*<\/AgeStep>/);
  });

  it('no other file draws Connect or the sign-in screen outside those layouts', () => {
    const drawn = readdirSync(path.join(ROOT, 'app'), { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.tsx'))
      .filter((file) => /<(ConnectScreen|SignInScreen)\b/.test(read(path.join('app', file))))
      .sort();
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.filter((file) => !/^(\(auth\)|connect)\//.test(file))).toEqual([]);
  });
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
