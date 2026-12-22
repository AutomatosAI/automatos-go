// The three Google Play deliveries (.eas/workflows/play-*.yml) and their eas.json profiles: internal
// testing, closed testing and production. Each is started by hand, builds only when no build has
// the tree's fingerprint, and publishes on its own channel in its own profile's environment. Closed
// testing and production are internal testing's steps with the profile's names changed, so what
// eas-release.test.ts proves of play-internal.yml (the update's checks, the head check) holds for
// them: any other difference fails here. docs/release/android.md is the runbook.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import easJson from '../../../eas.json';
import { PROJECT_ROOT } from './app-json';

type Workflow = {
  name: string;
  on: unknown;
  concurrency: unknown;
  jobs: Record<string, { name: string } & Record<string, unknown>>;
};

function workflow(file: string): Workflow {
  const text = readFileSync(path.join(PROJECT_ROOT, '.eas/workflows', file), 'utf8');
  return parse(text) as Workflow;
}

/** A job without the name a person reads: what the steps do. */
const stepsOf = ({ jobs }: Workflow) =>
  Object.values(jobs).map((job) => ({ ...job, name: undefined }));

const internal = workflow('play-internal.yml');

const DELIVERIES = [
  { profile: 'play-internal', file: 'play-internal.yml', track: 'internal' },
  { profile: 'play-closed', file: 'play-closed.yml', track: 'alpha' },
  { profile: 'production', file: 'play-production.yml', track: 'production' },
] as const;

describe.each(DELIVERIES)('$file (Google Play, $track)', ({ profile, file, track }) => {
  const { environment, channel, android } = easJson.build[profile];
  const delivery = workflow(file);

  it('is started by hand only: nothing builds or ships on a merge', () => {
    expect(delivery.on).toEqual({ workflow_dispatch: {} });
    expect(delivery.concurrency).toMatchObject({ cancel_in_progress: false });
  });

  it("takes internal testing's steps, with this profile, its environment and its channel", () => {
    const asInternal = JSON.stringify(stepsOf(internal))
      .replaceAll('"environment":"preview"', `"environment":"${environment}"`)
      .replaceAll('play-internal', profile);
    expect(channel).toBe(profile);
    expect(JSON.stringify(stepsOf(delivery))).toBe(asInternal);
  });

  it('builds an app bundle and sends it to its own track as a draft a person rolls out', () => {
    expect(android).toEqual({ buildType: 'app-bundle' });
    expect(easJson.submit[profile].android).toEqual({ track, releaseStatus: 'draft' });
  });
});

describe('the Play deliveries together', () => {
  it('each has its own update channel: a tester never gets another track’s update', () => {
    const channels = DELIVERIES.map(({ profile }) => easJson.build[profile].channel);
    expect(new Set(channels).size).toBe(DELIVERIES.length);
    expect(channels).not.toContain(easJson.build.testflight.channel);
  });
});
