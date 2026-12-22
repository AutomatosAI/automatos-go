// User-facing copy for the store's age signal (R16): the one screen a person under 18 sees. No age
// question anywhere: the store said it, the app only listens.

export const ADULTS_ONLY_COPY = Object.freeze({
  title: 'Automatos Go is for 18 and over',
  lead: 'The app store on this phone says this account is under 18, so Automatos Go stops here.',
  again:
    "If that's wrong, correct the account's date of birth. Automatos Go checks again the next time it opens, and carries on once the store says 18 or over.",
  /** HUD's header line and Arcade's tab, a glyph and the words; VoiceOver hears the words. */
  panel: '— 18 and over',
  panelLabel: '18 and over',
});
