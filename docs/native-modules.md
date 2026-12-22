# Native modules

Every native module Automatos Go v1 needs is in the first build (PRD-001 §4.2, D43): a
later wave adds no native module, config plugin or `app.json` change, because each
native change moves the fingerprint and costs an iOS build from the 15 a month shared
with the academy app.

Two exceptions so far: `expo-age-range`, for the store's age signal (22 Dec 2026, see
[The store's age signal](#the-stores-age-signal)), and `expo-audio`, for Auto's server voice (Gerard, 27 Oct 2026). Its PR is
native (a new fingerprint, so build 13) and is merged when Gerard decides; see
[expo-audio](#expo-audio).

How a version is chosen (kit decision K8):

- **expo install** — `npx expo install <pkg>` for every package Expo SDK 54 knows; it
  writes the version range from `expo/bundledNativeModules.json`.
- **K8** — otherwise the newest version whose `peerDependencies` accept expo 54,
  react-native 0.81.5, react 19.1.0 and react-native-worklets 0.5.1, checked with
  `npm view <pkg>@<version> peerDependencies` (20 Oct 2026). K8 packages are pinned
  exactly, so a patch release cannot move the fingerprint by itself.
- **US-001** — installed with the scaffold at the academy template's version; each one
  matches SDK 54's pin (`expo-doctor` "packages match versions required by installed
  Expo SDK" passes).

"Config plugin" names the plugin the package ships (`app.plugin.js`) and how US-002b wires it
into `app.json` ([Config plugins](#config-plugins)). The last column maps each iOS framework class the module references to the usage key that covers it ([Symbols and usage keys](#symbols-and-usage-keys)).

## Modules

| PRD §4.2 need                                  | Package                               | Version                                   | How chosen                                                                                                                                                                                                                              | Config plugin                                                                                                                      | iOS frameworks / usage keys                                                                                                                                              |
| ---------------------------------------------- | ------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sign-in                                        | `@clerk/expo`                         | 3.2.16 (`~3.2.16`)                        | US-001 + lead decision LEAD-20OCT: newest 3.2.x, peers `expo >=53 <56`                                                                                                                                                                  | ships one; deliberately not wired (it adds Sign in with Apple and Clerk's native UI packages, see CLAUDE.md traps)                 | none                                                                                                                                                                     |
| Passkeys                                       | `@clerk/expo-passkeys`                | 2.1.1 (exact)                             | K8, see [Clerk passkeys and React 19.1.0](#clerk-passkeys-and-react-1910)                                                                                                                                                               | none; its setup is the `webcredentials:clerk.automatos.app` associated domain, see [Passkeys setup](#passkeys-setup)               | none (AuthenticationServices needs no key)                                                                                                                               |
| Sign-in storage                                | `expo-secure-store`                   | 15.0.8 (`~15.0.8`)                        | US-001                                                                                                                                                                                                                                  | `expo-secure-store` (wired in US-001)                                                                                              | `LAContext` → `NSFaceIDUsageDescription`                                                                                                                                 |
| Push, actions                                  | `expo-notifications`                  | 0.32.17 (`~0.32.17`)                      | US-001                                                                                                                                                                                                                                  | `expo-notifications`, `enableBackgroundRemoteNotifications: true`                                                                  | none (CoreLocation `CLRegion` data type only, no `CLLocationManager`)                                                                                                    |
| Push, actions                                  | `expo-local-authentication`           | 17.0.9 (`~17.0.9`)                        | expo install                                                                                                                                                                                                                            | `expo-local-authentication`                                                                                                        | `LAContext` → `NSFaceIDUsageDescription`                                                                                                                                 |
| Push: the phone's model name (A4)              | `expo-device`                         | 8.0.10 (`~8.0.10`)                        | expo install (US-002g, lead 21 Oct); peers `expo "*"`                                                                                                                                                                                   | none (ships no `app.plugin.js`)                                                                                                    | none (UIKit `UIDevice` and `sysctl` only, no privacy framework); see [expo-device](#expo-device)                                                                         |
| QR scan                                        | `expo-camera`                         | 17.0.10 (`~17.0.10`)                      | expo install                                                                                                                                                                                                                            | `expo-camera`, `barcodeScannerEnabled: true`                                                                                       | `AVCaptureDevice` → `NSCameraUsageDescription`, `NSMicrophoneUsageDescription`; `CMMotionManager` → `NSMotionUsageDescription`                                           |
| Attachments                                    | `expo-image-picker`                   | 17.0.11 (`~17.0.11`)                      | expo install                                                                                                                                                                                                                            | `expo-image-picker`                                                                                                                | `PHAsset`, `PHPhotoLibrary` → `NSPhotoLibraryUsageDescription`; `.addOnly` → `NSPhotoLibraryAddUsageDescription`; `AVCaptureDevice` (video) → `NSCameraUsageDescription` |
| Attachments                                    | `expo-document-picker`                | 14.0.8 (`~14.0.8`)                        | expo install                                                                                                                                                                                                                            | `expo-document-picker`                                                                                                             | none                                                                                                                                                                     |
| Attachments (HEIC to JPEG)                     | `expo-image-manipulator`              | 14.0.8 (`~14.0.8`)                        | expo install                                                                                                                                                                                                                            | none                                                                                                                               | `PHAsset` → `NSPhotoLibraryUsageDescription`                                                                                                                             |
| Files                                          | `expo-file-system`                    | 19.0.24 (`~19.0.23`)                      | US-001 (SDK 54 pins `~19.0.24`; the lock resolves 19.0.24)                                                                                                                                                                              | `expo-file-system` (applied by prebuild without an entry)                                                                          | `PHAsset`, `PHPhotoLibrary` → `NSPhotoLibraryUsageDescription`                                                                                                           |
| Files: system document viewer                  | `react-native-file-viewer-turbo`      | 0.8.0 (exact)                             | K8, see [Document viewer](#document-viewer)                                                                                                                                                                                             | `react-native-file-viewer-turbo` (Android `<queries>` for `showOpenWithDialog` only); not wired                                    | none (QuickLook)                                                                                                                                                         |
| Voice: speech to text                          | `expo-speech-recognition`             | 3.1.3 (exact)                             | US-001; npm dist-tag `sdk-54` = 3.1.3; peers `expo`, `react`, `react-native` `"*"`                                                                                                                                                      | `expo-speech-recognition`, `androidSpeechServicePackages`                                                                          | `SFSpeechRecognizer` → `NSSpeechRecognitionUsageDescription`; `requestRecordPermission` → `NSMicrophoneUsageDescription`                                                 |
| Voice: text to speech                          | `expo-speech`                         | 14.0.8 (`~14.0.8`)                        | US-001                                                                                                                                                                                                                                  | none                                                                                                                               | none                                                                                                                                                                     |
| Voice: Auto's server voice (MP3 playback)      | `expo-audio`                          | 1.1.1 (`~1.1.1`)                          | expo install (27 Oct 2026, Gerard); peers `expo`, `expo-asset`, `react`, `react-native` `"*"`                                                                                                                                         | ships one; not wired, see [expo-audio](#expo-audio)                                                                                | `AVAudioSession.recordPermission` (its recorder, unused) → `NSMicrophoneUsageDescription`; MediaPlayer for now-playing only (no `MPMediaLibrary`)                      |
| Voice: `expo-audio`'s peer                     | `expo-asset`                          | 12.0.14 (`~12.0.14`)                      | expo install (27 Oct 2026): it came with `expo` (12.0.13); expo-doctor asks for a native module's peer as a direct dependency                                                                                                         | ships one (embeds the assets its options list); not wired: no options, so it does nothing                                          | none (already in the build through `expo`)                                                                                                                               |
| The store's age signal (R16)                   | `expo-age-range`                      | 0.2.1 (exact)                             | pinned below what `~0.2.1` resolves to, see [The store's age signal](#the-stores-age-signal) | none; `app.json` carries the `com.apple.developer.declared-age-range` entitlement | DeclaredAgeRange (iOS 26 SDK; asked only on iOS 26 and later): no usage key, the entitlement |
| Voice: Auto Live                               | `@livekit/react-native`               | 3.1.0 (exact)                             | K8: newest; peers `react "*"`, `react-native "*"`, `livekit-client "^2.20.0"`, `@livekit/react-native-webrtc "^150.1.0"`; engines `node >=20`                                                                                           | none (through `@livekit/react-native-expo-plugin`)                                                                                 | none (through `@livekit/react-native-webrtc`)                                                                                                                            |
| Voice: Auto Live                               | `@livekit/react-native-webrtc`        | 150.1.0 (exact)                           | K8: newest, and the line `@livekit/react-native` 3.1.0 peers; peers `react-native ">=0.60.0"`; podspec `ios 12.0`                                                                                                                       | none (through `@config-plugins/react-native-webrtc`)                                                                               | `AVCaptureDevice` (video, audio) → `NSCameraUsageDescription`, `NSMicrophoneUsageDescription`                                                                            |
| Voice: Auto Live                               | `@livekit/react-native-expo-plugin`   | 1.1.0 (exact)                             | K8: newest; peers `expo "*"`, `react "*"`, `react-native "*"`, `@livekit/react-native "^2.1.0 \|\| ^3.0.0"`. 1.1.0 is the first to add the livekit/podspecs source at prebuild (LiveKitWebRTC leaves the CocoaPods trunk on 2 Dec 2026) | `@livekit/react-native-expo-plugin`, `android.audioType: communication`                                                            | none                                                                                                                                                                     |
| Voice: Auto Live                               | `@config-plugins/react-native-webrtc` | 13.0.0 (exact)                            | K8: the SDK 54 line; peers `expo "^54"` (14.0.0 peers `expo "^55"`, 15.0.x `expo ">=56"`)                                                                                                                                               | `@config-plugins/react-native-webrtc`                                                                                              | none (config only, no native code)                                                                                                                                       |
| Styles: HUD rings and grid, mascot tint        | `@shopify/react-native-skia`          | 2.2.12 (exact, as expo install writes it) | expo install; peers `react ">=19.0"`, `react-native ">=0.78"`, `react-native-reanimated ">=3.19.1"` (optional). The newest, 2.14.0, peers `react-native-worklets ">=0.7.0"` and SDK 54 pins 0.5.1                                       | none                                                                                                                               | none (`nm -u` on its iOS static libraries)                                                                                                                               |
| Styles: mascot clips                           | `expo-video`                          | 3.0.16 (`~3.0.16`)                        | US-001                                                                                                                                                                                                                                  | `expo-video`, no background playback, no picture in picture                                                                        | `PHAsset` → `NSPhotoLibraryUsageDescription` (MediaPlayer for now-playing only, no `MPMediaLibrary`)                                                                     |
| Styles: fonts                                  | `expo-font`                           | 14.0.12 (`~14.0.12`)                      | US-001                                                                                                                                                                                                                                  | `expo-font` (US-002d embeds the fonts)                                                                                             | none                                                                                                                                                                     |
| Styles: haptics                                | `expo-haptics`                        | 15.0.8 (`~15.0.8`)                        | US-001                                                                                                                                                                                                                                  | none                                                                                                                               | none                                                                                                                                                                     |
| Storage: encrypted query cache                 | `react-native-mmkv`                   | 4.3.2 (exact)                             | K8, see [MMKV](#mmkv)                                                                                                                                                                                                                   | none                                                                                                                               | none (the MMKVCore pod: OT-3)                                                                                                                                            |
| Storage (MMKV 4 runtime)                       | `react-native-nitro-modules`          | 0.37.1 (exact)                            | K8, see [MMKV](#mmkv)                                                                                                                                                                                                                   | none                                                                                                                               | none                                                                                                                                                                     |
| Errors (Sentry EU)                             | `@sentry/react-native`                | 7.2.0 (`~7.2.0`)                          | expo install; peers `expo ">=49.0.0"` (optional), `react ">=17.0.0"`, `react-native ">=0.65.0"`                                                                                                                                         | `@sentry/react-native`, EU `url`; see [Sentry source maps](#sentry-source-maps)                                                    | none (the Sentry pod: OT-3)                                                                                                                                              |
| Time (digest timezone)                         | `expo-localization`                   | 17.0.9 (`~17.0.9`)                        | expo install                                                                                                                                                                                                                            | `expo-localization`                                                                                                                | none                                                                                                                                                                     |
| K11: push taps while the app is closed (§4.8)  | `expo-task-manager`                   | 14.0.9 (`~14.0.9`)                        | expo install                                                                                                                                                                                                                            | `expo-task-manager` (applied by prebuild without an entry; its `fetch` mode is removed, see [Background modes](#background-modes)) | none                                                                                                                                                                     |
| K11: `userInterfaceStyle: automatic`           | `expo-system-ui`                      | 6.0.9 (`~6.0.9`)                          | expo install                                                                                                                                                                                                                            | `expo-system-ui`                                                                                                                   | none                                                                                                                                                                     |
| K11: the `development` profile (§4.2)          | `expo-dev-client`                     | 6.0.21 (`~6.0.21`)                        | expo install                                                                                                                                                                                                                            | `expo-dev-client` (applied by prebuild without an entry)                                                                           | none                                                                                                                                                                     |
| K11: the handoff's icon set                    | `lucide-react-native`                 | 1.60.0 (exact)                            | K8: newest; peers `react "^16.5.1 \|\| ^17.0.0 \|\| ^18.0.0 \|\| ^19.0.0"`, `react-native "*"`, `react-native-svg "^12.0.0 \|\| ^13.0.0 \|\| ^14.0.0 \|\| ^15.0.0"` (the app has 15.12.1). JavaScript only, on `react-native-svg`       | none                                                                                                                               | none (JavaScript)                                                                                                                                                        |
| Not in §4.2: native build settings             | `expo-build-properties`               | 1.0.10 (`~1.0.10`)                        | US-001                                                                                                                                                                                                                                  | `expo-build-properties` (wired in US-001: iOS 17.0, extraPods; Android SDK levels from the Android spike); see [Minimum OS versions](#minimum-os-versions)                    | none (config only, no native code)                                                                                                                                       |
| Not in §4.2: an optional peer of `@clerk/expo` | `expo-web-browser`                    | 15.0.11 (`~15.0.11`)                      | US-001                                                                                                                                                                                                                                  | `expo-web-browser` (Android `experimentalLauncherActivity` only); not wired                                                        | none                                                                                                                                                                     |
| Not in §4.2: an optional peer of `@clerk/expo` | `expo-crypto`                         | 15.0.9 (`~15.0.9`)                        | US-001                                                                                                                                                                                                                                  | none                                                                                                                               | none                                                                                                                                                                     |

Support package, not native: `livekit-client` 2.23.0 (exact), the peer of
`@livekit/react-native` (`^2.20.0`) and of its dependency `@livekit/components-react`
2.9.24 (`^2.20.1`). Its own peer `@types/dom-mediacapture-record ^1` is type-only and not
installed (`legacy-peer-deps`); `tsc` passes because `expo/tsconfig.base` sets
`skipLibCheck`.

## Clerk passkeys and React 19.1.0

Every published `@clerk/expo-passkeys` line from 1.0.0 to 2.1.1 peers
`react "^18.0.0 || ~19.0.3 || ~19.1.4 || ~19.2.3 || ~19.3.0-0"`; none accepts the
19.1.0 that React Native 0.81.5's renderer requires exactly. 2.1.1 is taken because:

- `npm view @clerk/expo-passkeys@2.1.1 peerDependencies` → `expo ">=54 <59"`,
  `react-native "*"`, the React range above; its dependency `@clerk/shared ^4.41.0` is the
  4.41.0 that `@clerk/expo` 3.2.16 already installs, so there is one copy.
- The React peer is never exercised: the package's `dist/` imports only `expo`,
  `react-native`, `buffer` and `@clerk/shared` — no `react`.
- It is the same mismatch `@clerk/react` 6.x (from `@clerk/expo` 3.2) already carries,
  which `.npmrc`'s `legacy-peer-deps=true` covers.

## Document viewer

AC: "a system document viewer that opens PDF/DOCX/XLSX in QuickLook on iOS and the
system viewer on Android (evaluate react-native-file-viewer-turbo first)".

Chosen: `react-native-file-viewer-turbo` 0.8.0, the maintained fork of
`react-native-file-viewer`. Its README: "utilizes the QuickLook Framework on iOS and the
ACTION_VIEW intent to launch the default app associated with the specified file on
Android"; "requires React Native 0.76 or newer (New Architecture) and is compatible with
Expo SDK 52 or newer"; 0.7.0+ is New Architecture only (the app has `newArchEnabled:
true`). Peers `expo "*"` (optional), `react "*"`, `react-native "*"`. `open(path)` takes a
`file://` path from `expo-file-system`. On Android it shares files through its own
FileProvider (`${applicationId}.fileviewerturbo.provider`); its config plugin is needed
only for `showOpenWithDialog`.

Not chosen: `expo-sharing` opens the share sheet, not a preview; a WebView viewer is
ruled out by D-NO-WEBVIEW.

## MMKV

`react-native-mmkv` 4.3.2 is the newest; it peers `react "*"`, `react-native "*"` and
`react-native-nitro-modules "*"`, because 4.x is a Nitro module, so
`react-native-nitro-modules` 0.37.1 (the newest; peers `react "*"`, `react-native "*"`)
is installed beside it. Encryption: `createMMKV({ id, encryptionKey, encryptionType })`
with `encryptionType` `'AES-128'` (default) or `'AES-256'` (`src/specs/MMKVFactory.nitro.ts`).

MMKV 4.3.2's generated code is from nitrogen 0.35.9 (its devDependencies); no release
between 0.35.9 and 0.37.1 in mrousavy/nitro is marked breaking. Both build against
React Native 0.85.3 in their own repos (devDependencies); no React Native version check
was found in either podspec or `android/build.gradle`. The native compile is proven only by the first iOS build (OT-3).

3.x (no Nitro) was not taken: K8 takes the newest compatible line.

## expo-device

Installed in US-002g (lead, 21 Oct, from the A4 push kit) so the first native build carries it:
A4 registers a hosted phone with its model name (W2 US-009) and Studio lists it under that name,
without another iOS build. The app reads `Device.modelName` for that device name and nothing else;
no code imports it until A4.

- **Permissions:** none. It ships no config plugin, references no privacy framework (UIKit
  `UIDevice`, `sysctl`, `ProcessInfo`), needs no usage key, and its Android manifest declares no
  permission.
- **Privacy manifest:** none to add. Its `ios/PrivacyInfo.xcprivacy` declares SystemBootTime
  35F9.1 (`ProcessInfo.systemUptime` for `getUptimeAsync`), already in the union through
  `boost`, so `ios.privacyManifests` is unchanged ([Privacy manifest](#privacy-manifest)).
- **Dependencies:** `ua-parser-js` 0.7.41, used by its web implementation only.

## expo-audio

Added on 27 Oct 2026 (Gerard) so Auto's spoken replies can use the server's voice: the app asks the
server for one MP3 per sentence (`POST /api/voice/speech`), writes it to the cache with
`expo-file-system` and plays it with `expo-audio` (`src/voice/server/`, [voice.md](voice.md)). It
is the only native change in its PR, so the PR's merge builds one native iOS build.

- **Version:** `npx expo install expo-audio -- --ignore-scripts` wrote `~1.1.1` (SDK 54's
  `bundledNativeModules.json`); the lock resolves 1.1.1. Its peer `expo-asset` came with `expo`,
  but expo-doctor fails a native module's peer that is not a direct dependency ("Missing peer
  dependency: expo-asset"), so `npx expo install expo-asset -- --ignore-scripts` added it: `~12.0.14`
  (Expo's SDK 54 list; the lock moves 12.0.13 → 12.0.14, its dependency `expo-constants ~18.0.14`
  is the 18.0.14 already locked). Both installs ran under Node 22 with `.npmrc`'s
  `legacy-peer-deps`; the lock gained only these two entries.
- **Config plugin:** not wired. `app.plugin.js` writes `NSMicrophoneUsageDescription` only when it
  is unset (`createPermissionsPlugin`; app.json has the app's own string), adds Android
  `RECORD_AUDIO` and `MODIFY_AUDIO_SETTINGS` (both already declared), and adds the `audio`
  background mode and the microphone foreground-service permission only with
  `enableBackgroundRecording`, which the app never sets. Prebuild does not apply it without an
  entry (it is not in `withLegacyExpoPlugins`). `npx expo install` added a bare entry and reformatted
  `app.json` (and one for `expo-asset`); that was reverted, as in US-002g.
- **iOS:** `ExpoAudio.podspec` asks for iOS 15.1 (the app has 17.0). No `PrivacyInfo.xcprivacy`, so
  the accessed-API union is unchanged. It references `AVAudioSession.recordPermission` and asks for
  the record permission through a selector built at run time (its recorder; the app records nothing
  with it): covered by `NSMicrophoneUsageDescription`. MediaPlayer is imported for
  `MPNowPlayingInfoCenter` and `MPRemoteCommandCenter` (lock-screen controls, never turned on), not
  `MPMediaLibrary`. No background mode: the voice plays only while the app is open (D33).
- **Android:** its library manifest declares `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS` (kept),
  `FOREGROUND_SERVICE` (already blocked) and `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, now blocked in
  `app.json` ([Android permissions](#android-permissions)), with two services
  (`AudioControlsService`, `AudioRecordingService`) the app never starts.

## The store's age signal

`expo-age-range` 0.2.1, exact (R16), added on 22 Dec 2026 with one fingerprint change. It is not the
newer version `~0.2.1` resolves to: 0.2.1's changelog carries "[ios] fix compilation on sdk-54
projects", and 0.2.21 changed that Swift again.

- **iOS:** it asks Apple's Declared Age Range (`AgeRangeService`, iOS 26) for a range with 18 as the
  one threshold. The app asks only on iOS 26 and later (`src/age/read.ts`); earlier, the module
  answers a made-up 18, so those phones never call it. Apple's pages disagree on the upper bound for
  a person under 18 (the gate itself, 18, or the age below it, 17), so `readApple` reads both as
  under 18. Its Swift imports `DeclaredAgeRange` whatever the OS, so the build needs the iOS 26 SDK
  (Xcode 26). It needs the
  `com.apple.developer.declared-age-range` entitlement, which `app.json` carries (no plugin), and so
  the Declared Age Range capability on the App ID, ticked by hand
  ([release/README.md](release/README.md), "Signing and capabilities").
- **Android:** it asks Google Play's Age Signals (`com.google.android.play:age-signals` 0.0.2,
  through Gradle). Its own manifest is empty; what Play's library declares is read by the APK scan
  (`scripts/release/scan-apk.mjs`).
- **The answer** is read on the phone, never sent and never logged. The phone keeps only "under 18"
  (`automatos.under-18` in the encrypted store, `src/age/mark.ts`), until the store says 18 or over,
  or nothing.

## What is not installed

- `react-native-webview` — never, not even transitively (D-NO-WEBVIEW): the lockfile has
  no `node_modules/react-native-webview` entry.
- `expo-apple-authentication` — no Sign in with Apple (D-SIGNIN).
- `@react-native-async-storage/async-storage` — MMKV is the store (removed in US-001).

## Config plugins

US-002b wires every plugin the first build needs, so no later wave touches `app.json`
(D-NATIVE-ONCE). `app.json` `plugins`, in order:

| Plugin                                   | Options                                                                         | Why                                                                                                                                                                                                                                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `expo-router`                            | none                                                                            | US-001                                                                                                                                                                                                                                                                               |
| `expo-secure-store`                      | none                                                                            | US-001                                                                                                                                                                                                                                                                               |
| `expo-notifications`                     | `enableBackgroundRemoteNotifications: true`                                     | adds `remote-notification` to `UIBackgroundModes`, the mode its background task checks (`BackgroundModule.swift`). `mode` stays at the plugin default (`development`), as in the academy app's TestFlight builds                                                                     |
| `expo-local-authentication`              | none                                                                            | Face ID before approve or answer; its usage string is US-002c's (`ios.infoPlist`)                                                                                                                                                                                                    |
| `expo-camera`                            | `barcodeScannerEnabled: true`                                                   | the pairing QR code. 17.0.10's plugin reads no such option: barcode scanning is always built in (Android: `com.google.mlkit:barcode-scanning` 17.3.0 in its `android/build.gradle`). Expo's current camera docs list the option (default `true`), so it is written down and stays on |
| `expo-image-picker`                      | none                                                                            | attachments                                                                                                                                                                                                                                                                          |
| `expo-document-picker`                   | none                                                                            | attachments; no iCloud container (its plugin adds iCloud entitlements only with `ios.usesIcloudStorage`, which is unset)                                                                                                                                                             |
| `expo-speech-recognition`                | `androidSpeechServicePackages: ['com.google.android.googlequicksearchbox']`     | as the academy template: Android `<queries>` for the Google app's `RecognitionService`. Usage strings come from `ios.infoPlist` (US-002c), which the plugin keeps                                                                                                                    |
| `@livekit/react-native-expo-plugin`      | `android.audioType: 'communication'`                                            | Auto Live is a two-way call (the README's default, written down). `ios.addPodSources` stays `true`: LiveKitWebRTC moves to livekit/podspecs                                                                                                                                          |
| `@config-plugins/react-native-webrtc`    | none                                                                            | WebRTC's Android permissions and `ios.bitcode: false`                                                                                                                                                                                                                                |
| `expo-video`                             | `supportsBackgroundPlayback: false`, `supportsPictureInPicture: false`          | mascot clips play in the app only; with both `false` the plugin removes `audio` from `UIBackgroundModes` (D33)                                                                                                                                                                       |
| `@sentry/react-native` | `url: 'https://de.sentry.io/'`, `experimental_android.enableAndroidGradlePlugin: true` | Sentry EU (D44), see [Sentry source maps](#sentry-source-maps); R8's mapping, see [R8 on release builds](#r8-on-release-builds) |
| `expo-localization`                      | none                                                                            | digest timezone                                                                                                                                                                                                                                                                      |
| `expo-system-ui`                         | none                                                                            | carries `userInterfaceStyle: automatic` to Android (K11)                                                                                                                                                                                                                             |
| `expo-build-properties`                  | iOS `deploymentTarget: '17.0'`, `extraPods`; Android `compileSdkVersion: 36`, `targetSdkVersion: 36`, `buildToolsVersion: '36.0.0'`, `packagingOptions.exclude`, `enableMinifyInReleaseBuilds: true`, `enableShrinkResourcesInReleaseBuilds: true`, `extraProguardRules` | US-001 (CLAUDE.md traps); see [Minimum OS versions](#minimum-os-versions) and [R8 on release builds](#r8-on-release-builds)                                                                                                                                                                                                            |
| `./plugins/with-pinned-background-modes` | none                                                                            | see [Background modes](#background-modes)                                                                                                                                                                                                                                            |
| `./plugins/with-sentry-upload-guard`     | none                                                                            | see [Sentry source maps](#sentry-source-maps)                                                                                                                                                                                                                                        |
| `./plugins/with-gradle-memory`           | none                                                                            | see [Gradle memory](#gradle-memory) |
| `./plugins/with-legacy-storage-permission` | none | `WRITE_EXTERNAL_STORAGE` only on Android 9 and older, see [Android permissions](#android-permissions) |

Prebuild applies some plugins without an entry (`@expo/prebuild-config`'s
`withLegacyExpoPlugins` and the SDK's own; `expo config --type introspect` lists them in
`_internal.pluginHistory`): `expo-dev-client` (with `expo-dev-menu` and `expo-dev-launcher`),
`expo-file-system`, `expo-task-manager`, `expo-updates` and `expo-splash-screen`.

Not wired, on purpose: `@clerk/expo` (CLAUDE.md traps); `expo-audio` (its plugin adds nothing the
app does not already have, [expo-audio](#expo-audio)); `expo-web-browser` (its plugin acts
only on Android `experimentalLauncherActivity`); `react-native-file-viewer-turbo` (its plugin
adds Android `<queries>` for `showOpenWithDialog` only; the app calls `open`). `expo-font`
gets its font list in US-002d and `expo-splash-screen` its image in US-002e.

Permission strings are not plugin options: they live in `ios.infoPlist`
([Symbols and usage keys](#symbols-and-usage-keys)), and every plugin above keeps a string that
is already there (`createPermissionsPlugin` in expo-camera, expo-image-picker and
expo-local-authentication, and the expo-speech-recognition and WebRTC plugins, write their
default "Allow $(PRODUCT_NAME) to …" only when the key is unset; asserted on the introspected
Info.plist in `app-config.test.ts`).

## Symbols and usage keys

App Store processing bounces a binary that references a privacy framework without its
`NS…UsageDescription` (ITMS-90683), even when the app never asks: the academy app's first upload
was bounced for `PHAsset` without `NSPhotoLibraryUsageDescription`. So every key a bundled module
references is in `ios.infoPlist`. A key the app uses says what for; a key it does not use says
"Automatos Go does not …; a bundled library references it, so Apple requires this notice; the app
never asks for access."

| Framework: class                                                                                    | Referenced by                                                                                                                                                                                  | Key                                   | The app                                                 |
| --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------- |
| AVFoundation: `AVCaptureDevice` (video)                                                             | `expo-camera`, `expo-image-picker`, `@livekit/react-native-webrtc` (and the LiveKitWebRTC pod)                                                                                                 | `NSCameraUsageDescription`            | uses it: the pairing QR code, photos for Auto           |
| AVFoundation: `AVCaptureDevice` (audio), `AVAudioSession.requestRecordPermission`                   | `expo-camera` (video recording), `@livekit/react-native-webrtc` and the LiveKitWebRTC pod, `expo-speech-recognition`, `expo-audio` (its recorder); the `expo-image-picker` plugin also sets it (camera video records sound) | `NSMicrophoneUsageDescription`        | uses it: talking to Auto                                |
| Speech: `SFSpeechRecognizer`                                                                        | `expo-speech-recognition`                                                                                                                                                                      | `NSSpeechRecognitionUsageDescription` | uses it: quick-ask speech to text                       |
| Photos: `PHAsset`, `PHPhotoLibrary`                                                                 | `expo-image-picker`, `expo-file-system`, `expo-image-manipulator`, `expo-video`                                                                                                                | `NSPhotoLibraryUsageDescription`      | uses it: attaching photos                               |
| Photos: `PHAccessLevel.addOnly`                                                                     | `expo-image-picker` (`MediaLibraryWriteOnlyPermissionRequester`)                                                                                                                               | `NSPhotoLibraryAddUsageDescription`   | does not: notice                                        |
| LocalAuthentication: `LAContext`                                                                    | `expo-local-authentication`, `expo-secure-store`                                                                                                                                               | `NSFaceIDUsageDescription`            | uses it: Face ID before you approve or answer           |
| CoreMotion: `CMMotionManager`                                                                       | `expo-camera` (only with `responsiveOrientationWhenOrientationLocked`), `react-native-reanimated` (only `useAnimatedSensor`)                                                                   | `NSMotionUsageDescription`            | does not: notice                                        |
| Local network privacy (no class: iOS asks on the first connection to a device on the local network) | the API client, for a self-hosted server on a private address (US-006)                                                                                                                         | `NSLocalNetworkUsageDescription`      | uses it: your own server on your home or office network |

Checked and referenced by no bundled module, so there is no key (a notice would be untrue);
`app-config.test.ts` asserts each is absent:

- `CLLocationManager` (`NSLocation…UsageDescription`): CoreLocation appears only as the
  `CLRegion` / `CLCircularRegion` data types in `expo-notifications`' trigger serializer and
  React Native's `RCTConvert+CoreLocation` converters. The academy app's TestFlight build carries
  both (`expo-notifications` 0.32, React Native 0.81.5) with no location key.
- `CNContactStore` (`NSContactsUsageDescription`), `EKEventStore` (`NSCalendars…`,
  `NSRemindersUsageDescription`), `CBCentralManager` / `CBPeripheralManager`
  (`NSBluetoothAlwaysUsageDescription`): no reference at all.
- `MPMediaLibrary` (`NSAppleMusicUsageDescription`): `expo-video` and `expo-audio` import
  MediaPlayer for `MPNowPlayingInfoCenter` and `MPRemoteCommandCenter` only; the academy build carries
  `expo-video` 3.0.16 with no Apple Music key.
- `ATTrackingManager` (`NSUserTrackingUsageDescription`): `expo-speech-recognition`'s permission
  requester has `import AppTrackingTransparency` but uses no symbol from it; the academy build
  carries 3.1.3 with no tracking key.

How it was checked (20 Oct 2026): `grep -rE` for the classes above over the iOS sources
(`.swift`, `.m`, `.mm`, `.h`, `.cpp`) of every `node_modules` directory that holds a podspec, and
`nm -u` on `@shopify/react-native-skia`'s iOS static libraries.

Not checkable here, because `pod install` fetches them as binaries: LiveKitWebRTC 150.7871.03
(WebRTC's camera and microphone capture, covered above), Sentry 8.56.1 (`Sentry/HybridSDK`),
MMKVCore 2.4.0, hermes-engine, and GoogleSignIn ~> 9.0 with its dependencies (through
`ClerkGoogleSignIn`; the academy build carries the same chain through `@clerk/expo` 3.0.1 with
only the photo and motion notices). OT-3 runs `strings` / `nm` on the IPA's main binary and
frameworks for the classes above before the first submit; a hit means a key here and a new build.

## Privacy manifest

`ios.privacyManifests` in `app.json` (US-002f) is the app's own `PrivacyInfo.xcprivacy`: prebuild's
`withPrivacyInfo` (`@expo/config-plugins` `ios/PrivacyInfo.js`) merges it into the file and adds
the file to the Xcode project. It is in the first native build so the first upload is not bounced
(ITMS-91053) and a later wave needs no extra build for it.

**Tracking:** `NSPrivacyTracking` false, `NSPrivacyTrackingDomains` empty.

**Collected data types** follow the privacy policy draft, Appendix A.1
(`reports/mobile-review-2026-10-20/drafts/privacy-policy-automatos-go.md` in the workspace root).
Each has `NSPrivacyCollectedDataTypeTracking` false and the one purpose
`NSPrivacyCollectedDataTypePurposeAppFunctionality`.

| Linked | Types (`NSPrivacyCollectedDataType…`)                                                                                                                       |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| yes    | `EmailAddress`, `Name`, `PhotosorVideos`, `AudioData`, `CustomerSupport`, `OtherUserContent`, `UserID`, `DeviceID`, `OtherUsageData`, `OtherDiagnosticData` |
| no     | `CrashData`                                                                                                                                                 |

Not declared: `ProductInteraction`, `PerformanceData` and any location type. The draft marks the
Sentry-dependent rows [CHECK], so the Sentry setup has to match what is declared here: no user ID
on events and no IP storage (`CrashData` not linked), no performance tracing (`PerformanceData`),
no tap or screen breadcrumbs (`ProductInteraction`). Turning one of them on changes a row here and
costs a build. Gerard confirms the draft's [CHECK] items; the A7 release kit's US-021f audits the
result.

**Accessed API types** are the union of every `PrivacyInfo.xcprivacy` under `node_modules`
(`find node_modules -name PrivacyInfo.xcprivacy`, each read with `plutil -convert json -o -`,
21 Oct 2026; re-run in US-002g after `expo-device`, 13 files, same union), de-duplicated by
category with every reason kept, so the app's own manifest covers those pods however CocoaPods
links them.

| File                                                                | Category: reasons                                         |
| ------------------------------------------------------------------- | --------------------------------------------------------- |
| `expo-application/ios/PrivacyInfo.xcprivacy`                        | FileTimestamp: C617.1                                     |
| `expo-constants/ios/PrivacyInfo.xcprivacy`                          | UserDefaults: CA92.1                                      |
| `expo-device/ios/PrivacyInfo.xcprivacy`                             | SystemBootTime: 35F9.1                                    |
| `expo-file-system/ios/PrivacyInfo.xcprivacy`                        | FileTimestamp: 0A2A.1, 3B52.1 · DiskSpace: E174.1, 85F4.1 |
| `expo-localization/ios/PrivacyInfo.xcprivacy`                       | UserDefaults: CA92.1                                      |
| `expo-notifications/ios/PrivacyInfo.xcprivacy`                      | UserDefaults: CA92.1                                      |
| `expo-system-ui/ios/PrivacyInfo.xcprivacy`                          | UserDefaults: CA92.1                                      |
| `expo-task-manager/ios/PrivacyInfo.xcprivacy`                       | UserDefaults: CA92.1                                      |
| `react-native/React/Resources/PrivacyInfo.xcprivacy`                | FileTimestamp: C617.1 · UserDefaults: CA92.1              |
| `react-native/ReactCommon/cxxreact/PrivacyInfo.xcprivacy`           | FileTimestamp: C617.1                                     |
| `react-native/third-party-podspecs/RCT-Folly/PrivacyInfo.xcprivacy` | FileTimestamp: C617.1                                     |
| `react-native/third-party-podspecs/boost/PrivacyInfo.xcprivacy`     | FileTimestamp: C617.1 · SystemBootTime: 35F9.1            |
| `react-native/third-party-podspecs/glog/PrivacyInfo.xcprivacy`      | FileTimestamp: C617.1                                     |

The resulting list (`NSPrivacyAccessedAPICategory…`):

- `DiskSpace`: 85F4.1, E174.1
- `FileTimestamp`: 0A2A.1, 3B52.1, C617.1
- `SystemBootTime`: 35F9.1
- `UserDefaults`: CA92.1

None of these files collects a data type or tracks. `app-config.test.ts` re-reads every
`PrivacyInfo.xcprivacy` under `node_modules` and fails when the declared reasons are not exactly
this union, so a dependency bump that adds a reason shows up in CI. It also checks that Expo's
`mergePrivacyInfo` keeps the manifest and that `expo config --type introspect` carries it
unchanged. Not checkable here: the pods `pod install` fetches as binaries (LiveKitWebRTC, Sentry,
MMKVCore, hermes-engine, the GoogleSignIn chain) are not in `node_modules`, so whatever manifests
they carry are not in this union; the Xcode privacy report of the first archive (OT-3) shows the
aggregate.

## App Transport Security and cleartext

- iOS: `ios.infoPlist.NSAppTransportSecurity` is `{ NSAllowsLocalNetworking: true }` (K11; PRD-001
  §4.5 "HTTPS required except private addresses", enforced by the client in US-006). Expo merges
  `ios.infoPlist` into the template's Info.plist one level deep (`@expo/config-plugins`
  `withIosBaseMods`: `{ ...template, ...config.ios.infoPlist }`), so this dictionary replaces the
  template's whole ATS dictionary: no `NSAllowsArbitraryLoads` and no `localhost` exception
  (`expo config --type introspect` showed both before this change). Every other host needs HTTPS.
  `ITSAppUsesNonExemptEncryption` stays `false`.
- Android: a network security config cannot scope cleartext to private addresses (its
  `domain-config` matches host names, not address ranges), so `expo-build-properties`
  `android.usesCleartextTraffic: true` sets `android:usesCleartextTraffic="true"` on the
  application and the client's private-address rule (US-006) is the guard.

Why Android allows plain http at all: a person can run Automatos on a computer at home and connect
the phone to `http://192.168.1.20:8000`, or `http://box.local`, where no certificate authority
issues a certificate. **Narrower was looked at and is not possible** (22 Dec 2026). A network security
config's `<domain>` takes a host name or one exact address, known when the app is built. A home
server's address is not, and there is no form for `192.168.0.0/16`; `includeSubdomains` works on names,
so it could cover `.local` and no address. iOS has the rule Android lacks: `NSAllowsLocalNetworking`.

So on Android the app itself refuses plain http anywhere else, at each way in:

| Where | What it refuses |
|---|---|
| `src/connect/address.ts` | an `http://` address typed, scanned or opened from a link, unless the host is a private address or a `.local` name (`httpAllowedTo`, `src/lib/host-text.ts`) |
| `src/api/client.ts` | the client is not made at all for an `http://` server off a private network, whatever was stored |
| `src/api/transfer-request.ts` | a file download that is sent on to anything but https |
| `src/lib/env.ts`, `scripts/check-release-env.js` | the hosted API and web addresses, unless https: at start, and before every build and update |

While a phone is on a plain http server the screens say it is not encrypted
(`src/connect/components/InsecureNetworkBanner.tsx`). `scan-apk.mjs` fails a build whose cleartext
flag is not `app.json`'s.

## Android permissions

`android.permissions` lists what the final manifest keeps; `android.blockedPermissions` gets
`tools:node="remove"`, which also strips the permission from a library's manifest at merge time.
Sources: `uses-permission` in every `android/src/main/AndroidManifest*.xml` under `node_modules`,
the Expo template's manifest, and each wired plugin's `withPermissions` call (20 Oct 2026).

| Declared                           | Added by                                                                                      | Why                                                                                                                                                            |
| ---------------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `INTERNET`                         | Expo template, `expo-file-system`, `expo-video`, Sentry, LiveKit                              | the API, Clerk, LiveKit, Sentry                                                                                                                                |
| `ACCESS_NETWORK_STATE`             | `expo-updates`, Sentry, LiveKit, the WebRTC plugin                                            | connectivity checks in those modules                                                                                                                           |
| `CAMERA`                           | `expo-camera`, `expo-image-picker`, LiveKit, the WebRTC plugin                                | the pairing QR code, photos for Auto                                                                                                                           |
| `RECORD_AUDIO`                     | `expo-camera`, LiveKit, `expo-audio`; the `expo-speech-recognition`, `expo-image-picker` and WebRTC plugins | quick-ask, Auto Live                                                                                                                                           |
| `MODIFY_AUDIO_SETTINGS`            | LiveKit, the WebRTC plugin, `expo-audio`                                                      | Auto Live audio routing (speaker, headset)                                                                                                                     |
| `BLUETOOTH`, `BLUETOOTH_ADMIN`     | LiveKit (`BLUETOOTH` also the WebRTC plugin)                                                  | Auto Live through a Bluetooth headset (LiveKit's audioswitch); normal permissions, no prompt                                                                   |
| `POST_NOTIFICATIONS`               | `expo-notifications`                                                                          | push (Android 13 asks)                                                                                                                                         |
| `RECEIVE_BOOT_COMPLETED`           | `expo-notifications`                                                                          | its boot receiver re-arms scheduled notifications after a restart                                                                                              |
| `WAKE_LOCK`                        | LiveKit, the WebRTC plugin                                                                    | Auto Live                                                                                                                                                      |
| `USE_BIOMETRIC`, `USE_FINGERPRINT` | `expo-local-authentication`                                                                   | the biometric check before approve or answer                                                                                                                   |
| `VIBRATE`                          | Expo template, `expo-haptics`                                                                 | haptics                                                                                                                                                        |
| `WRITE_EXTERNAL_STORAGE`, on Android 9 and older only (`maxSdkVersion` 28) | Expo template, `expo-file-system`, `expo-image-picker`; limited by `plugins/with-legacy-storage-permission.js` | `launchCameraAsync` asks for it with the camera below Android 10 (`ImagePickerModule.kt` `ensureCameraPermissionsAreGranted`) and minSdk is 24, so removing it would break "Take a photo" on Android 7 to 9. Nothing else in the app uses it; Android 10 and later no longer see it |
| `com.google.android.c2dm.permission.RECEIVE` | Firebase messaging through `expo-notifications` (Gradle) | how Google delivers push; a normal permission, no prompt |
| `READ_APP_BADGE` and 15 launchers' own badge permissions (Samsung, HTC, Sony, Huawei, OPPO and others) | `me.leolin:ShortcutBadger` 1.1.22 through `expo-notifications` (Gradle) | the number on the app's icon; normal permissions, no prompt |

| Blocked                                                                        | Added by                                               | Why                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------ | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SYSTEM_ALERT_WINDOW`                                                          | Expo template, the WebRTC plugin                       | the app draws over no other app                                                                                                                                                                                                  |
| `FOREGROUND_SERVICE_MEDIA_PLAYBACK`                                            | `expo-audio`                                           | its lock-screen controls service, which the app never starts: Auto's server voice plays only with the app open (D33). Added 27 Oct 2026 with `expo-audio`                                                                       |
| `FOREGROUND_SERVICE`                                                           | LiveKit, `expo-audio`                                  | its only foreground service is WebRTC's `MediaProjectionService` for screen sharing, which the app never starts; Auto Live runs with the screen on and the app open (D33)                                                        |
| `READ_EXTERNAL_STORAGE`                                                        | Expo template, `expo-file-system`, `expo-image-picker` | `launchImageLibraryAsync` uses the system photo picker and asks for no permission; documents come through the system document picker                                                                                             |
| `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`, `READ_MEDIA_AUDIO`                    | no module                                              | Android 13's successors of `READ_EXTERNAL_STORAGE`, blocked so no library adds them (Google Play's photo and video permissions policy)                                                                                           |
| `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `ACCESS_BACKGROUND_LOCATION` | no module                                              | blocked because Gradle dependencies (LiveKit's audioswitch and WebRTC, Firebase messaging, ML Kit barcode scanning, sentry-android) bring manifests this repository cannot inspect before the first Android build |
| `READ_CONTACTS`, `WRITE_CONTACTS`                                              | no module                                              | as location                                                                                                                                                                                                                      |
| `REORDER_TASKS` | `androidx.test:core` 1.7.0, a test library that reaches the release merge | nothing in the app moves tasks; found in the Android spike's merged manifest |
| `com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE` | `com.android.installreferrer` 2.2 through `expo-application` (Gradle) | tells an app which advert or link it was installed from; the app never calls `getInstallReferrerAsync` and follows nobody's installs |

`expo config --type introspect` shows the declared list kept and each blocked permission with
`tools:node="remove"` (asserted in `app-config.test.ts`). The manifest merged with the Gradle
dependencies was first seen in the Android spike's local build (1 Nov 2026,
[android-spike.md](android-spike.md)). What Gradle dependencies bring, no test here can see: the
badge permissions, Firebase's and the install-referrer service were read in the published libraries
on 22 Dec 2026, and declared or blocked above, so the list is whole. The built file is what proves it:
`node scripts/release/scan-apk.mjs <app.apk or app.aab>` reads the merged manifest and fails on a
permission that is not on this list (`docs/release/android-permissions.json`), and
`.github/workflows/native-compile.yml` runs it on the APK it makes (OT-R5).

`android.allowBackup` is `false` (US-002f): Android's auto backup takes none of the app's data.
`expo config --type introspect` shows `android:allowBackup="false"` on the application, with
`expo-secure-store`'s `fullBackupContent` and `dataExtractionRules` still attached.

## Minimum OS versions

iOS `deploymentTarget` stays `17.0` (US-001, for `@clerk/expo`'s `ClerkExpo.podspec`). No other
pod asks for more:

| Pod (package)                                                  | `s.platforms` iOS                                                     |
| -------------------------------------------------------------- | --------------------------------------------------------------------- |
| `ClerkExpo` (`@clerk/expo`)                                    | 17.0                                                                  |
| `react-native-skia` (`@shopify/react-native-skia`)             | 14.0                                                                  |
| `ClerkExpoPasskeys` (`@clerk/expo-passkeys`)                   | 13.4; passkeys need iOS 16 at run time (Clerk's guide: target `16.0`) |
| `livekit-react-native-webrtc` (`@livekit/react-native-webrtc`) | 12.0                                                                  |
| `livekit-react-native` (`@livekit/react-native`)               | 10.0                                                                  |
| React Native 0.81.5 (`min_ios_version_supported`)              | 15.1                                                                  |

Android `compileSdkVersion` is 36 and `buildToolsVersion` 36.0.0: React Native 0.81.5's own levels.
They were 37 from the Android spike until 22 Dec 2026. A cloud builder cannot use 37: its SDK
manager installs that platform as `android-37.0`, and React Native 0.81.5's Android Gradle plugin
(8.11) looks for `android-37`. An app built from this template stopped there on its first EAS Android
build (15 Dec 2026). Nothing here asks for more than 36, and the spike's first build that worked was
36. `targetSdkVersion` is 36, Google Play's requirement:
targeting 37 turns on Android 17's behaviour changes, among them `ACCESS_LOCAL_NETWORK` as a
runtime permission, which "Connect to your own server" on a home network would need, and no
opt-out from orientation and resizing on large screens. Raising it is its own change, with that
permission asked for first.

Android `minSdkVersion` is not set, so it is React Native 0.81.5's default, 24
(`gradle/libs.versions.toml`). The most any module asks is 24: `@livekit/react-native`,
`@livekit/react-native-webrtc` and `react-native-file-viewer-turbo`; Skia,
Clerk passkeys, Sentry and `expo-speech-recognition` default to 21. Clerk's guide says
passkeys need Android 9 (API 28): a run-time requirement (the passkeys library builds at
minSdk 21), so raising minSdk to 28 would only drop Android 7 and 8 for email-code and password
sign-in too.

## Associated domains and app links

K9, asserted in `src/config/__tests__/app-config.test.ts` against `app.json` and the
introspected entitlements and Android manifest:

- `ios.associatedDomains` is exactly `applinks:ui.automatos.app` (universal links: PRD-266
  §4.9 serves `apple-app-site-association` on ui.automatos.app for `/go/*`, `/command-center`
  and `/chat`, app id `KGVA9933BG.com.automatos.app`) and `webcredentials:clerk.automatos.app`
  (passkeys on Clerk's production Frontend API host).
- `android.intentFilters` is one `VIEW` filter, `autoVerify: true`, categories `BROWSABLE` and
  `DEFAULT`, for `https://ui.automatos.app` with `pathPrefix` `/go`, `/command-center` and
  `/chat` (PRD-266 §4.9 serves `assetlinks.json`). ui.automatos.app has no other route that
  starts with `/go` (automatos-ai `frontend/app/` @ 630fc1c85).

### Passkeys setup

The `@clerk/expo-passkeys` README covers only the JavaScript. Clerk's Expo passkeys guide
(clerk.com/docs/reference/expo/passkeys, read 20 Oct 2026) asks for an iOS `deploymentTarget` of
at least 16.0 (the app has 17.0), `associatedDomains` `applinks:<Frontend API>` and
`webcredentials:<Frontend API>`, and on Android an auto-verified `https://<Frontend API>` intent
filter. Wired: `webcredentials:clerk.automatos.app`. Not wired, because K9 fixes the list:

- `applinks:clerk.automatos.app`: universal links from Clerk's host carry Clerk's redirect
  flows (OAuth, email links), which the app does not use (D-SIGNIN: email code, password and
  passkey only).
- An Android `https://clerk.automatos.app` filter: it would open every Clerk link on the phone
  (a Studio email-verification link, say) in the app instead of the browser.

Owner steps (Clerk dashboard → Native applications), before passkeys work on a device: the iOS
app (App ID prefix `KGVA9933BG`, bundle id `com.automatos.app`), which makes Clerk serve the
`webcredentials` association; the Android app (`com.automatos.app` and the SHA-256 of the EAS
signing certificate), which makes Clerk serve `assetlinks.json`.

## Background modes

`ios.infoPlist.UIBackgroundModes` is `['remote-notification']` (K11), and `expo-notifications`
adds the same mode. Prebuild applies `expo-task-manager`'s plugin without an entry
(`withLegacyExpoPlugins`), and that plugin always adds `fetch`; the app registers no background
fetch task (the notification task needs only `remote-notification`).
`plugins/with-pinned-background-modes.js` resets the final Info.plist to the list `app.json`
declares. `expo config --type introspect`, 20 Oct: `["remote-notification","fetch"]` without it,
`["remote-notification"]` with it (asserted in `app-config.test.ts`). No `audio` (D33).

## Sentry source maps

- The plugin options hold only the EU `url`. No organisation, project or auth token is in the
  repo: sentry-cli takes `SENTRY_ORG`, `SENTRY_PROJECT` and `SENTRY_AUTH_TOKEN` from the build
  env, and the plugin says so when the config is read ("Missing config for organization,
  project. Environment variables will be used as a fallback during the build").
- Without a token, the plugin's build steps would fail the build: it wraps iOS "Bundle React
  Native code and images" in `sentry-xcode.sh`, which exits 1 when sentry-cli cannot upload
  unless `SENTRY_DISABLE_AUTO_UPLOAD=true`; on Android `sentry.gradle` runs an upload task after
  each bundle task.
- `plugins/with-sentry-upload-guard.js` keeps the build independent of the token. It appends
  `if [ -z "$SENTRY_AUTH_TOKEN" ]; then export SENTRY_DISABLE_AUTO_UPLOAD=true; fi` to
  `ios/.xcode.env`, which both Sentry build phases source through React Native's
  `with-environment.sh`, and a `gradle.taskGraph.whenReady` block to `android/app/build.gradle`
  that disables the `*_SentryUpload_*` tasks, and the Android Gradle plugin's own
  (`uploadSentryProguardMappings*`, `uploadSentryNativeSymbols*`), when `SENTRY_AUTH_TOKEN` is unset.
- So with no token in the EAS environment the build succeeds and nothing is uploaded (the Xcode
  log says "SENTRY_DISABLE_AUTO_UPLOAD=true, skipping sourcemaps upload"). To upload, once the
  Sentry EU account exists (human-gated, D44): `SENTRY_AUTH_TOKEN` (secret), `SENTRY_ORG` and
  `SENTRY_PROJECT` in the EAS environments. `SENTRY_DISABLE_AUTO_UPLOAD=true` in the environment
  still turns the upload off with a token present.
- Proven here by unit tests on the plugin's mods (`plugins/__tests__/`); the native build that
  runs it is the first EAS build (OT-3), since nothing runs prebuild on this machine.

## R8 on release builds

`expo-build-properties` turns on `enableMinifyInReleaseBuilds` and
`enableShrinkResourcesInReleaseBuilds` (22 Dec 2026): R8 removes the Android code and resources
nothing reaches, and renames the rest. Debug builds are untouched, and iOS has no such step.

What R8 cannot see is a class reached by reflection, by name or from C++. A library says what to
keep in a rule file it passes to the app (`consumerProguardFiles`, or `proguard.txt` in a published
library). Read for each package on 22 Dec 2026, in `node_modules`, and in the published libraries
where the code comes through Gradle:

| Package | What it reaches by name | Its rule |
|---|---|---|
| `@livekit/react-native`, `@livekit/react-native-webrtc` | JNI into `livekit.org.webrtc`, `livekit.org.jni_zero` | passes its own (`com.livekit.**`, `livekit.org.webrtc.**`, `livekit.org.jni_zero.**`). LiveKit's `io.livekit:noise` 2.0.0 has none: its bridge is native methods only, which Android's default rules keep. **One rule is missing from 150.1**: its library names `livekit.org.jni_zero.JniZeroJni`, which it does not hold, in a method nothing calls (`JniZero.setJniClassLoader`), and R8 stops the build on it. `extraProguardRules` carries the `-dontwarn` for that one class until an upgrade to 150.2, which passes it |
| `@sentry/react-native` | looks up its replay and frame classes by name | its libraries pass their own (`sentry-android-core`, `-ndk` and `-replay` 8.21.1), line numbers kept |
| `@shopify/react-native-skia` | JNI into `SkiaManager`, `PlatformContext`, `RNSkVideo`, `SkiaPictureView` | none, and none needed: every member C++ calls is marked `@DoNotStrip`, which React Native's own rules keep |
| `react-native-mmkv`, `react-native-nitro-modules` | JNI into `com.margelo.nitro.**` | none, and none needed: every class C++ looks up is marked `@Keep` and `@DoNotStrip` |
| `@clerk/expo` | nothing: its Android module is left out of the app (`expo.autolinking.android.exclude`, below) | none needed |
| `@clerk/expo-passkeys` | an Expo module, found by its definition | `expo-modules-core`'s rule |
| `expo-notifications` | writes its notification classes to the phone with Java serialization, and reads them back by name | **has a rule file and does not pass it on**: `extraProguardRules` carries it. `ShortcutBadger` 1.1.22 passes its own |
| `expo-task-manager` | keeps a task's class name and loads it with `Class.forName` when the app is closed. It starts the closed app through `RNHeadlessAppLoader`, which `expo-modules-core` names in a manifest value only | **has a rule file and does not pass it on**: `extraProguardRules` carries it, and keeps the loader, which no package's rule does. The app registers no task today |
| `expo-camera` | looks up ML Kit's `BarcodeScanning` by name | ML Kit passes its own; the class is also called directly |
| `expo-image-picker` | the crop screen's own fields | never reached: the app never asks for editing (`allowsEditing: false`, `src/chat/attachments/picked.ts`) |
| `expo-age-range` | nothing: it calls Google's library directly | none needed. `age-signals` 0.0.2 publishes none |
| `react-native-reanimated`, `react-native-worklets`, `react-native-svg`, `expo-modules-core`, `expo-updates`, `expo` | JNI, reflection | each passes its own |
| `react-native-screens` | JNI into `ScreensModule`, `NativeProxy`, `ScreenDummyLayoutHelper` | none, and none needed: marked `@DoNotStrip` |
| `react-native-gesture-handler` | one generated class, by name | none needed: it falls back when the class is not there |

**Clerk's Android module is not in the app** (22 Dec 2026). `@clerk/expo` links a native Android module
that writes a copy of the sign-in token into its own preferences file, outside the keychain registry,
and Sign out did not remove it. The app uses none of that module: sign-in runs in JavaScript, and passkeys
are `@clerk/expo-passkeys`, which stays. `package.json`'s `expo.autolinking.android.exclude` leaves it
out, and `src/auth/__tests__/native-copy.test.ts` holds that. iOS still links it, where it is never set
up. The `packagingOptions` exclusion in `app.json` was for its library and is harmless without it.

So `extraProguardRules` holds four rules and no more, each held to the package it is for by
`src/config/__tests__/android-release.test.ts`. The build itself is proven by
`.github/workflows/native-compile.yml`, which compiles the release APK with R8 on and checks that R8
wrote its mapping; that the shrunk app **runs** is a device check
([release/android.md](release/android.md), "Device checks").

**Reading a shrunk crash.** R8 renames the Java and Kotlin frames of a native Android crash. The
mapping that turns them back goes two ways:

- **Google Play** gets it inside the app bundle: nothing to do.
- **Sentry** gets it from its own Android Gradle plugin, turned on in the Sentry plugin's options
  (`experimental_android.enableAndroidGradlePlugin`, version 5.11.0). It writes the mapping's id into
  the app and sends the mapping with `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT` in the
  build's environment. Without that option, nothing in `@sentry/react-native` 7.2.0 sends a mapping.
  With no token the upload is off (`plugins/with-sentry-upload-guard.js`), the build succeeds, and
  the Java and Kotlin frames in Sentry stay renamed. JavaScript errors are not changed by R8.

## Gradle memory

- The Expo template writes `org.gradle.jvmargs=-Xmx2048m -XX:MaxMetaspaceSize=512m`. The Android
  spike's first release build ran out of Metaspace there, in `expo-updates:kspReleaseKotlin` and
  the `lintVitalAnalyzeRelease` tasks of `expo-dev-menu` and `expo-modules-core`, with no compile
  error ([android-spike.md](android-spike.md)).
- `plugins/with-gradle-memory.js` sets `-Xmx4096m -XX:MaxMetaspaceSize=1536m
  -XX:+HeapDumpOnOutOfMemoryError` on that line and keeps any other flag. It is for local builds.
- EAS ignores it: an EAS Android worker passes its own `org.gradle.jvmargs`
  (`-XX:MaxMetaspaceSize=1g`, `-Xmx` 4g on a medium worker or 8g on a large one), which overrides
  `gradle.properties` (Expo's build infrastructure reference). If an EAS Android build runs out of
  Metaspace, set `GRADLE_OPTS` in the build profile's `env` in `eas.json` or an EAS environment
  variable, which take precedence over the worker's defaults.

## expo-doctor

`npx expo-doctor` 1.21.5: 18/18 checks pass, including "Validate packages against React
Native Directory package metadata". No `expo.doctor.reactNativeDirectoryCheck.exclude`
entry exists, so there is no exclusion to justify. Re-run on 27 Oct 2026 with `expo-audio` and
`expo-asset`: 18/18.

## Installing

`npx expo install <pkgs> -- --ignore-scripts` adds a bare config plugin to `app.json` for
packages it knows (it added `@sentry/react-native` and `expo-localization` on 20 Oct;
`expo-device` ships no plugin, so US-002g left `app.json` alone).
Plugins are wired with their options by US-002b, so that change was reverted: in this
story only `package.json`, `package-lock.json` and this file change.
