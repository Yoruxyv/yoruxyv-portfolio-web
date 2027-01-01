// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { base64, ingest, release, referencedMedia } from './media.js';
import { assert, validateDraft, missingPulls, sourceIdentities } from './validate.js';
export { missingPulls } from './validate.js';
const storageKey = 'portfolio-studio:checkpoint:v1';
const limit = 3 * 1024 * 1024;
export function saved() {
  try {
    return sessionStorage.getItem(storageKey);
  } catch {
    return null;
  }
}
export function forget() {
  try {
    sessionStorage.removeItem(storageKey);
    return true;
  } catch {
    return false;
  }
}

export async function keep(data, draft, model, stillCurrent) {
  const files = [];
  let bytes = 0;
  for (const a of referencedMedia(model.assets, draft)) {
    bytes += 4 * Math.ceil(a.bytes / 3);
    if (bytes > limit) throw Error('Checkpoint too large.');
    files.push({
      id: a.id,
      bytes: await base64(a.blob),
      name: a.file,
      lossy: !!a.lossy,
    });
  }
  // Preserve only enough identity to recover an unavailable draft after a refresh.
  const sources = sourceIdentities(draft, model);
  const content = JSON.stringify({ revision: data.revision, draft, files, sources });
  if (new Blob([content]).size > limit) throw Error('Checkpoint too large.');
  if (!stillCurrent()) return false;
  sessionStorage.setItem(storageKey, content);
  return true;
}

export async function restore(data, model, stillCurrent) {
  const raw = saved();
  assert(raw && new Blob([raw]).size <= limit);
  const { revision, draft, files, sources = [] } = JSON.parse(raw);
  assert(
    revision === data.revision &&
      Array.isArray(files) &&
      files.length <= draft.projects.length,
  );
  const ids = new Set(files.map((f) => f.id));
  assert(ids.size === files.length);
  const missing = missingPulls(model, draft, sources);
  validateDraft(draft, { ...model, pulls: { ...model.pulls, ...missing } }, ids);
  const imported = [];
  try {
    for (const f of files) {
      assert(
        /^img-[\da-f-]{12}$/.test(f.id) &&
          typeof f.name === 'string' &&
          f.name.length <= 240 &&
          typeof f.bytes === 'string' &&
          typeof f.lossy === 'boolean',
      );
      assert(draft.projects.some((p) => p.shots.some((s) => s.asset === f.id)));
      const bytes = Uint8Array.from(atob(f.bytes), (c) => c.charCodeAt(0));
      const image = await ingest(new File([bytes], f.name), data.limits.pixels);
      image.lossy = f.lossy;
      // Fresh IDs prevent a checkpoint from replacing a blob still used by undo.
      for (const p of draft.projects)
        for (const s of p.shots) if (s.asset === f.id) s.asset = image.id;
      imported.push(image);
    }
    assert(stillCurrent());
    const existing = [...model.assets.values()].filter((a) => !a.original);
    assert(
      [...existing, ...imported].reduce((n, a) => n + a.bytes, 0) <= 64 * 1024 * 1024,
    );
    Object.assign(model.pulls, missing);
    for (const image of imported) model.assets.set(image.id, image);
    return draft;
  } catch (err) {
    imported.forEach(release);
    throw err;
  }
}
