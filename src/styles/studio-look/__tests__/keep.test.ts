// What the phone keeps of Studio's own look (PRD-301 §4.9): the resolved answer as a paint (null
// with no look), kept in MMKV for the first frame and checked again when read back, and the
// classic rule (D4: Classic takes no look, so the phone paints plain Studio).

import { describe, expect, it, vi } from 'vitest';

import { logger } from '../../../lib/logger';
import { memoryStorage } from '../../../storage/encrypted-storage';
import { active } from '../../themes/__tests__/fixtures';
import { STUDIO_COLOURS } from '../../tokens/studio';
import {
  STUDIO_LOOK_KEY,
  parseStudioLook,
  sameStudioLook,
  serialiseStudioLook,
  studioLookPart,
} from '../cache';
import { followedStudioLook } from '../follow';
import { studioLookPaint } from '../paint';
import { ResolvedStudioLookSchema } from '../schema';
import { look, lookPaint, resolved } from './fixtures';

const parse = (body: Record<string, unknown>) => ResolvedStudioLookSchema.parse(body);

describe('studioLookPaint', () => {
  it('is null when nobody set a look', () => {
    expect(studioLookPaint(parse(resolved({ look: null, tokens: null })))).toBeNull();
  });

  it("lays each tone's tokens over Studio's colours, and keeps the look's groups", () => {
    const paint = studioLookPaint(parse(resolved({ look: look({ motion: 'reduced' }) })));
    expect(paint?.colours?.light.background).not.toBe(STUDIO_COLOURS.light.background);
    expect(paint?.colours?.light.destructive).toBe(STUDIO_COLOURS.light.destructive);
    expect(paint?.motion).toBe('reduced');
    expect(paint?.fonts).toEqual({
      body: 'geist',
      heading: 'newsreader',
      code: 'geist-mono',
      headingWeight: 500,
      headingCase: 'as-written',
    });
  });

  it("keeps no colours when the tokens are null (Studio's own)", () => {
    expect(studioLookPaint(parse(resolved({ tokens: null })))?.colours).toBeNull();
  });

  it('logs a pair under AA, and still paints it', () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const faint = { '--background': '0 0% 100%', '--foreground': '0 0% 90%' };
    const paint = studioLookPaint(parse(resolved({ tokens: { light: faint, dark: faint } })));
    expect(paint?.colours).not.toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('under AA'));
    warn.mockRestore();
  });
});

describe('the kept look', () => {
  it("keeps the heading's weight and case", () => {
    const fonts = { headingWeight: 700, headingCase: 'uppercase' };
    const kept = studioLookPaint(parse(resolved({ look: look({ fonts }) })));
    expect(kept?.fonts).toMatchObject(fonts);
    expect(parseStudioLook(serialiseStudioLook(kept))).toEqual(kept);
  });

  it('round-trips through styles.studioLook', () => {
    const storage = memoryStorage();
    const kept = studioLookPaint(parse(resolved()));
    expect(studioLookPart(() => storage).set(kept)).toBe(true);
    expect(storage.getItem(STUDIO_LOOK_KEY)).not.toBeNull();
    const next = studioLookPart(() => storage).get();
    expect(next).toEqual(kept);
    expect(sameStudioLook(next, kept)).toBe(true);
  });

  it('reads anything that does not fit as no look', () => {
    expect(parseStudioLook(null)).toBeNull();
    expect(parseStudioLook('not json')).toBeNull();
    expect(parseStudioLook(JSON.stringify({ v: 2, look: lookPaint() }))).toBeNull();
    expect(parseStudioLook(serialiseStudioLook({ ...lookPaint(), radius: 99 }))).toBeNull();
    const bad = { ...lookPaint(), fonts: { ...lookPaint().fonts, body: 'A B' } };
    expect(parseStudioLook(serialiseStudioLook(bad))).toBeNull();
    const { headingWeight: _weight, ...noWeight } = lookPaint().fonts;
    const unweighted = JSON.stringify({ v: 1, look: { ...lookPaint(), fonts: noWeight } });
    expect(parseStudioLook(unweighted)).toBeNull();
    const heavy = { ...lookPaint(), fonts: { ...lookPaint().fonts, headingWeight: 800 } };
    expect(parseStudioLook(JSON.stringify({ v: 1, look: heavy }))).toBeNull();
    expect(parseStudioLook(serialiseStudioLook(lookPaint()))).toEqual(lookPaint());
  });
});

describe('followedStudioLook (D4)', () => {
  const kept = lookPaint({ radius: 0 });

  it("keeps the look the read brought for Studio's choice", () => {
    expect(followedStudioLook(active({ choice: 'studio' }), kept)).toBe(kept);
    expect(followedStudioLook(active({ choice: 'studio' }), null)).toBeNull();
  });

  it('keeps no look when Studio is on Classic', () => {
    expect(followedStudioLook(active({ choice: 'classic' }), kept)).toBeNull();
  });

  it('keeps no look on Classic even when the look read failed', () => {
    expect(followedStudioLook(active({ choice: 'classic' }), undefined)).toBeNull();
  });

  it("keeps the phone's when the read failed on any other choice", () => {
    expect(followedStudioLook(active({ choice: 'studio' }), undefined)).toBeUndefined();
  });
});
