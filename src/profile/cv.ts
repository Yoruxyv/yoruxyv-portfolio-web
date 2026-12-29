// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { DefaultTreeAdapterTypes } from 'parse5';
import type { Locale } from '@/i18n/locales';
// The performance contract also runs directly in Playwright's Node ESM process.
import en from '@/i18n/locales/en/experience.json' with { type: 'json' };
import id from '@/i18n/locales/id/experience.json' with { type: 'json' };
import zh from '@/i18n/locales/zh/experience.json' with { type: 'json' };
import { cvFile, cvPath } from '@/seo/site';

export const cvByteLimit = 128 * 1024;

/** Bound the input before reading it. The separate structural check parses these same bytes. */
export function readCvSource(source = 'public'): Buffer {
  const file = join(source, cvPath);
  for (const path of [source, dirname(file)]) {
    if (!lstatSync(path, { throwIfNoEntry: false })?.isDirectory())
      throw new Error('The CV requires regular directories, without symbolic links.');
  }
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile()) throw new Error('Missing CV or non-regular PDF file.');
  if (stat.size > cvByteLimit) throw new Error('CV exceeds 128 KiB.');
  const bytes = readFileSync(file);
  if (
    bytes.length !== stat.size ||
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
