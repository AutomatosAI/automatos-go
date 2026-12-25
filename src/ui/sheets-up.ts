// The sheets on screen now, counted, for what raises one from outside the screens: an approval's,
// by a notification's tap (src/push/inbound/navigate.ts). An iPhone shows one sheet at a time. It
// refuses a second one, or, for a sheet that is a route, takes the first one away; React Native
// hears of neither, so the app would go on holding as open a sheet nobody sees. Such a caller waits
// here until no sheet is up, or asks whether one is. The foundation's Sheet counts from when it is
// on screen until it has gone (use-sheet-up.ts), a Command Centre sheet's route while it is focused
// (src/cc/open-sheet.ts). A sheet opened inside another is shown by that one: it counts, and waits
// for nothing. Pure: no React.

import { logger } from '../lib/logger';

export type SheetsUp = Readonly<{
  /** Whether a sheet is on screen now. */
  any: () => boolean;
  /** Counts a sheet; the answer takes it off again, once. */
  up: () => () => void;
  /**
   * The same for a sheet that is a route, counted alone: one that was up before it can have been
   * taken away unheard, and would count for ever.
   */
  upAlone: () => () => void;
  /**
   * Runs this once: now with no sheet up, else as soon as the last one has gone. The answer takes
   * it back while it still waits.
   */
  whenNone: (run: () => void) => () => void;
}>;

/** One that throws stops neither the others nor the sheet that is going. */
function runSafely(run: () => void): void {
  try {
    run();
  } catch {
    logger.warn('[ui] could not do what waited for a sheet to go');
  }
}

export function createSheetsUp(): SheetsUp {
  let sheets: readonly symbol[] = [];
  let waiting: readonly Readonly<{ run: () => void }>[] = [];
  /** What waits, in the order it was asked, each once, while no sheet is up. */
  const runWaiting = () => {
    while (sheets.length === 0 && waiting.length > 0) {
      const [next, ...later] = waiting;
      waiting = later;
      runSafely(next.run);
    }
  };
  const countWith = (others: readonly symbol[]) => {
    const sheet = Symbol('sheet');
    sheets = [...others, sheet];
    return () => {
      if (!sheets.includes(sheet)) return;
      sheets = sheets.filter((each) => each !== sheet);
      runWaiting();
    };
  };
  return Object.freeze({
    any: () => sheets.length > 0,
    up: () => countWith(sheets),
    upAlone: () => countWith([]),
    whenNone: (run: () => void) => {
      const asked = Object.freeze({ run });
      waiting = [...waiting, asked];
      runWaiting();
      return () => {
        waiting = waiting.filter((each) => each !== asked);
      };
    },
  });
}

/** The app's one count: sheets put themselves in it, a notification's tap waits on it. */
export const sheetsUp: SheetsUp = createSheetsUp();
