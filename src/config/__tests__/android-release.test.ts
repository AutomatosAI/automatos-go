// The Android release build's own settings in app.json: R8 (code minified, resources shrunk), what
// R8 must keep, how a shrunk crash stays readable, and plain http. The keep rules are only for a
// package that is reached by reflection or by name and passes no rule of its own to the app; each
// is held here to the package it is for, so an upgrade that starts passing its own rule, or
// changes it, fails and is looked at. docs/native-modules.md, "R8 on release builds".

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { expo, pluginOptions, PROJECT_ROOT, type PluginEntry } from './app-json';

const plugins = expo.plugins as readonly PluginEntry[];

type AndroidBuild = {
  enableMinifyInReleaseBuilds?: boolean;
  enableShrinkResourcesInReleaseBuilds?: boolean;
  extraProguardRules?: string;
  usesCleartextTraffic?: boolean;
};
const android = (pluginOptions(plugins, 'expo-build-properties') as { android: AndroidBuild })
  .android;

/** Packages that carry an R8 rule file their own build.gradle never passes on to the app. */
const RULE_NOT_PASSED_ON = ['expo-notifications', 'expo-task-manager'];
/** Rules no package carries at all: each is held below to the code that needs it. */
const LOADER = 'expo.modules.adapters.react.apploader.RNHeadlessAppLoader';
const NOT_IN_LIVEKIT = 'livekit.org.jni_zero.JniZeroJni';
const CARRIED_BY_NONE = [`-keep class ${LOADER} { *; }`, `-dontwarn ${NOT_IN_LIVEKIT}`];

const inPackage = (name: string, file: string) =>
  readFileSync(path.join(PROJECT_ROOT, 'node_modules', name, 'android', file), 'utf8');
const compact = (rule: string) => rule.replaceAll(/\s+/g, '').replaceAll(';}', '}');
const rules = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'));

describe('app.json shrinks the Android release build (R8)', () => {
  it('minifies the code and shrinks the resources, through expo-build-properties', () => {
    expect(android.enableMinifyInReleaseBuilds).toBe(true);
    expect(android.enableShrinkResourcesInReleaseBuilds).toBe(true);
  });

  it.each(RULE_NOT_PASSED_ON)(
    '%s has a rule file and does not pass it on: the app does',
    (name) => {
      expect(inPackage(name, 'build.gradle')).not.toMatch(/consumerProguardFiles/i);
      const own = rules(inPackage(name, 'proguard-rules.pro'));
      expect(own).not.toEqual([]);
      const kept = rules(android.extraProguardRules ?? '').map(compact);
      expect(own.map(compact).filter((rule) => !kept.includes(rule))).toEqual([]);
    },
  );

  it('keeps the class a task starts the closed app with: Expo names it in a manifest value only', () => {
    expect(inPackage('expo-modules-core', 'src/main/AndroidManifest.xml')).toContain(
      `android:value="${LOADER}"`,
    );
    expect(inPackage('expo-modules-core', 'proguard-rules.pro')).not.toContain('apploader');
    expect(rules(android.extraProguardRules ?? '')).toContain(CARRIED_BY_NONE[0]);
  });

  // LiveKit's library names this class in one method, which nothing calls, and does not hold it. R8
  // stops a release build on that. A LiveKit version that passes the rule itself fails this test.
  it("lets the build pass without the one class LiveKit's library names and does not hold", () => {
    const own = inPackage('@livekit/react-native-webrtc', 'consumer-rules.pro');
    expect(own).toContain('-keep class livekit.org.jni_zero.** { *; }');
    expect(own).not.toContain('JniZeroJni');
    expect(rules(android.extraProguardRules ?? '')).toContain(CARRIED_BY_NONE[1]);
  });

  it('holds nothing else by hand: one rule for each of those', () => {
    const held = RULE_NOT_PASSED_ON.length + CARRIED_BY_NONE.length;
    expect(rules(android.extraProguardRules ?? '')).toHaveLength(held);
  });

  it.each([
    ['react-native-reanimated', /consumerProguardFiles/],
    ['react-native-worklets', /consumerProguardFiles/],
    ['react-native-svg', /consumerProguardFiles/],
    ['@livekit/react-native', /consumerProguardFiles/],
    ['@livekit/react-native-webrtc', /consumerProguardFiles/],
    ['expo-modules-core', /consumerProguardFiles/],
    ['expo-updates', /consumerProguardFiles/],
  ])('%s passes its own rule on, so app.json has none for it', (name, passesOn) => {
    expect(inPackage(name, 'build.gradle')).toMatch(passesOn);
  });
});

describe('a shrunk Android crash can still be read', () => {
  it("Sentry's Android Gradle plugin is on: the mapping's id is in the app, the mapping is sent", () => {
    expect(pluginOptions(plugins, '@sentry/react-native')).toMatchObject({
      experimental_android: { enableAndroidGradlePlugin: true },
    });
  });
});
