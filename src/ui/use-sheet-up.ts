// The sheets on screen (sheets-up.ts), for React. useSheetUp counts the Sheet among them from the
// Modal's own word that it is shown until the Modal has gone, or the Sheet with it. The word
// matters: an iPhone that refuses a sheet never says it, so a sheet nobody sees holds back none that
// could be shown. useRoomForSheet is the other side: when one may be drawn.

import { useCallback, useEffect, useState } from 'react';

import { sheetsUp } from './sheets-up';

/** The Modal's onShow. `mounted` is whether that Modal is still there, sliding away included. */
export function useSheetUp(mounted: boolean): () => void {
  const [shown, setShown] = useState(false);
  if (!mounted && shown) setShown(false);
  const up = mounted && shown;
  useEffect(() => (up ? sheetsUp.up() : undefined), [up]);
  return useCallback(() => setShown(true), []);
}

/**
 * Whether a sheet that is `wanted` may be drawn: once no other is on screen, then for as long as it
 * is wanted. For one that has something to read first: another can have opened in that time.
 */
export function useRoomForSheet(wanted: boolean): boolean {
  const [room, setRoom] = useState(false);
  if (!wanted && room) setRoom(false);
  useEffect(() => (wanted ? sheetsUp.whenNone(() => setRoom(true)) : undefined), [wanted]);
  return wanted && room;
}
