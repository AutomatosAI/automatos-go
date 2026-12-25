// The sign-in's native copy (app standard 15.1), as Automatos's apps on this template leave it out.
// @clerk/expo ships a native module, ClerkExpo, and ClerkProvider hands it the client token at
// start-up: on Android it writes the token into its own SharedPreferences ("clerk_preferences",
// DEVICE_TOKEN), outside the keychain registry (src/storage/secure-registry.ts) that Sign out
// and an ended session clear. Its sign-out is fire-and-forget, so offline the
// copy stayed with a live session, and the next launch's ClerkProvider read the native session
// back and made it active again: a person who had left was signed back in.
//
// Automatos Go uses none of the module's features (no native sign-in screens, no Google sign-in;
// the email code, the password and the second factor run in JavaScript through useSignIn, and
// passkeys are their own package, @clerk/expo-passkeys), so on Android the module is not linked at all (package.json expo.autolinking.android.exclude). With no module, ClerkProvider
// finds none and never configures it: the only copy of the token is the registry's, which every
// way of leaving deletes (src/release/__tests__/user-data.test.ts). iOS still links it, and there it is
// never set up (docs/release/privacy-facts.md, "Clerk's native iOS SDK").

import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { PROJECT_ROOT, requireFromRoot } from '../../config/__tests__/app-json';

const CLERK = '@clerk/expo';

function autolinking(args: readonly string[]): unknown {
  const cli = requireFromRoot.resolve('expo-modules-autolinking/bin/expo-modules-autolinking.js');
  const out = execFileSync(process.execPath, [cli, ...args, '--json'], {
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  return JSON.parse(out);
}

/** What an Android build links: React Native modules (react-native-config) and Expo modules. */
function androidLinks(): string[] {
  const native = autolinking(['react-native-config', '--platform', 'android']) as {
    dependencies: Record<string, unknown>;
  };
  return [...Object.keys(native.dependencies), ...expoModules('android')];
}

function expoModules(platform: 'android' | 'apple'): string[] {
  const resolved = autolinking(['resolve', '--platform', platform]) as {
    modules: { packageName: string }[];
  };
  return resolved.modules.map((module) => module.packageName);
}

function clerkFile(relative: string): string {
  return readFileSync(
    path.join(path.dirname(requireFromRoot.resolve(`${CLERK}/package.json`)), relative),
    'utf8',
  );
}

describe('the sign-in keeps no native copy of its token on Android', () => {
  it('nothing in the app uses what the module carries: only the provider and the JavaScript hooks', () => {
    const files = ['src', 'app'].flatMap((dir) =>
      readdirSync(path.join(PROJECT_ROOT, dir), { recursive: true, encoding: 'utf8' })
        .filter((file) => /\.tsx?$/.test(file) && !file.includes('__tests__'))
        .map((file) => readFileSync(path.join(PROJECT_ROOT, dir, file), 'utf8')),
    );
    const imports = files.flatMap((text) =>
      [...text.matchAll(/import (?:type )?\{([^}]*)\} from '(@clerk\/expo(?:\/[^']*)?)'/g)].map(
        ([, names = '', from = '']) => `${from}: ${names.trim()}`,
      ),
    );
    expect([...imports].sort()).toEqual([
      '@clerk/expo: ClerkProvider',
      '@clerk/expo: TokenCache',
      '@clerk/expo: useAuth, useClerk',
      '@clerk/expo: useSignIn',
    ]);
    const mentions = files.flatMap((text) => [
      ...text.matchAll(/from '@clerk\/expo(?:\/[^']*)?'/g),
    ]);
    expect(mentions).toHaveLength(imports.length);
  });

  it('package.json keeps @clerk/expo out of Android autolinking', () => {
    const pkg = JSON.parse(readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8')) as {
      expo?: { autolinking?: { android?: { exclude?: string[] } } };
    };
    expect(pkg.expo?.autolinking?.android?.exclude).toEqual([CLERK]);
  });

  it('Expo’s autolinking links it on no Android build, and still on iOS (an Expo module there)', () => {
    const android = androidLinks();
    expect(android).not.toContain(CLERK);
    expect(android).toContain('@clerk/expo-passkeys');
    expect(expoModules('apple')).toContain(CLERK);
  }, 120_000);

  it('the module is linked as a React Native module, which the exclude list governs', () => {
    expect(clerkFile('react-native.config.js')).toContain('expo.modules.clerk.ClerkPackage');
  });

  it('ClerkProvider asks for the module without insisting, so its absence is no error', () => {
    const spec = clerkFile('dist/specs/NativeClerkModule.js');
    expect(spec).toContain('TurboModuleRegistry.get("ClerkExpo")');
    expect(spec).not.toContain('getEnforcing');
  });

  it('the copy it would keep is the one this excludes: its SharedPreferences token', () => {
    const module = clerkFile('android/src/main/java/expo/modules/clerk/ClerkExpoModule.kt');
    expect(module).toContain('getSharedPreferences("clerk_preferences"');
    expect(module).toContain('putString("DEVICE_TOKEN", bearerToken)');
  });
});
