// What the hosted session relies on in the installed @clerk/react, which its types do not promise: a
// headless Clerk whose first load fails says 'error' and stays there, loadHeadlessClerk() on the
// same instance loads it, and its `session` is the one open now, not the last render's. A Clerk
// upgrade that changes any of them fails here, before a phone with no signal is left waiting for
// good. The real provider, over a fake clerk-js whose first load fails.

import { createRequire } from 'node:module';
import * as React from 'react';
import { createElement, type ReactElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createClerkWait, type LoadingClerk } from '../clerk-session';

const load = createRequire(import.meta.url);
// react-dom ships no types here (@types/react-dom is not a dependency): typed at the one call used
const { renderToStaticMarkup } = load('react-dom/server') as {
  readonly renderToStaticMarkup: (element: ReactElement) => string;
};
const { useClerk } = load('@clerk/react') as { readonly useClerk: () => ClerkInstance };
const { InternalClerkProvider } = load('@clerk/react/internal') as {
  readonly InternalClerkProvider: (props: Record<string, unknown>) => ReactNode;
};

type ClerkInstance = LoadingClerk & { readonly status: string; readonly loaded: boolean };

const PUBLISHABLE_KEY = `pk_test_${Buffer.from('contract.clerk.accounts.dev$').toString('base64')}`;

/** clerk-js as the provider drives it: load() fails until `online`. */
function fakeClerkJs() {
  const network = { online: false, loads: 0 };
  const clerkJs = {
    loaded: false,
    session: null as { readonly id: string } | null,
    load: async () => {
      network.loads += 1;
      if (!network.online) throw new TypeError('Network request failed');
      clerkJs.loaded = true;
    },
    addListener: () => () => undefined,
  };
  return { clerkJs, network };
}

/** Renders the provider as @clerk/expo does on a phone, and hands back what useClerk gives. */
function mount(clerkJs: unknown): ClerkInstance {
  const seen: ClerkInstance[] = [];
  const Probe = () => {
    seen.push(useClerk());
    return null;
  };
  renderToStaticMarkup(
    createElement(
      InternalClerkProvider as (props: Record<string, unknown>) => ReactElement,
      {
        publishableKey: PUBLISHABLE_KEY,
        Clerk: clerkJs,
        standardBrowser: false,
        experimental: { runtimeEnvironment: 'headless' },
      },
      createElement(Probe),
    ),
  );
  const [clerk] = seen;
  if (!clerk) throw new Error('useClerk gave nothing');
  return clerk;
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('the installed @clerk/react', () => {
  beforeEach(() => {
    vi.stubGlobal('React', React);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("says 'error' when its first load fails, and never tries again itself", async () => {
    const { clerkJs, network } = fakeClerkJs();
    const clerk = mount(clerkJs);
    expect(clerk.status).toBe('loading');
    await settled();
    expect(clerk.status).toBe('error');
    network.online = true;
    await settled();
    expect(clerk.status).toBe('error');
    expect(network.loads).toBe(1);
  });

  it('that failed to load: the wait gives up, and its retry loads the same instance', async () => {
    const { clerkJs, network } = fakeClerkJs();
    const clerk = mount(clerkJs);
    const wait = createClerkWait(clerk);
    const stop = wait.start();
    await settled();
    expect(wait.gaveUp()).toBe(true);
    wait.retry(); // still offline
    await settled();
    expect(wait.gaveUp()).toBe(true);
    network.online = true;
    wait.retry();
    await settled();
    expect(wait.gaveUp()).toBe(false);
    expect(clerk.loaded).toBe(true);
    expect(network.loads).toBe(3);
    stop();
  });

  it('its session is the one open now, on the instance the first render was given', async () => {
    const { clerkJs, network } = fakeClerkJs();
    network.online = true;
    const clerk = mount(clerkJs);
    await settled();
    expect(clerk.session).toBeNull();
    clerkJs.session = { id: 'sess_1' };
    expect(clerk.session?.id).toBe('sess_1');
    clerkJs.session = { id: 'sess_2' };
    expect(clerk.session?.id).toBe('sess_2');
  });

  it('a wait that starts after the failure hears it', async () => {
    const clerk = mount(fakeClerkJs().clerkJs);
    await settled();
    const wait = createClerkWait(clerk);
    const stop = wait.start();
    expect(wait.gaveUp()).toBe(true);
    stop();
  });
});
