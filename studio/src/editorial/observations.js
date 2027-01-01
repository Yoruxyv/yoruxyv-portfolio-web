// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
import { readFile, writeFile, rename, unlink, open } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { loadSnapshot } from '../../../portfolio/src/contributions/load.ts';
import { loadProfile } from '../../../portfolio/src/profile/load.ts';
import { loadActivity } from '../../../portfolio/src/activity/load.ts';
import {
  portfolio,
  cache,
  regularFile,
  ensureCache,
  assertPrivateDirectory,
} from '../server/workspace.js';

const readers = {
  contributions: loadSnapshot,
  profile: loadProfile,
  activity: loadActivity,
};
const saved = 'observation.json';
const encode = (value) => JSON.stringify(value);
async function validate(read) {
  const observed = {};
  for (const [name, load] of Object.entries(readers)) {
    const raw = await read(name);
    observed[name] = await load(true, async () => raw);
  }
  return observed;
}
export async function verifyObservation(values) {
  return validate((name) => encode(values[name]));
}
async function cached() {
  const bytes = await readFile(await regularFile(cache, saved));
  if (bytes.length > 16 * 1024 * 1024) throw Error('Observation is too large.');
  return verifyObservation(JSON.parse(bytes.toString('utf8')));
}
async function fromPortfolio() {
  return validate(async (name) =>
    readFile(await regularFile(portfolio, 'src/' + name + '/live.json'), 'utf8'),
  );
}
export async function currentObservation(offline = false) {
  if (!offline) {
    const results = await Promise.allSettled([cached(), fromPortfolio()]);
    const valid = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    if (valid.length)
      return valid.sort(
        (a, b) =>
          Date.parse(b.contributions.observedAt) -
          Date.parse(a.contributions.observedAt),
      )[0];
  }
  // Exactly the same fallback as the portfolio's offline build. No blending.
  return { contributions: await loadSnapshot(false) };
}
export async function materialize(work, values) {
  if (!values.profile) return;
  for (const name of Object.keys(readers)) {
    const dir = join(work, 'src', name);
    await assertPrivateDirectory(work, dir);
    await writeFile(join(dir, 'live.json'), encode(values[name]), { flag: 'wx' });
  }
}
// Only verified public observations persist. No drafts or uploaded media.
export async function cacheObservation(values) {
  await ensureCache();
  const bytes = Buffer.from(encode(values));
  if (bytes.length > 16 * 1024 * 1024) throw Error('Observation is too large.');
  const next = join(cache, randomUUID() + '.tmp');
  const handle = await open(next, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(bytes);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(next, join(cache, saved));
  } catch (error) {
    await unlink(next);
    throw error;
  }
}
