// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { readdir } from 'node:fs/promises';
import { screenshotManifest, validateScreenshots } from './screenshots';
export {
  sha256,
  gitBlobSha,
  screenshotFacts,
  screenshotPixelLimit,
} from './screenshots';
import provenance from '@/content/provenance.json';
import { invitation, railwayLayers } from '@/engineering/build/media';
import { depthMask } from '@/shared/painting-depth';
import { projectSelections } from './definition';

export const projectMediaDirectory = 'src/assets/project-screenshots';
export const lazyImageBudget = 1360 * 1024;
export const imageExtension = /\.(?:avif|gif|ico|jpe?g|png|svg|webp)$/i;

export const projectScreenshots = screenshotManifest.parse(
  provenance.project_screenshots,
);
export const selectedScreenshotNames = projectSelections.screenshots;
export const publicArtwork = [
  provenance.artwork,
  ...provenance.artwork.delivery.renditions,
];
const publicImages = new Set(
  [
    ...publicArtwork,
    provenance.profile_avatar,
    depthMask,
    invitation,
    ...railwayLayers,
  ].map(({ file }) => file),
);

export async function validatePublicImages(publicDirectory = 'public/media') {
  const unreferenced = (await readdir(publicDirectory)).find(
    (file) => imageExtension.test(file) && !publicImages.has(file),
  );
  if (unreferenced)
    throw new Error(
      `Unreferenced public image: ${unreferenced}. Keep project originals in ${projectMediaDirectory}.`,
    );
}

/**
 * Validate every manifest entry before exposing selected screenshots.
 * @param shotsDirectory - Originals and derivatives, or the frozen visual equivalents.
 * @param publicDirectory - Separate public tree checked for unexpected images.
 * @returns Verified delivery bytes keyed by filename for selected screenshots only.
 * @throws If inventory, provenance, file identity or decoded metadata disagree.
 */
export async function validateProjectMedia(
  manifest = projectScreenshots,
  shotsDirectory = projectMediaDirectory,
  publicDirectory = 'public/media',
) {
  const files = await validateScreenshots(
    manifest,
    selectedScreenshotNames,
    shotsDirectory,
  );
  await validatePublicImages(publicDirectory);
  return files;
}
