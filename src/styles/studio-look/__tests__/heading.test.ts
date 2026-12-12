// A Studio look's headings (PRD-301 §4.6): the heading weight picks the heading family's nearest
// face (a tie takes the lighter) for the styles Studio draws in its serif, and only those; the case
// is 'uppercase' as textTransform, 'small-caps' as fontVariant where the face draws small capitals
// (none of the bundled faces does, so it is drawn as written), and Studio's own values change
// nothing.

import { describe, expect, it } from 'vitest';

import { builtinChoice } from '../../registry/style-id';
import { resolveStyle, type StyleInput } from '../../provider/resolve';
import { EMBER } from '../../../core/frozen/lib/looks/presets';
import { HUD_DEFAULT_LOOK } from '../../hud/look-schema';
import { studioTokens } from '../../tokens/studio';
import { styleType } from '../../typeface/scale';
import { TITLE_ROLES } from '../../typeface/types';
import { STUDIO_TYPE } from '../../type';
import { STUDIO_HEADING_FACES, headingCaseStyle, lookFaces } from '../heading';
import type { StudioLookPaint } from '../paint';
import { OWN_FONTS, lookPaint } from './fixtures';

type Fonts = Partial<StudioLookPaint['fonts']>;

function painted(fonts: Fonts) {
  const input: StyleInput = {
    choice: builtinChoice('studio'),
    studioScheme: 'light',
    systemScheme: 'light',
    playLook: EMBER,
    hudLook: HUD_DEFAULT_LOOK,
    themePaint: null,
    reduceMotion: false,
    studioLook: lookPaint({ fonts }),
  };
  return resolveStyle(input);
}

describe("the look's heading weight", () => {
  it("draws Studio's titles at the nearest weight Newsreader ships", () => {
    const style = painted({ headingWeight: 700 });
    expect(style.tokens.type.title1.fontFamily).toBe('Newsreader16pt16pt-SemiBold');
    expect(style.type.title('threadTitle1').fontFamily).toBe('Newsreader16pt16pt-SemiBold');
    expect(painted({ headingWeight: 400 }).tokens.type.title3.fontFamily).toBe(
      'Newsreader16pt16pt-Regular',
    );
    expect(painted({ headingWeight: 600 }).tokens.type.title6.fontFamily).toBe(
      'Newsreader16pt16pt-SemiBold',
    );
  });

  it('takes the face the heading family ships nearest the weight', () => {
    expect(painted({ heading: 'outfit', headingWeight: 400 }).tokens.type.title1.fontFamily).toBe(
      'Outfit-SemiBold',
    );
    expect(painted({ heading: 'rajdhani', headingWeight: 400 }).tokens.type.title1.fontFamily).toBe(
      'Rajdhani-Medium',
    );
    expect(painted({ heading: 'nunito', headingWeight: 600 }).tokens.type.title1.fontFamily).toBe(
      'Nunito-Bold',
    );
    expect(
      painted({ heading: 'instrument-serif', headingWeight: 700 }).tokens.type.title1.fontFamily,
    ).toBe('InstrumentSerif-Regular');
  });

  it("keeps the title's italic emphasis italic, at the nearest italic weight", () => {
    const faces = lookFaces({ ...OWN_FONTS, headingWeight: 400 });
    expect(faces?.swap.get('Newsreader16pt16pt-MediumItalic')).toBe('Newsreader16pt16pt-Italic');
    expect(
      lookFaces({ ...OWN_FONTS, headingWeight: 700 })?.swap.has('Newsreader16pt16pt-MediumItalic'),
    ).toBe(false);
  });

  it("changes only the heading faces: Geist and Geist Mono stay Studio's", () => {
    const style = painted({ headingWeight: 700 });
    expect(style.tokens.type.body1).toBe(studioTokens('light').type.body1);
    expect(style.type.mono(13, 600)).toEqual(styleType({ layout: 'studio' }).mono(13, 600));
    const faces = lookFaces({ ...OWN_FONTS, headingWeight: 700 });
    for (const from of faces?.swap.keys() ?? []) expect(STUDIO_HEADING_FACES.has(from)).toBe(true);
  });
});

describe("the look's heading case", () => {
  it('puts every title level and serif display slot in capitals, and nothing else', () => {
    const style = painted({ headingCase: 'uppercase' });
    for (const role of TITLE_ROLES) {
      expect({ role, case: style.type.title(role).textTransform }).toEqual({
        role,
        case: 'uppercase',
      });
    }
    expect(style.type.display('screen').textTransform).toBe('uppercase');
    expect(style.tokens.type.body1.textTransform).toBeUndefined();
    expect(style.type.body(15).textTransform).toBeUndefined();
    expect(style.tokens.type.title1.fontFamily).toBe(STUDIO_TYPE.title1.fontFamily);
  });

  it('draws small-caps as written in a face without small capitals (every bundled one)', () => {
    const style = painted({ headingCase: 'small-caps' });
    expect(style.tokens).toBe(studioTokens('light'));
    expect(style.tokens.type.title1.fontVariant).toBeUndefined();
    expect(lookFaces({ ...OWN_FONTS, headingCase: 'small-caps' })).toBeNull();
    expect(headingCaseStyle('small-caps', STUDIO_TYPE.title1)).toBeNull();
  });

  it("uses fontVariant ['small-caps'] where the face draws small capitals", () => {
    const smallCaps = new Set([STUDIO_TYPE.title1.fontFamily]);
    expect(headingCaseStyle('small-caps', STUDIO_TYPE.title1, smallCaps)).toEqual({
      fontVariant: ['small-caps'],
    });
    const tabular = { ...STUDIO_TYPE.title1, fontVariant: ['tabular-nums' as const] };
    expect(headingCaseStyle('small-caps', tabular, smallCaps)).toEqual({
      fontVariant: ['tabular-nums', 'small-caps'],
    });
    expect(headingCaseStyle('as-written', STUDIO_TYPE.title1, smallCaps)).toBeNull();
  });
});

describe("Studio's own heading", () => {
  it('Newsreader at 500, as written, changes nothing', () => {
    expect(lookFaces(OWN_FONTS)).toBeNull();
    expect(painted({}).tokens).toBe(studioTokens('light'));
    expect(painted({}).type).toBe(styleType({ layout: 'studio' }));
  });

  it('is the same object for the same look, so memoised styles hold', () => {
    const look = lookPaint({ fonts: { headingWeight: 700, headingCase: 'uppercase' } });
    const input = (studioLook: StudioLookPaint): StyleInput => ({
      choice: builtinChoice('studio'),
      studioScheme: 'dark',
      systemScheme: 'dark',
      playLook: EMBER,
      hudLook: HUD_DEFAULT_LOOK,
      themePaint: null,
      reduceMotion: false,
      studioLook,
    });
    expect(resolveStyle(input(look)).type).toBe(resolveStyle(input(look)).type);
    expect(resolveStyle(input(look)).tokens).toBe(resolveStyle(input(look)).tokens);
  });
});
