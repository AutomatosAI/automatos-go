# Release record: Automatos Go

This folder is the store record for Automatos Go. It covers two releases:

- **Internal TestFlight for WebSummit (10–12 Nov 2026).** The team's phones (Gerard, Dave, Rikki
  and other App Store Connect users) install the build from TestFlight's internal group, so there is
  no Beta App Review [D51]. Android testers install the EAS preview APK by link.
- **App Store and Google Play review, after WebSummit.** The Android steps, from an APK by link to
  production, are in [android.md](android.md).
- [store-scan.md](store-scan.md): every pull request read against both stores' rules, and how a
  finding is answered.

Wave A7 of PRD-001 (US-021, kit `scripts/ralph/prd-001-release.json`) built this folder. Each store
requirement is proven in one of three ways:

- **A test.** A vitest test that reads the repository (`src/release/__tests__/*.test.ts`,
  `scripts/__tests__/release-*.test.ts`). CI runs it on every pull request, so a later change that
  breaks the requirement fails CI.
- **A gate check.** A line in `scripts/ralph/acceptance-prd001-release.sh` that checks a file or a
  config value.
- **An owner step.** A human step in App Store Connect, Play Console, Sentry, EAS, Clerk or on a
  phone. The document named in the row holds the exact text or values; the OT id is the step in
  "Human steps (OWNER)" below.

How a merge reaches phones (CI, EAS Workflows, over-the-air updates and native builds) is in
[../release.md](../release.md). How a build reaches its testers the first time, what signing needs
by hand, the EAS environment's names and the release's state check are at the end of this page
([First release](#first-release), [Signing and capabilities](#signing-and-capabilities),
[EAS environment](#eas-environment), [State check](#state-check)). Every app copied from this one
takes those steps from these files (docs/app-standard.md, rule 14.7).

## Requirement → where it is proven

Every row was checked on the merged app (A0–A6 merged) on 26 Oct. What the code does, and the
wording the privacy policy and the Terms can use, is in [privacy-facts.md](privacy-facts.md).

| Id | Requirement | Source | Proof |
|---|---|---|---|
| R01 | Crash reports leave the phone scrubbed: no chat text, question text, push payloads or call ids | D44; PRD §4.10; US-021 AC2 | Tests (US-021b): [src/observability/\_\_tests\_\_/scrub.test.ts](../../src/observability/__tests__/scrub.test.ts) on the planted `__fixtures__/sample-event.json`, `redact.test.ts`, `paths.test.ts`, `options.test.ts` (no tracing, no replays, screenshots, view hierarchy or touch and navigation breadcrumbs). Tests (US-021c): `crash-reporting.test.ts` (Sentry starts once, only with an EU DSN and the switch on; `setUser` and `wrap` never called; the test report's planted fields), `wiring.test.ts` (`src/observability/index.ts` is the only product file that loads `@sentry/react-native`, and `app/_layout.tsx` starts it once at module load), [scripts/\_\_tests\_\_/check-release-env.test.ts](../../scripts/__tests__/check-release-env.test.ts) (a production build fails on a DSN outside the EU). Native crashes and a real event: OWNER OT-R1 |
| R02 | No user id on crash events; IP storage off in Sentry | privacy draft §07 and A.1 [CHECK] | `scrub.test.ts` (no user), `options.test.ts` (sendDefaultPii false) (US-021b); `crash-reporting.test.ts` (`setUser` never called, US-021c). Sentry's IP setting: OWNER OT-R1 |
| R03 | A switch to turn crash reports off, so Play may list crash logs as optional | privacy draft A.2 [CHECK] | Tests: `src/observability/__tests__/crash-setting.test.ts` (on by default; only "off" turns it off; its own small file) and `crash-reporting.test.ts` (off closes Sentry and sends nothing; on starts it again) (US-021c); [src/release/\_\_tests\_\_/privacy-section.test.ts](../../src/release/__tests__/privacy-section.test.ts) (Settings → Privacy & legal → "Send crash reports", "Nothing is sent." while off, the test report only while on) and `privacy-surfaces.test.ts` (the section is mounted and drives the switch) (US-021d); `privacy-labels.test.ts` (Play's Crash logs Optional, US-021e) |
| R04 | The privacy policy and Terms are linked in the app at stable URLs | Apple 5.1.1(i); PRD §4.7; US-021 AC1 | Tests (US-021d): [src/release/\_\_tests\_\_/legal-links.test.ts](../../src/release/__tests__/legal-links.test.ts) (https://automatos.app/privacy, https://automatos.app/terms and https://automatos.app/contact in `src/release/legal-links.ts`, and no other product file writes one), `privacy-section.test.ts` (the rows), `privacy-surfaces.test.ts` (Settings and Welcome's "Privacy · Terms" line open them in the system browser, never a WebView); `release-docs.test.ts` (every legal address in this folder is `legal-links.ts`'s, US-021p). The pages themselves: OWNER OT-R3 |
| R05 | App Store privacy labels and Play data safety match what the app does | App Store Connect App Privacy; Play Data safety; privacy draft A.1/A.2 | Test: [src/release/\_\_tests\_\_/privacy-labels.test.ts](../../src/release/__tests__/privacy-labels.test.ts) on [privacy-labels.json](privacy-labels.json) (US-021e); OWNER OT-R2 ([app-store-privacy.md](app-store-privacy.md)), OT-R15 ([play-data-safety.md](play-data-safety.md)) |
| R06 | A privacy manifest (PrivacyInfo.xcprivacy via app.json) matching the labels, with every required-reason API | Apple privacy manifests; Expo SDK 54 guide; critic-store-policy | Test: [src/release/\_\_tests\_\_/privacy-manifest.test.ts](../../src/release/__tests__/privacy-manifest.test.ts) (US-021f): app.json `ios.privacyManifests` declares no tracking, the collected types of [privacy-labels.json](privacy-labels.json) and every accessed-API reason of every installed package's `PrivacyInfo.xcprivacy` (read from the packages `package-lock.json` installs, with `support/plist.ts`); `android.allowBackup` false. Both keys have been in app.json since the foundation (US-002f), so this wave makes no native change. Remote CocoaPods are not in node_modules: OWNER OT-R4 |
| R07 | A usage string for every framework the binary references | ITMS-90683 (academy, 19 Oct); PRD §4.1 | Test: [src/release/\_\_tests\_\_/permissions.test.ts](../../src/release/__tests__/permissions.test.ts) (US-021g): the evaluated Info.plist (`expo config --type introspect`) carries exactly the keys and strings of [ios-usage-keys.json](ios-usage-keys.json); each used string names Automatos Go and is 30+ characters, each notice says the app never asks; each key's classes match `docs/native-modules.md` 'Symbols and usage keys'; the only background mode is remote-notification; no arbitrary loads. ios-usage-keys.json also lists, for Gerard, where the shipped strings differ from the privacy draft's A.3. The built binary (US-021h): [scripts/release/scan-ipa.mjs](../../scripts/release/scan-ipa.mjs) searches the IPA's main executable and every framework and dylib for the symbols in [scripts/release/usage-symbols.json](../../scripts/release/usage-symbols.json) and fails on a missing key or on `ATTrackingManager`; test: [scripts/\_\_tests\_\_/release-scan-ipa.test.ts](../../scripts/__tests__/release-scan-ipa.test.ts) (synthetic bundles, and the symbol list in step with `docs/native-modules.md` and ios-usage-keys.json); how to run it: [ipa-scan.md](ipa-scan.md). OWNER OT-R4 runs it on every native build before its first submit. |
| R08 | Android uses the system photo picker and requests no READ_MEDIA_* permission | Google Play photo and video permissions policy; privacy draft A.3 | Test: [src/release/\_\_tests\_\_/permissions.test.ts](../../src/release/__tests__/permissions.test.ts) (US-021g): the evaluated Android manifest keeps exactly the allowed list of [android-permissions.json](android-permissions.json) and none of its denied list (READ_MEDIA_\*, storage, location, contacts, overlay, foreground services); every installed library's own `AndroidManifest.xml` declares only allowed permissions or ones app.json removes at merge; no product file passes `legacy: true` or `exif: true` to expo-image-picker, whose one caller uses the options in `src/chat/attachments/picked.ts`; expo-media-library is not installed. Gradle dependencies are not in node_modules: OWNER OT-R5 on the APK. The built file: [scripts/release/scan-apk.mjs](../../scripts/release/scan-apk.mjs) holds an APK's or AAB's merged manifest to the same lists; test: [scripts/\_\_tests\_\_/release-scan-apk.test.ts](../../scripts/__tests__/release-scan-apk.test.ts); `.github/workflows/native-compile.yml` runs it on the APK it makes |
| R09 | Photo location (EXIF GPS) is stripped before upload | privacy draft §07 [CHECK]; critic-security-privacy; built in A2 US-009b | Test: [src/release/\_\_tests\_\_/upload-audit.test.ts](../../src/release/__tests__/upload-audit.test.ts) (US-021i): every product file that gets, redraws or sends a photo or a file (a multipart body, the attachments route, a picker or camera import, a base64 read, expo-file-system's upload) is in the explicit list in `settings/upload-audit.ts`, read with comments removed (`support/code.ts`); `needsReencode` marks every photo type and no document; a camera JPEG, a library HEIC and a PNG and a WebP from Files each POST expo-image-manipulator's new file, and a PDF its original. Also `src/chat/__tests__/upload.test.ts` and `attachments.test.ts` (A2 US-009b). What the code does, and the policy wording: [privacy-facts.md](privacy-facts.md). OWNER OT-R6 |
| R10 | Secure storage is cleared on the first launch after a reinstall, and sign-out clears the phone | privacy draft §07 [CHECK] | Tests (US-021j): [src/release/\_\_tests\_\_/secure-store-audit.test.ts](../../src/release/__tests__/secure-store-audit.test.ts): every keychain item is in [src/storage/secure-registry.ts](../../src/storage/secure-registry.ts) and named only there, every keychain call passes a registry key and never a literal, every write is `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`; [src/release/\_\_tests\_\_/user-data.test.ts](../../src/release/__tests__/user-data.test.ts): a reinstall leaves only the install ID and runs before the first read; Sign out, an own server's Remove this phone and forget this server, and a session the server ended run one `clearUserData` that leaves the store's key, the install ID, the marker and the phone's Light / Dark and style choices, and deletes the person's files in the cache (the viewer's copies and the theme's files: `src/connect/user-files.ts`). Hosted Studio's Remove this phone stops notifications only; the person stays signed in. What the code does, and the policy wording: [privacy-facts.md](privacy-facts.md). OWNER OT-R7 |
| R11 | No analytics, advertising or tracking SDK; Tracking: No | privacy draft §06 [CHECK], A | Tests: [src/release/\_\_tests\_\_/dependency-audit.test.ts](../../src/release/__tests__/dependency-audit.test.ts) (US-021a); [src/release/\_\_tests\_\_/sdk-telemetry.test.ts](../../src/release/__tests__/sdk-telemetry.test.ts) (US-021q): every `ClerkProvider` passes `telemetry={false}`, so a development Clerk key sends no SDK telemetry to clerk-telemetry.com (an audit fix in `src/auth/AuthRoot.tsx`). The hosts a phone really contacts: OWNER OT-R14 ([websummit-checklist.md](websummit-checklist.md), Part P) |
| R12 | No pointer to account creation and no deletion in the app | D63, D64; Apple 5.1.1(v); Google Play account deletion | Test: [src/release/\_\_tests\_\_/store-copy.test.ts](../../src/release/__tests__/store-copy.test.ts) (US-021k): every strings module and every product .tsx's literal text (JSX text, prop strings, templates; read from the syntax tree, comments never) is checked against `support/forbidden-copy.ts`'s SIGNUP and DELETION lists; a match fails with its file and text unless ALLOWED (`settings/store-copy.ts`) names that exact text with its reason |
| R13 | Nothing about plans, credits or prices | D8; Apple 3.1.1, 3.1.3 | Test: [src/release/\_\_tests\_\_/store-copy.test.ts](../../src/release/__tests__/store-copy.test.ts) (US-021k), the BILLING list (credits, prices, upgrade, subscriptions, top-ups, own keys, buying, billing, named plans, trials, amounts, per month, invoices, payments); one ALLOWED entry, the look picker's sample message |
| R14 | No 'nothing leaves your server' copy | D70; connect KC16 | Test: [src/release/\_\_tests\_\_/store-copy.test.ts](../../src/release/__tests__/store-copy.test.ts) (US-021k), the DATA_CLAIMS list; one ALLOWED entry, Android's speech model that stays on the phone |
| R15 | The AI label on every way to talk to Auto; Report this on Auto's messages and Deliverables; the consent names every AI provider, Retell included | PRD-264 EUAI-11a; Apple 1.2, 5.1.2(i); Google generative-AI policy; D15, D23, D70, D73 | Test: [src/release/\_\_tests\_\_/surfaces.test.ts](../../src/release/__tests__/surfaces.test.ts) (US-021k): (a) every file that sends text or speech to Auto (A2's composer, Play's box, HUD's core, quick-ask) is in `settings/surfaces.ts`'s list and its render reaches the foundation's AiLabel file by file, the caption first in its row; (b) the six ReportSheet mounts, Report this on Auto's messages on every surface that shows them (HUD's transcript and the voice screen since P001R-AF-1: hud-turn, model, voice-report and hud-home-voice tests), and only `src/api/reports.ts` posts a report; (c) the consent view-model names Anthropic, DeepSeek and Retell AI. What the code does, and the policy wording: [privacy-facts.md](privacy-facts.md) |
| R16 | "One minimum age, 18, everywhere" (the owner, 16 Nov 2026). It replaces D12's 16 and matches the live Terms. No app asks the person's age. Where the OS offers the store's age signal (Apple's Declared Age Range API, iOS 26 and later), the app reads it: built (`src/age/`), and on Android it reads Google Play's Age Signals the same way. It is read once a launch, on the way in, before hosted sign-in and before Connect. Only a clear "under 18" stops the app; no answer, a declined sheet or an older phone lets the person in. Once stopped, a phone stays stopped until the store says 18 or over: no answer does not lift it (the owner, 22 Dec 2026). The answer is never sent and never logged. Before iOS 26 (Go's deployment target is iOS 17), the store rating and the Terms carry the minimum | The owner, 16 Nov 2026 (in place of D12); the live Terms v2.3 §02 | App copy: [src/release/\_\_tests\_\_/store-copy.test.ts](../../src/release/__tests__/store-copy.test.ts) (US-021k), every age statement says 18. Store metadata and this folder: [src/release/\_\_tests\_\_/release-docs.test.ts](../../src/release/__tests__/release-docs.test.ts) (US-021p), every age a document in `docs/release` states is 18 (each statement read whole across wrapped lines), and the listing's description and [age-rating.md](age-rating.md) state 18; no ALLOWED quote in `settings/release-docs.ts` (the three it held, the live Terms' 18 twice and Play's age groups, now state the one age). Reading the store's age signal: [src/age/\_\_tests\_\_/age-signal.test.ts](../../src/age/__tests__/age-signal.test.ts) (each reading and what follows), `ways-in.test.ts` (every way in reads it first), `never-sent.test.ts` (no request, log line or crash report carries it), `gate.test.ts` (a signed-in phone with the mark goes no further) and `app-config.test.ts` (the entitlement). OWNER OT-R13, OT-R18 |
| R17 | Dynamic Type at the largest accessibility size in every style | US-021 AC3; D38 | Test: [src/release/\_\_tests\_\_/a11y-audit.test.ts](../../src/release/__tests__/a11y-audit.test.ts) (US-021l): over every product file (read from the syntax tree, `support/a11y.ts`), no text turns Dynamic Type off and no cap is under 2 or without a one-line reason above it; no `fontSize` number under 11 pt, and the type scale's floor is 11; every pressable that shows no words has a label, none is empty; every icon-only button is `src/ui/IconButton.tsx`, whose label its type requires (`@ts-expect-error` on a call without one, checked by `npm run typecheck`), as is the Text primitive's scaling; seven ALLOWED entries in `settings/a11y-audit.ts`. The screens at the largest size in every style: OWNER OT-R8 ([accessibility-pass.md](accessibility-pass.md)) |
| R18 | Universal-link association values; the Android signing fingerprint | PRD-266 §4.9; W3 K14 | Test: [src/release/\_\_tests\_\_/association.test.ts](../../src/release/__tests__/association.test.ts) (US-021m): `app.json`'s associated domains, its one auto-verified Android filter (host and path prefixes) and its package equal [association.json](association.json), the values automatos-ai serves (`frontend/lib/universal-links.ts` @ 10c59c259, PRD-266 W3 merged); the app ID is `eas.json`'s Apple team and the bundle id; every Android prefix is an iOS component and so are its subpaths (`/chat/*`: Android's prefix opens them), and every iOS component sits under an Android prefix; a fingerprint has the server's spelling; [universal-links.md](universal-links.md) names every value. The Android signing fingerprint and the tap test: OWNER OT-R9 ([universal-links.md](universal-links.md)) |
| R19 | A CI check that Expo's enhanced push security stays off | PRD §4.10; D21; foundation OT-5 | Check: [scripts/release/check-push-security.mjs](../../scripts/release/check-push-security.mjs) (US-021n) asks Expo's GraphQL API for `App.pushSecurityEnabled` and its owner's `Account.pushSecurityEnabled` (fields from eas-cli's published schema) and fails when either is on, when there is no `EXPO_TOKEN`, or when the answer is an error or lacks a field; run by [.github/workflows/push-security.yml](../../.github/workflows/push-security.yml) on push to main, daily and by hand, in the `testflight` environment, nothing installed, not a required check (KR13). Test: [scripts/\_\_tests\_\_/release-push-security.test.ts](../../scripts/__tests__/release-push-security.test.ts) (a fake transport; the token never printed; the workflow's trust boundary). Red until a token exists (no `EXPO_TOKEN` in GitHub since 24 Oct): [push-security.md](push-security.md). OWNER OT-R10 |
| R20 | Release channels and EAS environments consistent; the internal TestFlight team | D46, D50, D51; PRD §8 (Clerk pk_live_) | Test: [src/release/\_\_tests\_\_/release-config.test.ts](../../src/release/__tests__/release-config.test.ts) (US-021o): the one update job in `.eas/workflows/testflight.yml` (EAS Workflows since 24 Oct; no `eas update` line in any GitHub workflow) publishes on the `testflight` profile's channel in its environment, and every fingerprint job in `.eas/workflows` uses that environment; `production` is channel and environment `production`, and `testflight` is that build on its own channel and environment; `runtimeVersion` fingerprint, `ITSAppUsesNonExemptEncryption` false, `supportsTablet` false, `com.automatos.app` on both platforms, `appVersionSource` remote; `check-release-env.js` fails a production build on a Clerk test key, says nothing about one for `testflight` and `preview`, and checks every name in `src/lib/env.ts`; [testflight.md](testflight.md)'s environment table names exactly those. No mismatch on 26 Oct. The team, the environment values and the Clerk-key choice: OWNER OT-R11 ([testflight.md](testflight.md)) |
| R21 | Reviewer access: a demo account without MFA in a Business workspace, a long-lived review pairing code, review notes | Apple 2.1, 2.3.1; Play App access; D13 | Test: [src/release/\_\_tests\_\_/release-docs.test.ts](../../src/release/__tests__/release-docs.test.ts) (US-021p): the Notes block of [app-review-notes.md](app-review-notes.md) is within App Store Connect's 4,000 characters, describes both ways in, and names every app label it sends a reviewer to, each imported from its strings module, so a renamed button fails until the notes follow; the demo account, the review server and the code are placeholders 'in App Store Connect only' (or 'in Play Console only' in [play-app-access.md](play-app-access.md)). The long-lived review code exists on automatos-ai `main` since PRD-266 W1/W2: `scripts/mint_pairing_code.py --review --ttl-hours N` (1 to 336 hours, one phone, once, audited). OWNER OT-R12 |
| R22 | Store listing, age-rating answers, export compliance | App Store Connect; Play IARC; ITSAppUsesNonExemptEncryption | Test: [src/release/\_\_tests\_\_/release-docs.test.ts](../../src/release/__tests__/release-docs.test.ts) (US-021p): [store-listing.md](store-listing.md)'s fields are within their limits (name 30, and it is `app.json`'s; subtitle 30; promotional text 170; description 4,000, saying "AI assistant"; keywords 100, comma-separated, no spaces or repeats); its support and privacy policy URLs are `legal-links.ts`'s; no pasted block of the listing, the review notes or Play's App access uses a SIGNUP, BILLING or DATA_CLAIMS phrase (US-021k's lists) or a word the app's terms rule out; across `docs/release`, every privacy, terms or support address is `legal-links.ts`'s and no file holds a secret-shaped string (pk\_/sk\_ keys, `amd_` tokens, Expo push tokens, private-key blocks, JWTs, Sentry DSNs), a password value or a person's email address; [export-compliance.md](export-compliance.md) states `app.json`'s `ITSAppUsesNonExemptEncryption` false. Answers: [age-rating.md](age-rating.md) (Apple and IARC, each with its reason), [export-compliance.md](export-compliance.md) (every use of cryptography in the app). OWNER OT-R13 |
| R23 | The WebSummit checklist run on Gerard's phone | US-021 AC4; PRD §10 | The checklist: [websummit-checklist.md](websummit-checklist.md) (US-021q): the demo (sign in, pair with the VPS, answer from a notification, flip styles, change a look, quick-ask), the store-duty spot checks and the iOS App Privacy Report domain check, with a results table and a sign-off line; gate check "US-021q" (the checklist and privacy-facts.md exist, CLAUDE.md has its Release (A7) section). The run: OWNER OT-R14 |
| R24 | Every build reaches its testers: an internal TestFlight group with automatic distribution and testers, the EAS environment's names set, and a delivery that started | App standard 14.7; an app's first build that reached no tester (16 Nov) | Tests: [scripts/\_\_tests\_\_/release-first-release.test.ts](../../scripts/__tests__/release-first-release.test.ts) (the group is created only when none delivers every build, never changed or deleted, only with `--apply`; the token signed with a key made for the test; nothing of the key printed) [release-state.test.ts](../../scripts/__tests__/release-state.test.ts) and [release-state-eas.test.ts](../../scripts/__tests__/release-state-eas.test.ts), over the fakes in `release-state-harness.ts` and `release-fixtures.ts` (each check's ok, FAIL and not-checked lines over fake answers; no value from `eas env:list` ever printed; [eas-env.json](eas-env.json) holds exactly the names `src/lib/env.ts` reads). The run: OWNER OT-R17 |

### What R11's test checks

- No `package.json` dependency or devDependency, and no `package-lock.json` entry (nested ones
  included, npm aliases read as the package they really are), matches the denylist in
  `src/release/__tests__/support/denylist.ts`: Firebase, Segment, Amplitude, Mixpanel, PostHog,
  Datadog, Bugsnag, Instabug, New Relic, AppsFlyer, Adjust, Branch, the Facebook SDKs, App Tracking
  Transparency, Google Mobile Ads, AdMob, Application Insights and `react-native-webview`. A failure
  names the package, where it is and why it is denied.
- `@sentry/react-native` is the only crash or error SDK: no other one is declared or installed, and
  every installed `@sentry/*` package comes from its own dependency tree.
- `app.json` has no `NSUserTrackingUsageDescription`, and its privacy manifest says
  `NSPrivacyTracking: false` with no tracking domains.
- `sdk-telemetry.test.ts`: every `ClerkProvider` in the product tree passes `telemetry={false}`,
  read from the syntax tree. Without it, clerk-js on a development key posts which Clerk hooks and
  components ran to clerk-telemetry.com.

## Human steps (OWNER)

Steps the build cannot take. Each one is also in the kit's `ownerTest` list and in the A7 pull
request.

| Id | Step | Needed for | Document |
|---|---|---|---|
| OT-R1 | In Sentry's EU region (de.sentry.io), create the project. Turn on "Prevent storing of IP addresses" and keep the default data scrubber on; note how long events are kept. Put the EU DSN in `EXPO_PUBLIC_SENTRY_DSN` in the EAS preview and production environments (`SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT` only if source maps are wanted). On the phone, open Settings → Privacy & legal → Send a test error report. In Sentry, check the event has no user, no IP address, and every planted test field removed or shown as `[redacted]`. Check the first native crash event the same way. A native crash (and an app-hang or watchdog event) is written by the iOS or Android SDK and never passes the app's scrubber: on iOS its breadcrumbs should hold only the app's own (already scrubbed) ones, with no request URL and no screen title (the app turns off sentry-cocoa's `enableAutoBreadcrumbTracking` and `enableNetworkBreadcrumbs`, names this machine could not check against sentry-cocoa's source); its user should be at most Sentry's random installation id (never an account id, email or IP). If an iOS native event still shows request URLs or screen titles, say so: the fallback is turning native crash handling off. | R01, R02, R03 | [privacy-facts.md](privacy-facts.md) ("Crash reports"); [websummit-checklist.md](websummit-checklist.md) S5 |
| OT-R2 | In App Store Connect → App Privacy, enter the answers in `app-store-privacy.md`, before the first external TestFlight build or App Review. | R05 | [app-store-privacy.md](app-store-privacy.md) |
| OT-R3 | Publish the privacy policy and the Terms at https://automatos.app/privacy and https://automatos.app/terms (the 30 Oct drop, D14), with `privacy-facts.md` applied, a fixed date and one minimum age. Both addresses answer 200, and the company site's footer link is not `#`. | R04, R16 | [privacy-facts.md](privacy-facts.md) (every entry, and the Terms table) |
| OT-R4 | On the next iOS build: no ITMS-90683 or ITMS-91053 email from Apple. The privacy manifest has been in app.json since the foundation (US-002f), so this wave makes no native change for it and every build since then carries it; a build already uploaded that drew neither email shows Apple accepted it. The CocoaPods fetched at build time (sentry-cocoa, LiveKit's WebRTC, Clerk's pods) are not in node_modules, so only Apple's processing checks their manifests. Download the IPA and run `node scripts/release/scan-ipa.mjs <ipa>`; it says PASS (`ipa-scan.md`). Run the scan again before the first submit of every native build. | R06, R07 | [ipa-scan.md](ipa-scan.md) |
| OT-R5 | Before every Android build is shared by link, or its draft is rolled out in Play Console (a Play workflow uploads it as a draft, which nobody gets): download it and run `node scripts/release/scan-apk.mjs <app.apk or app.aab>`; it says PASS (its permissions are `android-permissions.json`'s, no secret, 16 KB pages, the right server and key). On the phone, attaching a photo opens the system photo picker with no permission prompt. | R08 | [android-permissions.json](android-permissions.json), [android.md](android.md) |
| OT-R6 | With Location on for the Camera, take a photo in the app and attach a library photo that has GPS data; send both. Download each stored attachment and run `exiftool -gps:all -a <file>`: no GPS tags. Repeat on Android. | R09 | [privacy-facts.md](privacy-facts.md) ("Photo location") |
| OT-R7 | Delete the app on the iPhone while signed in to hosted Studio and reinstall it from TestFlight: it opens at Welcome, signed out. Repeat while paired to the VPS: it opens at Welcome, not paired. | R10 | [privacy-facts.md](privacy-facts.md) ("On the phone: after sign-out and after uninstall") |
| OT-R8 | Run the matrix in `accessibility-pass.md` on Gerard's iPhone at the largest Larger Text size, with Bold Text and Reduce Motion on, in every style. Attach the screenshots to the A7 pull request. | R17 | [accessibility-pass.md](accessibility-pass.md) |
| OT-R9 | Universal links (`universal-links.md`): read the Android signing certificate's SHA-256 from EAS credentials, set `ANDROID_APP_SHA256_CERT_FINGERPRINTS` on the automatos-ai frontend service and redeploy. Check both association files and Apple's CDN copy, then tap a /chat link and a /command-center link on each phone. | R18 | [universal-links.md](universal-links.md) |
| OT-R10 | Expo push security (`push-security.md`, "Adding the token"): restrict the `testflight` GitHub environment to `main` (today it has no branch rule and no secrets), add a least-privilege Expo token as its `EXPO_TOKEN`, then run the "Expo push security" workflow once by hand from `main`: it is green, and both lines say off; check the expo.dev toggle agrees. Or decide another home for the check (foundation OT-5) and delete the workflow. | R19 | [push-security.md](push-security.md) |
| OT-R11 | TestFlight team and environments (`testflight.md`): add Dave and Rikki as App Store Connect users and to the internal group; set the EAS preview and production environment values; decide how the WebSummit build gets the `pk_live_` Clerk key after the 27 Oct cutover (option A: the preview environment carries it, no build; option B: the testflight profile and its updates move to the production environment, one iOS build since `eas.json` is a fingerprint source); decide the proposed freeze on native merges 9–12 Nov; after the cutover, sign in on an iPhone and an Android phone. | R20 | [testflight.md](testflight.md) |
| OT-R12 | Reviewer access, before App Review (after WebSummit): a demo account on the production Clerk instance without MFA, in a Business demo workspace with made-up data (questions waiting, a ticket in Review, a social post awaiting approval, Deliverables, Auto Live ready); a review pairing code minted on the VPS within a day of submitting (`docker compose exec backend python -m scripts.mint_pairing_code --review --ttl-hours 336`: it pairs one phone, once, for up to two weeks; a new one for each resubmission); and the App Store Connect review notes and Play App access filled in from `app-review-notes.md` and `play-app-access.md`. | R21 | [app-review-notes.md](app-review-notes.md), [play-app-access.md](play-app-access.md) |
| OT-R13 | Fill in the store listing fields, the age-rating questionnaires (ending at 18+) and export compliance from `store-listing.md`, `age-rating.md` and `export-compliance.md`. ~~Resolve the live Terms' minimum age of 18 against D12's 16.~~ Resolved by the owner's decision of 16 Nov 2026: one minimum age, 18 (R16). Decide who files the US annual self-classification report for encryption, or that none is owed (`export-compliance.md`). | R16, R22 | [store-listing.md](store-listing.md), [age-rating.md](age-rating.md), [export-compliance.md](export-compliance.md) |
| OT-R14 | Run the WebSummit checklist (`websummit-checklist.md`) on Gerard's phone against hosted Studio and the VPS demo, including the iOS App Privacy Report domain check, and fill in its results table. | R23 | [websummit-checklist.md](websummit-checklist.md) |
| OT-R15 | Before the closed test ([android.md](android.md), c3), fill in the Data safety form from `play-data-safety.md`, including the "encrypted in transit" answer for plain HTTP on private networks. | R05 | [play-data-safety.md](play-data-safety.md) |
| OT-R16 | After P001R-AF-1, in HUD style and on the voice screen (Studio): long-press Auto's finished reply, and use the VoiceOver action "Report this": the sheet opens titled "Report this message" and sends. Nothing is offered on your own words or on a reply still being written. | R15 | [privacy-facts.md](privacy-facts.md) ("Report this") |
| OT-R17 | With the team's App Store Connect API key in the three variables and eas-cli signed in: run `node scripts/release/first-release.mjs`, then again with `--apply` if it says "would create"; add the team's App Store Connect users to the group if it has none; then run `node scripts/release/state.mjs` and act on every FAIL line. Run the state check again before each release. | R24 | This page: [First release](#first-release), [State check](#state-check) |
| OT-R18 | Before any iPhone build that carries the age signal: in the Apple developer portal (Certificates, Identifiers & Profiles, Identifiers), tick Declared Age Range on the App ID `com.automatos.app`, then make the provisioning profile again. Without it the build fails at signing. | R16 | This page: [Signing and capabilities](#signing-and-capabilities) |
| OT-R19 | Take Automatos Go to Android phones: the upload keystore, an APK by link, push (Firebase), Google Play internal testing with the first upload by hand, the closed test (12 testers for 14 days where the account must), then production. Then make the device checks on a phone, issues #52 and #55 among them. | R08, R18, R20 | [android.md](android.md) |

## First release

A build reaches testers only through a TestFlight group. The one the delivery relies on is an
internal group with automatic distribution: App Store Connect adds every build the delivery uploads
to it, and its testers get the build in the TestFlight app. An upload with no such group succeeds
and reaches no one.

What eas-cli does about the group (read in eas-cli 27.10.0, `submit/ios/AppProduce` and
`submit/ios/ensureTestFlightSetup`, on 16 Nov 2026):

- **A new app.** With no `ascAppId` in the submit profile, `eas submit` creates the app in App
  Store Connect, signed in as the Apple ID on its prompt, then creates the group "Team (Expo)",
  internal, with automatic distribution, and invites the team's Admin users to it.
- **An app App Store Connect already has.** With an `ascAppId`, `eas submit` tries the same group
  (on by default; `--no-auto-testflight-setup` turns it off). eas-cli 22.0.0 added this for an
  interactive submit, and 27.10.0's code runs it in a non-interactive one too. It gives up,
  printing "skipping TestFlight setup" or "Skipping TestFlight group setup", and the upload goes on
  when:
  - it cannot sign in to App Store Connect. With any `EXPO_ASC_*` variable set, it needs
    `EXPO_ASC_API_KEY_PATH`, `EXPO_ASC_KEY_ID` and `EXPO_APPLE_TEAM_ID` together. With none set,
    it uses the App Store Connect API key stored on EAS for the app, and there must be one;
  - the app has any TestFlight group at all, even one without automatic distribution or without
    testers;
  - anything else fails: the group setup never stops an upload.
- **The delivery's `submit` job** (`.eas/workflows/testflight.yml`) runs on Expo's servers.
  Nothing in eas-cli shows whether it runs that group setup, so the release never relies on it.

So the first release is a step of its own, `scripts/release/first-release.mjs`:

```bash
node scripts/release/first-release.mjs
node scripts/release/first-release.mjs --apply
```

- It reads the app's `ascAppId` from `eas.json` (`submit.testflight.ios`, or `--profile <name>`)
  and the bundle id from `app.json`. It stops when App Store Connect's app has another bundle id.
- It needs a team App Store Connect API key, named by the three variables eas-cli reads:
  `EXPO_ASC_API_KEY_PATH` (the `.p8` file), `EXPO_ASC_KEY_ID` and `EXPO_ASC_ISSUER_ID`. An
  individual key, which has no issuer id, is not supported. The key stays outside the repository,
  and the script prints nothing of it: not the file, not the key's id, not the issuer, not the
  token.
- Without `--apply` it prints what it found and what it would do. With `--apply`, when the app has
  no internal group with automatic distribution, it creates one named "Team (Expo)" (or
  `--group <name>`), the name eas-cli uses. It never changes or deletes a group. Apple's API cannot
  turn automatic distribution on for a group that exists, so a group of that name without it stops
  the script, which names the step in App Store Connect.
- It says how many testers the group has. An internal group's testers are App Store Connect users,
  and adding them is a step in App Store Connect (TestFlight, the group, Testers). A group with no
  testers delivers to no one.
- It is safe to run again at any time: when the group is there, it changes nothing.

**A new app.** Let the first `eas submit` create the app, so its group comes with it: build, then
`npx eas-cli submit -p ios --profile testflight` with no `ascAppId` in `eas.json`, signed in as the
Apple ID on the prompt. Then commit the new `ascAppId` in `eas.json` (a native change: `eas.json`
moves the fingerprint) and run `first-release.mjs`, which finds the group and counts its testers.
Never give eas an Apple ID password through a variable or a script: scripted sign-ins lock the
Apple ID.

## Signing and capabilities

- **A capability Apple's API cannot set.** On every build that signs in to Apple, eas-cli makes the
  identifier's capabilities match the app's entitlements, and turns off any it does not find there
  (`credentials/ios/appstore/bundleIdCapabilities`). Some capabilities have no value in Apple's
  API: Time Sensitive Notifications fails with "USERNOTIFICATIONS_TIMESENSITIVE is not a valid
  value for capabilityType". An app that uses one ticks it by hand on the identifier in the Apple
  developer portal (Certificates, Identifiers & Profiles, Identifiers, the bundle id). It then runs
  `credentials:configure-build` and every `eas build` with `EXPO_NO_CAPABILITY_SYNC=1`, so eas-cli
  neither sets nor clears a capability. Automatos Go has no Time Sensitive entitlement. It has
  Declared Age Range, which is ticked by hand (next).

```bash
EXPO_NO_CAPABILITY_SYNC=1 npx eas-cli credentials:configure-build -p ios -e testflight
EXPO_NO_CAPABILITY_SYNC=1 npx eas-cli build -p ios --profile testflight
```

- **Declared Age Range on `com.automatos.app`, before the first iPhone build that carries it**
  (OT-R18). `app.json` carries the `com.apple.developer.declared-age-range` entitlement for the
  store's age signal (R16; `docs/native-modules.md`, "The store's age signal"). Ticking the
  capability is done by hand in the Apple developer portal (Certificates, Identifiers & Profiles,
  Identifiers, `com.automatos.app`). Without it the app's profile lacks
  `com.apple.developer.declared-age-range` and the app fails to sign. Then make the profile again,
  so it carries the new entitlement (a profile made before a capability was ticked does not have
  it): `credentials:configure-build` for the profile, with `EXPO_NO_CAPABILITY_SYNC=1` as above.
  A merge to `main` whose fingerprint is new starts an iPhone build at once
  ([../release.md](../release.md)), so this comes before that merge.

- **The push key is attached on expo.dev.** In eas-cli 27.10.0, `eas credentials`, Push
  Notifications, "Set up" and "Use an existing push key" both answer "Only user authentication is
  supported" and ask for the Apple ID: an App Store Connect API key cannot attach one. Attach the
  team's existing push key on expo.dev instead: the project, Credentials, iOS, the bundle id.
- **eas needs the app's `node_modules`.** eas evaluates `app.json`'s plugins before every project
  command, so in an app folder without `node_modules` every eas command fails. The project
  commands that need only the EAS link (`env:*`, `account:usage`, `workflow:*`) run from a folder
  that holds only the link: an `app.json` with `owner`, `slug` and `extra.eas.projectId` and no
  plugins, and a `package.json`. The state check makes one for each run. `eas build` runs from a
  clean worktree of `main` after `npm ci --ignore-scripts`.
- **Driving an eas prompt with `expect`.** `(?i)` is ignored by expect's gate: use `-nocase` and
  lower-case patterns. "2fa" can appear inside a certificate's serial number, so match the whole
  prompt line. Answer only after "(y/n)" is drawn. A select menu is drawn twice: read the last copy
  before moving. Never script an Apple ID sign-in.

## EAS environment

The names each EAS environment must hold are committed in [eas-env.json](eas-env.json), names only,
per environment. `scripts/__tests__/release-state.test.ts` holds them to the names `src/lib/env.ts`
reads, so a new `EXPO_PUBLIC_*` name is added there too. The values live on EAS only: what each one
is, per environment, is in [testflight.md](testflight.md), "EAS environment values".

- **Setting a value.** `eas env:set` creates or updates one; `eas env:create` is deprecated (eas-cli
  27.10.0 hides it and says to use `env:set`).

```bash
npx eas-cli env:set --environment preview --name EXPO_PUBLIC_API_URL --value <the address>
```

- **Reading the names.** `eas env:list` has neither `--non-interactive` nor `--json`, and it prints
  each variable as `NAME=value`, a plain value in the clear. Give it `--environment` (without one
  it asks) and close its input (`< /dev/null`). Read the names off it, and never paste its output
  anywhere.
- **Both scopes.** A build reads the project's variables and the account's. The state check reads
  both (`--scope project` and `--scope account`).
- **The `preview` environment holds public values only** ([../release.md](../release.md), Traps).

## State check

`scripts/release/state.mjs` reads the state of the release and changes nothing. It prints one line
per check, `<check>: ok: …`, `<check>: FAIL: …` or `<check>: not checked: <why>`, and exits 1 when
any line says FAIL.

```bash
node scripts/release/state.mjs
```

| Check | What it reads | FAIL when |
|---|---|---|
| `testflight-group` | App Store Connect: the app's TestFlight groups | No internal group with automatic distribution, or no `ascAppId` in `eas.json` |
| `testflight-testers` | That group's testers | It has none |
| `testflight-build` | The app's newest build, then its TestFlight state for internal testers (`buildBetaDetail`) | There is none, it expired or failed processing, or its state keeps testers from it (waiting for export compliance, among others) |
| `eas-env:<name>` | `eas env:list` for that environment, both scopes, names only | A name [eas-env.json](eas-env.json) lists is missing |
| `workflow-run` | The latest runs of `.eas/workflows/testflight.yml` (`eas workflow:runs`, then `workflow:view` for a failed one) | It failed to start, failed, or waits for an approval, or there is none. A cancelled run is said as "cancelled (by a newer run or by hand)", never as a merge that shipped nothing, and the run before it that was not cancelled gives the verdict. A failed run whose jobs cannot be read says it is not known whether it started |
| `build-quota` | `eas account:usage <owner> --json`: iOS builds this cycle | None is left |
| `cicd-minutes` | The same answer's CI/CD minutes, when it has them | They are spent |

- **The group takes every build.** A build is not added to a group with automatic distribution one
  by one: the group has access to all of them, and eas-cli's own build steps skip assigning a build
  to such a group for that reason. So the check does not look for the build in the group: it reads
  the build's TestFlight state, `READY_FOR_BETA_TESTING` or `IN_BETA_TESTING` when testers can
  install it. Apple answers `hasAccessToAllBuilds` with null for some groups. Only `true` counts
  as automatic distribution, and an internal group answered with null stops `first-release.mjs`
  and fails `testflight-group`, naming the group to check in App Store Connect: no second group is
  made beside it.
- **Credentials.** The App Store Connect lines need the key in the three variables (First release,
  above). The EAS lines need eas-cli signed in: `npx eas-cli login`, or `EXPO_TOKEN`. Without them a
  line says "not checked" and why, and never passes. The script runs eas-cli 27.10.0 through
  `npx --yes`, in a folder that holds only the EAS link (Signing and capabilities, above), with its
  input closed, and prints nothing eas-cli printed but the first line of an error, and never one
  from `env:list`. eas gets an allowed list of variables (the path, home, temporary folders, user,
  shell, locale, `EXPO_TOKEN`, other `EAS_*` and `EXPO_*` settings, npm's settings, proxies and
  certificate files, `CI`), never `EXPO_ASC_*` or `EXPO_APPLE_*`. Each eas command runs in its own
  process group: after 120 seconds the group gets SIGTERM, then SIGKILL, and every EAS line says
  "not checked: eas timed out".
- **In GitHub CI** the repository holds no Expo token and no App Store Connect key (app standard,
  rule 14.4), so every line would say not checked. CI runs the scripts' tests instead.
- **A merge can ship nothing without a red mark anywhere.** The Expo free plan has a monthly pool of
  CI/CD minutes, apart from the build credits. When it is spent, every EAS Workflows job fails to
  start ("Free plan CI/CD and Simulator 60 minute limit reached"), the PR check and the delivery
  alike, and nothing in GitHub turns red. eas-cli 27.10.0's `account:usage --json` reports the pool
  in its `simulator` block (`simulator.minutes.plan`, with `byJobType.workflows`) when the account
  has that block. When it has not, the `workflow-run` line is the only sign. Read it before saying
  a merge shipped.
- **A server's deployed commit.** A hosting service can keep rebuilding an old commit while `main`
  moves on. An app whose product runs a server of its own adds a check that the deployed commit is
  `main`'s head. Automatos Go runs none, so its state check has no such line.
- **What a copy changes.** Nothing in the scripts: they read the app's `app.json`, `eas.json` and
  [eas-env.json](eas-env.json) from their own folder. A copy lists its own names in `eas-env.json`,
  and passes `--profile`, `--workflow` or `--group` where its names differ from these.
