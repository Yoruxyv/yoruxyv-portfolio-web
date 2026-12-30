// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { languages, locales, type Locale } from '#portfolio-locales';

/**
 * Normalize the canonical directory URL. Reject non-HTTPS origins, credentials,
 * queries and fragments before composing public metadata.
 */
export function canonicalHome(
  value = process.env.PORTFOLIO_CANONICAL_URL ?? 'https://yoruxyv.dev/',
) {
  const home = URL.parse(value);
  if (
    !home ||
    home.protocol !== 'https:' ||
    home.username ||
    home.password ||
    home.href.includes('?') ||
    home.href.includes('#')
  ) {
    throw new Error(
      'PORTFOLIO_CANONICAL_URL must be an HTTPS URL without credentials, a query or a fragment.',
    );
  }
  home.pathname = home.pathname.replace(/\/*$/, '/');
  return home;
}

/** Prefer the configured deployment prefix and fall back to the canonical path. */
export function releaseBase() {
  return process.env.PORTFOLIO_BASE ?? canonicalHome().pathname;
}

export const cvPath = 'documents/Hans-Valerie-CV.pdf';
export const cvFile = cvPath.slice(cvPath.lastIndexOf('/') + 1);

export const socialImage = {
  file: 'social-card.jpg',
  version: '2',
  width: 1200,
  height: 630,
} as const;

/** Preserve the original English card URL and derive other filenames from locale paths. */
export function socialImageFor(locale: Locale) {
  return {
    ...socialImage,
    file:
      locale === 'en'
        ? socialImage.file
        : `social-card-${locales[locale].path.slice(0, -1)}.jpg`,
  };
}

export const localizedPages = languages.map((locale) => ({
  locale,
  path: locales[locale].path,
  file: locales[locale].path + 'index.html',
  image: socialImageFor(locale).file,
}));

function sectionPages(section: string) {
  return localizedPages.map(({ locale, path, image }) => ({
    locale,
    path: path + section + '/',
    file: path + section + '/index.html',
    image,
  }));
}
export const engineeringPages = sectionPages('engineering');
export const privacyPages = sectionPages('privacy');
// Recovery documents are error responses, outside canonical URLs and the sitemap.
export const missingSection = 'lost/';
export const missingPages = localizedPages.map(({ locale, path: prefix }) => ({
  locale,
  prefix,
  path: prefix + missingSection,
  file: prefix + missingSection + 'index.html',
}));
export const pageGroups = [localizedPages, engineeringPages, privacyPages];
export const sitePages = pageGroups.flat();

/** Resolve locale routes relative to the canonical home directory. */
export function localizedUrls(
  home = canonicalHome(),
  pages: typeof sitePages = localizedPages,
) {
  return pages.map((page) => ({
    ...page,
    url: new URL(page.path, home).href,
  }));
}
