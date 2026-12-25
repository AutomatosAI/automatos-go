// The session's one registrar (KP10): runs never overlap and the triggers that arrive during one
// share ONE run after it; a tap gets its own; a 409 is kept for the launch; a device token from the
// OS starts a run when it is not the last one seen, the first included, whenever it comes, and the
// one each read sends back starts nothing more; close() lets no run start and no record be kept
// after it.

import { afterEach, describe, expect, it, vi } from 'vitest';

import { PUSH_RECORD_ITEM } from '../config';
import { createRegistrar, watchPushToken } from '../registration/registrar';
import { sent } from './data-fixtures';
import { fakePort } from './platform-fixtures';
import {
  DEVICE_TOKEN,
  GRANTED,
  type Answer,
  KEY,
  NEW_DEVICE_TOKEN,
  NEW_TOKEN,
  PROJECT_ID,
  TOKEN,
  conflict,
  holding,
  minted,
  ok,
  phone,
  setup,
  storedRecord,
  tokenModule,
  type Setup,
} from './registration-fixtures';

// The fixtures build the real key store over a fake SecureStore.
vi.mock('expo-secure-store', () => ({ AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 7 }));

afterEach(() => vi.restoreAllMocks());

/** A permission read that waits until released, so a run stays under way. */
function heldPermission() {
  let release = () => undefined as void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let reads = 0;
  const port = {
    getPermissionsAsync: async () => {
      reads += 1;
      await held;
      return GRANTED;
    },
  };
  return { port, release: () => release(), reads: () => reads };
}

const underway = () => new Promise((resolve) => setTimeout(resolve, 0));

const TURNS = 60;

/** Turns of the loop, TURNS or until `ready` holds: bounded, because runs could go on for ever. */
async function turns(ready?: () => boolean): Promise<void> {
  for (let turn = 0; turn < TURNS && !ready?.(); turn += 1) await underway();
}

const POST = 'POST /api/v1/mobile/devices';

/** A registrar that reads its token through the notifications module and listens to it. */
function listening(options: Setup = {}) {
  const run = setup(options);
  const tokens = tokenModule();
  const expoToken = () => tokens.port.getExpoPushTokenAsync({ projectId: PROJECT_ID });
  const registrar = createRegistrar({ ...run.deps, device: { ...run.deps.device, expoToken } });
  const handle = watchPushToken(tokens.port, registrar);
  return { run, tokens, registrar, handle };
}

describe('the registrar: one run at a time; a new token registers', () => {
  it('triggers during a run share ONE run after it; a tap gets its own', async () => {
    const run = setup({ script: { register: [minted(KEY), minted(null)] } });
    const permission = heldPermission();
    const registrar = createRegistrar({ ...run.deps, port: permission.port });
    const first = registrar.run();
    await underway();
    const [second, third] = [registrar.run(), registrar.run()];
    expect(second).toBe(third);
    expect(second).not.toBe(first);
    const tap = registrar.run({ force: true });
    expect(tap).not.toBe(second);
    permission.release();
    await Promise.all([first, second, tap]);
    expect(permission.reads()).toBe(3);
    expect(run.api.calls).toHaveLength(2); // the first run, and the tap; the shared run had nothing new
    expect(registrar.latest()?.status).toEqual({ kind: 'on' });
  });

  it('keeps a 409 for the launch: the next trigger sends nothing', async () => {
    const run = setup({ script: { register: [conflict('device_revoked')] } });
    const registrar = createRegistrar(run.deps);
    expect(registrar.latest()).toBeNull();
    await registrar.run();
    expect((await registrar.run())?.status).toEqual({ kind: 'revoked_by_admin' });
    expect(run.api.calls).toHaveLength(1);
  });

  it('a new token from the OS → the Expo token read again and registered', async () => {
    const device = phone();
    const run = setup({
      device,
      stored: holding(storedRecord()),
      script: { register: [minted(null)] },
    });
    const registrar = createRegistrar(run.deps);
    await registrar.run();
    expect(run.api.calls).toHaveLength(0);
    let changed = (_deviceToken: string) => undefined as void;
    const remove = vi.fn();
    const { port } = fakePort({
      addPushTokenListener: (listener) => {
        changed = listener;
        return { remove };
      },
    });
    const handle = watchPushToken(port, registrar);
    device.state.token = NEW_TOKEN;
    changed(NEW_DEVICE_TOKEN);
    await registrar.run();
    expect(sent(run.api.calls[0])).toMatchObject({ body: { expo_push_token: NEW_TOKEN } });
    expect(run.keys.held()).toMatchObject({ expoToken: NEW_TOKEN, pushKey: KEY });
    handle.remove();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('close() before the POST: nothing is sent or kept, and it waits for the run', async () => {
    const run = setup({ script: { register: [minted(KEY)] } });
    const permission = heldPermission();
    const registrar = createRegistrar({ ...run.deps, port: permission.port });
    const first = registrar.run();
    await underway();
    let closed = false;
    const closing = registrar.close().then(() => {
      closed = true;
    });
    await underway();
    expect(closed).toBe(false);
    permission.release();
    await Promise.all([first, closing]);
    expect(run.api.calls).toHaveLength(0);
    expect(await registrar.run({ force: true })).toBe(registrar.latest());
    expect(permission.reads()).toBe(1);
  });

  it('close() with the POST in flight: its key is not kept and no recovery follows', async () => {
    let answer = () => undefined as void;
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    const late: Answer = () => answered.then(minted(KEY));
    const run = setup({ script: { register: [late], revoke: [ok] } });
    const registrar = createRegistrar(run.deps);
    const first = registrar.run();
    await underway();
    expect(run.api.calls).toHaveLength(1);
    const closing = registrar.close();
    answer();
    await Promise.all([first, closing]);
    expect(run.api.routes()).toEqual(['POST /api/v1/mobile/devices']);
    expect(run.keys.secure.items.has(PUSH_RECORD_ITEM)).toBe(false);
    expect((await first)?.status.kind).not.toBe('on');
  });
});

describe('the device token each read sends back (watchPushToken)', () => {
  it('a launch reads the token at most twice and registers once', async () => {
    const { run, tokens, registrar, handle } = listening({ script: { register: [minted(KEY)] } });
    await registrar.run();
    await turns();
    handle.remove();
    expect(tokens.state.reads).toBeLessThanOrEqual(2);
    expect(run.api.routes()).toEqual([POST]);
    expect(registrar.latest()?.status).toEqual({ kind: 'on' });
  });

  it('a registration the server keeps failing is sent at most twice, then waits for a trigger', async () => {
    // no script: every POST answers 500
    const { run, registrar, handle } = listening();
    await registrar.run();
    await turns();
    const sentSoFar = run.api.calls.length;
    await turns();
    handle.remove();
    expect(sentSoFar).toBeLessThanOrEqual(2);
    expect(run.api.calls).toHaveLength(sentSoFar);
  });

  it('the first device token registers the phone, however late it comes', async () => {
    const device = phone({}, null);
    const run = setup({ device, script: { register: [minted(KEY)] } });
    const tokens = tokenModule(null);
    const registrar = createRegistrar(run.deps);
    watchPushToken(tokens.port, registrar);
    expect((await registrar.run())?.status).toEqual({ kind: 'off', reason: 'other' });
    expect(run.api.calls).toHaveLength(0);
    device.state.token = TOKEN;
    tokens.handOver(DEVICE_TOKEN);
    await turns();
    expect(run.api.routes()).toEqual([POST]);
    expect(registrar.latest()?.status).toEqual({ kind: 'on' });
  });

  it('another device token starts a run; the same one again starts none', async () => {
    const script = { register: [minted(KEY), minted(null)] };
    const { run, tokens, registrar, handle } = listening({ script });
    await registrar.run();
    await turns();
    const { reads } = tokens.state;
    tokens.handOver(DEVICE_TOKEN);
    await turns();
    expect(tokens.state.reads).toBe(reads);
    tokens.handOver(NEW_DEVICE_TOKEN);
    await turns();
    handle.remove();
    expect(tokens.state.reads).toBe(reads + 1);
    expect(run.api.routes()).toEqual([POST, POST]);
    expect(run.keys.held()).toMatchObject({ expoToken: NEW_TOKEN, pushKey: KEY });
  });

  it("a device token that changes during a run's own read is read again and registered", async () => {
    const script = { register: [minted(KEY), minted(null)] };
    const { run, tokens, registrar, handle } = listening({ script });
    let given = 0;
    tokens.port.addPushTokenListener(() => void (given += 1));
    const launch = registrar.run();
    await turns(() => given === 1);
    expect(registrar.latest()).toBeNull(); // the launch's read still waits for its Expo token
    tokens.handOver(NEW_DEVICE_TOKEN);
    await launch;
    expect(run.keys.held()).toMatchObject({ expoToken: TOKEN });
    await turns();
    handle.remove();
    expect(run.keys.held()).toMatchObject({ expoToken: NEW_TOKEN, pushKey: KEY });
  });
});
