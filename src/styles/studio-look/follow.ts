// Which Studio look the phone keeps after a read (automatos-ai PRD-301 D4, D5). Pure.
//
//   /active's choice 'classic'  → none: Classic takes no look on the web (D4), so the phone, which
//                                 paints Studio for Classic, paints plain Studio, even when the look
//                                 read failed
//   anything else               → the look read (none without studio_look, or when nobody set one;
//                                 undefined, the read failed, keeps the phone's)
//
// The look is painted only while the built-in Studio is the phone's style (provider/resolve.ts
// lookPainted): never under Play, HUD, Arcade, Candy or an installed theme on the Studio layout.

import type { Active } from '../themes/schemas';
import type { StudioLookRead } from './api';

/** Studio's choice that takes no look (D4). */
export const CLASSIC_CHOICE = 'classic';

/** The look to keep for this /active answer: none for Classic; undefined (a failed read) keeps the phone's. */
export function followedStudioLook(active: Active, read: StudioLookRead): StudioLookRead {
  return active.choice === CLASSIC_CHOICE ? null : read;
}
