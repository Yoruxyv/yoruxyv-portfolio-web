// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import { loadActivity } from '@/activity/load';
import { repositoryUrl, snapshotSchema, summarize } from '@/contributions/model';
import { chapters, storyCopy } from '@/engineering/build/copy';
import { categoryLabel } from '@/i18n/index';
import { checkCvActions, verifyCv } from '@/profile/cv';
import { loadProfile } from '@/profile/load';
import { avatarPath } from '@/profile/snapshot';
import {
  engineeringPages,
  localizedPages,
  missingPages,
  privacyPages,
  releaseBase,
} from '@/seo/site';
import { nodes } from './check-links';
import { siteBase } from './site-base';

const snapshotBytes = await readFile('src/contributions/live.json');
const snapshot = snapshotSchema.parse(JSON.parse(snapshotBytes.toString('utf8')));
assert.equal(snapshot.source, 'github');
const profile = await loadProfile(true);
const activity = await loadActivity(true);
assert(profile && activity);

const projectById = new Map(
  profile.repositories.map((entry) => [entry.id, entry.slug]),
);
const expectedActivity = activity.items.map((item) => {
  const name = item.personal
    ? `${profile.profile.login}/${item.personal.name}`
    : projectById.get(item.repositoryId);
  assert(name);
  return `https://github.com/${name}/pull/${item.number}`;
});
const summary = summarize(snapshot.repositories);
const attr = (node: DefaultTreeAdapterTypes.Element, name: string) =>
  node.attrs.find((entry) => entry.name === name)?.value;
const text = (element: DefaultTreeAdapterTypes.Element) =>
  element.childNodes
    .map((node) => ('value' in node ? node.value : ''))
    .join('')
    .trim();
const hasClass = (node: DefaultTreeAdapterTypes.Element, name: string) =>
  attr(node, 'class')?.split(' ').includes(name);
const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const pageSha256: Record<string, string> = {};
const missingSha256: Record<string, string> = {};
const base = siteBase(releaseBase());

async function documentFor(file: string, locale: string, digests = pageSha256) {
  const html = await readFile(join('dist', file));
  const elements = nodes(parse(html.toString('utf8')));
  const document = elements.find((element) => element.tagName === 'html');
  assert(document);
  assert.equal(attr(document, 'lang'), locale);
  digests[file] = digest(html);
  return elements;
}

// These documents are editorial. Verify their own language and chapters before
// handing their byte digests to the same packaging check as the homepages.
for (const { file, locale } of engineeringPages) {
  const elements = await documentFor(file, locale);
  const title = elements.find((node) => node.tagName === 'h1');
  assert(title);
  assert.equal(text(title), storyCopy(locale).title);
  assert.deepEqual(
    elements
      .filter((node) => node.tagName === 'section' && hasClass(node, 'story'))
      .map((node) => attr(node, 'id')),
    chapters,
    `${locale}: Render every Engineering story in reading order`,
  );
}

for (const { file, locale } of privacyPages) {
  const elements = await documentFor(file, locale);
  assert(elements.some((element) => element.tagName === 'h1'));
  assert(!elements.some((element) => element.tagName === 'script'));
}
// Error documents have their own digests. They must never register as 200 links.
for (const { file, locale } of missingPages) {
  const elements = await documentFor(file, locale, missingSha256);
  assert(elements.some((element) => element.tagName === 'h1'));
  assert(
    !elements.some((element) =>
      ['script', 'audio', 'video', 'canvas'].includes(element.tagName),
    ),
  );
}
for (const { file, locale } of localizedPages) {
  const elements = await documentFor(file, locale);
  checkCvActions(elements, base, locale);
  const avatar = elements.find((node) => hasClass(node, 'profile-photo'));
  assert(
    avatar && attr(avatar, 'src')?.endsWith('/' + avatarPath(profile.avatar.sha256)),
    `${locale}: The build must render the locally synchronized avatar`,
  );
  const activityEntries = elements.filter(
    (node) => attr(node, 'data-recent-merge') !== undefined,
  );
  const activityLinks = activityEntries.map((node) => attr(node, 'href'));
  assert.deepEqual(
    activityLinks,
    expectedActivity,
    `${locale}: Render the observed public merges`,
  );
  activityEntries.forEach((entry, index) => {
    const personal = activity.items[index]?.personal;
    if (!personal) return;
    const label = nodes(entry).find((node) => node.tagName === 'strong');
    assert(label);
    assert.equal(text(label), personal.name);
  });
  const expected = snapshot.repositories
    .flatMap((repo) =>
      repo.pulls.map((pull) => [
        `${repositoryUrl(repo)}/pull/${pull.number}`,
        pull.categories.join(' '),
        pull.categories.map((category) => categoryLabel(locale, category)).join(' '),
      ]),
    )
    .sort();
  const rendered = elements
    .filter((row) => hasClass(row, 'pr-row'))
    .map((row) => {
      const children = nodes(row);
      const link = children.find((child) => hasClass(child, 'pr-title'));
      const labels = children.filter((child) => hasClass(child, 'tag')).map(text);
      return [
        link && attr(link, 'href'),
        attr(row, 'data-categories'),
        labels.join(' '),
      ];
    })
    .sort();
  assert.deepEqual(
    rendered,
    expected,
    `${locale}: Reconcile PR identities, category keys and visible labels`,
  );
  const renderedCounts = elements
    .filter((element) => element.tagName === 'button' && attr(element, 'data-category'))
    .map((button) => {
      const count = nodes(button).find((child) => hasClass(child, 'filter-count'));
      return [attr(button, 'data-category'), count && text(count)];
    })
    .sort();
  assert.deepEqual(
    renderedCounts,
    Object.entries(summary.counts)
      .map(([key, count]) => [key, count.toLocaleString(locale)])
      .sort(),
    `${locale}: Reconcile archive filter counts with the observed categories`,
  );
}

console.log(
  JSON.stringify({
    cvSha256: verifyCv().sha256,
    ...summary,
    activityCount: activity.items.length,
    contributionsObservedAt: snapshot.observedAt,
    activityObservedAt: activity.observedAt,
    profileObservedAt: profile.observedAt,
    avatarSha256: profile.avatar.sha256,
    pageSha256,
    missingSha256,
    snapshotSha256: digest(snapshotBytes),
  }),
);
