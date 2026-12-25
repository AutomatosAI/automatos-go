// 'Turn on' (KP11): the ask ends on the person's answer to the system's question, and the phone
// registers behind it; a no to that question counts as a decline, so the ask waits a week and never
// comes by itself after a second no (docs/app-standard.md rule 7.3), on an Android phone too, where
// the system would show its question again. PushRoot is read from its source: one counted ask, for
// the sheet and for Settings.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { logger } from '../../lib/logger';
import { PROMPT_COOLDOWN_MS, PROMPT_MIN_SESSIONS } from '../config';
import { promptMemoryOver } from '../prompt/memory';
import { offerPrompt } from '../prompt/policy';
import { askThenRegister, countingRefusals } from '../prompt/turn-on';
import { askPermission, permissionOf } from '../registration/permission';
import { createRegistrar } from '../registration/registrar';
import { pushStatus, type PermissionState } from '../registration/state';
import { memoryStorage } from './handler-fixtures';
import { fakePort } from './platform-fixtures';
import {
  ANDROID_NOT_ENABLED,
  PROJECT_ID,
  T0,
  facts,
  setup,
  tokenModule,
} from './registration-fixtures';

// The fixtures build the real key store over a fake SecureStore.
vi.mock('expo-secure-store', () => ({ AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 7 }));

afterEach(() => vi.restoreAllMocks());

describe("askThenRegister: 'Turn on' in the ask", () => {
  it('ends on the answer, with the one registration it started still waiting for its token', async () => {
    const { deps } = setup();
    const tokens = tokenModule(null); // nothing answers the token read
    const expoToken = () => tokens.port.getExpoPushTokenAsync({ projectId: PROJECT_ID });
    const registrar = createRegistrar({ ...deps, device: { ...deps.device, expoToken } });
    const run = vi.fn(registrar.run);
    const ended = vi.fn();
    void askThenRegister(async () => 'granted', { run }).then(ended);
    await vi.waitFor(() => expect(tokens.state.reads).toBe(1));
    expect(registrar.latest()).toBeNull();
    expect(ended).toHaveBeenCalledTimes(1);
    expect(run.mock.calls).toEqual([[{ force: true }]]);
  });

  it('starts nothing before the person has answered', async () => {
    let answer = (_state: PermissionState) => undefined as void;
    const answered = new Promise<PermissionState>((resolve) => {
      answer = resolve;
    });
    const run = vi.fn(async () => null);
    const turningOn = askThenRegister(() => answered, { run });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(run).not.toHaveBeenCalled();
    answer('granted');
    await turningOn;
    expect(run.mock.calls).toEqual([[{ force: true }]]);
  });
});

/** The ask on an Android 13 phone whose system would show its question again after a no. */
function androidAsk(requestPermissionsAsync = async () => ANDROID_NOT_ENABLED) {
  const memory = promptMemoryOver(memoryStorage());
  const clock = { now: T0 };
  const { port } = fakePort({ requestPermissionsAsync });
  const notNow = () => void memory.noteDecline(clock.now);
  const permission = permissionOf(ANDROID_NOT_ENABLED);
  const offered = () => {
    const { declines, lastDeclinedAt } = memory.read();
    return offerPrompt({
      status: pushStatus(facts({ permission, record: null })),
      sessionCount: PROMPT_MIN_SESSIONS,
      needsYouTotal: 1,
      declines,
      lastDeclinedAt,
      now: clock.now,
    });
  };
  return { clock, notNow, offered, turnOn: countingRefusals(() => askPermission(port), notNow) };
}

describe("countingRefusals: a no to the system's question counts as a decline", () => {
  it.each<[PermissionState | null, number]>([
    ['granted', 0],
    ['denied', 1],
    ['undetermined', 1],
    // the question could not be asked, so nobody said no to it
    [null, 0],
  ])('%s: the answer passed on, %i counted', async (state, counted) => {
    const refused = vi.fn();
    expect(await countingRefusals(async () => state, refused)()).toBe(state);
    expect(refused).toHaveBeenCalledTimes(counted);
  });

  it("after one, the ask waits a week, as it does after 'Not now'", async () => {
    const { clock, offered, turnOn } = androidAsk();
    expect(offered()).toBe(true);
    await turnOn();
    clock.now = T0 + PROMPT_COOLDOWN_MS - 1;
    expect(offered()).toBe(false);
    clock.now += 1;
    expect(offered()).toBe(true);
  });

  it("after 'Not now' and then one, the ask never comes by itself again", async () => {
    const { clock, notNow, offered, turnOn } = androidAsk();
    notNow();
    clock.now += PROMPT_COOLDOWN_MS;
    expect(offered()).toBe(true);
    await turnOn();
    clock.now += 52 * PROMPT_COOLDOWN_MS;
    expect(offered()).toBe(false);
  });

  it('after a question the system could not show, the ask waits for nothing', async () => {
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const { offered, turnOn } = androidAsk(() => Promise.reject(new Error('native')));
    await turnOn();
    expect(offered()).toBe(true);
  });

  it('PushRoot gives the sheet and Settings that one ask', () => {
    const root = readFileSync(path.resolve(__dirname, '../PushRoot.tsx'), 'utf8');
    expect(root).toContain('countingRefusals(wiring.askPermission, decline)');
    expect(root).toContain('useRegistration(wiring, askPermission)');
    expect(root).toContain('askThenRegister(askPermission, registrar)');
    expect(root).not.toMatch(/\{[^{}]*\baskPermission\b[^{}]*\} = wiring/);
  });
});
