// Studio's own look in the theme read (PRD-301 §4.9): refreshThemes asks for the resolved look only
// when discovery lists studio_look, keeps it in the store (and MMKV) like the theme painting, keeps
// none on an older server or for Classic, and keeps the phone's look when only the look's read fails.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { GateInput } from '../../../api/capabilities';
import { createApiClient } from '../../../api/client';
import { SERVER, fakeTransport, jsonReply, reply } from '../../../api/__tests__/fake-transport';
import type { TransportRequest } from '../../../api/transport-types';
import { logger } from '../../../lib/logger';
import { memoryStorage } from '../../../storage/encrypted-storage';

vi.mock('../../themes/files', () => ({
  cachePaintFiles: async () => true,
  localThemeFile: () => null,
}));

vi.mock('../../themes/fonts', () => ({
  loadThemeFonts: async (paint: { installId: string }) => ({
    installId: paint.installId,
    families: {},
  }),
  applyThemeFonts: async () => undefined,
}));

const { refreshThemes, sessionKey } = await import('../../themes/sync');
const { appStyleSources, createStyleStore } = await import('../../provider/store');
const { STUDIO_LOOK_KEY } = await import('../cache');
const { look, lookPaint, resolved } = await import('./fixtures');

const LOOK_PATH = '/api/themes/studio-look/resolved';

const WITH_STUDIO_LOOK: GateInput = Object.freeze({
  capabilities: Object.freeze(['mobile_theme' as const, 'studio_look' as const]),
  push: Object.freeze({ expo: false }),
});
const WITHOUT_STUDIO_LOOK: GateInput = Object.freeze({
  capabilities: Object.freeze(['mobile_theme' as const]),
  push: Object.freeze({ expo: false }),
});

const ON_STUDIO = { choice: 'studio', source: 'choice', theme: null };

function serverWith(routes: Readonly<Record<string, unknown>>, asked: string[] = []) {
  const answer = (request: TransportRequest) => {
    const path = request.url.slice(SERVER.apiUrl.length);
    asked.push(path);
    if (!(path in routes)) return reply(404);
    const value = routes[path];
    return value instanceof Error ? reply(503) : jsonReply(200, value);
  };
  return createApiClient({
    server: SERVER,
    getToken: async () => 'tok',
    getWorkspaceId: () => 'ws-1',
    transport: fakeTransport(answer),
  });
}

function studioServer(lookAnswer: unknown, active: unknown = ON_STUDIO, asked: string[] = []) {
  return serverWith(
    {
      '/api/themes/active': active,
      '/api/themes/installed': { installs: [] },
      [LOOK_PATH]: lookAnswer,
    },
    asked,
  );
}

function setup(client: ReturnType<typeof serverWith>, discovery = WITH_STUDIO_LOOK) {
  const storage = memoryStorage();
  const store = createStyleStore(appStyleSources(() => storage));
  const deps = {
    session: sessionKey(SERVER.apiUrl, 'ws-1'),
    client,
    discovery,
    store,
    crossfade: vi.fn((swap: () => void) => swap()),
    reduceMotion: false,
    onLost: vi.fn(),
  };
  return { store, storage, deps };
}

beforeEach(() => {
  vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Studio's look in the theme read", () => {
  it('reads it under studio_look and keeps it in the store and on the phone', async () => {
    const { store, storage, deps } = setup(
      studioServer(resolved({ look: look({ density: 'roomy' }) })),
    );
    await refreshThemes(deps);
    expect(store.getState().studioLook?.density).toBe('roomy');
    expect(store.getState().studioLook?.colours).not.toBeNull();
    expect(storage.getItem(STUDIO_LOOK_KEY)).not.toBeNull();
  });

  it('never asks an older server: no capability, no look, the route not called', async () => {
    const asked: string[] = [];
    const { store, deps } = setup(studioServer(resolved(), ON_STUDIO, asked), WITHOUT_STUDIO_LOOK);
    store.getState().setStudioLook(lookPaint({ radius: 0 }));
    await refreshThemes(deps);
    expect(asked).not.toContain(LOOK_PATH);
    expect(store.getState().studioLook).toBeNull();
  });

  it('keeps none when nobody set a look, or the server answers 404', async () => {
    const plain = setup(studioServer(resolved({ look: null, tokens: null })));
    await refreshThemes(plain.deps);
    expect(plain.store.getState().studioLook).toBeNull();
    const missing = setup(
      serverWith({ '/api/themes/active': ON_STUDIO, '/api/themes/installed': { installs: [] } }),
    );
    missing.store.getState().setStudioLook(lookPaint());
    await refreshThemes(missing.deps);
    expect(missing.store.getState().studioLook).toBeNull();
  });

  it('keeps none while Studio is on Classic (D4)', async () => {
    const classic = { choice: 'classic', source: 'choice', theme: null };
    const { store, deps } = setup(studioServer(resolved(), classic));
    await refreshThemes(deps);
    expect(store.getState().studioLook).toBeNull();
    expect(store.getState().followed).toEqual({ kind: 'builtin', id: 'studio' });
  });

  it("keeps the phone's look when only the look's read fails, and the rest still applies", async () => {
    const { store, deps } = setup(studioServer(new Error('down')));
    const kept = lookPaint({ radius: 16 });
    store.getState().setStudioLook(kept);
    await refreshThemes(deps);
    expect(store.getState().studioLook).toEqual(kept);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining("Studio's look could not be read"),
      expect.anything(),
    );
  });

  it("keeps the phone's look when the answer is refused (a mobile token that is not a triplet)", async () => {
    const tokens = { light: { '--background': '0 0% 101%' }, dark: {} };
    const { store, deps } = setup(studioServer(resolved({ tokens })));
    const kept = lookPaint({ radius: 4 });
    store.getState().setStudioLook(kept);
    await refreshThemes(deps);
    expect(store.getState().studioLook).toEqual(kept);
  });
});
