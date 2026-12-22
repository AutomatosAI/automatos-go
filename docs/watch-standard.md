# The watch standard

How an Automatos app is designed and built on Apple Watch. It is a part of
[the app standard](app-standard.md): rules are read the same way (**Must**, **Shaped**, **Own**), and
an app that cannot follow one writes the difference in its `TEMPLATE.md`, as `W` and the rule's number.

**Status: proposed, 22 Dec 2026.** No Automatos app has a watch app yet, so no rule has a Template
line. The first app that ships one gives each rule its file and its test, and its shared parts move
here. A rule the first build proves wrong is changed here, in the same week.

**Owed first.** `TEMPLATE.md`'s test takes only the rule numbers `scripts/generate-standard-rules.mjs`
reads, and it reads the app standard alone. The first app's pull request here teaches it this page's
numbers too. Until then a difference is written in the app's PRD.

What the page rests on: Apple's Human Interface Guidelines for watchOS, workouts, Always On, haptics
and accessibility, and its WatchConnectivity and HealthKit pages, read on 22 Dec 2026.

## In one minute

1. **One screen, one fact, one action.** If it needs a second look, it belongs on the iPhone.
2. **The iPhone is the only door.** The watch has no sign-in, no key and no server address.
3. **It works alone for the thing it is for.** Losing the iPhone halfway never stops the person.
4. **You can feel it.** Whatever matters in the moment is a tap on the wrist as well as a picture.
5. **A wrist is public.** Nothing private shows with the wrist down or on a face.
6. **The logic is shared, not rewritten by eye.** Swift and TypeScript answer the same file of cases.

## W1. What goes on a watch

**W1.1 The three questions. (Must)** A feature goes on the watch only when all are yes: is it wanted
while the hands or the phone are busy; is it done in under ten seconds, or is it an activity the
person is in; is it true without scrolling. Held by: a table in the app's PRD, a row a feature.

**W1.2 Three pages at most, one level below. (Must)** Pages turn vertically with the Crown. A tap goes
one level down, never two. No tab bar, no menu, no settings: those are on the iPhone.

**W1.3 The first page answers "how am I doing". (Shaped)** The second is the activity, the third the
others. An app with less has fewer pages, never filler.

**W1.4 No typing. (Must)** No text field. A choice is at most three answers.

**W1.5 It says when it cannot. (Must)** No iPhone near, not signed in, no permission and old figures
each have one plain sentence and, where there is one, the way out. Never a spinner with no end: five
seconds, then the sentence.

## W2. The screen

**W2.1 The five templates. (Must)** Every screen is one of these. A sixth is proposed here first.

| Template     | From top to bottom                                                                      | For                                       |
| ------------ | --------------------------------------------------------------------------------------- | ----------------------------------------- |
| **Fact**     | Label · one or two lines, the fact in full ink · a small drawing at the foot            | A score, a next thing                     |
| **Ask**      | Label · the question · two answers, side by side or stacked                             | A yes or no                               |
| **Activity** | What it is · the count, the largest thing on the screen · the arc or bar of what's left | A workout, a timer                        |
| **List**     | Label · rows of one line and a small second line                                        | Up to ten things to pick from             |
| **Done**     | A mark · what was done · one figure                                                     | The end of something, gone in two seconds |

**W2.2 Two tones make one sentence. (Shaped)** Quiet words in the muted ink, the fact in full ink:
"Slept **7h 42m**, deepest at **3:10**". The eye lands on the fact with no box, icon or second size.
It is one Text to VoiceOver, and it still makes sense in one tone.

**W2.3 One accent, one use a screen. (Must)** The accent marks the thing that is live or the thing to
press, never both on one screen, and never decoration.

**W2.4 A drawing may run off the foot. (Shaped)** Bars, a scale or an arc may be cut by the screen's
edge when what matters is above it. Words never are.

**W2.5 One main button. (Must)** Full width, at the foot, a capsule. At most two with words side by
side, or three with icons. The one that ends or deletes is never beside the one pressed most.

**W2.6 Sizes. (Must)** Designed first for the smallest screen the app supports, 40 mm, then stretched.
Every screen is checked at 40 mm and at the largest. Margins come from the system.

**W2.7 The ground is black. (Must)** In every look and at every hour. A light look brings its accent,
not its paper. The app's looks become watch tokens by a script, and a test fails when the two part.

## W3. Type and numbers

**W3.1 The system's face for words. (Must)** SF Compact, through the system's text styles, so Dynamic
Type works. A brand face is for one large numeral only.

**W3.2 Nothing under 12 points; 16 is the ordinary size. (Must)** These are Apple's own figures for
watchOS. Text can grow by at least 140 percent with nothing cut off that matters.

**W3.3 The count is read at arm's length, in motion. (Must)** At least 44 points on the smallest
screen, digits of one width so it does not shake, and never lighter than semibold.

**W3.4 Digits roll, words do not. (Shaped)** A changed figure rolls up or down in 200 ms. With Reduce
Motion it changes at once. A count that changes every second does not roll.

## W4. Touch, the Crown and hands-free

**W4.1 Touch targets are 44 points. (Must)** 28 is Apple's least, and is for a secondary control with
space round it.

**W4.2 The Crown scrolls and turns pages. (Must)** It may set a value only on a screen that has
nothing to scroll. It never confirms.

**W4.3 One hands-free action. (Shaped)** In an activity, Double Tap does the thing pressed most, on
watches that have it. Nothing depends on it.

**W4.4 What cannot be undone is asked once more. (Must)** Anything another person will see, and
anything that ends an activity. Two taps, never a slide.

## W5. Haptics

**W5.1 One vocabulary for every app. (Must)** A person with two of our apps learns it once.

| Moment                         | Haptic          |
| ------------------------------ | --------------- |
| An activity begins             | `start`         |
| An activity ends               | `stop`          |
| The next step                  | `directionUp`   |
| A rest or a wait has begun     | `directionDown` |
| Each of the last three seconds | `click`         |
| Something was sent and arrived | `success`       |
| It could not be done           | `failure`       |
| Someone else needs the person  | `notification`  |

**W5.2 Never the only sign, and never decoration. (Must)** Each goes with something seen. None for
scrolling, opening a page or a figure changing.

**W5.3 It works with the wrist down. (Must)** In an activity, haptics play in the background: the app
holds a workout session (or the right session for what it does) and the background modes Apple asks
for. An app with no such session promises nothing with the wrist down.

## W6. The wrist down, and the face

**W6.1 Two states for each screen. (Must)** Awake, and wrist down. Wrist down keeps the layout,
dims what is secondary, stops motion, drops seconds for minutes where it can, and hides what W6.2 names.

**W6.2 What is private is named in a list. (Must)** The app keeps a list of what may never show with
the wrist down or on a face: health answers, messages, names, money, anything about a habit. Held by:
a test over the fields each surface can read.

**W6.3 A face shows state, never news about a person. (Must)** One figure and one shape. It is fed by
the note the iPhone leaves (W7.3), says when it is out of date by asking to be opened, and makes no
call of its own.

**W6.4 Faces and the Smart Stack come from one view. (Shaped)** Round, corner, one-line and large.

## W7. The watch and the iPhone

**W7.1 The iPhone is the only door. (Must)** The watch holds no token and calls no server. What it
wants done, it asks of the iPhone, which does it as the signed-in person through the one API client
(rule 13.2). So a lost watch gives nobody a way in, and there is one place that decides who sees what.

**W7.2 One port on each side. (Must)** One file in the app imports the WatchConnectivity library, and
one Swift file holds `WCSession`. The rest of both see typed messages. Tests use a fake.

**W7.3 Four kinds of message, each with its carrier. (Must)**

| Kind      | What it is                                       | Carrier                    | When the other is away                  |
| --------- | ------------------------------------------------ | -------------------------- | --------------------------------------- |
| **Note**  | How things are now. The newest replaces the last | `updateApplicationContext` | Arrives later, the newest only          |
| **Fact**  | Something that happened and must not be lost     | `transferUserInfo`         | Queued, in order, each with an id       |
| **Ask**   | Do this now, and tell me                         | `sendMessage` with a reply | Refused at once, and the screen says so |
| **Thing** | Something large to have ready                    | `transferFile`             | Arrives later                           |

**W7.4 Late is worse than never, for some things. (Must)** Anything another person would act on now is
an Ask. It is never queued.

**W7.5 Every message has a version and a schema on both sides. (Must)** A Note, Ask or Thing of an
unknown version is dropped, and logged by kind only. A Fact is never lost that way: the sender keeps it
until the other side says it was handled, and sends it again after an update. The two apps can be
updated days apart. A Fact handled twice changes nothing the second time. Held by: one test that lists
every field that may cross, and fails on a new one.

**W7.6 Leaving clears the watch, as rule 8.4 has it. (Must)** Every Note and Fact carries a mark: a
random value the iPhone makes for the person signed in, which says nothing about them.

- **The person leaves, or the account is deleted:** everything on the watch goes, Facts not yet sent
  included. The iPhone sends the waiting ones first or says what will be lost.
- **The session ended by itself, or 14 days with no word from the iPhone:** the watch shows nothing of
  the person's and removes its figures. It keeps Facts not yet sent, unseen, for the same person.
- **A Note with another mark:** everything of the old mark goes before anything is drawn.

A clearing is a Note, so the newest state always says whether there is anybody. It needs no order
against queued Facts, because a Fact with a mark that is not the current one is never handled.

## W8. An activity on two devices

**W8.1 State is moments, not ticks. (Must)** What is kept is which step it is, when it began, when it was
paused if it is now, and the time paused so far. Any device can work out the count from that, and
nothing drifts.

**W8.2 One owner. (Must)** The device it was started on. The other shows the state and sends Asks.
Each state carries `turn`, which goes up when ownership moves, and `rev`, which goes up with each
change. The higher `turn` wins, then the higher `rev`.

**W8.3 Taking over is a choice. (Must)** Out of reach, the second device keeps the count and offers
**Carry on here**. The first gives way when they meet. Nothing merges.

**W8.4 One voice. (Must)** One device speaks at a time: the iPhone while the activity is on its
screen, else the watch if the person turned it on. The other uses haptics only.

**W8.5 Health is asked for where it is used. (Must)** At the first activity, in the app's own words
first (rule 7.3), on the device that needs it. Refused, the activity still runs. What is written to
Apple Health is only what the person did, and what is read is shown and never sent, unless the app's
own consent names it.

**W8.6 It gives way politely. (Must)** Apple Watch runs one workout session at a time. The app says
that starting ends the other, and waits for a yes.

## W9. The code

**W9.1 The layout. (Must)**

```
targets/watch/           the watch app (SwiftUI), linked by @bacons/apple-targets
  Core/                  a Swift package: the logic, no WatchKit, no SwiftUI
  Link/                  WCSession and the messages
  Look/                  Generated.swift (tokens and words) and the five templates
  Screens/               one file a screen, thin
  expo-target.config.js
targets/watch-widgets/   the face and the Smart Stack
src/watch/               the iPhone's side: the port, the messages, the note
src/watch/cases/         the shared cases, written by the TypeScript tests
```

**W9.2 SwiftUI, not React Native. (Must)** The watch runs no JavaScript. So an update over the air
never changes the watch: what may need changing quickly comes in the Note as data.

**W9.3 One truth for logic in both languages. (Must)** TypeScript is the source. Its tests write the
cases (state, action, result) as JSON, and the Swift package must give the same results. Changing one
without the other fails CI.

**W9.4 Tokens and words are generated. (Must)** No colour and no sentence is typed into Swift. A script
writes `Generated.swift` from the app's tokens and strings, and a test fails when it is stale.

**W9.5 Names and versions. (Must)** `<app id>.watchkitapp` and `<app id>.watchkitapp.<widgets>`:
Apple asks that both start with the iPhone app's id. The watch's version and build match the app's.
The lowest watchOS is the one that goes with the app's lowest iOS.

**W9.6 Little work, less often. (Must)** One draw a second at most, none with the wrist down but the
count. No timers but the one that draws. watchOS stops an app that uses too much in the background.

## W10. Checking it

**W10.1 In CI. (Must)** The Swift package's tests, an unsigned compile of the watch and its widgets,
the field list (W7.5), the private list (W6.2), the stale-file test (W9.4) and contrast on black.

**W10.2 Pictures. (Must)** Each screen, awake and wrist down, at 40 mm and the largest, at the ordinary
and the largest text size, made on a build machine and looked at before a build is paid for.

**W10.3 On a wrist. (Must)** What nothing else can show: the haptics told apart with eyes shut, an
hour's battery on the oldest watch supported, a workout with the iPhone switched off, the iPhone out
of reach and back, a call in the middle, wet hands, and sign-out with the watch away.

**W10.4 VoiceOver. (Must)** Every screen reads as one or two sentences. The count is said when asked
for, not every second.

## Starting a watch app from this page

1. Fill the table of W1.1 in the PRD. Most features do not pass.
2. Draw each screen as one of the five templates, awake and wrist down, at 40 mm.
3. Write the messages (W7.3) and the private list (W6.2) before any screen.
4. Make the logic's cases (W9.3), then the Swift that passes them.
5. The empty target, compiled and signed, before any of the screens.
6. Then screens, the session and the face, side by side.

## Related

- [app-standard.md](app-standard.md): the rules this page adds to.
- [ipad-standard.md](ipad-standard.md): the same app with more room.
- [voice.md](voice.md): the phone's voice, whose queue and choice of voice an activity uses.
