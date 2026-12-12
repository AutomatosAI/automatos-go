// A Studio look's fonts on the phone (automatos-ai PRD-301 §4.6, D11): core's font ids mapped onto
// the families Go bundles (fonts.ts), never a download. Pure. Body takes the sans role (Studio's
// Geist), heading the serif role (Studio's Newsreader titles) and code the mono role (Studio's
// Geist Mono). An id the phone does not know, or one in the wrong role (a mono face for body, a
// text face for code), keeps Studio's own family for that role.
//
// Each of Studio's embedded faces is then swapped for the picked family's face nearest its weight
// (a tie takes the lighter), in the same style when the family has it, else upright: Studio's
// Geist 600 under Nunito draws Nunito 700, its Geist Mono 600 under JetBrains Mono draws Bold.

import { FONT_FACES, FONT_FAMILIES, TYPE_FAMILIES, type FontFace, type FontFamily } from '../fonts';
import type { StudioLookFontIds } from './schema';

export type StudioLookFontRole = 'text' | 'mono';

type ListedFont = { readonly family: FontFamily; readonly role: StudioLookFontRole };

const F = FONT_FAMILIES;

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

/** The listed family for an id in this role, or Studio's own for the role. */
export function lookFamily(id: string, role: StudioLookFontRole, fallback: FontFamily): FontFamily {
  const listed = Object.prototype.hasOwnProperty.call(STUDIO_LOOK_FONTS, id)
    ? STUDIO_LOOK_FONTS[id]
    : undefined;
  return listed && listed.role === role ? listed.family : fallback;
}

/** A look's font ids as the three families it paints with. */
export function lookFamilies(fonts: StudioLookFontIds): StudioLookFamilies {
  return Object.freeze({
    sans: lookFamily(fonts.body, 'text', STUDIO_OWN_FAMILIES.sans),
    serif: lookFamily(fonts.heading, 'text', STUDIO_OWN_FAMILIES.serif),
    mono: lookFamily(fonts.code, 'mono', STUDIO_OWN_FAMILIES.mono),
  });
}

export function isStudioOwnFamilies(families: StudioLookFamilies): boolean {
  const own = STUDIO_OWN_FAMILIES;
  return families.sans === own.sans && families.serif === own.serif && families.mono === own.mono;
}

const ALL_FACES: readonly FontFace[] = [...FONT_FACES.values()];

/** Of a family's faces, the one nearest the weight in the style (else upright); a tie: lighter. */
export function nearestFace(family: FontFamily, face: FontFace): FontFace | null {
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

/** Studio's PostScript names → the look's; a face whose family is unchanged is left out. */
export type FaceSwap = ReadonlyMap<string, string>;

export function faceSwap(families: StudioLookFamilies): FaceSwap {
  const entries = ALL_FACES.flatMap((face) => {
    const target = targetOf(face.family, families);
    if (target === null || target === face.family) return [];
    const picked = nearestFace(target, face);
    return picked ? [[face.postscriptName, picked.postscriptName] as const] : [];
  });
  return new Map(entries);
}
