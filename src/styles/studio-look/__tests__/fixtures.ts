// Shared test data for Studio's own look (automatos-ai PRD-301): resolved answers in the shape core's
// contract.ts ResolvedStudioLook gives them, with the fields the phone ignores (sources, preset,
// colours, headingWeight, headingCase) present as core sends them. No colour literal is written out
// (the D-TOKENS lint reads tests too): tokens are 'H S% L%' triplets.

import type { StudioLookPaint } from '../paint';

export const NIGHT = Object.freeze({
  '--background': '220 20% 10%',
  '--foreground': '0 0% 98%',
  '--card': '220 20% 14%',
  '--card-foreground': '0 0% 98%',
  '--primary': '210 90% 60%',
  '--primary-foreground': '220 20% 10%',
  '--ring': '210 90% 60%',
});

export const DAY = Object.freeze({
  '--background': '0 0% 100%',
  '--foreground': '220 15% 10%',
  '--card': '0 0% 98%',
  '--card-foreground': '220 15% 10%',
  '--primary': '215 80% 40%',
  '--primary-foreground': '0 0% 100%',
  '--ring': '215 80% 40%',
});

export type LookOverrides = {
  readonly fonts?: Partial<{ body: string; heading: string; code: string }>;
  readonly shape?: Partial<{ radius: number; borderWidth: number; shadow: string }>;
  readonly density?: string;
  readonly motion?: string;
};

/** A full look as core serves it (§4.1), Studio's own values unless overridden. */
export function look(overrides: LookOverrides = {}) {
  return {
    schema: 'automatos-studio-look/v1',
    preset: 'plain',
    colours: null,
    fonts: {
      body: 'geist',
      heading: 'newsreader',
      code: 'geist-mono',
      headingWeight: 500,
      headingCase: 'as-written',
      ...overrides.fonts,
    },
    shape: { radius: 8, borderWidth: 1, shadow: 'soft', ...overrides.shape },
    density: overrides.density ?? 'standard',
    motion: overrides.motion ?? 'full',
  };
}

const SOURCES = Object.freeze({
  colours: 'workspace',
  fonts: 'workspace',
  shape: 'mine',
  density: 'mine',
  motion: 'studio',
});

/** GET /api/themes/studio-look/resolved as core answers it. */
export function resolved(
  body: { readonly look?: unknown; readonly tokens?: unknown } = {},
): Record<string, unknown> {
  return {
    schema: 'automatos-studio-look/v1',
    look: 'look' in body ? body.look : look(),
    sources: SOURCES,
    tokens: 'tokens' in body ? body.tokens : { light: DAY, dark: NIGHT },
  };
}

/** A kept look with Studio's own values unless overridden. */
export function lookPaint(overrides: Partial<StudioLookPaint> = {}): StudioLookPaint {
  return {
    colours: null,
    fonts: { body: 'geist', heading: 'newsreader', code: 'geist-mono' },
    radius: 8,
    borderWidth: 1,
    shadow: 'soft',
    density: 'standard',
    motion: 'full',
    ...overrides,
  };
}
