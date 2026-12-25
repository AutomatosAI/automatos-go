# Android release: Automatos Go

The owner's steps that take Automatos Go to Android phones, in order, and the checks only a phone
can make. Menu names are written as Google and Expo showed them when this page was written; where a
name may have moved, the step says "check the name on screen".

Four destinations. Every one is started by hand: nothing builds for Android or ships to it on a
merge (`src/config/__tests__/eas-release.test.ts` and `eas-play.test.ts` hold every workflow's
trigger).

| Destination | How it starts | Build profile (`eas.json`) | What it makes | Update channel |
|---|---|---|---|---|
| (a) A phone, by link | `npx eas-cli build --platform android --profile preview` | `preview` | an APK, no store | `preview` (nothing publishes to it) |
| (c) Play internal testing | `.eas/workflows/play-internal.yml` | `play-internal` | an app bundle (AAB), track `internal` | `play-internal` |
| (d) Play closed testing | `.eas/workflows/play-closed.yml` | `play-closed` | an AAB, track `alpha` (closed testing) | `play-closed` |
| (e) Play production | `.eas/workflows/play-production.yml` | `production` | an AAB, track `production` | `production` |

The three Play workflows have the same steps. Each fingerprints the tree. If a build with that
Android fingerprint exists, it publishes an over-the-air update instead of building, which spends no
build. If not, it builds and submits. **Every submission is a draft**: nobody gets it until a person
rolls it out in Play Console. EAS counts the version code (`appVersionSource: remote`,
`autoIncrement`).

(b) Push is not a destination: it is what gives Android builds a push token.

## Before any of this

1. **Compile it once for free.** Put the label `native-compile` on the pull request, or run
   Actions, "Native compile", once the workflow is on `main`
   (`.github/workflows/native-compile.yml`). It compiles both phones, checks that R8 shrank the
   Android build, and scans the APK. A paid cloud build that fails the same way costs a build.
2. **Check that leaving holds, on a phone, before anyone but the team installs it from Play** (app
   standard, rule 15.1). Clerk's native Android library keeps its own copy of the sign-in token, which
   Sign out does not remove, so the Android app leaves that library out
   (`expo.autolinking.android.exclude` in `package.json`,
   `src/auth/__tests__/native-copy.test.ts`). What a test cannot show: sign out with no network, open
   the app again, and you are still signed out ("Device checks").

## What the code already does

| What a form or a check relies on | Where it is made true |
|---|---|
| Only the permissions on record, in the built file too | [android-permissions.json](android-permissions.json), `src/release/__tests__/permissions.test.ts`, `scripts/release/scan-apk.mjs` |
| No secret, no debug flag and no backup of the app's data in a store file | `scripts/release/scan-apk.mjs`; `android.allowBackup` false |
| 16 KB memory pages (Google Play's rule for 64-bit phones) | `scripts/release/scan-apk.mjs`, "16 KB pages" |
| Code and resources shrunk, and a crash still readable | [../native-modules.md](../native-modules.md), "R8 on release builds" |
| Plain http only to a person's own server at home | [../native-modules.md](../native-modules.md), "App Transport Security and cleartext" |
| Photos come from the system photo picker, with no media permission | `src/chat/attachments/picked.ts`, `src/release/__tests__/permissions.test.ts` |
| The store's age signal is read, and nobody is asked their age | `src/age/`, [age-rating.md](age-rating.md) |
| Links to ui.automatos.app open the app | `app.json` `intentFilters`; the server's half is [universal-links.md](universal-links.md) |
| Notification channels with plain names | `src/push/strings.ts` |

## Settings to add (names only)

- **EAS environments `preview` and `production`:** the names in [eas-env.json](eas-env.json).
  `production` takes a `pk_live_` key: the release check fails a production build without one. For
  readable Kotlin and Java crashes, also `SENTRY_AUTH_TOKEN` (a secret), `SENTRY_ORG` and
  `SENTRY_PROJECT`, in `production` only: `preview` can be read by any branch
  ([../release.md](../release.md), "Traps").
- **expo.dev credentials (Android, `com.automatos.app`):** the upload keystore (a1), the FCM V1
  service account key (b4), the Google Play service account key (c6).
- **The automatos-ai frontend service:** `ANDROID_APP_SHA256_CERT_FINGERPRINTS`, comma-separated
  SHA-256 certificate fingerprints (a4 and c8).

## (a) A phone, by link

1. **The upload keystore.** `npx eas-cli credentials --platform android`, profile `preview`,
   "Keystore: Manage everything needed to build your project", "Set up a new keystore" (check the
   names on screen). EAS makes it and keeps it; it is also the upload key for Play. Never download it
   into the repository.
2. **Build.** `npx eas-cli build --platform android --profile preview`.
3. **Scan.** Download the APK from the build's page on expo.dev. From a checkout of the same commit,
   run `node scripts/release/scan-apk.mjs <app.apk> --server-url <EXPO_PUBLIC_API_URL's value>
   --publishable-key <EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY's value>`. It must say PASS. A permission it
   does not know came with a library: block it in `app.json`, or record it with its reason in
   [android-permissions.json](android-permissions.json). A "clerk key" in `index.android.bundle` is
   read by hand first: about one clean build in a hundred gives that alarm for nothing
   (`scripts/release/key-shapes.mjs` says why). If it is not a key and nothing else failed, the build
   goes on, and the pull request says what was read.
4. **Links (optional for testers).** Follow [universal-links.md](universal-links.md), steps 1 to 3,
   with this keystore's fingerprint.
5. **Share.** The build's page has an "Install" button and a QR code (check the name on screen). Each
   tester lets their browser install unknown apps once (Android asks).
6. These phones get no over-the-air update: a change reaches them only in a new APK.
7. **Google's developer verification.** From January 2027 Google starts checking that an app belongs
   to a verified developer: in seven stores first, then "over several months" in every country and
   for every way to install, an APK from a link included. It gives no date for links. Where the
   check applies, an app that is not registered installs only with adb, or after the phone's owner
   turns on "Allow apps from unverified developers", which takes a day. To be ready: step c2
   registers the app's name to the account, and the key this APK is signed with is added to it (Play
   Console, "Android developer verification", "Package names": the SHA-256 from step 4; check the
   names on screen). Google may ask for an APK signed with that key as proof, and does not say
   whether the upload key counts by itself.
   ([Announcement](https://developer.android.com/blog/posts/android-developer-verification-2027),
   [questions and answers](https://developer.android.com/developer-verification/guides/faq),
   [adding a key](https://support.google.com/googleplay/android-developer/answer/16762301), read 22
   December 2026.)

## (b) Push

Android builds have **no push today**: `app.json` names no `google-services.json`, and Google gives a
phone no push token without it. The app works, and a waiting question shows when it is opened. Until
then Settings → Notifications says notifications aren't set up in this build, and the app asks for no
permission (`ANDROID_PUSH_READY` in `src/push/config.ts` is false). Issue #57 holds the work.

1. **The Firebase project.** In the Firebase console, add a project for Automatos Go. Google
   Analytics: off. The app has no Firebase SDK of its own beyond the messaging library
   `expo-notifications` brings; the project is the way Google delivers pushes.
2. **The Android app in it.** "Add app", Android, package name `com.automatos.app`; no SHA-1 is
   needed. Download `google-services.json`. Skip the SDK steps that follow.
3. **The file on EAS (a developer's change goes with it).** On expo.dev: the project, "Environment
   variables", "Add variable": name `GOOGLE_SERVICES_JSON`, type **File**, environments `preview` and
   `production`. Then delete the local copy; it is never committed. The code owed: an `app.config.js`
   that points `android.googleServicesFile` at the path EAS writes the file to and, in the same
   change, `ANDROID_PUSH_READY` set to true: while it is false the app never offers notifications.
4. **The FCM V1 key.** Firebase console: the project's settings, "Service accounts", "Generate new
   private key". Upload it on expo.dev: the project, "Credentials", Android, `com.automatos.app`, "FCM
   V1 service account key" (check the name on screen). Delete the local copy.
5. **A new native build.** Builds made before step 3 never get a push token.
6. **Check on a phone** (Device checks, Push).

## (c) Google Play internal testing

1. **The developer account.** An organisation account needs a D-U-N-S number and has no tester rule.
   A personal account made after November 2023 must run a closed test with at least 12 testers for 14
   days in a row before Google lets it apply for production (check the current numbers on screen):
   plan (d) around it. TO CONFIRM (owner): which kind the account is.
2. **Create the app.** "Create app": the name and language in [store-listing.md](store-listing.md),
   App, Free; accept the declarations. Creating the app also registers `com.automatos.app` to the
   account (a7).
3. **App content** ("Policy", "App content"; check the names on screen), each from its page:
   - Privacy policy: `https://automatos.app/privacy`.
   - App access: [play-app-access.md](play-app-access.md).
   - Ads: No.
   - Content rating, target audience (18 and over) and the AI-generated content answer:
     [age-rating.md](age-rating.md).
   - Data safety: [play-data-safety.md](play-data-safety.md).
   - Government apps, financial features, health, news: No.
4. **The store listing and the countries.** [store-listing.md](store-listing.md): everywhere except
   mainland China.
5. **The first upload.** The workflow can make it (step 9), once the service account is in place
   (6): `eas submit` makes an app's first release itself, on the internal testing track ([Expo's
   page](https://docs.expo.dev/submit/android/), read 22 December 2026). By hand works too and needs
   no service account: run `npx eas-cli build --platform android --profile play-internal`, download
   the AAB from the build's page, scan it as in (a3) (`scan-apk.mjs` reads an AAB too; PASS), then
   in Play Console "Test and release", "Testing", "Internal testing", "Create new release", upload
   it. Play App Signing is on by default: Google keeps the app signing key, and the EAS keystore
   stays the upload key.
6. **The service account for submissions.** In Google Cloud: turn on the "Google Play Android
   Developer API" for the project ("APIs & Services", "Library"). Then "IAM & Admin", "Service
   accounts", create one, then "Keys", "Add key", JSON. In Play Console, "Users and permissions": invite the
   service account's address with access to Automatos Go, "Release to production, exclude devices, and
   use Play App Signing" and "Release apps to testing tracks" (check the names on screen). Upload the
   key on expo.dev ("Credentials", Android, "Google Service Account Key for Play Store Submissions").
   Delete the local copy.
7. **Testers.** "Internal testing", "Testers": an email list of the testers' Google accounts (up to
   100); send them the opt-in link shown there.
8. **Links from Play installs.** "Test and release", "Setup", "App signing" (check the name on
   screen): copy the **app signing key** certificate's SHA-256. Add it to
   `ANDROID_APP_SHA256_CERT_FINGERPRINTS` after the upload key's, comma-separated, and to
   [association.json](association.json) ([universal-links.md](universal-links.md), steps 2 and 3).
9. **From then on:** `npx eas-cli workflow:run .eas/workflows/play-internal.yml`. A native change
   makes a build and uploads it as a draft: "Internal testing", the draft release, "Save and publish"
   (check the names on screen). Anything else is an update on channel `play-internal`.
   If a build finished and its submission did not, running the workflow again finds the build and only
   publishes an update: submit that build with
   `npx eas-cli submit --platform android --profile play-internal --id <build id>`. The same holds for
   `play-closed` and `production`.

## (d) The closed test

1. **Start it.** `npx eas-cli workflow:run .eas/workflows/play-closed.yml`, or promote the internal
   release to "Closed testing" in Play Console, which spends no build. A promoted build keeps
   listening on channel `play-internal`: it gets that channel's updates, not `play-closed`'s. Use one
   way or the other for the whole test.
2. **Scan, then send it for review.** The workflow uploads the AAB as a draft, which nobody gets.
   Download it from the build's page on expo.dev and scan it (a3): it must say PASS before the draft is
   rolled out. Google reviews a closed test, and every App content item (c3) must be complete first.
   Then roll out the draft: "Closed testing", the release, "Send for review" (check the names on screen).
3. **12 testers, 14 days in a row**, where the account must (c1). At least 12 people opted in for the
   whole time: one who leaves and comes back starts again. Ask 15 or more. Each opens the app and
   signs in; keep what they reported and what was changed, because the application for production asks.
4. **What testers sign in with.** An account on the hosted service made for them in Studio, or their
   own server. The app creates no account.
5. **Apply.** When the 14 days are up, "Apply for production" on the dashboard (check the name on
   screen).

## (e) Production

1. **The `production` EAS environment** holds the four `EXPO_PUBLIC_*` values, a `pk_live_` key
   among them, and `GOOGLE_SERVICES_JSON` once (b) is done.
2. **Build and submit.** `npx eas-cli workflow:run .eas/workflows/play-production.yml`. It uploads
   the AAB to the production track as a draft. Scan the AAB (a3); it must say PASS.
3. **Release.** Play Console, "Production", the draft release: add the release notes, "Next",
   "Save", then "Send changes for review" on "Publishing overview" (check the names on screen). A
   staged rollout percentage can be set first.
4. **Updates after release.** `play-production.yml` again: with no native change it publishes an
   Android update on channel `production`. No App Store production workflow exists yet, so an iPhone
   production update is not published by it.

## Device checks

What only a phone can prove. On an Android phone with gesture navigation, and where marked (3) on one
with three buttons too. In light and in dark. R8 shrinks every release build, so each check here is
also the check that nothing R8 removed was needed.

**The app runs shrunk (R8)**

- It opens, and changes between Studio, Play, HUD, Arcade and Candy. HUD's and Arcade's drawings (Skia)
  show, and nothing crashes (issue #55: one emulator's graphics driver did).
- Sign in with a code and with a password; sign out; sign in again.
- A notification sent while the app is closed arrives and opens the right place (this and the task
  library are the two R8 is told to keep).
- Settings, "Send a test error report" reaches Sentry. With a Sentry token set, a native crash shows
  Kotlin names, not one-letter ones.

**The store's age signal**

- On a phone with an adult Google account, signing in and connecting go straight through; no screen
  asks an age. With Google Play missing or old, the same.

**Keyboard and sheets (3)** (issue #52: the first is fixed in code and wants a look; the second is not)

- Open a tall sheet (HUD's or Arcade's TYPE) with the keyboard up. Its top stays on the screen, and
  its foot sits just above the keyboard, with both kinds of navigation. Android's keyboard height
  leaves out the navigation bar, about 48 dp with three buttons; the app puts it back
  (`keyboardFromBottom`, `src/ui/overlay.ts`).
- Switch to the emoji keyboard and back: the message box and the sheet follow. The risk: React
  Native tells the app only that the keyboard came or went, never that its height changed while it
  stayed up (`src/ui/use-keyboard-height.ts`), so a taller emoji panel may cover them.
- The thread keeps its end in view when the keyboard opens, in every style.

**Edges, colour, type (3)**

- Nothing is drawn under the status bar, the navigation bar or its gesture handle.
- System back goes back one step on every screen, and closes an open sheet first.
- At the largest font and display size every screen scrolls and no word is cut. With TalkBack on,
  every button says what it does.

**Camera, photos and the QR code**

- "Connect to your own server", scan: the camera is asked for then, not before; the code is read;
  the server pairs. On an http address at home, the "not encrypted" note shows.
- "Take a photo" and "choose a photo" both send. Before Android 10 the phone also asks for storage
  with the camera; from Android 10 on it never does. Choosing a photo asks for nothing.

**Voice**

- Hold to talk: the microphone is asked for then; words become text; Auto's spoken reply plays.
- The spoken reply is heard on the speaker and in a Bluetooth headset, and stops when the app leaves
  the screen. (Auto Live, the live call, is not in this build. When it is, check a call here too.)

**Push (after b)**

- The ask comes after the first use, never at launch. The phone's settings list the app's channels by
  name. A tap on a notification opens the thing it names, with the app open, behind and closed.
- On Android 13 or later, on a fresh install: the app's own sheet comes first, **Turn on** brings up
  the phone's question, and either answer closes the sheet. After a no the app does not ask again that
  week, and Settings → Notifications still can.
- The number on the icon shows on a launcher that has one, and clears after Sign out.

**Links and leaving**

- `https://ui.automatos.app/chat` in a message opens the app without a browser (after a4 or c8).
- Sign out, close the app from recents, open it: Welcome shows, offline too.

## Decisions taken here (the owner can overrule each)

1. **Each Play track has its own update channel.** An update reaches only the people on that track.
   The cost is one run per track for one change.
2. **Every Play submission is a draft.** A person rolls it out, after the scan.
3. **Play production updates are Android only.** No App Store production workflow exists yet.
4. **The internal and closed tests use the `preview` environment**, as TestFlight does: the same
   server and the same Clerk application as the team's iPhones.
