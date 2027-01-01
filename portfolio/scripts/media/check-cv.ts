// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readCvSource } from '@/profile/cv';
import { cvPath } from '@/seo/site';

// Ignore rules protect ordinary edits. Also reject force-added application
// documents in CI, including files outside the static output.
if (process.env.GITHUB_ACTIONS === 'true') {
  const documents = execFileSync(
    'git',
    ['-C', '..', 'ls-files', '-z', '--', ':(icase)*.pdf', ':(icase)*.docx'],
    { encoding: 'utf8' },
  );
  if (documents !== 'portfolio/public/' + cvPath + '\0')
    throw new Error('Only the canonical public CV may be tracked as a PDF or DOCX.');
}

// Validate the same bounded bytes we fingerprint. Never pass document text,
// parser warnings, or link destinations through to the runner's logs.
const pdf = readCvSource();
const result = spawnSync(
  process.platform === 'win32' ? 'python' : 'python3',
  ['-I', '-B', 'scripts/media/check_cv.py'],
  {
    input: pdf,
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 4096,
    timeout: 12_000,
  },
);
if (result.error || result.status !== 0) {
  const message = result.error ? '' : result.stdout.trim();
  throw new Error(
    message.startsWith('CV check: ')
      ? message
      : 'CV reader failed. Check Python, the pinned parser and the PDF. See docs/cv.md.',
  );
}
console.log(result.stdout.trim());
console.log(
  'CV bytes',
  pdf.length,
  'SHA-256',
  createHash('sha256').update(pdf).digest('hex'),
);
