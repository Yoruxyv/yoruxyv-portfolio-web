// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { createHash } from 'node:crypto';
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import type { DefaultTreeAdapterTypes } from 'parse5';
import type { Locale } from '@/i18n/locales';
// The performance contract also runs directly in Playwright's Node ESM process.
import en from '@/i18n/locales/en/experience.json' with { type: 'json' };
import id from '@/i18n/locales/id/experience.json' with { type: 'json' };
import zh from '@/i18n/locales/zh/experience.json' with { type: 'json' };
import { cvFile, cvPath } from '@/seo/site';

export const cvByteLimit = 128 * 1024;

const invalidFile = 'Missing CV or non-regular PDF file.';

function openCv(file: string) {
  try {
    // O_NOFOLLOW is unavailable on Windows. Verify the opened file's identity below too.
    return openSync(
      file,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
  } catch {
    throw new Error(invalidFile);
  }
}

function readDocument(source: string, file: string, descriptor: number) {
  for (const path of [source, dirname(file)]) {
    if (!lstatSync(path, { throwIfNoEntry: false })?.isDirectory())
      throw new Error('The CV requires regular directories, without symbolic links.');
  }
  // NTFS file IDs can exceed Number.MAX_SAFE_INTEGER.
  const stat = fstatSync(descriptor, { bigint: true });
  const entry = lstatSync(file, { throwIfNoEntry: false, bigint: true });
  if (
    !stat.isFile() ||
    !entry?.isFile() ||
    stat.dev !== entry.dev ||
    stat.ino !== entry.ino
  )
    throw new Error(invalidFile);
  if (stat.size > cvByteLimit) throw new Error('CV exceeds 128 KiB.');
  // A bounded read from the same handle also rejects growth after the size check.
  const size = Number(stat.size);
  const buffer = Buffer.alloc(size + 1);
  const length = readSync(descriptor, buffer);
  if (length !== size) throw new Error('CV changed while reading.');
  return buffer.subarray(0, length);
}

/** The separate structural check parses these same bytes. */
export function readCvSource(source = 'public'): Buffer {
  const file = join(source, cvPath);
  const descriptor = openCv(file);
  let bytes: Buffer;
  try {
    bytes = readDocument(source, file, descriptor);
  } finally {
    closeSync(descriptor);
  }
  if (
    !/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(bytes.toString('latin1', 0, 9)) ||
    !/%%EOF[\t\n\r ]*$/.test(bytes.subarray(-1024).toString('latin1'))
  )
    throw new Error('Invalid CV PDF header or end marker.');
  return bytes;
}

/** Retain only public build metadata. Never interpolate document bytes into an error. */
export function verifyCv(directory = 'dist', source = 'public') {
  const original = readCvSource(source);
  if (!readCvSource(directory).equals(original))
    throw new Error('The built CV differs from the public PDF.');
  return {
    bytes: original.length,
    sha256: createHash('sha256').update(original).digest('hex'),
  };
}

type Element = DefaultTreeAdapterTypes.Element;
const attr = (node: Element, name: string) =>
  node.attrs.find((attribute) => attribute.name === name)?.value;

function loadsPdf(node: Element) {
  return (
    node.tagName !== 'a' &&
    node.attrs.some(
      ({ name, value }) =>
        ['href', 'src', 'srcset', 'imagesrcset', 'data'].includes(name) &&
        /\.pdf(?:[?#,\s]|$)/i.test(value),
    )
  );
}

// Parsed template contents belong to a document fragment, not to the page.
function inAbout(node: Element) {
  let about = false;
  let ancestor = node.parentNode;
  while (ancestor && 'attrs' in ancestor) {
    if (attr(ancestor, 'id') === 'about') about = true;
    ancestor = ancestor.parentNode;
  }
  return about && ancestor?.nodeName === '#document';
}

/** Match the two native controls in the localized About section before publication. */
export function checkCvActions(elements: Element[], base: string, locale: Locale) {
  const url = base + cvPath;
  const labels = { en, id, 'zh-Hans': zh }[locale];
  const area = elements.find((node) => attr(node, 'id') === 'cv');
  const actions = elements.filter((node) => attr(node, 'href') === url);
  const [view, download] = actions;
  if (
    !area ||
    !inAbout(area) ||
    !view ||
    !download ||
    actions.length !== 2 ||
    actions.some((node) => node.tagName !== 'a' || node.parentNode !== area) ||
    elements.some((node) => node.tagName === 'base' || loadsPdf(node))
  )
    throw new Error(locale + ': Expected two native CV links without a preload.');
  if (
    attr(view, 'target') !== '_blank' ||
    attr(view, 'rel') !== 'noopener noreferrer' ||
    attr(view, 'download') !== undefined ||
    attr(view, 'aria-label') !== labels.viewCvLabel ||
    attr(download, 'target') !== undefined ||
    attr(download, 'download') !== cvFile ||
    attr(download, 'aria-label') !== labels.downloadCvLabel
  )
    throw new Error(locale + ': Invalid CV view or download action.');
}
