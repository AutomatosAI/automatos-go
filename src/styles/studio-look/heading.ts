// A Studio look's headings (automatos-ai PRD-301 §4.6): its heading weight and case on Studio's
// heading text, the styles Studio draws in its serif (Newsreader 500: the Title 1-6 levels, the
// thread's titles and the display slots), as the web puts them on its serif headings (h1, h2,
// .font-serif). The weight picks the heading family's face nearest it (fonts.ts faceSwap: a tie
// takes the lighter). The case: 'uppercase' is textTransform; 'small-caps' is fontVariant
// ['small-caps'] where the face draws small capitals (fonts.ts SMALL_CAPS_FACES), else as written.
// Pure.

import { FONT_FACES, SMALL_CAPS_FACES, TYPE_FAMILIES } from '../fonts';
import type { TypeStyle } from '../type';
import {
  NONE_LOADED,
  STUDIO_HEADING_WEIGHT,
  faceSwap,
  isStudioOwnFamilies,
  lookFamilies,
  type FaceSwap,
  type LoadedFamilies,
} from './fonts';
import type { StudioLookFonts, StudioLookHeadingCase } from './schema';

/** Studio's heading faces: every face of its serif family, by PostScript name. */
export const STUDIO_HEADING_FACES: ReadonlySet<string> = new Set(
  [...FONT_FACES.values()]
    .filter((face) => face.family === TYPE_FAMILIES.serif)
    .map((face) => face.postscriptName),
);

/** What a look does to Studio's faces: the swap, and the case its headings take. */
export type LookFaces = {
  readonly swap: FaceSwap;
  readonly headingCase: StudioLookHeadingCase;
};

/** The case a heading drawn in this face takes: nothing when it stays as written. */
export function headingCaseStyle(
  headingCase: StudioLookHeadingCase,
  style: TypeStyle,
  smallCaps: ReadonlySet<string> = SMALL_CAPS_FACES,
): Pick<TypeStyle, 'textTransform' | 'fontVariant'> | null {
  if (headingCase === 'uppercase') return { textTransform: 'uppercase' };
  if (headingCase === 'small-caps' && smallCaps.has(style.fontFamily)) {
    return { fontVariant: [...(style.fontVariant ?? []), 'small-caps'] };
  }
  return null;
}

/** Whether the case changes any of the look's heading faces. */
function caseShows(headingCase: StudioLookHeadingCase, swap: FaceSwap): boolean {
  if (headingCase === 'uppercase') return true;
  if (headingCase !== 'small-caps') return false;
  return [...STUDIO_HEADING_FACES].some((face) => SMALL_CAPS_FACES.has(swap.get(face) ?? face));
}

/**
 * The look's faces given the runtime families loaded, or null when it draws every one of Studio's
 * faces as Studio does (Studio's families, its heading weight and a case that shows nowhere).
 */
export function lookFaces(
  fonts: StudioLookFonts,
  loaded: LoadedFamilies = NONE_LOADED,
): LookFaces | null {
  const families = lookFamilies(fonts, loaded);
  const own = isStudioOwnFamilies(families) && fonts.headingWeight === STUDIO_HEADING_WEIGHT;
  const swap: FaceSwap = own ? new Map() : faceSwap(families, fonts.headingWeight);
  const shows = caseShows(fonts.headingCase, swap);
  if (swap.size === 0 && !shows) return null;
  return Object.freeze({ swap, headingCase: shows ? fonts.headingCase : 'as-written' });
}
