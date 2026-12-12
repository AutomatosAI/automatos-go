// A Studio look's shape and density as Go's tokens (automatos-ai PRD-301 §4.1, §4.9): its radius
// onto Studio's radius steps, its shadow onto Studio's shadow names, its density onto the controls'
// sizes. Pure; this directory is where a shadow's colour may be written (D-TOKENS). Studio's own
// values (radius 8, shadow 'soft', density 'standard') answer Studio's own objects, so a look that
// sets nothing paints today's Studio exactly.
//
//   radius   STUDIO_LOOK_RADIUS_RULE: each of Studio's steps times radius / 8 (Studio's card and
//            the web's --radius are 8), rounded to whole points; 'full' stays round. 0 is square
//            everywhere but the round things; 24 is three times Studio's corners.
//   shadow   'soft' Studio's own (spacing.css --shadow-*); 'none' no layer anywhere; 'raised'
//            Studio's ink, lower and wider; 'offset' a hard shadow in the text colour, no blur.
//   density  every control's height times 0.85 / 1 / 1.15 (compact, standard, roomy), whole points;
//            icons and labels keep their sizes and no pressable goes under the 44 pt touch
//            (controls.ts's slop, a segment never under its track's touch).

import { CONTROL_SPECS, STUDIO_CONTROLS, buildControlSizes, type ControlSizes } from '../controls';
import { MIN_TOUCH } from '../../ui/paint';
import type { StudioLookDensity, StudioLookShadow } from '../studio-look/schema';
import type { StyleRadii } from './radii';
import { STYLE_RADII } from './radii';
import { STUDIO_SHADOWS, sourceToHex } from './studio';
import type { RadiusName, ShadowLayer, ShadowName, Shadows } from './types';

/** The edge every box draws (the foundation's 1 pt hairline): a look's border width replaces it. */
export const STUDIO_EDGE_WIDTH = 1;

/** Studio's radius in a look's terms: its cards' 8, the web's --radius. */
export const STUDIO_LOOK_RADIUS_BASELINE = 8;
/** A pill or a circle (radii.ts's ROUND): never scaled. */
const ROUND = 999;

/** The rule, named: Studio's step × radius / STUDIO_LOOK_RADIUS_BASELINE, whole points. */
export function scaleRadius(step: number, radius: number): number {
  if (step >= ROUND) return step;
  return Math.round((step * radius) / STUDIO_LOOK_RADIUS_BASELINE);
}

/** Studio's radii (with the field's) at a look's radius. */
export function studioLookRadii(radius: number): StyleRadii {
  const studio = STYLE_RADII.studio;
  if (radius === STUDIO_LOOK_RADIUS_BASELINE) return studio;
  const entries = (Object.keys(studio) as (RadiusName | 'input')[]).map(
    (name) => [name, scaleRadius(studio[name], radius)] as const,
  );
  return Object.freeze(Object.fromEntries(entries) as Record<RadiusName | 'input', number>);
}

/** Studio's shadow ink (studio.ts SHADOW_INK). */
const SHADOW_INK = '30 50% 18%';

function inkLayer(offsetY: number, blurRadius: number, alpha: number): ShadowLayer {
  return Object.freeze({
    offsetX: 0,
    offsetY,
    blurRadius,
    color: sourceToHex(`hsl(${SHADOW_INK} / ${alpha})`),
  });
}

const NO_LAYERS: readonly ShadowLayer[] = Object.freeze([]);

const NO_SHADOWS: Shadows = Object.freeze({
  hairline: NO_LAYERS,
  card: NO_LAYERS,
  active: NO_LAYERS,
  toast: NO_LAYERS,
  dialog: NO_LAYERS,
});

/** 'raised': Studio's ink, each surface lifted further than Studio's own. */
const RAISED_SHADOWS: Shadows = Object.freeze({
  hairline: Object.freeze([inkLayer(1, 3, 0.08)]),
  card: Object.freeze([inkLayer(2, 6, 0.08)]),
  active: Object.freeze([inkLayer(2, 8, 0.1), inkLayer(1, 3, 0.06)]),
  toast: Object.freeze([inkLayer(8, 24, 0.14)]),
  dialog: Object.freeze([inkLayer(24, 60, 0.2)]),
});

/** 'offset': how far the hard shadow falls, right and down, on a surface and on an overlay. */
export const OFFSET_SHADOW = Object.freeze({ surface: 2, overlay: 4 });

const OVERLAYS: ReadonlySet<ShadowName> = new Set<ShadowName>(['toast', 'dialog']);

function offsetShadows(text: string): Shadows {
  const layer = (name: ShadowName) => {
    const by = OVERLAYS.has(name) ? OFFSET_SHADOW.overlay : OFFSET_SHADOW.surface;
    return Object.freeze([Object.freeze({ offsetX: by, offsetY: by, blurRadius: 0, color: text })]);
  };
  const names = Object.keys(STUDIO_SHADOWS) as ShadowName[];
  return Object.freeze(Object.fromEntries(names.map((name) => [name, layer(name)])) as Shadows);
}

const offsetByText = new Map<string, Shadows>();

/** Studio's shadow names under a look's shadow; `text` is the tone's text colour (#RRGGBB). */
export function studioLookShadows(shadow: StudioLookShadow, text: string): Shadows {
  if (shadow === 'soft') return STUDIO_SHADOWS;
  if (shadow === 'none') return NO_SHADOWS;
  if (shadow === 'raised') return RAISED_SHADOWS;
  const found = offsetByText.get(text);
  if (found) return found;
  const built = offsetShadows(text);
  offsetByText.set(text, built);
  return built;
}

/** The density multipliers (PRD-301 §4.4's --look-space). */
export const DENSITY_SCALE: Readonly<Record<StudioLookDensity, number>> = Object.freeze({
  compact: 0.85,
  standard: 1,
  roomy: 1.15,
});

function scaledSpecs(base: ControlSizes, by: number): ControlSizes {
  const size = (value: number) => Math.round(value * by);
  const { button, iconButton, segment } = base;
  return {
    ...base,
    button: {
      sm: { ...button.sm, height: size(button.sm.height) },
      md: { ...button.md, height: size(button.md.height) },
    },
    buttonMinHeight: size(base.buttonMinHeight),
    panelButtonMinHeight: size(base.panelButtonMinHeight),
    commandCentre: { ...base.commandCentre, height: size(base.commandCentre.height) },
    iconButton: {
      sm: { ...iconButton.sm, box: Math.max(size(iconButton.sm.box), iconButton.sm.icon) },
      md: { ...iconButton.md, box: Math.max(size(iconButton.md.box), iconButton.md.icon) },
      lg: { ...iconButton.lg, box: Math.max(size(iconButton.lg.box), iconButton.lg.icon) },
    },
    field: {
      height: size(base.field.height),
      multilineMinHeight: size(base.field.multilineMinHeight),
    },
    pillMinHeight: size(base.pillMinHeight),
    segment: {
      ...segment,
      minHeight: Math.max(size(segment.minHeight), MIN_TOUCH - 2 * segment.trackInset),
      paddingY: size(segment.paddingY),
    },
  };
}

const DENSITY_CONTROLS: Readonly<Record<StudioLookDensity, ControlSizes>> = Object.freeze({
  compact: buildControlSizes(scaledSpecs(CONTROL_SPECS, DENSITY_SCALE.compact)),
  standard: STUDIO_CONTROLS,
  roomy: buildControlSizes(scaledSpecs(CONTROL_SPECS, DENSITY_SCALE.roomy)),
});

/** Studio's controls at a look's density (built once each, when the module loads). */
export function studioLookControls(density: StudioLookDensity): ControlSizes {
  return DENSITY_CONTROLS[density];
}
