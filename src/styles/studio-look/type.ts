// A Studio look's faces on Studio's type (automatos-ai PRD-301 §4.6): every text style whose face
// the look swaps (fonts.ts faceSwap) takes the look's face, and a heading (heading.ts: a style
// Studio draws in its serif) the look's heading case; sizes, leading, tracking and the 11 pt floor
// stay Studio's. Pure, as themes/type.ts is for an installed theme's fonts. Each swapped set
// is built once per (scale, swap) pair, so a screen's memoised styles hold until the look changes.

import type { TypeRole, TypeScale, TypeStyle } from '../type';
import type { StyleType } from '../typeface/types';
import { STUDIO_HEADING_FACES, headingCaseStyle, type LookFaces } from './heading';

function oncePerPair<A extends object, B extends object, V>(build: (a: A, b: B) => V) {
  const built = new WeakMap<A, WeakMap<B, V>>();
  return (a: A, b: B): V => {
    const inner = built.get(a) ?? new WeakMap<B, V>();
    const found = inner.get(b);
    if (found !== undefined) return found;
    const value = build(a, b);
    built.set(a, inner.set(b, value));
    return value;
  };
}

/** The style on the look's face (and a heading in its case), or the style itself unchanged. */
export const swappedStyle = oncePerPair((style: TypeStyle, faces: LookFaces): TypeStyle => {
  const face = faces.swap.get(style.fontFamily);
  const swapped = face ? { ...style, fontFamily: face } : style;
  const heading = STUDIO_HEADING_FACES.has(style.fontFamily);
  const cased = heading ? headingCaseStyle(faces.headingCase, swapped) : null;
  if (!face && !cased) return style;
  return Object.freeze({ ...swapped, ...cased });
});

/** Studio's scale (useTokens().type) on the look's faces. */
export const swappedTypeScale = oncePerPair((scale: TypeScale, faces: LookFaces): TypeScale =>
  Object.freeze(
    Object.fromEntries(
      Object.entries(scale).map(([role, style]) => [role, swappedStyle(style, faces)]),
    ) as Record<TypeRole, TypeStyle>,
  ),
);

/** Studio's style type (useStyle().type) on the look's faces. */
export const swappedStyleType = oncePerPair((type: StyleType, faces: LookFaces): StyleType => {
  const on = (style: TypeStyle) => swappedStyle(style, faces);
  return Object.freeze({
    title: (role) => on(type.title(role)),
    display: (slot) => on(type.display(slot)),
    body: (size, weight, options) => on(type.body(size, weight, options)),
    mono: (size, weight, options) => on(type.mono(size, weight, options)),
    label: on(type.label),
    eyebrow: on(type.eyebrow),
    button: on(type.button),
  });
});
