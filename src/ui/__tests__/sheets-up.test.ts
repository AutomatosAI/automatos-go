// The sheets on screen now (sheets-up.ts), for one raised from outside the screens (an approval's,
// by a notification's tap): it runs at once with none up, else as soon as the last one has gone, in
// the order asked, each once, and never once it was taken back. A sheet counts until its own
// release, whatever another does, but for a sheet route's: that one counts alone. The Sheet counts
// from its Modal's onShow, which an iPhone that refuses it never sends, until the Modal has gone;
// one that has something to read first is drawn only while there is room (read from the source:
// vitest runs no React renderer).

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { logger } from '../../lib/logger';
import { createSheetsUp, sheetsUp } from '../sheets-up';

const source = (file: string) => readFileSync(path.resolve(__dirname, '..', file), 'utf8');

/** One sheet up, what waited for it to go, and what has run. */
function withOneUp() {
  const sheets = createSheetsUp();
  const ran: string[] = [];
  const gone = sheets.up();
  const wait = (what: string) => sheets.whenNone(() => void ran.push(what));
  return { sheets, ran, gone, wait };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('what waits for no sheet to be up', () => {
  it('runs at once with none up, and never again', () => {
    const sheets = createSheetsUp();
    const run = vi.fn();
    sheets.whenNone(run);
    expect(run).toHaveBeenCalledTimes(1);
    sheets.up()();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('waits while one is up, and runs once when it has gone', () => {
    const { sheets, ran, gone, wait } = withOneUp();
    wait('approval');
    expect(ran).toEqual([]);
    gone();
    expect(ran).toEqual(['approval']);
    gone();
    sheets.up()();
    expect(ran).toEqual(['approval']);
  });

  it('waits for every sheet that is up: one inside another, or one that takes its place', () => {
    const { sheets, ran, gone, wait } = withOneUp();
    const goneNext = sheets.up();
    wait('approval');
    gone();
    // a second release is the first one's again, never the other sheet's
    gone();
    expect(ran).toEqual([]);
    goneNext();
    expect(ran).toEqual(['approval']);
  });

  it('runs what waited in the order it was asked', () => {
    const { ran, gone, wait } = withOneUp();
    ['first', 'second', 'last'].forEach(wait);
    gone();
    expect(ran).toEqual(['first', 'second', 'last']);
  });

  it('keeps the rest waiting when one of them puts a sheet up', () => {
    const { sheets, ran, gone, wait } = withOneUp();
    let goneAgain: () => void = () => undefined;
    sheets.whenNone(() => {
      goneAgain = sheets.up();
    });
    wait('approval');
    gone();
    expect(ran).toEqual([]);
    goneAgain();
    expect(ran).toEqual(['approval']);
  });

  it('one that throws stops neither the others nor the sheet that goes, and is logged by kind', () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const { sheets, ran, gone, wait } = withOneUp();
    sheets.whenNone(() => {
      throw new Error('no sheet for grant 77');
    });
    wait('next');
    expect(gone).not.toThrow();
    expect(ran).toEqual(['next']);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(warn.mock.calls)).not.toContain('77');
  });

  it('never runs once it was taken back; the others still do', () => {
    const { sheets, ran, gone, wait } = withOneUp();
    const takeBack = wait('closed while it waited');
    wait('approval');
    takeBack();
    takeBack();
    gone();
    expect(ran).toEqual(['approval']);
    // one that has run has nothing to take back
    sheets.whenNone(() => void ran.push('at once'))();
    expect(ran).toEqual(['approval', 'at once']);
  });

  it("the app's one count starts with none up", () => {
    const run = vi.fn();
    expect(sheetsUp.any()).toBe(false);
    sheetsUp.whenNone(run);
    expect(run).toHaveBeenCalledTimes(1);
  });
});

describe('whether a sheet is up', () => {
  it('says so from the first one until the last has gone', () => {
    const { sheets, gone } = withOneUp();
    const goneNext = sheets.up();
    gone();
    expect(sheets.any()).toBe(true);
    goneNext();
    expect(sheets.any()).toBe(false);
  });

  it('one that counts alone is the only one: those before it are off, and take nothing off later', () => {
    const { sheets, ran, gone, wait } = withOneUp();
    const goneAlone = sheets.upAlone();
    wait('approval');
    gone();
    expect(sheets.any()).toBe(true);
    expect(ran).toEqual([]);
    goneAlone();
    expect(sheets.any()).toBe(false);
    expect(ran).toEqual(['approval']);
  });

  it('a sheet over the one that counts alone counts beside it', () => {
    const sheets = createSheetsUp();
    const goneAlone = sheets.upAlone();
    const goneOver = sheets.up();
    goneAlone();
    expect(sheets.any()).toBe(true);
    goneOver();
    expect(sheets.any()).toBe(false);
  });
});

describe('the Sheet is counted (read from the source)', () => {
  it("from its Modal's own onShow, while that Modal is mounted", () => {
    const sheet = source('Sheet.tsx');
    expect(sheet).toContain('const onShow = useSheetUp(mounted);');
    expect(sheet).toMatch(/<Modal\s+visible=\{mounted\}[^>]*\sonShow=\{onShow\}/);
  });

  it('never before it is shown, and until it is unmounted or its component goes', () => {
    const hook = source('use-sheet-up.ts');
    expect(hook).toContain('if (!mounted && shown) setShown(false);');
    expect(hook).toContain('const up = mounted && shown;');
    expect(hook).toContain('useEffect(() => (up ? sheetsUp.up() : undefined), [up]);');
  });

  it('one wanted once it has read something waits for room, and takes the wait back with it', () => {
    const hook = source('use-sheet-up.ts');
    expect(hook).toContain('if (!wanted && room) setRoom(false);');
    expect(hook).toContain(
      'useEffect(() => (wanted ? sheetsUp.whenNone(() => setRoom(true)) : undefined), [wanted]);',
    );
    expect(hook).toContain('return wanted && room;');
  });
});
