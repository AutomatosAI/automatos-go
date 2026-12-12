// Studio painted in its own look (automatos-ai PRD-301 §4.9, D5): the parts of a resolved Studio
// style a look changes, over Studio's own. Pure; provider/resolve.ts calls it only while the
// painted style is the built-in Studio. Each part a look leaves at Studio's own value is Studio's
// own object, and a look that changes nothing answers Studio's own token set, so the phone paints
// today's Studio exactly.
//
//   colours  the look's per tone, else Studio's (tokens null)
//   radii    tokens/studio-look.ts studioLookRadii (radius / 8 times each step)
//   edge     the look's border width (Studio's hairline is 1)
//   shadows  tokens/studio-look.ts studioLookShadows, in the tone's text colour for 'offset'
//   type     Studio's faces swapped for the look's families (fonts.ts, type.ts)
//   controls tokens/studio-look.ts studioLookControls (the density's multiplier)
//   motion   'reduced' and 'off' still Studio's loops (resolve.ts motionOf); the OS wins over 'full'

import { STUDIO_CONTROLS, type ControlSizes } from '../controls';
import { STYLE_RADII, type StyleRadii } from '../tokens/radii';
import { STUDIO_SHADOWS, STUDIO_THREAD, studioTokens } from '../tokens/studio';
import {
  STUDIO_EDGE_WIDTH,
  studioLookControls,
  studioLookRadii,
  studioLookShadows,
} from '../tokens/studio-look';
import { threadPaint } from '../tokens/thread';
import type { ColourScheme, Tokens } from '../tokens/types';
import { styleType, type StyleType } from '../typeface/scale';
import { faceSwap, isStudioOwnFamilies, lookFamilies, type FaceSwap } from './fonts';
import type { StudioLookPaint } from './paint';
import { swappedStyleType, swappedTypeScale } from './type';

/** The parts of a Studio style a look paints. */
export type StudioLookParts = {
  readonly tokens: Tokens;
  readonly radii: StyleRadii;
  readonly type: StyleType;
  readonly controls: ControlSizes;
  readonly edgeWidth: number;
};

const swaps = new WeakMap<StudioLookPaint, FaceSwap | null>();

/** The look's face swap, or null when its fonts are Studio's own; once per look. */
function swapOf(look: StudioLookPaint): FaceSwap | null {
  if (swaps.has(look)) return swaps.get(look) ?? null;
  const families = lookFamilies(look.fonts);
  const swap = isStudioOwnFamilies(families) ? null : faceSwap(families);
  swaps.set(look, swap);
  return swap;
}

function lookTokens(look: StudioLookPaint, scheme: ColourScheme, radii: StyleRadii): Tokens {
  const own = studioTokens(scheme);
  const colours = look.colours ? look.colours[scheme] : own.colours;
  const shadows = studioLookShadows(look.shadow, colours.foreground);
  const swap = swapOf(look);
  const unchanged =
    colours === own.colours && radii === STYLE_RADII.studio && shadows === STUDIO_SHADOWS;
  if (unchanged && !swap) return own;
  return Object.freeze({
    ...own,
    colours,
    radii,
    shadows,
    type: swap ? swappedTypeScale(own.type, swap) : own.type,
    thread: look.colours ? threadPaint(colours, STUDIO_THREAD[scheme].sail) : own.thread,
  });
}

function build(look: StudioLookPaint, scheme: ColourScheme): StudioLookParts {
  const radii = studioLookRadii(look.radius);
  const swap = swapOf(look);
  const type = styleType({ layout: 'studio' });
  return Object.freeze({
    tokens: lookTokens(look, scheme, radii),
    radii,
    type: swap ? swappedStyleType(type, swap) : type,
    controls: studioLookControls(look.density),
    edgeWidth: look.borderWidth,
  });
}

const built = new WeakMap<StudioLookPaint, Partial<Record<ColourScheme, StudioLookParts>>>();

/** Studio's parts in this look and tone: the same object back while the look is the same. */
export function studioLookParts(look: StudioLookPaint, scheme: ColourScheme): StudioLookParts {
  const sets = built.get(look) ?? {};
  const found = sets[scheme];
  if (found) return found;
  const parts = build(look, scheme);
  built.set(look, { ...sets, [scheme]: parts });
  return parts;
}

/** Studio's own parts (no look): what the phone paints for plain Studio. */
export function studioOwnParts(scheme: ColourScheme): StudioLookParts {
  return {
    tokens: studioTokens(scheme),
    radii: STYLE_RADII.studio,
    type: styleType({ layout: 'studio' }),
    controls: STUDIO_CONTROLS,
    edgeWidth: STUDIO_EDGE_WIDTH,
  };
}
