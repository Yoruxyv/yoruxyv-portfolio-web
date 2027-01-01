// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { describe, expect, it } from 'vitest';
import { projectScreenshots, validateProjectMedia } from '@/projects/media';

const fixture = projectScreenshots[0];
if (!fixture) throw new Error('Expected project screenshot fixtures.');

describe('project screenshot integrity', () => {
  it('validates the selected filenames and preserved lossless derivative', async () => {
    const output = await validateProjectMedia();
    expect(output.get('pangankita.webp')?.length).toBeLessThan(400_000);
    expect(output.has('pangankita.png')).toBe(false);
    expect(output.get('repoditor.webp')?.length).toBeLessThan(32_000);
    expect(output.has('repoditor.png')).toBe(false);
    expect(output.has('tachyron.webp')).toBe(false);
    expect(projectScreenshots.find((item) => item.name === 'tachyron')?.file).toBe(
      'tachyron.webp',
    );
    for (const name of ['semantix', 'folio-parade']) {
      expect(output.has(name + '.webp')).toBe(true);
      expect(output.has(name + '.png')).toBe(false);
    }
  });

  it.each([
    [{ width: 1 }, /width: recorded 1/],
    [{ format: 'PNG' as const }, /format: recorded PNG/],
    [{ bytes: 1 }, /Byte count or SHA-256/],
    [{ sha256: '0'.repeat(64) }, /Byte count or SHA-256/],
    [{ file: 'Tachyron.webp' }, /wrong filename case/],
    [{ source_git_blob_sha: '0'.repeat(40) }, /recorded Git blob/],
  ])('rejects false screenshot metadata (%o)', async (changes, diagnostic) => {
    await expect(validateProjectMedia([{ ...fixture, ...changes }])).rejects.toThrow(
      diagnostic,
    );
  });
});
