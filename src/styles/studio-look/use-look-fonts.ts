// The fonts a Studio look names that the native build does not embed (fonts.ts RUNTIME_FAMILIES:
// JetBrains Mono, automatos-ai PRD-301 D11). Each is a TTF bundled by Metro (the require()s below)
// and registered with expo-font's loadAsync under its PostScript name, once per launch, only while
// the kept look names it; so it ships in an update, with no native build. Until a family has
// loaded, or if it fails to load (logged, tried again on the next look change), the look paints that role in Studio's own family
// (fonts.ts lookFamily). Nothing is fetched from a font service.

import * as Font from 'expo-font';
import { useEffect, useMemo, useState } from 'react';

import { logger } from '../../lib/logger';
import type { FontFamily } from '../fonts';
import { runtimeFacesOf, runtimeFamiliesOf, type LoadedFamilies } from './fonts';
import type { StudioLookPaint } from './paint';

/** Each runtime face's file under assets/fonts/ → its bundled asset. Metro needs each spelled out. */
const RUNTIME_FONT_ASSETS: Readonly<Record<string, number>> = Object.freeze({
  'jetbrains-mono/JetBrainsMono-Regular.ttf': require('../../../assets/fonts/jetbrains-mono/JetBrainsMono-Regular.ttf'),
  'jetbrains-mono/JetBrainsMono-Bold.ttf': require('../../../assets/fonts/jetbrains-mono/JetBrainsMono-Bold.ttf'),
});

/** The families loaded this launch, and the loads under way: a family is registered once. */
const loadedThisLaunch = new Set<FontFamily>();
const loading = new Map<FontFamily, Promise<void>>();

async function register(family: FontFamily): Promise<void> {
  const faces = runtimeFacesOf(family);
  const sources = Object.fromEntries(
    faces.map((face) => [face.postscriptName, RUNTIME_FONT_ASSETS[face.file]] as const),
  );
  if (faces.length === 0 || Object.values(sources).some((asset) => asset === undefined)) {
    logger.warn(`[styles] ${family} has no bundled file; Studio's face stays`);
    return;
  }
  try {
    await Font.loadAsync(sources);
    loadedThisLaunch.add(family);
  } catch (error) {
    loading.delete(family);
    logger.warn(
      `[styles] ${family} could not be loaded; Studio's face stays until the next try`,
      error,
    );
  }
}

function load(family: FontFamily): Promise<void> {
  const under = loading.get(family) ?? register(family);
  loading.set(family, under);
  return under;
}

/** The runtime families loaded so far, loading those the look names: a new set when one loads. */
export function useLookFonts(look: StudioLookPaint | null): LoadedFamilies {
  const [loaded, setLoaded] = useState<LoadedFamilies>(() => new Set(loadedThisLaunch));
  const wanted = useMemo(() => (look ? runtimeFamiliesOf(look.fonts) : []), [look]);
  useEffect(() => {
    const missing = wanted.filter((family) => !loadedThisLaunch.has(family));
    if (missing.length === 0) {
      // a family that finished loading after an earlier look moved on is published here
      setLoaded((shown) =>
        shown.size === loadedThisLaunch.size ? shown : new Set(loadedThisLaunch),
      );
      return undefined;
    }
    let live = true;
    void Promise.all(missing.map(load)).then(() => {
      if (live && missing.some((family) => loadedThisLaunch.has(family))) {
        setLoaded(new Set(loadedThisLaunch));
      }
    });
    return () => {
      live = false;
    };
  }, [wanted]);
  return loaded;
}
