// Studio's own look as the phone reads it (automatos-ai PRD-301 §4.1, §4.9): GET
// /api/themes/studio-look/resolved, core's ResolvedStudioLook (frontend/lib/studio-look/contract.ts).
// Strict on what the phone reads, as data only (D-NO-CODE): of each tone's tokens it keeps the 24
// MOBILE_TOKEN_NAMES, each an 'H S% L%' triplet the vendored converter reads (a bad kept triplet
// refuses the answer, so the phone keeps what it had; core's other names are ignored); fonts as ids of core's bundled
// list with the heading's weight and case; shape, density and motion as the contract's fixed words
// and numbers. Fields the phone does not read (sources, preset, the colours themselves) are ignored.

import { z } from 'zod';

import { tripletToHex } from '../../core/web/lib/look-kit/hsl';
import { MOBILE_TOKEN_NAMES } from '../themes/paint';

/** core's STUDIO_LOOK_SCHEMA. */
export const STUDIO_LOOK_SCHEMA = 'automatos-studio-look/v1';

/** core's RADIUS_MIN and RADIUS_MAX: whole px. */
export const STUDIO_LOOK_RADIUS_MIN = 0;
export const STUDIO_LOOK_RADIUS_MAX = 24;
export const STUDIO_LOOK_BORDER_WIDTHS = [0, 1, 2, 3] as const;
export const STUDIO_LOOK_SHADOWS = ['none', 'soft', 'raised', 'offset'] as const;
export const STUDIO_LOOK_DENSITIES = ['compact', 'standard', 'roomy'] as const;
export const STUDIO_LOOK_MOTIONS = ['full', 'reduced', 'off'] as const;
/** core's HEADING_WEIGHTS and HEADING_CASES. */
export const STUDIO_LOOK_HEADING_WEIGHTS = [400, 500, 600, 700] as const;
export const STUDIO_LOOK_HEADING_CASES = ['as-written', 'uppercase', 'small-caps'] as const;

export type StudioLookBorderWidth = (typeof STUDIO_LOOK_BORDER_WIDTHS)[number];
export type StudioLookShadow = (typeof STUDIO_LOOK_SHADOWS)[number];
export type StudioLookDensity = (typeof STUDIO_LOOK_DENSITIES)[number];
export type StudioLookMotion = (typeof STUDIO_LOOK_MOTIONS)[number];
export type StudioLookHeadingWeight = (typeof STUDIO_LOOK_HEADING_WEIGHTS)[number];
export type StudioLookHeadingCase = (typeof STUDIO_LOOK_HEADING_CASES)[number];

/** A font id of core's list (studio_fonts.json): lower-case words joined by '-'. */
const FONT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FONT_ID_MAX = 64;

const TOKEN_NAMES: ReadonlySet<string> = new Set(MOBILE_TOKEN_NAMES);

function isTriplet(value: string): boolean {
  try {
    tripletToHex(value);
    return true;
  } catch {
    return false;
  }
}

const TripletSchema = z.string().refine(isTriplet, "not an 'H S% L%' triplet");

/**
 * One tone's tokens. Core sends every Studio token (37: triplets, status colours and pre-wrapped
 * aliases); the phone keeps the 24 MOBILE_TOKEN_NAMES, ignores the rest whatever their form, and
 * refuses the answer when a kept value is not a triplet.
 */
const ToneTokensSchema = z
  .record(z.string(), z.unknown())
  .transform((tokens) =>
    Object.fromEntries(Object.entries(tokens).filter(([name]) => TOKEN_NAMES.has(name))),
  )
  .pipe(z.record(z.string(), TripletSchema))
  .transform((tokens) => Object.freeze({ ...tokens }));

const FontIdSchema = z.string().min(1).max(FONT_ID_MAX).regex(FONT_ID);

/** The heading's weight: one of core's four. */
export const HeadingWeightSchema = z.union([
  z.literal(400),
  z.literal(500),
  z.literal(600),
  z.literal(700),
]);

const FontsSchema = z.object({
  body: FontIdSchema,
  heading: FontIdSchema,
  code: FontIdSchema,
  headingWeight: HeadingWeightSchema,
  headingCase: z.enum(STUDIO_LOOK_HEADING_CASES),
});

const ShapeSchema = z.object({
  radius: z.number().int().min(STUDIO_LOOK_RADIUS_MIN).max(STUDIO_LOOK_RADIUS_MAX),
  borderWidth: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  shadow: z.enum(STUDIO_LOOK_SHADOWS),
});

const LookSchema = z.object({
  schema: z.literal(STUDIO_LOOK_SCHEMA),
  fonts: FontsSchema,
  shape: ShapeSchema,
  density: z.enum(STUDIO_LOOK_DENSITIES),
  motion: z.enum(STUDIO_LOOK_MOTIONS),
});

export const ResolvedStudioLookSchema = z.object({
  schema: z.literal(STUDIO_LOOK_SCHEMA),
  /** null: nobody set anything, plain Studio. */
  look: LookSchema.nullable(),
  /** null: the resolved colours are Studio's own, so the phone paints its own Studio colours. */
  tokens: z.object({ light: ToneTokensSchema, dark: ToneTokensSchema }).nullable(),
});

export type ResolvedStudioLook = Readonly<z.output<typeof ResolvedStudioLookSchema>>;
export type StudioLookAnswer = NonNullable<ResolvedStudioLook['look']>;
export type StudioLookFonts = StudioLookAnswer['fonts'];
/** The three font ids alone (body, heading, code). */
export type StudioLookFontIds = Pick<StudioLookFonts, 'body' | 'heading' | 'code'>;
