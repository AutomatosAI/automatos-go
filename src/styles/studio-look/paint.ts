// What the phone keeps of Studio's own look (automatos-ai PRD-301 §4.9): the resolved answer's
// colours as Studio's colours per tone (null: Studio's own), and its fonts, shape, density and
// motion as they came. Pure; data only (D-NO-CODE). The colours are read as an installed theme's
// are (themes/paint.ts): each token over that tone's Studio value, the three names the Studio
// layout has no colour for dropped, and every MOBILE_CONTRAST_PAIRS pair under AA logged (core's
// check refuses such a look; the phone still paints what core serves).

import { logger } from '../../lib/logger';
import { contrastProblems, themeColour } from '../themes/paint';
import { STUDIO_COLOURS, tokenName } from '../tokens/studio';
import type { ColourName, ColourScheme, Colours } from '../tokens/types';
import type {
  ResolvedStudioLook,
  StudioLookBorderWidth,
  StudioLookDensity,
  StudioLookFonts,
  StudioLookMotion,
  StudioLookShadow,
} from './schema';

export type StudioLookPaint = {
  /** null: Studio's own colours (the answer's tokens were null). */
  readonly colours: Readonly<Record<ColourScheme, Colours>> | null;
  /** The three ids, and the heading's weight and case. */
  readonly fonts: StudioLookFonts;
  readonly radius: number;
  readonly borderWidth: StudioLookBorderWidth;
  readonly shadow: StudioLookShadow;
  readonly density: StudioLookDensity;
  readonly motion: StudioLookMotion;
};

type Studio = Readonly<Record<ColourScheme, Colours>>;

function isStudioColour(name: string, studio: Colours): name is ColourName {
  return Object.prototype.hasOwnProperty.call(studio, name);
}

function toneColours(
  tone: ColourScheme,
  tokens: Readonly<Record<string, string>>,
  studio: Colours,
): Colours {
  const overlay = Object.entries(tokens).flatMap(([key, value]) => {
    const name = tokenName(key);
    const colour = themeColour(value);
    return colour !== null && isStudioColour(name, studio) ? [[name, colour] as const] : [];
  });
  const painted = Object.freeze({ ...studio, ...Object.fromEntries(overlay) }) as Colours;
  const problems = contrastProblems(painted, new Set(Object.keys(tokens)));
  if (problems.length > 0) {
    logger.warn(`[styles] Studio look ${tone}: under AA: ${problems.join('; ')}`);
  }
  return painted;
}

/** The paint the phone keeps for a resolved answer, or null when nobody set a look. */
export function studioLookPaint(
  answer: ResolvedStudioLook,
  studio: Studio = STUDIO_COLOURS,
): StudioLookPaint | null {
  const { look, tokens } = answer;
  if (!look) return null;
  const colours = tokens
    ? Object.freeze({
        light: toneColours('light', tokens.light, studio.light),
        dark: toneColours('dark', tokens.dark, studio.dark),
      })
    : null;
  return Object.freeze({
    colours,
    fonts: Object.freeze({ ...look.fonts }),
    radius: look.shape.radius,
    borderWidth: look.shape.borderWidth,
    shadow: look.shape.shadow,
    density: look.density,
    motion: look.motion,
  });
}
