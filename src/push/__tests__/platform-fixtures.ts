// Shared fixtures of the platform tests: a fake NotificationsPort that records every call in
// order (a method a test did not stub records its name and throws) and keeps the notification
// categories as the installed module does on an iPhone, the module's Android numbers, and the exact
// actions and calls US-014b registers (KP7, KP20).

import type { NotificationsPort } from '../platform/expo';

/** expo-notifications 0.32.17's numbers (NotificationChannelManager.types.d.ts). */
export const IMPORTANCE = { HIGH: 6, DEFAULT: 5 } as const;
export const VISIBILITY = { PRIVATE: 2 } as const;

export const REPLY = {
  identifier: 'reply',
  buttonTitle: 'Reply…',
  textInput: { submitButtonTitle: 'Send', placeholder: 'Your answer' },
  options: { opensAppToForeground: true, isAuthenticationRequired: true },
};
export const OPEN = {
  identifier: 'open',
  buttonTitle: 'Open',
  options: { opensAppToForeground: true },
};
export const QUESTION_OPTIONS = { previewPlaceholder: 'A question needs your answer' };

export type Call = readonly [method: string, ...args: unknown[]];

type CategoryIds = ReadonlySet<string>;

/**
 * The iPhone's categories, as expo-notifications 0.32.17 keeps them (CategoriesModule.swift): one
 * set. The first call reads the system's set, and other calls get in while it waits for the answer;
 * each call then replaces the cache and the system's set with what it read plus its own category.
 */
function iPhoneCategories() {
  let system: CategoryIds = new Set();
  let cache: CategoryIds | null = null;
  const readSystem = (): Promise<CategoryIds> => {
    const asked = system;
    return new Promise((resolve) => setImmediate(() => resolve(asked)));
  };
  const register = async (identifier: string): Promise<void> => {
    const current = cache ?? (await readSystem());
    cache = new Set([...current, identifier]);
    system = cache;
  };
  return { register, registered: () => system };
}

/**
 * A fake port that records every call in order; overrides replace a method (to fail, or to answer).
 * `categories` reads the ids in the phone's set.
 */
export function fakePort(overrides: Partial<NotificationsPort> = {}) {
  const calls: Call[] = [];
  const { register, registered } = iPhoneCategories();
  const record =
    (method: string) =>
    async (...args: unknown[]) => {
      calls.push([method, ...args]);
      return null;
    };
  const untouched = (method: string) => () => {
    calls.push([method]);
    throw new Error(`this test does not expect ${method}`);
  };
  const port: NotificationsPort = {
    setNotificationCategoryAsync: async (...args) => {
      calls.push(['category', ...args]);
      await register(args[0]);
      return null;
    },
    setNotificationChannelAsync: record('channel'),
    setNotificationHandler: untouched('setNotificationHandler'),
    getPermissionsAsync: untouched('getPermissionsAsync'),
    requestPermissionsAsync: untouched('requestPermissionsAsync'),
    getExpoPushTokenAsync: untouched('getExpoPushTokenAsync'),
    addPushTokenListener: untouched('addPushTokenListener'),
    addNotificationReceivedListener: untouched('addNotificationReceivedListener'),
    addNotificationResponseReceivedListener: untouched('addNotificationResponseReceivedListener'),
    getLastNotificationResponse: untouched('getLastNotificationResponse'),
    clearLastNotificationResponse: untouched('clearLastNotificationResponse'),
    dismissNotificationAsync: untouched('dismissNotificationAsync'),
    dismissAllNotificationsAsync: untouched('dismissAllNotificationsAsync'),
    setBadgeCountAsync: untouched('setBadgeCountAsync'),
    DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
    androidImportance: IMPORTANCE,
    androidVisibility: VISIBILITY,
    ...overrides,
  };
  return { port, calls, categories: registered };
}

const channelCall = (id: string, name: string, importance: number): Call => [
  'channel',
  id,
  { name, importance, lockscreenVisibility: VISIBILITY.PRIVATE, showBadge: true },
];

export const EXPECTED_CHANNEL_CALLS: Call[] = [
  channelCall('questions', 'Questions', IMPORTANCE.HIGH),
  channelCall('review', 'Ready for review', IMPORTANCE.DEFAULT),
  channelCall('auto', 'Auto', IMPORTANCE.DEFAULT),
];

export const EXPECTED_CATEGORY_CALLS: Call[] = [
  ...['0', '1', '2', '3'].map((n): Call => [
    'category',
    `automatos.question.${n}`,
    [REPLY, OPEN],
    QUESTION_OPTIONS,
  ]),
  ['category', 'automatos.open', [OPEN], { previewPlaceholder: 'Automatos Go' }],
];
