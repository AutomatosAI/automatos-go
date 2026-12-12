// A Studio look's fonts on the phone (automatos-ai PRD-301 §4.6, D11): core's font ids mapped onto
// the families Go bundles (fonts.ts), never a download. Pure. Body takes the sans role (Studio's
// Geist), heading the serif role (Studio's Newsreader titles) and code the mono role (Studio's
// Geist Mono). An id the phone does not know, or one in the wrong role (a mono face for body, a
// text face for code), keeps Studio's own family for that role.
//
// Each of Studio's embedded faces is then swapped for the picked family's face nearest its weight
// (a tie takes the lighter), in the same style when the family has it, else upright: Studio's
// Geist 600 under Nunito draws Nunito 700, its Geist Mono 600 under JetBrains Mono draws Bold.
//
// A family loaded at runtime (fonts.ts RUNTIME_FAMILIES: JetBrains Mono) paints only once it has
// loaded (use-look-fonts.ts); until then its role keeps Studio's own family.

import {
  FONT_FACES,
  FONT_FAMILIES,
  RUNTIME_FAMILIES,
  TYPE_FAMILIES,
  type FontFace,
  type FontFamily,
  type FontWeight,
} from '../fonts';
import type { StudioLookFontIds } from './schema';

export type StudioLookFontRole = 'text' | 'mono';

type ListedFont = { readonly family: FontFamily; readonly role: StudioLookFontRole };

const F = FONT_FAMILIES;

const ALL_FACES: readonly FontFace[] = [...FONT_FACES.values()];

/**
 * core's studio_fonts.json ids (PRD-301 §4.6's list) → the family Go bundles. Pixelify Sans and
 * Press Start 2P are not listed (display faces, D11).
 */
export const STUDIO_LOOK_FONTS: Readonly<Record<string, ListedFont>> = Object.freeze({
  geist: { family: F.geist, role: 'text' },
  newsreader: { family: F.newsreader, role: 'text' },
  'instrument-serif': { family: F.instrumentSerif, role: 'text' },
  'bricolage-grotesque': { family: F.bricolageGrotesque, role: 'text' },
  outfit: { family: F.outfit, role: 'text' },
  nunito: { family: F.nunito, role: 'text' },
  fredoka: { family: F.fredoka, role: 'text' },
  rajdhani: { family: F.rajdhani, role: 'text' },
  'chakra-petch': { family: F.chakraPetch, role: 'text' },
  'geist-mono': { family: F.geistMono, role: 'mono' },
  'jetbrains-mono': { family: F.jetbrainsMono, role: 'mono' },
});

/** The families a look paints Studio's three roles with. */
export type StudioLookFamilies = {
  readonly sans: FontFamily;
  readonly serif: FontFamily;
  readonly mono: FontFamily;
};

/** Studio's own: Geist, Newsreader, Geist Mono. */
export const STUDIO_OWN_FAMILIES: StudioLookFamilies = Object.freeze({
  sans: TYPE_FAMILIES.sans,
  serif: TYPE_FAMILIES.serif,
  mono: TYPE_FAMILIES.mono,
});

/** The runtime-loaded families that have loaded this launch. */
export type LoadedFamilies = ReadonlySet<FontFamily>;

/** Nothing loaded at runtime yet. */
export const NONE_LOADED: LoadedFamilies = new Set();

/** The family the id names in this role, or null (an unknown id, or the wrong role). */
function listedFamily(id: string, role: StudioLookFontRole): FontFamily | null {
  const listed = Object.prototype.hasOwnProperty.call(STUDIO_LOOK_FONTS, id)
    ? STUDIO_LOOK_FONTS[id]
    : undefined;
  return listed && listed.role === role ? listed.family : null;
}

/**
 * The listed family for an id in this role, or Studio's own for the role: also while the listed
 * family is a runtime one that has not loaded.
 */
export function lookFamily(
  id: string,
  role: StudioLookFontRole,
  fallback: FontFamily,
  loaded: LoadedFamilies = NONE_LOADED,
): FontFamily {
  const family = listedFamily(id, role);
  if (family === null) return fallback;
  return RUNTIME_FAMILIES.has(family) && !loaded.has(family) ? fallback : family;
}

/** A look's font ids as the three families it paints with, given the runtime families loaded. */
export function lookFamilies(
  fonts: StudioLookFontIds,
  loaded: LoadedFamilies = NONE_LOADED,
): StudioLookFamilies {
  return Object.freeze({
    sans: lookFamily(fonts.body, 'text', STUDIO_OWN_FAMILIES.sans, loaded),
    serif: lookFamily(fonts.heading, 'text', STUDIO_OWN_FAMILIES.serif, loaded),
    mono: lookFamily(fonts.code, 'mono', STUDIO_OWN_FAMILIES.mono, loaded),
  });
}

/** The runtime-loaded families a look's fonts name (each needs loadAsync before it paints). */
export function runtimeFamiliesOf(fonts: StudioLookFontIds): readonly FontFamily[] {
  const named = [
    listedFamily(fonts.body, 'text'),
    listedFamily(fonts.heading, 'text'),
    listedFamily(fonts.code, 'mono'),
  ];
  const runtime = named.filter(
    (family): family is FontFamily => family !== null && RUNTIME_FAMILIES.has(family),
  );
  return [...new Set(runtime)];
}

/** A family's faces loaded at runtime: its PostScript name → its file under assets/fonts/. */
export function runtimeFacesOf(family: FontFamily): readonly FontFace[] {
  return ALL_FACES.filter((face) => face.family === family && face.load === 'runtime');
}

export function isStudioOwnFamilies(families: StudioLookFamilies): boolean {
  const own = STUDIO_OWN_FAMILIES;
  return families.sans === own.sans && families.serif === own.serif && families.mono === own.mono;
}

/** Of a family's faces, the one nearest the weight in the style (else upright); a tie: lighter. */
export function nearestFace(
  family: FontFamily,
  face: Pick<FontFace, 'weight' | 'style'>,
): FontFace | null {
  const own = ALL_FACES.filter((item) => item.family === family);
  const sameStyle = own.filter((item) => item.style === face.style);
  const pool = sameStyle.length > 0 ? sameStyle : own.filter((item) => item.style === 'normal');
  const sorted = [...pool].sort(
    (a, b) =>
      Math.abs(a.weight - face.weight) - Math.abs(b.weight - face.weight) || a.weight - b.weight,
  );
  return sorted[0] ?? null;
}

/** The family each of Studio's role families gives way to. */
function targetOf(family: FontFamily, families: StudioLookFamilies): FontFamily | null {
  if (family === STUDIO_OWN_FAMILIES.sans) return families.sans;
  if (family === STUDIO_OWN_FAMILIES.serif) return families.serif;
  if (family === STUDIO_OWN_FAMILIES.mono) return families.mono;
  return null;
}

/** Studio's heading weight: its titles are Newsreader 500 (typeface/faces.ts), core's default. */
export const STUDIO_HEADING_WEIGHT: FontWeight = 500;

/** Studio's PostScript names → the look's; a face drawn unchanged is left out. */
export type FaceSwap = ReadonlyMap<string, string>;

/**
 * Each of Studio's faces → the look's. A heading face (Studio's serif) takes the heading family's
 * face nearest the heading weight, in its style (else upright); every other face the nearest to its
 * own weight.
 */
export function faceSwap(
  families: StudioLookFamilies,
  headingWeight: FontWeight = STUDIO_HEADING_WEIGHT,
): FaceSwap {
  const entries = ALL_FACES.flatMap((face) => {
    const target = targetOf(face.family, families);
    const heading = face.family === STUDIO_OWN_FAMILIES.serif;
    if (target === null || (!heading && target === face.family)) return [];
    const picked = nearestFace(
      target,
      heading ? { weight: headingWeight, style: face.style } : face,
    );
    return picked && picked.postscriptName !== face.postscriptName
      ? [[face.postscriptName, picked.postscriptName] as const]
      : [];
  });
  return new Map(entries);
}
