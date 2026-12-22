import type { ExpoConfig } from 'expo/config';
import { describe, expect, it } from 'vitest';

import withLegacyStoragePermission, {
  limitStoragePermission,
  MAX_SDK_VERSION,
  PERMISSION,
} from '../with-legacy-storage-permission';

type Entry = { $: Record<string, string> };
type Manifest = { manifest: { 'uses-permission'?: Entry[]; application?: unknown[] } };
type ManifestMod = (input: {
  modRequest: Record<string, unknown>;
  modResults: Manifest;
}) => Promise<{ modResults: Manifest }>;

const uses = (name: string, more: Record<string, string> = {}): Entry => ({
  $: { 'android:name': name, ...more },
});
const CAMERA = uses('android.permission.CAMERA');
const LIMITED = uses(PERMISSION, { 'android:maxSdkVersion': '28' });

describe('limitStoragePermission', () => {
  it('limits the declared permission to Android 9 and older, in place', () => {
    expect(MAX_SDK_VERSION).toBe(28);
    expect(limitStoragePermission([uses(PERMISSION), CAMERA])).toEqual([LIMITED, CAMERA]);
  });

  it('adds it, limited, when no plugin has declared it yet', () => {
    expect(limitStoragePermission([CAMERA])).toEqual([CAMERA, LIMITED]);
  });

  it('leaves one entry when it is declared twice, and is the same the second time', () => {
    const once = limitStoragePermission([uses(PERMISSION), CAMERA, uses(PERMISSION)]);
    expect(once).toEqual([LIMITED, CAMERA]);
    expect(limitStoragePermission(once)).toEqual(once);
  });

  it('leaves its input untouched', () => {
    const entries = [uses(PERMISSION)];
    limitStoragePermission(entries);
    expect(entries).toEqual([uses(PERMISSION)]);
  });
});

describe('withLegacyStoragePermission (the Android manifest mod)', () => {
  it('limits the permission and keeps the rest of the manifest', async () => {
    const config = withLegacyStoragePermission({
      name: 'Automatos Go',
      slug: 'automatos-go',
    } as ExpoConfig) as ExpoConfig & { mods: { android: { manifest: ManifestMod } } };
    const result = await config.mods.android.manifest({
      modRequest: {},
      modResults: {
        manifest: { application: [{}], 'uses-permission': [CAMERA, uses(PERMISSION)] },
      },
    });
    expect(result.modResults).toEqual({
      manifest: { application: [{}], 'uses-permission': [CAMERA, LIMITED] },
    });
  });
});
