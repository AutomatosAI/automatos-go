// What a secret looks like in a built Android app (scan-apk.mjs): the platform's server key, Clerk's
// secret key and a webhook signing secret. A publishable key (pk_) is public and matches none. The
// first group is the prefix, the only part a finding may repeat. scripts/check-release-env.js holds
// the wider list for one variable's whole value; these are found anywhere inside a file.

export const KEY_SHAPES = Object.freeze([
  { kind: 'automatos', shape: /(?<![0-9A-Za-z])(ak_(?:srv|pub|prod))_[0-9A-Za-z]{16,}/i },
  { kind: 'clerk', shape: /(?<![0-9A-Za-z])(sk_(?:live|test))_[0-9A-Za-z]{16,}/i },
  { kind: 'webhook', shape: /(?<![0-9A-Za-z])(whsec)_[0-9A-Za-z+/]{16,}/i },
]);
