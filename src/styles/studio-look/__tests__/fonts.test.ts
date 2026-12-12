// A look's font ids on the phone (PRD-301 §4.6): body → the sans role, heading → the serif role,
// code → the mono role, each onto a bundled family; an unknown id, or one in the wrong role, keeps
// Studio's own; each of Studio's faces swapped for the nearest weight the family bundles. JetBrains
// Mono is loaded at runtime: until it has loaded, code keeps Studio's Geist Mono.

import { describe, expect, it } from 'vitest';

import { FONT_FAMILIES, TYPE_FAMILIES, fontFace } from '../../fonts';
import { STUDIO_TYPE } from '../../type';
import { styleType } from '../../typeface/scale';
import {
  NONE_LOADED,
  STUDIO_LOOK_FONTS,
  STUDIO_OWN_FAMILIES,
  faceSwap,
  isStudioOwnFamilies,
  lookFamilies,
  runtimeFacesOf,
  runtimeFamiliesOf,
} from '../fonts';
import { swappedStyleType, swappedTypeScale } from '../type';

const ps = (...args: Parameters<typeof fontFace>) => fontFace(...args)?.postscriptName;
const JBM_LOADED = new Set([FONT_FAMILIES.jetbrainsMono]);

describe('lookFamilies', () => {
  it('maps body, heading and code onto the bundled families', () => {
    expect(
      lookFamilies(
        { body: 'nunito', heading: 'instrument-serif', code: 'jetbrains-mono' },
        JBM_LOADED,
      ),
    ).toEqual({
      sans: FONT_FAMILIES.nunito,
      serif: FONT_FAMILIES.instrumentSerif,
      mono: FONT_FAMILIES.jetbrainsMono,
    });
  });

  it("keeps Studio's Geist Mono for JetBrains Mono until it has loaded", () => {
    const fonts = { body: 'nunito', heading: 'newsreader', code: 'jetbrains-mono' };
    expect(lookFamilies(fonts).mono).toBe(TYPE_FAMILIES.mono);
    expect(lookFamilies(fonts, NONE_LOADED).mono).toBe(TYPE_FAMILIES.mono);
    expect(lookFamilies(fonts, JBM_LOADED).mono).toBe(FONT_FAMILIES.jetbrainsMono);
  });

  it('names the runtime families a look needs loaded, once each, in the right role only', () => {
    expect(
      runtimeFamiliesOf({ body: 'geist', heading: 'newsreader', code: 'jetbrains-mono' }),
    ).toEqual([FONT_FAMILIES.jetbrainsMono]);
    expect(runtimeFamiliesOf({ body: 'jetbrains-mono', heading: 'x', code: 'geist-mono' })).toEqual(
      [],
    );
    expect(runtimeFacesOf(FONT_FAMILIES.jetbrainsMono).map((face) => face.postscriptName)).toEqual([
      'JetBrainsMono-Regular',
      'JetBrainsMono-Bold',
    ]);
    expect(runtimeFacesOf(FONT_FAMILIES.geistMono)).toEqual([]);
  });

  it("falls back to Studio's own for an unknown id, per role", () => {
    expect(lookFamilies({ body: 'comic-sans', heading: 'papyrus', code: 'fira-code' })).toEqual(
      STUDIO_OWN_FAMILIES,
    );
    expect(lookFamilies({ body: 'outfit', heading: 'unknown', code: 'geist-mono' }).serif).toBe(
      TYPE_FAMILIES.serif,
    );
  });

  it("keeps Studio's own for an id in the wrong role, and never an inherited key", () => {
    const families = lookFamilies({
      body: 'jetbrains-mono',
      heading: 'geist-mono',
      code: 'nunito',
    });
    expect(families).toEqual(STUDIO_OWN_FAMILIES);
    expect(lookFamilies({ body: 'constructor', heading: 'toString', code: '__proto__' })).toEqual(
      STUDIO_OWN_FAMILIES,
    );
  });

  it("lists the families PRD-301 §4.6 names and leaves Arcade's display faces out", () => {
    const listed = Object.values(STUDIO_LOOK_FONTS).map((font) => font.family);
    expect(listed).not.toContain(FONT_FAMILIES.pressStart2p);
    expect(listed).not.toContain(FONT_FAMILIES.pixelifySans);
    expect(listed).toHaveLength(11);
  });

  it("knows Studio's own families", () => {
    expect(
      isStudioOwnFamilies(
        lookFamilies({ body: 'geist', heading: 'newsreader', code: 'geist-mono' }),
      ),
    ).toBe(true);
  });
});

describe('faceSwap', () => {
  const swap = faceSwap(
    lookFamilies(
      { body: 'nunito', heading: 'instrument-serif', code: 'jetbrains-mono' },
      JBM_LOADED,
    ),
  );

  it('takes the nearest weight the family bundles; a tie takes the lighter', () => {
    expect(swap.get('Geist-Regular')).toBe(ps(FONT_FAMILIES.nunito, 400));
    expect(swap.get('Geist-SemiBold')).toBe(ps(FONT_FAMILIES.nunito, 700));
    expect(swap.get('Geist-Medium')).toBe(ps(FONT_FAMILIES.nunito, 400));
    expect(swap.get('GeistMono-SemiBold')).toBe('JetBrainsMono-Bold');
    expect(swap.get('GeistMono-Medium')).toBe('JetBrainsMono-Regular');
  });

  it('keeps an italic where the family has one, else draws it upright', () => {
    expect(swap.get('Newsreader16pt16pt-MediumItalic')).toBe('InstrumentSerif-Italic');
    const upright = faceSwap(
      lookFamilies({ body: 'geist', heading: 'outfit', code: 'geist-mono' }),
    );
    expect(upright.get('Newsreader16pt16pt-MediumItalic')).toBe('Outfit-SemiBold');
  });

  it("swaps only Studio's three families", () => {
    expect(swap.has('Rajdhani-Bold')).toBe(false);
    // Studio's own families at its heading weight: only its unused Newsreader faces move to 500
    const own = faceSwap(STUDIO_OWN_FAMILIES);
    expect([...own.keys()].every((face) => face.startsWith('Newsreader'))).toBe(true);
    expect(new Set(own.values())).toEqual(
      new Set(['Newsreader16pt16pt-Medium', 'Newsreader16pt16pt-MediumItalic']),
    );
  });

  it("puts the look's faces on Studio's scale and style type, sizes unchanged", () => {
    const faces = { swap, headingCase: 'as-written' } as const;
    const scale = swappedTypeScale(STUDIO_TYPE, faces);
    expect(scale.body1.fontFamily).toBe(ps(FONT_FAMILIES.nunito, 400));
    expect(scale.body1.fontSize).toBe(STUDIO_TYPE.body1.fontSize);
    expect(scale.title1.fontFamily).toBe('InstrumentSerif-Regular');
    expect(swappedTypeScale(STUDIO_TYPE, faces)).toBe(scale);
    const type = swappedStyleType(styleType({ layout: 'studio' }), faces);
    expect(type.mono(13, 600).fontFamily).toBe('JetBrainsMono-Bold');
  });
});
