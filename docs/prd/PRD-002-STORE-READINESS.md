# PRD-002: Automatos Go, store readiness

| | |
| --- | --- |
| Status | **Built in code, 22 Dec 2026.** What is left needs a phone, a store console or the owner's word: section 8. |
| Standard | [app-standard.md](../app-standard.md), and the store requirements R01 to R24 in [release/README.md](../release/README.md) |
| First written | 18 Nov 2026, from `main` at `d32ca3e`; brought up to date from `main` at `bf7a18a` |

## 1. Introduction

On 18 Nov 2026 the open-source `app-store-compliance` scanner (v2.4.0) was run against a prebuilt copy of this app. It
reported 7 critical and 14 high findings. Checked against the real config, **none of the critical findings is real**:
the scanner read `tools:node="remove"` permissions, `licences.json`, lockfiles and `scripts/release/usage-symbols.json`
as app code. This PRD covers what is real, what needed a decision and what only a store console can show. It also
carries the regulatory dates that apply whatever the launch date.

Go is the template other apps copy, so each fix here is written to be copied.

## 2. Goals

- No release-blocking store finding left unexplained: each finding is fixed, or written down as a false positive with its reason.
- Go meets the Android and Apple dates in section 6 before they apply.
- A check of the built file that anyone can repeat before each upload (US-SR-06).

## 3. Findings

| Finding | Verdict | Story |
| --- | --- | --- |
| Android R8 not set. Google's quality thresholds apply from 15 Feb 2027 ([Google's page](https://support.google.com/googleplay/android-developer/answer/18852573), read 22 Dec 2026) | Real. Built | SR-01 |
| `usesCleartextTraffic: true` in `app.json` | Needed, and not possible to narrow. Written down | SR-02 |
| In-app account deletion absent (Apple 5.1.1(v)) | Deliberate, D63. The app creates no account | SR-03 |
| Permission prompts without a reason first | Read: each comes from a tap on the thing that needs it | SR-04 |
| Data Safety form against Sentry and LiveKit | Read again: matches the code | SR-05 |
| Custom URL scheme without Universal Links | Expected: `automatos://go/pair` needs the scheme, and Universal Links are in place ([universal-links.md](../release/universal-links.md)) | SR-07 |
| The compile SDK a cloud builder cannot find | Real, found 22 Dec 2026. Fixed: 36, not 37 | SR-10 |
| Google Play's install-referrer service in the merged manifest (#54) | Real. Blocked | SR-10 |
| Storage permission asked of every Android version | Real. Android 9 and older only | SR-10 |
| Background location, contacts, media, overlay permissions | False positive: all `tools:node="remove"` | none |
| Missing location and contacts usage strings | False positive: blocked in `app.json`, absent from Info.plist | none |
| Cookies, tracking, donation link, external payment, placeholder | False positive: licence JSON, lockfile, the `https://automatos.example.com` hint | none |

## 4. Decisions

- **D-SR-1 (open, the owner's).** D63 stands (Go creates no account and deletes none), or Go gains in-app deletion.
  Recommendation: D63 stands. US-SR-03 shows the app cannot make an account. One thing to weigh: a signed-in person can
  open a Studio page in the browser, and Studio's own sign-in page there carries a link to make an account.
- **D-SR-2 (taken here).** The scan of the built file runs in CI and on the owner's machine, never on a prebuilt copy made
  by hand: `scripts/release/scan-apk.mjs` and `scan-ipa.mjs`. The November scanner stays a one-off.
- **D-SR-3 (taken here).** Every native change in this PRD goes in one build.

## 5. User stories

#### US-SR-01: R8 and resource shrinking in release
**Description:** As the owner, I need release Android builds shrunk so the app clears Google's 15 Feb 2027 thresholds.

- [x] `enableMinifyInReleaseBuilds` and `enableShrinkResourcesInReleaseBuilds` are true (`app.json`; `src/config/__tests__/android-release.test.ts`)
- [x] Keep rules only where a package is found by name and passes no rule of its own: expo-notifications and expo-task-manager. Each package read is listed ([native-modules.md](../native-modules.md), "R8 on release builds")
- [x] A shrunk Android crash can be read: Sentry gets the mapping when a build has its token, and a build without one still succeeds (`plugins/with-sentry-upload-guard.js`)
- [ ] The release build compiles with R8 on, and R8 writes its mapping: `.github/workflows/native-compile.yml` checks both. **Not run yet:** put the label `native-compile` on the pull request
- [ ] On a phone: sign-in, a message to Auto, a notification with the app closed, voice, the QR code, a style switch ([android.md](../release/android.md), "Device checks")

#### US-SR-02: Cleartext traffic
**Description:** As the owner, I need to know why cleartext is allowed and limit it to what needs it.

- [x] The reason is written down: a person's own server at home, on an address no certificate authority signs ([native-modules.md](../native-modules.md), "App Transport Security and cleartext")
- [x] Narrower was looked at and is not possible: Android's rules take a host name known at build time, never a range of addresses. The app refuses plain http anywhere else; the page names the code
- [x] [play-data-safety.md](../release/play-data-safety.md) gives both honest answers to "encrypted in transit", and a test refuses "Yes" while the flag is on
- [ ] The owner picks the answer before the first Play submission. While the flag is on, it is "No"

#### US-SR-03: Account deletion position confirmed
**Description:** As the owner, I need the D63 position to hold up in review.

- [x] Every route from Welcome and sign-in was walked. The app cannot make an account ([app-review-notes.md](../release/app-review-notes.md), "Where an account can be made")
- [x] Clerk's hosted sign-in cannot make one from inside the app: the app calls no sign-up and passes no option that makes an account out of a sign-in (`src/auth/sign-in-machine.ts`; held by `src/auth/__tests__/sign-in-only.test.ts`)
- [x] The review notes say there is no account to delete, and name the support path
- [ ] D-SR-1, the owner's word. The page to weigh is Studio's web sign-in page, one step away from the app

#### US-SR-04: Permission reasons
**Description:** As a user, I see why Go asks before the phone's own prompt appears.

- [x] Notifications: the app's own sheet first; the phone's prompt only from a tap on it or in Settings (`src/push/registration/permission.ts`)
- [x] Camera: only from a tap on "Scan the code in Studio" or Camera (`src/connect/scanner/QrScanner.tsx`, `src/chat/attachments/pickers.ts`). Microphone and speech: only from the first hold of HOLD TO TALK (`src/voice/permissions/permissions.ts`). There is no separate screen before these prompts: the button says what it is for, and on iPhone the prompt carries the app's own sentence
- [x] A no leaves the feature off with a way to the phone's settings (the same files, `Linking.openSettings`)
- [x] Each usage string matches what the app does. The speech one said "on this iPhone" and was not always true; it now says "when it can" (`app.json`, [ios-usage-keys.json](../release/ios-usage-keys.json))

#### US-SR-05: Data Safety and App Privacy answers
**Description:** As the owner, I need the store forms to match what the app's libraries collect.

- [x] [play-data-safety.md](../release/play-data-safety.md) and [app-store-privacy.md](../release/app-store-privacy.md) name Sentry, LiveKit and Expo push with what each collects
- [x] The privacy manifest in `app.json` matches the App Privacy answers (`src/release/__tests__/privacy-labels.test.ts`)
- [ ] The forms entered in Play Console and App Store Connect match those pages: a check by hand, recorded with the date (OT-R2, OT-R15)

#### US-SR-06: A check of the built file before each upload
**Description:** As the owner, I want one procedure that gives the same result each time.

- [x] **Where it runs:** CI. `native-compile.yml` makes the Android app on GitHub's runner and ends by scanning it. Nobody runs `expo prebuild` on a machine for it
- [x] `node scripts/release/scan-apk.mjs <apk or aab>` reads the built file: permissions against the record, secrets, 16 KB pages, debug and backup flags, the server and the key (`scripts/__tests__/release-scan-apk.test.ts`)
- [x] `node scripts/release/scan-ipa.mjs <ipa>` does the same for the iPhone's usage strings ([ipa-scan.md](../release/ipa-scan.md))
- [x] The false positives of the November scan are listed in section 3, so nobody works through them again

#### US-SR-07: Links and release docs
**Description:** As the owner, I need the Universal Links, `association.json` and release docs current.

- [x] [universal-links.md](../release/universal-links.md) and `association.json` match the bundle id and the hosted domain (`src/release/__tests__/association.test.ts`)
- [x] The custom scheme is needed for `automatos://go/pair` (`app/go/pair.tsx`)
- [x] [play-app-access.md](../release/play-app-access.md) gives Play's reviewers a hosted sign-in and an own-server path
- [ ] The Android signing certificate's fingerprint is set on the server (OT-R9)

#### US-SR-08: Age and AI disclosure
**Description:** As the owner, I need the store answers and the app's words to match the dates in section 6.

- [x] The app reads the store's age signal where the phone has one, and asks nobody their age (`src/age/`, R16)
- [ ] Before the next iPhone build: Declared Age Range ticked on the App ID, and the profile made again (OT-R18)
- [ ] The App Store Connect age questionnaire, with its new Shared Location and Dating questions, is answered; the result stays 18+ (OT-R13)
- [ ] Auto's AI label and the consent sheet's words are read against Washington HB 2225 and the EU AI Act, Article 50. TO CONFIRM (owner): a legal reading, not a code one
- [ ] Whether text from Auto needs marking a machine can read (EU AI Act, 2 Dec 2026). TO CONFIRM (developer): answered in the server repository, which writes the text

#### US-SR-09: Google Play's closed test
**Description:** As the owner, I need to know whether Go must run the test with 12 testers for 14 days.

- [x] The path is built: `play-internal`, `play-closed` and `play-production`, each started by hand, each on its own channel, each submission a draft (`eas.json`, `.eas/workflows/`; `src/config/__tests__/eas-play.test.ts`). `play-internal` landed with #81
- [x] The steps are written, the 12-person test among them ([android.md](../release/android.md))
- [ ] TO CONFIRM (owner): the Play developer account's kind, personal or organisation. A personal one made after November 2023 must run the test
- [ ] If it must, the 14 days are started

#### US-SR-10: What the built Android app asks for
**Description:** As a user, the app asks my phone for nothing it does not use.

- [x] `WRITE_EXTERNAL_STORAGE` only on Android 9 and older, where taking a photo needs it (`plugins/with-legacy-storage-permission.js`)
- [x] Google Play's install-referrer service blocked: the app never calls it (#54)
- [x] What Gradle's libraries add is declared and recorded, each with its reason ([android-permissions.json](../release/android-permissions.json))
- [x] The app compiles against Android 36, the level React Native 0.81.5 pins, because a cloud builder cannot find 37 ([native-modules.md](../native-modules.md), "Minimum OS versions")
- [ ] The scan of a built APK says PASS: the first run of `native-compile.yml`

## 6. Deadlines this app must meet

From the scanner's own list, read on 18 Nov 2026. Many entries cite secondary sources: confirm each against the primary text.

| Date | Item | Story |
| --- | --- | --- |
| 2 Dec 2026 (past) | EU AI Act marking of AI-generated content already on the market | SR-08 |
| 1 Jan 2027 | California AB 1043 and Alabama HB 161 age signal; Washington HB 2225 companion chatbot disclosure | SR-08 |
| 1 Jan 2027 | UK DMCC subscription rules | none; the app sells nothing |
| 12 Jan 2027 | Apple age rating: Shared Location and Dating questions | SR-08 |
| 27 Jan 2027 | Google API 37 contacts and location rules (Go blocks both; targetSdk is 36) | none; keep blocked |
| 15 Feb 2027 | Google R8 and memory thresholds | SR-01 |

## 7. Out of scope

- New features, and the age rule itself (R16 stands).
- Server changes. This covers the phone app only.
- How a person signs in. One thing beside it changed: Clerk's native Android library, which kept its own copy of the
  token after Sign out, is left out of the Android app (T29 in [app-standard-record.md](../app-standard-record.md)).

## 8. What is left, and who

| What | Who |
| --- | --- |
| Put the label `native-compile` on the pull request, before merging | Owner or developer |
| Declared Age Range on the App ID, then the profile again, before the next iPhone build | Owner |
| D-SR-1, and the "encrypted in transit" answer | Owner |
| The Play account's kind; then [android.md](../release/android.md), a to e | Owner |
| Android push: Firebase, and the config that reads its file (#57) | Owner, then developer |
| On an Android phone: sign out with no network, open the app again, still signed out (T29) | Owner |
| The device checks, #52 and #55 among them | Owner |
