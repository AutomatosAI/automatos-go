// .github/workflows/native-compile.yml: the app compiled natively on GitHub's runners before an EAS
// build is paid for, and its APK scanned. Held here: it starts only by hand, reads the repository
// and nothing more, holds no secret, signs nothing, keeps nothing and ships nothing, and each job
// has a time limit. Its actions' pins are workflow-pins.test.ts's.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { expo, PROJECT_ROOT } from './app-json';

type Step = { name?: string; uses?: string; run?: string; 'working-directory'?: string };
type Job = { if?: string; 'runs-on': string; 'timeout-minutes'?: number; steps: Step[] };
type Workflow = {
  on: unknown;
  permissions: unknown;
  env: Record<string, string>;
  jobs: Record<string, Job>;
};

const text = readFileSync(path.join(PROJECT_ROOT, '.github/workflows/native-compile.yml'), 'utf8');
const workflow = parse(text) as Workflow;
const runs = Object.values(workflow.jobs).flatMap((job) => job.steps.map((step) => step.run ?? ''));

describe('Native compile', () => {
  it('starts only by hand (the button, or its label put on a pull request), and reads only', () => {
    expect(workflow.on).toEqual({ workflow_dispatch: null, pull_request: { types: ['labeled'] } });
    for (const job of Object.values(workflow.jobs)) {
      expect(job.if).toBe(
        "github.event_name == 'workflow_dispatch' || (github.event.label.name == 'native-compile' && github.event.pull_request.head.repo.full_name == github.repository)",
      );
    }
    expect(workflow.permissions).toEqual({ contents: 'read' });
  });

  it('holds no secret: placeholders, nothing from the secrets store', () => {
    expect(text).not.toMatch(/secrets\.|GITHUB_TOKEN|EXPO_TOKEN/);
    expect(workflow.env).toEqual({
      EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_ci-placeholder-not-a-key',
      EXPO_PUBLIC_API_URL: 'https://api.invalid',
      EXPO_PUBLIC_WEB_URL: 'https://ui.invalid',
      EXPO_NO_TELEMETRY: 1,
    });
  });

  it('signs nothing, keeps nothing and ships nothing', () => {
    expect(text).not.toMatch(
      /upload-artifact|eas-cli|expo-github-action|\beas\s|fastlane|keystore/i,
    );
    const ios = runs.find((run) => run.includes('xcodebuild')) ?? '';
    expect(ios).toContain('CODE_SIGNING_ALLOWED=NO');
    expect(ios).toContain('-sdk iphonesimulator');
    // Expo names the Xcode project after the app: its name without the spaces
    const project = expo.name.replaceAll(' ', '');
    expect(ios).toContain(`-workspace ${project}.xcworkspace -scheme ${project} `);
    expect(runs.some((run) => run.includes(':app:assembleRelease'))).toBe(true);
  });

  it('compiles both phones from a clean install, each job with a time limit', () => {
    expect(Object.keys(workflow.jobs).sort()).toEqual(['android', 'ios']);
    for (const job of Object.values(workflow.jobs)) {
      expect(job['timeout-minutes']).toBeGreaterThan(0);
      expect(job.steps.some((step) => step.run === 'npm ci --ignore-scripts')).toBe(true);
    }
    expect(runs).toContain('npx expo prebuild --platform ios --no-install');
    expect(runs).toContain('npx expo prebuild --platform android --no-install');
  });

  it('uses Xcode 26 (DeclaredAgeRange is only in the iOS 26 SDK)', () => {
    expect(workflow.jobs.ios?.['runs-on']).toBe('macos-15');
    expect(runs).toContain('sudo xcode-select -s /Applications/Xcode_26.0.1.app');
  });

  it('holds the Android job to Java 17 on a named runner (Gradle 8 does not run on Java 25)', () => {
    expect(workflow.jobs.android?.['runs-on']).toBe('ubuntu-24.04');
    const gradle = runs.filter((run) => run.includes('gradlew'));
    expect(gradle).toHaveLength(1);
    expect(gradle[0]).toMatch(/^JAVA_HOME="\$\{JAVA_HOME_17_X64:\?\}" \.\/gradlew /);
  });

  it('ends the Android job by checking R8 ran and scanning the APK it made', () => {
    const steps = workflow.jobs.android?.steps.map((step) => step.run ?? '') ?? [];
    expect(steps.slice(-3)[0]).toContain(':app:assembleRelease');
    expect(steps.slice(-2)).toEqual([
      'test -s android/app/build/outputs/mapping/release/mapping.txt',
      'node scripts/release/scan-apk.mjs android/app/build/outputs/apk/release/app-release.apk',
    ]);
  });
});
