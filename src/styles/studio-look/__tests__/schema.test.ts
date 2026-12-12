// The resolved look's schema (PRD-301 §4.9): it reads core's contract shape, ignores what the phone
// does not read (core's tokens outside the 24 mobile names among them), and refuses a kept value
// that is not an 'H S% L%' triplet, and a shape, density or motion outside the contract's words and numbers.

import { describe, expect, it } from 'vitest';

import { MOBILE_TOKEN_NAMES } from '../../themes/paint';
import { ResolvedStudioLookSchema } from '../schema';
import { DAY, NIGHT, look, resolved } from './fixtures';

const parse = (body: unknown) => ResolvedStudioLookSchema.safeParse(body);

describe('ResolvedStudioLookSchema', () => {
  it("reads core's contract shape: the look's fonts, shape, density and motion, the tokens per tone", () => {
    const parsed = ResolvedStudioLookSchema.parse(
      resolved({ look: look({ fonts: { code: 'jetbrains-mono' }, density: 'compact' }) }),
    );
    expect(parsed.look?.fonts).toEqual({
      body: 'geist',
      heading: 'newsreader',
      code: 'jetbrains-mono',
      headingWeight: 500,
      headingCase: 'as-written',
    });
    expect(parsed.look?.shape).toEqual({ radius: 8, borderWidth: 1, shadow: 'soft' });
    expect(parsed.look?.density).toBe('compact');
    expect(parsed.tokens).toEqual({ light: DAY, dark: NIGHT });
    expect(parsed).not.toHaveProperty('sources');
  });

  it('reads plain Studio (look null, tokens null) and a look on Studio colours (tokens null)', () => {
    expect(parse(resolved({ look: null, tokens: null })).success).toBe(true);
    expect(ResolvedStudioLookSchema.parse(resolved({ tokens: null })).tokens).toBeNull();
  });

  it('reads every one of the 24 mobile token names', () => {
    const all = Object.fromEntries(MOBILE_TOKEN_NAMES.map((name) => [name, '30 40% 50%']));
    expect(parse(resolved({ tokens: { light: all, dark: all } })).success).toBe(true);
  });

  it("keeps the 24 mobile names of core's full tone and ignores its other names, aliases included", () => {
    const mobile = Object.fromEntries(MOBILE_TOKEN_NAMES.map((name) => [name, '30 40% 50%']));
    const studioOnly = {
      '--success': '142 70% 35%',
      '--warning': '38 92% 40%',
      '--warn-ink': '30 80% 30%',
      '--info': '210 80% 45%',
      '--running': '200 80% 45%',
      '--sidebar': '0 0% 100%',
      '--chart-1': '10 50% 50%',
      '--paper': ['hsl', '(30 40% 50%)'].join(''),
      '--bg-1': ['hsl', '(30 40% 50% / 0.5)'].join(''),
      '--fg-3': ['hsl', '(30 40% 50% / 0.6)'].join(''),
    };
    const full = { ...mobile, ...studioOnly };
    const parsed = ResolvedStudioLookSchema.parse(
      resolved({ tokens: { light: full, dark: full } }),
    );
    expect(parsed.tokens).toEqual({ light: mobile, dark: mobile });
  });

  it.each([
    ['a hex', `#${'ffffff'}`],
    ['a wrapped value', ['hsl', '(0 0% 100%)'].join('')],
    ['a hue past the turn', '360 50% 50%'],
    ['a lightness past 100', '0 0% 101%'],
    ['CSS', '0 0% 100%; background: url(x)'],
    ['a number', 7],
  ])('refuses %s as a token value', (_what, value) => {
    const tokens = { light: { ...DAY, '--background': value }, dark: NIGHT };
    expect(parse(resolved({ tokens })).success).toBe(false);
  });

  it.each([
    ['a radius past 24', look({ shape: { radius: 25 } })],
    ['a radius that is not whole', look({ shape: { radius: 7.5 } })],
    ['a border width of 4', look({ shape: { borderWidth: 4 } })],
    ['an unknown shadow', look({ shape: { shadow: 'glow' } })],
    ['an unknown density', look({ density: 'tight' })],
    ['an unknown motion', look({ motion: 'slow' })],
    ['a font id that is not an id', look({ fonts: { body: 'Geist, sans-serif' } })],
    ['a heading weight outside 400-700', look({ fonts: { headingWeight: 300 } })],
    ['a heading weight between steps', look({ fonts: { headingWeight: 550 } })],
    ['a heading case outside the three', look({ fonts: { headingCase: 'lowercase' } })],
  ])('refuses %s', (_what, body) => {
    expect(parse(resolved({ look: body })).success).toBe(false);
  });

  it('refuses another schema', () => {
    expect(parse({ ...resolved(), schema: 'automatos-studio-look/v2' }).success).toBe(false);
  });
});
