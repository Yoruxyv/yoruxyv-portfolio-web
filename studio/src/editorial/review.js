// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
import { z } from 'zod';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { createModel } from '../client/model.js';
import { missingPulls, validateDraft as validateShape } from '../client/validate.js';
import { validateDraft } from '../../../portfolio/scripts/content/validate-draft.ts';
import { projectMediaDirectory } from '../../../portfolio/src/projects/media.ts';
import { screenshotFacts } from '../../../portfolio/src/projects/screenshots.ts';
import { portfolio } from '../server/workspace.js';
import { folder } from './data.js';
import { projectDraft } from './project.js';

function diff(changes, file, before, after, path = '') {
  if (isDeepStrictEqual(before, after)) return;
  if (before && after && typeof before === 'object' && typeof after === 'object') {
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      const segment = key.replaceAll('~', '~0').replaceAll('/', '~1');
      diff(changes, file, before[key], after[key], path + '/' + segment);
    }
  } else changes.push({ file: 'portfolio/src/' + file + '.json', path, before, after });
}
export function differences(source, next) {
  const changes = [];
  for (const key of ['profile', 'projects', 'stories'])
    diff(changes, 'content/' + key, source[key], next[key]);
  for (const [locale, domains] of Object.entries(source.translations)) {
    for (const [domain, entries] of Object.entries(domains))
      diff(
        changes,
        'i18n/locales/' + folder(locale) + '/' + domain,
        entries,
        next.translations[locale][domain],
      );
  }
  return changes;
}

async function inspectMedia(draft, images, model) {
  const issues = [];
  const used = new Set(draft.projects.flatMap((p) => p.shots.map((s) => s.asset)));
  const newIds = [...used].filter((id) => !model.assets.has(id));
  if (
    newIds.some((id) => !/^img-[\da-f-]{12}$/.test(id)) ||
    Object.keys(images).some((id) => !newIds.includes(id))
  )
    throw Error('Invalid media set.');
  for (const id of newIds) {
    try {
      const bytes = Buffer.from(images[id], 'base64');
      if (bytes.toString('base64') !== images[id])
        throw Error('Invalid encoded image.');
      const facts = await screenshotFacts(bytes);
      model.assets.set(id, facts);
      issues.push(
        `${id} · ${facts.format} ${facts.width} × ${facts.height}, ${facts.bytes} bytes, SHA-256 ${facts.sha256}. Preview only. Source, rights, path and provenance are required before a media diff can be proposed.`,
      );
    } catch {
      issues.push(
        id +
          ' · Missing or unsupported media. Choose a single PNG or WebP within the pixel limit.',
      );
    }
  }
  return issues;
}

const request = z.strictObject({
  version: z.uuid(),
  draft: z.looseObject({
    projects: z
      .array(z.object({ shots: z.array(z.object({ asset: z.string() })).max(1) }))
      .max(128),
    stories: z.record(z.string(), z.unknown()),
  }),
  images: z.record(z.string().regex(/^img-[\da-f-]{12}$/), z.string()),
  sources: z
    .array(
      z.strictObject({
        slug: z.string().max(256),
        number: z.number().int().positive(),
        day: z.iso.date(),
      }),
    )
    .max(4096)
    .optional(),
});
export async function review(bundle, payload) {
  request.parse(payload);
  const { draft, images, version, sources } = payload;
  if (version !== bundle.data.built) throw Error('Unknown draft version.');
  const model = createModel(bundle.data);
  const missing = sources ? missingPulls(model, draft, sources) : {};
  Object.assign(model.pulls, missing);
  const ids = new Set(
    draft.projects
      .flatMap((p) => p.shots.map((s) => s.asset))
      .filter((id) => !model.assets.has(id)),
  );
  validateShape(draft, model, ids);
  const { proposed, issues } = projectDraft(bundle.source, draft, model);
  if (Object.keys(missing).length)
    issues.push(
      'A draft references unavailable GitHub records. Restore a verified observation before using those stories.',
    );
  issues.push(...(await inspectMedia(draft, images, model)));
  const blocked = model.issues(draft).filter((item) => item.level === 'block');
  try {
    await validateDraft(proposed, join(portfolio, projectMediaDirectory));
  } catch (error) {
    // Show only schema messages, never filesystem diagnostics or local paths.
    const messages = error.message
      .split('\n')
      .filter(
        (line) =>
          /^src\/content\/[\w-]+\.json · |^(?:Unknown translation|Translation |Invalid translation)/.test(
            line,
          ) && !line.includes(portfolio),
      )
      .slice(0, 12);
    issues.push(
      ...(messages.length
        ? messages
        : [
            'Portfolio validation failed. Check the proposed fields, translation structure and media provenance.',
          ]),
    );
  }
  return {
    valid: !issues.length && !blocked.length,
    issues,
    changes: differences(bundle.source, proposed),
  };
}
