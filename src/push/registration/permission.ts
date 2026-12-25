// The OS permission for notifications (KP11). askPermission is the ONLY call of the permission
// request in the app, and it runs only from a person's tap — the in-context sheet or the Settings
// button — never at launch or on mount; readPermission only reads. The answer maps to three words:
// granted (iOS's quiet provisional delivery included), denied (the prompt can never show again), or
// undetermined (it still can: never asked, or an Android phone that said no once). Android 13 and
// later say 'denied' for every phone whose notifications are not on, one never asked included; that
// is a denial only on a phone that registered here, where they were switched off since. iOS asks
// for alerts, the badge (KP14 sets it) and sounds. A failing call is logged by kind: a read then
// says not asked, so nothing registers on a guess, and a request has no answer, so nobody is taken
// to have said no.

import { logger } from '../../lib/logger';
import type { NotificationsPort } from '../platform/expo';
import type { PermissionAnswer, PermissionRequest } from '../platform/port';
import type { PermissionState } from './state';

const PERMISSION_REQUEST: PermissionRequest = Object.freeze({
  ios: Object.freeze({ allowAlert: true, allowBadge: true, allowSound: true }),
});

/** The OS's answer as one word; `registered`: this phone has registered here (register.ts). */
export function permissionOf(answer: PermissionAnswer, registered = false): PermissionState {
  if (answer.status === 'granted' || answer.provisional) return 'granted';
  if (!answer.canAskAgain) return 'denied';
  return answer.status === 'denied' && registered ? 'denied' : 'undetermined';
}

export async function readPermission(
  port: Pick<NotificationsPort, 'getPermissionsAsync'>,
  registered = false,
): Promise<PermissionState> {
  try {
    return permissionOf(await port.getPermissionsAsync(), registered);
  } catch {
    logger.warn('[push] could not read the notification permission');
    return 'undetermined';
  }
}

/**
 * Shows the OS prompt (once per install on iOS). Call it only from a person's tap (KP11). Null when
 * the request failed: the registration that follows reads the permission as it is.
 */
export async function askPermission(
  port: Pick<NotificationsPort, 'requestPermissionsAsync'>,
): Promise<PermissionState | null> {
  try {
    return permissionOf(await port.requestPermissionsAsync(PERMISSION_REQUEST));
  } catch {
    logger.warn('[push] the notification permission request failed');
    return null;
  }
}
