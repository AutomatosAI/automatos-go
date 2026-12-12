// A Studio look's shape and density as Go's tokens (PRD-301 §4.9): the radius rule (each step
// times radius / 8, whole points, round things stay round), the shadow names, and the density
// multipliers with every pressable still at the 44 pt touch.

import { describe, expect, it } from 'vitest';

import { STUDIO_CONTROLS, controlTouchesOf } from '../../controls';
import { MIN_TOUCH } from '../../../ui/paint';
import { STYLE_RADII } from '../radii';
import { STUDIO_SHADOWS } from '../studio';
import {
  DENSITY_SCALE,
  OFFSET_SHADOW,
  STUDIO_LOOK_RADIUS_BASELINE,
  scaleRadius,
  studioLookControls,
  studioLookRadii,
  studioLookShadows,
} from '../studio-look';

const TEXT = `#${'14181c'}`;

describe('the radius rule', () => {
  it("is Studio's own at 8, the baseline", () => {
    expect(STUDIO_LOOK_RADIUS_BASELINE).toBe(8);
    expect(studioLookRadii(8)).toBe(STYLE_RADII.studio);
  });

  it('scales every step by radius / 8 to whole points; full stays round', () => {
    const studio = STYLE_RADII.studio;
    const doubled = studioLookRadii(16);
    expect(doubled.card).toBe(studio.card * 2);
    expect(doubled.control).toBe(studio.control * 2);
    expect(doubled.input).toBe(studio.input * 2);
    expect(doubled.full).toBe(studio.full);
    expect(studioLookRadii(6).card).toBe(6);
    expect(scaleRadius(3, 6)).toBe(2); // 2.25
    expect(scaleRadius(14, 24)).toBe(42);
  });

  it('is square everywhere but the round things at 0', () => {
    const square = studioLookRadii(0);
    expect(square.card).toBe(0);
    expect(square.pill).toBe(0);
    expect(square.sheet).toBe(0);
    expect(square.full).toBe(STYLE_RADII.studio.full);
  });
});

describe('the shadow names', () => {
  it("'soft' is Studio's own; 'none' draws no layer", () => {
    expect(studioLookShadows('soft', TEXT)).toBe(STUDIO_SHADOWS);
    const none = studioLookShadows('none', TEXT);
    expect(Object.values(none).every((layers) => layers.length === 0)).toBe(true);
  });

  it("'raised' lifts every surface further than Studio's", () => {
    const raised = studioLookShadows('raised', TEXT);
    expect(raised.card[0].blurRadius).toBeGreaterThan(STUDIO_SHADOWS.card[0].blurRadius);
    expect(raised.dialog[0].offsetY).toBeGreaterThan(STUDIO_SHADOWS.dialog[0].offsetY);
  });

  it("'offset' is a hard shadow in the text colour, no blur", () => {
    const offset = studioLookShadows('offset', TEXT);
    expect(offset.card).toEqual([
      {
        offsetX: OFFSET_SHADOW.surface,
        offsetY: OFFSET_SHADOW.surface,
        blurRadius: 0,
        color: TEXT,
      },
    ]);
    expect(offset.dialog[0]).toMatchObject({ offsetX: OFFSET_SHADOW.overlay, blurRadius: 0 });
    expect(studioLookShadows('offset', TEXT)).toBe(offset);
  });
});

describe('the density multipliers', () => {
  it('are compact 0.85, standard 1, roomy 1.15', () => {
    expect(DENSITY_SCALE).toEqual({ compact: 0.85, standard: 1, roomy: 1.15 });
    expect(studioLookControls('standard')).toBe(STUDIO_CONTROLS);
  });

  it("scales the controls' heights to whole points, icons and labels unchanged", () => {
    const compact = studioLookControls('compact');
    const roomy = studioLookControls('roomy');
    expect(compact.button.md.height).toBe(Math.round(STUDIO_CONTROLS.button.md.height * 0.85));
    expect(roomy.button.md.height).toBe(Math.round(STUDIO_CONTROLS.button.md.height * 1.15));
    expect(roomy.field.height).toBe(46);
    expect(compact.iconButton.md.box).toBe(31);
    expect(compact.iconButton.md.icon).toBe(STUDIO_CONTROLS.iconButton.md.icon);
    expect(compact.button.md.level).toBe(STUDIO_CONTROLS.button.md.level);
  });

  it.each(['compact', 'roomy'] as const)(
    '%s keeps every pressable at the 44 pt touch',
    (density) => {
      const short = controlTouchesOf(studioLookControls(density)).filter(
        ([, touch]) => touch < MIN_TOUCH,
      );
      expect(short).toEqual([]);
    },
  );
});
