// Studio's own look painted (PRD-301 §4.9, D4, D5): only while the built-in Studio is the style,
// never under Play or an installed theme; the look's colours per tone (Studio's own when its tokens
// are null), its corners, edge, shadows, faces and density; its motion 'reduced' and 'off' still the
// loops while the phone's Reduce Motion still wins; a look of Studio's own values paints today's
// Studio exactly.

import { describe, expect, it } from 'vitest';

import { EMBER } from '../../../core/frozen/lib/looks/presets';
import { dressOf } from '../../dress/dress';
import { HAIRLINE } from '../../dress/paints';
import { FONT_FAMILIES, fontFace } from '../../fonts';
import { HUD_DEFAULT_LOOK } from '../../hud/look-schema';
import { resolveStyle, type StyleInput } from '../../provider/resolve';
import { builtinChoice, themeChoice, type StyleChoice } from '../../registry/style-id';
import { STUDIO_CONTROLS } from '../../controls';
import { STYLE_RADII } from '../../tokens/radii';
import { STUDIO_SHADOWS, studioTokens } from '../../tokens/studio';
import { studioLookControls } from '../../tokens/studio-look';
import { styleType } from '../../typeface/scale';
import { studioLookPaint } from '../paint';
import { ResolvedStudioLookSchema } from '../schema';
import { lookPaint, resolved } from './fixtures';

const STUDIO = builtinChoice('studio');
const INSTALL_ID = '3f2b6c1e-9d4a-4b7e-8c21-5a6f0e9d1b42';

function input(choice: StyleChoice, overrides: Partial<StyleInput> = {}): StyleInput {
  return {
    choice,
    studioScheme: 'light',
    systemScheme: 'light',
    playLook: EMBER,
    hudLook: HUD_DEFAULT_LOOK,
    themePaint: null,
    reduceMotion: false,
    ...overrides,
  };
}

const PAINTED = studioLookPaint(ResolvedStudioLookSchema.parse(resolved()));
if (!PAINTED) throw new Error('the fixture paints a look');
const SHAPED = lookPaint({ radius: 16, borderWidth: 2, shadow: 'none', density: 'roomy' });

describe('where the look paints', () => {
  it("paints under the built-in Studio: the look's colours in each tone", () => {
    const light = resolveStyle(input(STUDIO, { studioLook: PAINTED }));
    const dark = resolveStyle(input(STUDIO, { studioLook: PAINTED, studioScheme: 'dark' }));
    expect(light.tokens.colours).toBe(PAINTED.colours?.light);
    expect(dark.tokens.colours).toBe(PAINTED.colours?.dark);
    expect(light.tokens.colours.background).not.toBe(studioTokens('light').colours.background);
  });

  it('never under Play or an installed theme on the Studio layout', () => {
    const play = resolveStyle(input(builtinChoice('play'), { studioLook: SHAPED }));
    expect(play.radii).toBe(STYLE_RADII.play);
    expect(play.edgeWidth).toBe(HAIRLINE);
    const theme = resolveStyle(input(themeChoice(INSTALL_ID), { studioLook: SHAPED }));
    expect(theme.tokens).toBe(studioTokens('light'));
    expect(theme.radii).toBe(STYLE_RADII.studio);
  });

  it("is today's Studio exactly with no look, or a look of Studio's own values", () => {
    for (const studioLook of [null, undefined, lookPaint()]) {
      const style = resolveStyle(input(STUDIO, { studioLook }));
      expect(style.tokens).toBe(studioTokens('light'));
      expect(style.radii).toBe(STYLE_RADII.studio);
      expect(style.controls).toBe(STUDIO_CONTROLS);
      expect(style.type).toBe(styleType({ layout: 'studio' }));
      expect(style.edgeWidth).toBe(HAIRLINE);
      expect(style.motion).toEqual({ loops: true, reason: null });
    }
  });
});

describe('what the look paints', () => {
  it("keeps Studio's colours when the tokens are null, and still paints its shape and density", () => {
    const style = resolveStyle(input(STUDIO, { studioLook: SHAPED }));
    expect(style.tokens.colours).toBe(studioTokens('light').colours);
    expect(style.radii.card).toBe(STYLE_RADII.studio.card * 2);
    expect(style.tokens.radii).toBe(style.radii);
    expect(style.tokens.shadows.card).toEqual([]);
    expect(style.controls).toBe(studioLookControls('roomy'));
    expect(style.edgeWidth).toBe(2);
    expect(style.tokens.shadows).not.toBe(STUDIO_SHADOWS);
  });

  it("dresses every edge at the look's width: panels, pills, rules, buttons and fields", () => {
    const dress = dressOf(resolveStyle(input(STUDIO, { studioLook: SHAPED })));
    expect(dress.edgeWidth).toBe(2);
    expect(dress.paints.panel.borderWidth).toBe(2);
    expect(dress.paints.pill.selectedBorderWidth).toBe(2);
    expect(dress.row.separatorWidth).toBe(2);
    expect(dress.button.radius).toBe(STYLE_RADII.studio.control * 2);
    expect(dressOf(resolveStyle(input(STUDIO))).edgeWidth).toBe(HAIRLINE);
  });

  it("puts the look's faces on Studio's type; an unknown id keeps Studio's", () => {
    const fonts = { body: 'outfit', heading: 'unknown-face', code: 'jetbrains-mono' };
    const lookFonts = new Set([FONT_FAMILIES.jetbrainsMono]);
    const style = resolveStyle(input(STUDIO, { studioLook: lookPaint({ fonts }), lookFonts }));
    expect(style.tokens.type.body1.fontFamily).toBe(
      fontFace(FONT_FAMILIES.outfit, 600)?.postscriptName,
    );
    expect(style.tokens.type.title1).toBe(studioTokens('light').type.title1);
    expect(style.type.mono(13, 400).fontFamily).toBe('JetBrainsMono-Regular');
    const unknown = lookPaint({ fonts: { body: 'x', heading: 'y', code: 'z' } });
    expect(resolveStyle(input(STUDIO, { studioLook: unknown })).tokens).toBe(studioTokens('light'));
  });

  it('draws code in Geist Mono until JetBrains Mono has loaded, then in JetBrains Mono', () => {
    const look = lookPaint({
      fonts: { body: 'geist', heading: 'newsreader', code: 'jetbrains-mono' },
    });
    const before = resolveStyle(input(STUDIO, { studioLook: look }));
    expect(before.type.mono(13, 400).fontFamily).toBe('GeistMono-Regular');
    expect(before.tokens).toBe(studioTokens('light'));
    const after = resolveStyle(
      input(STUDIO, { studioLook: look, lookFonts: new Set([FONT_FAMILIES.jetbrainsMono]) }),
    );
    expect(after.type.mono(13, 600).fontFamily).toBe('JetBrainsMono-Bold');
    expect(after.type).not.toBe(before.type);
    const again = resolveStyle(
      input(STUDIO, { studioLook: look, lookFonts: new Set([FONT_FAMILIES.jetbrainsMono]) }),
    );
    expect(again.type).toBe(after.type);
  });

  it('is the same object for the same look, so memoised styles hold', () => {
    const a = resolveStyle(input(STUDIO, { studioLook: SHAPED }));
    const b = resolveStyle(input(STUDIO, { studioLook: SHAPED }));
    expect(a.tokens).toBe(b.tokens);
    expect(a.type).toBe(b.type);
  });
});

describe("the look's motion", () => {
  it.each(['reduced', 'off'] as const)("'%s' stills Studio's loops", (motion) => {
    const style = resolveStyle(input(STUDIO, { studioLook: lookPaint({ motion }) }));
    expect(style.motion).toEqual({ loops: false, reason: 'look' });
  });

  it("the phone's Reduce Motion still wins over 'full'", () => {
    const style = resolveStyle(input(STUDIO, { studioLook: lookPaint(), reduceMotion: true }));
    expect(style.motion).toEqual({ loops: false, reason: 'reduce-motion' });
    const reduced = lookPaint({ motion: 'reduced' });
    expect(
      resolveStyle(input(STUDIO, { studioLook: reduced, reduceMotion: true })).motion.reason,
    ).toBe('reduce-motion');
  });

  it("leaves another style's motion alone", () => {
    const play = resolveStyle(
      input(builtinChoice('play'), { studioLook: lookPaint({ motion: 'off' }) }),
    );
    expect(play.motion.loops).toBe(true);
  });
});
