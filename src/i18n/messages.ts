// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
/** Look up one own key, equally for proposed and published dictionaries. */
export function lookupMessage(
  domains: Readonly<Record<string, Readonly<Record<string, string>>>>,
  key: string,
) {
  const dot = key.indexOf('.');
  const domain = key.slice(0, dot);
  const id = key.slice(dot + 1);
  const entries = Object.hasOwn(domains, domain) ? domains[domain] : undefined;
  const text = entries && Object.hasOwn(entries, id) ? entries[id] : undefined;
  if (text === undefined) throw new Error(`Unknown translation key: ${key}`);
  return text;
}
export const richToken = /<(em|b|strong|link|time)>([^<>]*)<\/\1>|<br>/g;
