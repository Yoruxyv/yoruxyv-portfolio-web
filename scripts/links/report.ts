// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

type Failure = {
  url: string;
  status: { code?: number };
  timedOut: boolean;
  kind: string;
};
type Scan = { failed: Failure[]; excluded: { url: string }[] };

const reviewed = new Map([
  ['https://www.linkedin.com/in/hans-valerie', 999],
  ['https://www.moma.org/collection/works/79802', 403],
  ['https://www.instagram.com/Yoruxyv/', 429],
]);
export const reproduction =
  'https://upload.wikimedia.org/wikipedia/commons/c/cd/VanGogh-starry_night.jpg';
// Same Commons original checked 2026-12-29. Reconfirm the page, digest and
// direct URL before any renewal. Never carry this exception to another asset.
export const reviewDeadline = '2027-01-29T00:00:00Z';

export function manualReview(finding: Failure, now: number) {
  const { url, status, kind, timedOut } = finding;
  if (
    timedOut ||
    !status.code ||
    kind !== (status.code === 429 ? 'transient' : 'inconclusive')
  )
    return false;
  if (url === reproduction)
    return status.code === 429 && now < Date.parse(reviewDeadline);
  return reviewed.get(url) === status.code;
}

/** The JSON scanner does not convey Retry-After. Leave rate limits for the
 * next audit instead of guessing a cooldown or immediately repeating them. */
export function retryable(finding: Failure) {
  return finding.kind === 'transient' && finding.status.code !== 429;
}

function dispositions(urls: string[], result: Scan) {
  const remaining = new Set(urls);
  if (remaining.size !== urls.length) throw new Error('Duplicate scanner input.');
  const output = new Map<string, string>();
  const take = (url: string, value: string) => {
    if (!remaining.delete(url))
      throw new Error('Unrecognized or repeated scanner result.');
    output.set(url, value);
  };
  for (const entry of result.failed)
    take(
      entry.url,
      entry.timedOut ? 'timeout' : String(entry.status.code ?? 'transport'),
    );
  for (const entry of result.excluded) take(entry.url, 'excluded');
  for (const url of remaining) output.set(url, 'ok');
  return output;
}

function key(url: string) {
  return createHash('sha256').update(url).digest('hex');
}

/** Preserve the disposition for every submitted URL without persisting
 * contact addresses, query strings, response bodies or arbitrary scanner text. */
export function observations(urls: string[], first: Scan, second?: Scan) {
  const initial = dispositions(urls, first);
  const retried = first.failed.filter(retryable).map((entry) => entry.url);
  if (Boolean(retried.length) !== Boolean(second))
    throw new Error('Incomplete transient retry.');
  const final = second ? dispositions(retried, second) : new Map<string, string>();
  return urls.map((url) => {
    const before = initial.get(url);
    if (!before) throw new Error('Missing scanner result.');
    return {
      id: key(url),
      first: before,
      final: final.get(url) ?? before,
      retried: final.has(url),
    };
  });
}

type Observation = ReturnType<typeof observations>[number];

type Prior = Pick<Observation, 'id' | 'final'>;
function validPrior(row: unknown): row is Prior {
  return Boolean(
    row &&
    typeof row === 'object' &&
    'id' in row &&
    typeof row.id === 'string' &&
    'final' in row &&
    typeof row.final === 'string',
  );
}
async function previousObservations(path: string): Promise<Prior[]> {
  try {
    const data: unknown = JSON.parse(await readFile(path, 'utf8'));
    if (
      data &&
      typeof data === 'object' &&
      'version' in data &&
      data.version === 1 &&
      'results' in data &&
      Array.isArray(data.results)
    ) {
      if (data.results.every(validPrior)) return data.results;
    }
  } catch {
    /* No prior scheduled report. Never use history to decide pass or fail. */
  }
  return [];
}

export function transitions(rows: Observation[], previous: Prior[]) {
  const prior = new Map(previous.map((row) => [row.id, row.final]));
  const current = new Map(rows.map((row) => [row.id, row.final]));
  return {
    changed: (url: string) => prior.get(key(url)) !== current.get(key(url)),
    recovered: [...reviewed.keys(), reproduction].filter(
      (url) =>
        prior.has(key(url)) &&
        prior.get(key(url)) !== 'ok' &&
        current.get(key(url)) === 'ok',
    ),
  };
}

export async function recordResults(rows: Observation[]) {
  const path = process.env.LINK_REPORT;
  if (path)
    await writeFile(
      path,
      JSON.stringify({
        version: 1,
        revision: process.env.GITHUB_SHA,
        run: process.env.GITHUB_RUN_ID,
        observedAt: new Date().toISOString(),
        results: rows,
      }),
    );
  return transitions(rows, await previousObservations(process.env.LINK_PREVIOUS ?? ''));
}
