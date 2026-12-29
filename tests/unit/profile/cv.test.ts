// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { createHash } from 'node:crypto';
import {
  constants,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parse } from 'parse5';
import { expect, it, onTestFinished, vi } from 'vitest';
import { nodes } from '../../../scripts/build/check-links';
import { translate } from '@/i18n/index';
import { languages } from '@/i18n/locales';
import { checkCvActions, cvByteLimit, readCvSource, verifyCv } from '@/profile/cv';
import { cvFile, cvPath } from '@/seo/site';

vi.mock('node:fs', async (original) => {
  const fs = await original<{
    lstatSync: typeof lstatSync;
    readSync: typeof readSync;
  }>();
  return { ...fs, lstatSync: vi.fn(fs.lstatSync), readSync: vi.fn(fs.readSync) };
});

// Only the envelope is exercised here. Structural checks use a separate PDF parser.
const fixture = '%PDF-1.7\nSample only\n%%EOF\n';
function sandbox() {
  const root = mkdtempSync(join(tmpdir(), 'portfolio-cv-'));
  onTestFinished(() => {
    rmSync(root, { recursive: true, force: true });
  });
  const source = join(root, 'public');
  const dist = join(root, 'dist');
  for (const directory of [source, dist])
    mkdirSync(dirname(join(directory, cvPath)), { recursive: true });
  return { source, dist };
}

it('binds the exact static copy to a computed digest, including the size boundary', () => {
  const { source, dist } = sandbox();
  const sample = '%PDF-1.7\n'.padEnd(cvByteLimit - 5, ' ') + '%%EOF';
  writeFileSync(join(source, cvPath), sample);
  writeFileSync(join(dist, cvPath), sample);
  expect(verifyCv(dist, source)).toEqual({
    bytes: 128 * 1024,
    sha256: createHash('sha256').update(sample).digest('hex'),
  });
  writeFileSync(join(source, cvPath), sample + '\n');
  expect(() => readCvSource(source)).toThrow('128 KiB');
});

it('requires both regular files and rejects replacement even with valid markers', () => {
  const { source, dist } = sandbox();
  expect(() => verifyCv(dist, source)).toThrow('Missing CV');
  writeFileSync(join(source, cvPath), fixture);
  expect(() => verifyCv(dist, source)).toThrow('Missing CV');
  writeFileSync(join(dist, cvPath), fixture.replace('Sample', 'Edited'));
  expect(() => verifyCv(dist, source)).toThrow('differs');
});

it('rejects directories and symbolic links in place of the static PDF', () => {
  const { source, dist } = sandbox();
  mkdirSync(join(source, cvPath));
  expect(() => readCvSource(source)).toThrow('non-regular');
  // Creating a real symlink can require privileges on Windows. Return its lstat
  // mode over a valid file so following the target instead would wrongly pass.
  const file = join(dist, cvPath);
  writeFileSync(file, fixture);
  const link = statSync(file, { bigint: true });
  link.mode = BigInt(constants.S_IFLNK);
  expect(link.isSymbolicLink()).toBe(true);
  vi.mocked(lstatSync).withImplementation(
    (path) => (path === file ? link : statSync(path, { bigint: true })),
    () => {
      expect(() => readCvSource(dist)).toThrow('non-regular');
    },
  );
});

it('rejects a different file at the same path and size changes during the read', () => {
  const { source, dist } = sandbox();
  const file = join(source, cvPath);
  const other = join(dist, cvPath);
  writeFileSync(file, fixture);
  writeFileSync(other, fixture);
  vi.mocked(lstatSync).withImplementation(
    (path) => statSync(path === file ? other : path, { bigint: true }),
    () => {
      expect(() => readCvSource(source)).toThrow('non-regular');
    },
  );
  vi.mocked(readSync).mockReturnValueOnce(fixture.length + 1);
  expect(() => readCvSource(source)).toThrow('changed while reading');
  expect(readCvSource(source).toString()).toBe(fixture);
});

it('rejects malformed headers and truncated or appended content', () => {
  const { source } = sandbox();
  for (const bad of ['', 'PK\n%%EOF', '%PDF-1.7\n', fixture + 'appended']) {
    writeFileSync(join(source, cvPath), bad);
    expect(() => readCvSource(source)).toThrow('PDF header or end marker');
  }
});

it.each(languages)(
  'only accepts native localized CV actions without preloading in %s',
  (locale) => {
    const base = '/preview/site/';
    const url = base + cvPath;
    const view = `<a href="${url}" target="_blank" rel="noopener noreferrer" aria-label="${translate(locale, 'experience.viewCvLabel')}">View</a>`;
    const download = `<a href="${url}" download="${cvFile}" aria-label="${translate(locale, 'experience.downloadCvLabel')}">Save</a>`;
    const actions = `<section id="about"><p id="cv">${view}${download}</p></section>`;
    checkCvActions(nodes(parse(actions)), base, locale);
    for (const bad of [
      actions.replace(view, ''),
      actions.replace(download, ''),
      actions.replace(url, '/' + cvPath),
      actions.replace('noopener noreferrer', 'noopener'),
      actions.replace('download="' + cvFile + '"', 'download="other.pdf"'),
      actions.replace('aria-label', 'title'),
      actions.replace('id="about"', 'id="elsewhere"'),
      `<template>${actions}</template>`,
      `<base href="https://other.example/">` + actions,
      `<link rel="preload" href="${url}" as="fetch">` + actions,
      `<link rel="prefetch" href="${cvPath}?cache=1">` + actions,
      actions + view,
    ]) {
      expect(() => {
        checkCvActions(nodes(parse(bad)), base, locale);
      }).toThrow('CV');
    }
  },
);
