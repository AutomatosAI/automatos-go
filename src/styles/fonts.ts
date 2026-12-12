// The thirteen font families every style uses (PRD-001 §4.6, D57, K6; Press Start 2P and Pixelify
// Sans for Arcade, D-ARC-4; Outfit and Nunito for Candy, D-CAN-4; JetBrains Mono for a Studio look's
// code face, PRD-301 D11). Each face is a static TTF in assets/fonts/<family>/. Twelve families are
// embedded natively by the expo-font config plugin (app.json lists every embedded file), so none of
// them is fetched or loaded at runtime. JetBrains Mono is the one exception (load: 'runtime'): it is
// bundled by Metro and loaded with expo-font's loadAsync only while a kept Studio look names it
// (studio-look/use-look-fonts.ts), so adding it shipped as an update, not a native build; until it
// has loaded, the look keeps Studio's Geist Mono. Nothing is fetched from a font service. Each file
// is named after its PostScript name: iOS finds an embedded font by PostScript name and Android by
// file name, and a runtime face is registered under its PostScript name, so `fontFamily:
// face.postscriptName` selects the same face on both. assets/fonts/SOURCES.md records where each
// file came from; __tests__/fonts.test.ts reads every TTF against this map.

export const FONT_FAMILIES = {
  geist: 'Geist',
  geistMono: 'Geist Mono',
  newsreader: 'Newsreader',
  instrumentSerif: 'Instrument Serif',
  bricolageGrotesque: 'Bricolage Grotesque',
  fredoka: 'Fredoka',
  rajdhani: 'Rajdhani',
  chakraPetch: 'Chakra Petch',
  pressStart2p: 'Press Start 2P',
  pixelifySans: 'Pixelify Sans',
  outfit: 'Outfit',
  nunito: 'Nunito',
  jetbrainsMono: 'JetBrains Mono',
} as const;

export type FontFamily = (typeof FONT_FAMILIES)[keyof typeof FONT_FAMILIES];
export type FontWeight = 400 | 500 | 600 | 700 | 800;
export type FontStyle = 'normal' | 'italic';
/** 'embedded': in the native build (app.json); 'runtime': bundled by Metro, loaded by loadAsync. */
export type FontLoad = 'embedded' | 'runtime';

/** The families Studio's type scale uses (handoff tokens/typography.css --font-*). */
export const TYPE_FAMILIES = {
  serif: FONT_FAMILIES.newsreader,
  sans: FONT_FAMILIES.geist,
  mono: FONT_FAMILIES.geistMono,
} as const satisfies Record<string, FontFamily>;

export type FontFace = {
  readonly family: FontFamily;
  readonly weight: FontWeight;
  readonly style: FontStyle;
  /** nameID 6 of the TTF: the fontFamily value React Native needs for this face */
  readonly postscriptName: string;
  /** path under assets/fonts/ */
  readonly file: string;
  readonly load: FontLoad;
};

export type FontFaceKey = `${FontFamily}|${FontWeight}|${FontStyle}`;

export function fontFaceKey(
  family: FontFamily,
  weight: FontWeight,
  style: FontStyle = 'normal',
): FontFaceKey {
  return `${family}|${weight}|${style}`;
}

function face(
  family: FontFamily,
  weight: FontWeight,
  style: FontStyle,
  dir: string,
  postscriptName: string,
  load: FontLoad = 'embedded',
): FontFace {
  return { family, weight, style, postscriptName, file: `${dir}/${postscriptName}.ttf`, load };
}

const F = FONT_FAMILIES;

const FACE_LIST: readonly FontFace[] = [
  face(F.geist, 400, 'normal', 'geist', 'Geist-Regular'),
  face(F.geist, 500, 'normal', 'geist', 'Geist-Medium'),
  face(F.geist, 600, 'normal', 'geist', 'Geist-SemiBold'),
  face(F.geistMono, 400, 'normal', 'geist-mono', 'GeistMono-Regular'),
  face(F.geistMono, 500, 'normal', 'geist-mono', 'GeistMono-Medium'),
  face(F.geistMono, 600, 'normal', 'geist-mono', 'GeistMono-SemiBold'),
  face(F.newsreader, 400, 'normal', 'newsreader', 'Newsreader16pt16pt-Regular'),
  face(F.newsreader, 500, 'normal', 'newsreader', 'Newsreader16pt16pt-Medium'),
  face(F.newsreader, 600, 'normal', 'newsreader', 'Newsreader16pt16pt-SemiBold'),
  face(F.newsreader, 400, 'italic', 'newsreader', 'Newsreader16pt16pt-Italic'),
  face(F.newsreader, 500, 'italic', 'newsreader', 'Newsreader16pt16pt-MediumItalic'),
  face(F.instrumentSerif, 400, 'normal', 'instrument-serif', 'InstrumentSerif-Regular'),
  face(F.instrumentSerif, 400, 'italic', 'instrument-serif', 'InstrumentSerif-Italic'),
  face(
    F.bricolageGrotesque,
    700,
    'normal',
    'bricolage-grotesque',
    'BricolageGrotesque96ptExtraBold-Bold',
  ),
  face(F.fredoka, 600, 'normal', 'fredoka', 'FredokaLight-SemiBold'),
  face(F.rajdhani, 500, 'normal', 'rajdhani', 'Rajdhani-Medium'),
  face(F.rajdhani, 600, 'normal', 'rajdhani', 'Rajdhani-SemiBold'),
  face(F.rajdhani, 700, 'normal', 'rajdhani', 'Rajdhani-Bold'),
  face(F.chakraPetch, 500, 'normal', 'chakra-petch', 'ChakraPetch-Medium'),
  face(F.chakraPetch, 600, 'normal', 'chakra-petch', 'ChakraPetch-SemiBold'),
  face(F.pressStart2p, 400, 'normal', 'press-start-2p', 'PressStart2P-Regular'),
  face(F.pixelifySans, 400, 'normal', 'pixelify-sans', 'PixelifySans-Regular'),
  face(F.pixelifySans, 600, 'normal', 'pixelify-sans', 'PixelifySans-SemiBold'),
  face(F.outfit, 600, 'normal', 'outfit', 'Outfit-SemiBold'),
  face(F.outfit, 700, 'normal', 'outfit', 'Outfit-Bold'),
  face(F.nunito, 400, 'normal', 'nunito', 'Nunito-Regular'),
  face(F.nunito, 700, 'normal', 'nunito', 'Nunito-Bold'),
  face(F.nunito, 800, 'normal', 'nunito', 'Nunito-ExtraBold'),
  face(F.jetbrainsMono, 400, 'normal', 'jetbrains-mono', 'JetBrainsMono-Regular', 'runtime'),
  face(F.jetbrainsMono, 700, 'normal', 'jetbrains-mono', 'JetBrainsMono-Bold', 'runtime'),
];

/** Every bundled face (embedded or loaded at runtime), keyed by family, weight and style. */
export const FONT_FACES: ReadonlyMap<FontFaceKey, FontFace> = new Map(
  FACE_LIST.map((item) => [fontFaceKey(item.family, item.weight, item.style), item]),
);

/** The bundled face for a family, weight and style, or undefined when none is bundled. */
export function fontFace(
  family: FontFamily,
  weight: FontWeight,
  style: FontStyle = 'normal',
): FontFace | undefined {
  return FONT_FACES.get(fontFaceKey(family, weight, style));
}

/** The families loaded at runtime (load: 'runtime'), not embedded in the native build. */
export const RUNTIME_FAMILIES: ReadonlySet<FontFamily> = new Set(
  FACE_LIST.filter((item) => item.load === 'runtime').map((item) => item.family),
);

/** The files under assets/fonts/ of the faces loaded at runtime: app.json does not list them. */
export const RUNTIME_FONT_FILES: readonly string[] = Object.freeze(
  FACE_LIST.filter((item) => item.load === 'runtime').map((item) => item.file),
);

/**
 * The faces whose TTF carries the OpenType small-caps feature (smcp), so `fontVariant:
 * ['small-caps']` draws small capitals with them: none of the bundled faces does. A Studio look's
 * small-caps headings are drawn as written in a face not listed here (studio-look/heading.ts);
 * __tests__/fonts.test.ts reads every file's GSUB features against this set.
 */
export const SMALL_CAPS_FACES: ReadonlySet<string> = new Set<string>();
