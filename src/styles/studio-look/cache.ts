// Studio's own look kept on the phone for the first frame (automatos-ai PRD-301 §4.9), as the theme
// answer is (themes/cache.ts): in the app's encrypted MMKV store under styles.studioLook, so a phone
// on Studio opens in its look before any read. Every value read back is checked again: every colour
// #RRGGBB(AA) under each of Studio's names, the fonts as ids, the shape, density and motion as the
// contract's words. Anything that does not fit is no look (plain Studio). A failing store is
// logged, never thrown.

import { z } from 'zod';

import type { KeyValueStorage } from '../../storage/encrypted-storage';
import { storedPart, type StoredPart } from '../themes/cache';
import { STUDIO_COLOURS } from '../tokens/studio';
import type { ColourName, Colours } from '../tokens/types';
import type { StudioLookPaint } from './paint';
import {
  STUDIO_LOOK_DENSITIES,
  HeadingWeightSchema,
  STUDIO_LOOK_HEADING_CASES,
  STUDIO_LOOK_MOTIONS,
  STUDIO_LOOK_RADIUS_MAX,
  STUDIO_LOOK_RADIUS_MIN,
  STUDIO_LOOK_SHADOWS,
} from './schema';

export const STUDIO_LOOK_KEY = 'styles.studioLook';
/** The stored look's version; a value written under any other version is no look. */
export const STUDIO_LOOK_VERSION = 1;

const COLOUR_NAMES = Object.keys(STUDIO_COLOURS.light) as ColourName[];
const ColourValue = z.string().regex(/^#[0-9A-Fa-f]{6}(?:[0-9A-Fa-f]{2})?$/);
const ColoursSchema = z
  .object(Object.fromEntries(COLOUR_NAMES.map((name) => [name, ColourValue])))
  .transform((colours) => Object.freeze(colours) as Colours);

const FontId = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const StoredLookSchema = z.object({
  colours: z
    .object({ light: ColoursSchema, dark: ColoursSchema })
    .transform((colours) => Object.freeze(colours))
    .nullable(),
  fonts: z
    .object({
      body: FontId,
      heading: FontId,
      code: FontId,
      headingWeight: HeadingWeightSchema,
      headingCase: z.enum(STUDIO_LOOK_HEADING_CASES),
    })
    .transform((fonts) => Object.freeze(fonts)),
  radius: z.number().int().min(STUDIO_LOOK_RADIUS_MIN).max(STUDIO_LOOK_RADIUS_MAX),
  borderWidth: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  shadow: z.enum(STUDIO_LOOK_SHADOWS),
  density: z.enum(STUDIO_LOOK_DENSITIES),
  motion: z.enum(STUDIO_LOOK_MOTIONS),
});

const StoredSchema = z.object({ v: z.literal(STUDIO_LOOK_VERSION), look: z.unknown() });

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function serialiseStudioLook(look: StudioLookPaint | null): string {
  return JSON.stringify({ v: STUDIO_LOOK_VERSION, look });
}

/** Two looks that would be stored the same. */
export function sameStudioLook(a: StudioLookPaint | null, b: StudioLookPaint | null): boolean {
  return a === b || serialiseStudioLook(a) === serialiseStudioLook(b);
}

/** The stored look back, checked whole; anything that does not fit is no look. */
export function parseStudioLook(raw: unknown): StudioLookPaint | null {
  if (typeof raw !== 'string') return null;
  const stored = StoredSchema.safeParse(parseJson(raw));
  if (!stored.success || stored.data.look === null) return null;
  const look = StoredLookSchema.safeParse(stored.data.look);
  return look.success ? Object.freeze(look.data) : null;
}

export function studioLookPart(storage: () => KeyValueStorage): StoredPart<StudioLookPaint | null> {
  return storedPart<StudioLookPaint | null>(storage, {
    key: STUDIO_LOOK_KEY,
    what: 'Studio look',
    fallback: null,
    serialise: serialiseStudioLook,
    parse: parseStudioLook,
  });
}
