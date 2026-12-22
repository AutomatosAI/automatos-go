# The iPad standard

How an Automatos app uses an iPad. It is a part of [the app standard](app-standard.md): rules are read
the same way, and a difference goes in the app's `TEMPLATE.md`, as `T` and the rule's number.

**Status: proposed, 22 Dec 2026.** Every Automatos app is iPhone only today (`supportsTablet: false`).
The first app that turns it on gives each rule its file and its test.

**Owed first.** `TEMPLATE.md`'s test takes only the rule numbers `scripts/generate-standard-rules.mjs`
reads, and it reads the app standard alone. The first app's pull request here teaches it this page's
numbers too. Until then a difference is written in the app's PRD.

**T1 Room decides, never the device. (Must)** One pure function turns the window's width into
`compact` (under 600 pt), `medium` (600 up to, not including, 960) or `wide` (960 and over). A screen asks for that and
nothing else: no check for an iPad, no check for landscape. A narrow window on an iPad is the phone's
layout. Held by: a lint rule against `Platform.isPad` outside that file, and the function's test.

**T2 Any size, any way up. (Must)** All four orientations and every window size. The app does not opt
out with `UIRequiresFullScreen`: Apple marks it as ended at iPadOS 26. Turning or resizing loses
nothing: not a typed word, an open sheet, a scroll position or an activity.

**T3 The bar becomes a rail. (Must)** From `medium` up, the places of a tab bar (rule 5.4) stand at the
leading edge, each with its icon and its name. It is one component with two shapes and one table of
places, so a place is never in one and not the other.

**T4 Two columns, when the second is worth it. (Shaped)** A list beside what it opens, or a thing
beside its context. The first column is 320 to 400 pt. In `compact` the same two are a screen and the
one it pushes, and a link opens the right one in both. Never three columns.

**T5 Lines stay readable. (Must)** Running text is at most 680 pt wide, and forms at most 480. Room left
over is left empty: nothing is stretched to fill it.

**T6 Sheets become cards. (Shaped)** From `medium` up, a sheet is a centred card of at most 560 pt, and
a choice opens beside what was pressed. Rule 5.5 still decides which is a sheet.

**T7 A keyboard and a pointer work. (Must)** Return accepts in a one-line field, and makes
a new line in a message box, where Command-Return sends. Escape closes, Tab goes in reading
order, and a pressable thing shows it under the pointer. Touch targets stay 44 pt.

**T8 A second device is a second device. (Must)** What the app keeps only on the phone (rule 13.6) is
not on the iPad, and the screen says so in the device's own word: "On this iPad only". One function
gives "iPhone" or "iPad"; no sentence types it. A setting that matters on both is the server's.

**T9 Check what the hardware lacks. (Must)** An iPad has no paired watch and may have no mobile signal.
Apple Health is there from iPadOS 17. Each is asked of the system at the time, never assumed from
the device, and what is missing is not drawn (rule 6.5).

**T10 There is no way back. (Must)** Once a version for iPad is on the App Store, an update that drops
it is refused. So TestFlight first, and the store only after the owner has used it for real.

**T11 Checked at six widths. (Must)** 320, 375, 744, 834, 1024 and 1366 pt, at the ordinary and the
largest text size, with a picture of each main screen looked at before a release.

## Related

- [app-standard.md](app-standard.md): the rules this page adds to.
- [watch-standard.md](watch-standard.md): the same app with less room.
