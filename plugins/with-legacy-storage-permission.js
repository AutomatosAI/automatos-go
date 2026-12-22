// Config plugin: WRITE_EXTERNAL_STORAGE only on Android 9 and older (android:maxSdkVersion="28").
// expo-image-picker's launchCameraAsync asks for it with the camera below Android 10
// (ImagePickerModule.kt, ensureCameraPermissionsAreGranted), and the app installs from Android 7, so
// removing it would break "Take a photo" there. From Android 10 nothing asks for it, so the
// manifest does not declare it there either: Play and the phone's settings show no storage
// permission. app.json's android.permissions has no field for a maximum version.
// docs/native-modules.md, 'Android permissions'.

const { withAndroidManifest } = require('expo/config-plugins');

const PERMISSION = 'android.permission.WRITE_EXTERNAL_STORAGE';
/** Android 9: the last version whose camera ask needs the permission. */
const MAX_SDK_VERSION = 28;

const isStorage = (entry) => entry.$['android:name'] === PERMISSION;

/** The manifest's uses-permission entries with the storage one limited, once; added if missing. */
function limitStoragePermission(entries) {
  const limited = {
    $: { 'android:name': PERMISSION, 'android:maxSdkVersion': String(MAX_SDK_VERSION) },
  };
  const at = entries.findIndex(isStorage);
  if (at === -1) return [...entries, limited];
  return entries.flatMap((entry, index) => {
    if (!isStorage(entry)) return [entry];
    return index === at ? [limited] : [];
  });
}

const withLegacyStoragePermission = (config) =>
  withAndroidManifest(config, (modConfig) => {
    const { manifest } = modConfig.modResults;
    const entries = limitStoragePermission(manifest['uses-permission'] ?? []);
    return {
      ...modConfig,
      modResults: {
        ...modConfig.modResults,
        manifest: { ...manifest, 'uses-permission': entries },
      },
    };
  });

module.exports = withLegacyStoragePermission;
module.exports.MAX_SDK_VERSION = MAX_SDK_VERSION;
module.exports.PERMISSION = PERMISSION;
module.exports.limitStoragePermission = limitStoragePermission;
