// The wait for the session (SessionWait.tsx): loading while the sign-in service is tried, then the
// style's Not running screen for the hosted server, whose retry is the session's own; no Sign out,
// and Back only where a screen has one. Rendered with react-dom's server renderer over the edge
// slot, as the shell's tests do. And every screen that waits for the session waits through it.

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import * as React from 'react';
import { createElement, type ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SERVER } from '../../api/__tests__/fake-transport';
import type { SessionReach } from '../../auth/clerk-session';
import type { GateEdgeProps, GateLeaveProps } from '../AppGate';
import type { SignOut } from '../use-sign-out';

const shell = vi.hoisted(() => ({
  session: { reach: 'trying' as SessionReach, retry: () => undefined },
  server: null as unknown,
}));

vi.mock('../../auth/AuthRoot', () => ({ useAuthSession: () => shell.session }));
vi.mock('../../connect/current-server', () => ({ hostedServer: () => shell.server }));
vi.mock('../GateStates', () => ({
  GateLoading: () => 'gate-loading',
  GateUnreachable: () => 'gate-unreachable',
}));

const { SessionWait } = await import('../SessionWait');
const { EdgeScreenSlot } = await import('../../styles/edges/ShellEdgeScreen');

// vitest compiles the .tsx with the classic JSX runtime, which reads a global React
vi.stubGlobal('React', React);

// react-dom ships no types here (@types/react-dom is not a dependency): typed at the one call used
const { renderToStaticMarkup } = createRequire(import.meta.url)('react-dom/server') as {
  readonly renderToStaticMarkup: (element: ReactElement) => string;
};

const ROOT = path.resolve(__dirname, '../../..');
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');

/** What the edge slot was handed, and the ways out it was offered. */
function renderWait(onBack?: () => void) {
  const edges: GateEdgeProps[] = [];
  const ways: SignOut[] = [];
  const Edge = (props: GateEdgeProps) => {
    edges.push(props);
    const Leave = props.leave;
    const drawn: GateLeaveProps = {
      children: (way: SignOut) => {
        ways.push(way);
        return way.label;
      },
    };
    return createElement(Leave, drawn);
  };
  const wait = createElement(SessionWait, onBack ? { onBack } : {});
  const markup = renderToStaticMarkup(createElement(EdgeScreenSlot, { edge: Edge }, wait));
  return { markup, edges, ways };
}

beforeEach(() => {
  shell.session = { reach: 'trying', retry: () => undefined };
  shell.server = SERVER;
});

describe('waiting for the session', () => {
  it('is loading while the sign-in service is tried, and once it is ready', () => {
    for (const reach of ['trying', 'ready'] as const) {
      shell.session = { ...shell.session, reach };
      expect(renderWait().markup).toBe('gate-loading');
    }
  });

  it("is the hosted server's Not running once it could not be reached, with the session's retry", () => {
    shell.session = { ...shell.session, reach: 'unreachable' };
    const { edges, ways, markup } = renderWait();
    expect(edges).toHaveLength(1);
    expect(edges[0]).toMatchObject({ server: SERVER, serverName: 'api.example.test' });
    expect(edges[0]?.view).toMatchObject({ kind: 'error', error: { kind: 'network' } });
    expect(edges[0]?.onRetry).toBe(shell.session.retry);
    // no Sign out: Clerk cannot hear one now
    expect(ways).toEqual([]);
    expect(markup).toBe('');
  });

  it('offers Back where the screen has somewhere to go back to', () => {
    shell.session = { ...shell.session, reach: 'unreachable' };
    const onBack = () => undefined;
    const { ways, markup } = renderWait(onBack);
    expect(ways).toEqual([{ signOut: onBack, busy: false, label: 'Back' }]);
    expect(markup).toBe('Back');
  });

  it("says so in the gate's own state with no edge slot above it", () => {
    shell.session = { ...shell.session, reach: 'unreachable' };
    expect(renderToStaticMarkup(createElement(SessionWait))).toBe('gate-unreachable');
  });
});

describe('every screen that waits for the session waits through it (read from the source)', () => {
  it.each([
    ['src/app-state/AppGate.tsx', "if (access.kind === 'loading') return <SessionWait />;"],
    [
      'src/connect/screens/WelcomeScreen.tsx',
      "if (view.kind === 'loading') return <SessionWait />;",
    ],
    [
      'src/connect/screens/ConnectScreen.tsx',
      "if (entry.kind === 'loading') return <SessionWait />;",
    ],
    ['src/connect/scanner/PairLinkScreen.tsx', 'return <SessionWait />;'],
    ['app/(auth)/_layout.tsx', "if (reach !== 'ready') return <SessionWait onBack={back} />;"],
  ])('%s', (file, line) => {
    expect(read(file)).toContain(line);
    expect(read(file)).not.toContain('<LoadingState');
  });
});
