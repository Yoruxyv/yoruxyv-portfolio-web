// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, it } from 'vitest';
import { auditOutcome, classifyLink } from '../../../scripts/links/external-links';
import {
  observations,
  reproduction,
  reviewDeadline,
  retryable,
  transitions,
} from '../../../scripts/links/report';

const url = 'https://www.linkedin.com/in/hans-valerie';
const transient = 'https://example.org/?name=private';
function finding(url: string, code: number, timedOut = false) {
  const status = { code, text: String(code) };
  return { url, status, timedOut, kind: classifyLink(status, timedOut) };
}
const empty = { failed: [], excluded: [] };
const limited = finding(reproduction, 429);

it('expires the one JPEG review at the UTC boundary and treats variants normally', () => {
  const expires = Date.parse(reviewDeadline);
  expect(auditOutcome('full', [limited], expires - 1)).toMatchObject({
    review: [limited],
    failed: false,
  });
  expect(auditOutcome('full', [limited], expires)).toMatchObject({
    review: [],
    failed: true,
  });
  for (const variant of [
    finding(reproduction + '?other', 429),
    finding(reproduction, 429, true),
    finding(reproduction, 403),
    finding(reproduction, 404),
    finding(reproduction, 410),
    finding(reproduction, 500),
  ]) {
    expect(auditOutcome('full', [variant], expires - 1)).toMatchObject({
      review: [],
      failed: true,
    });
  }
});

it('records retries, exclusions and successes without retaining URLs', () => {
  const first = {
    failed: [limited, finding(transient, 503), finding(url, 502)],
    excluded: [],
  };
  const result = observations([reproduction, transient, url], first, {
    failed: [],
    excluded: [{ url: transient }],
  });
  expect(result).toMatchObject([
    { first: '429', final: '429', retried: false },
    { first: '503', final: 'excluded', retried: true },
    { first: '502', final: 'ok', retried: true },
  ]);
  expect(JSON.stringify(result)).not.toContain('private');
  expect(retryable(finding(transient, 429))).toBe(false);
  expect(retryable(finding(transient, 408, true))).toBe(true);
});
it('requires the submitted identities and a complete retry', () => {
  const failed = { failed: [finding(url, 503)], excluded: [] };
  expect(() => observations([url], failed)).toThrow();
  expect(() =>
    observations([url], failed, { ...empty, excluded: [{ url: transient }] }),
  ).toThrow();
  expect(() =>
    observations([url], { ...failed, excluded: [{ url }] }, empty),
  ).toThrow();
  expect(() => observations([url], empty, empty)).toThrow();
});
it('distinguishes a new, persistent, changed, missing or recovered result', () => {
  const failure = (code: number) =>
    observations([url], { ...empty, failed: [finding(url, code)] });
  const prior = failure(999);
  expect(transitions(prior, []).changed(url)).toBe(true);
  expect(transitions(prior, prior).changed(url)).toBe(false);
  expect(transitions(prior, failure(403)).changed(url)).toBe(true);
  expect(transitions([], prior).recovered).toEqual([]);
  const recovery = observations([url], empty);
  expect(transitions(recovery, prior).recovered).toEqual([url]);
  expect(transitions(prior, recovery).changed(url)).toBe(true);
});
