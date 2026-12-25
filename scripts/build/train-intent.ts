// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import { localizedPages } from '#portfolio-site';

/** Pin the optional fetch to the actual Train chunk before inventory capture.
 * The module import itself remains a literal edge in the client graph. */
export function trainIntent(): AstroIntegration {
  return {
    name: 'train-intent',
    hooks: {
      'astro:build:done'({ dir }) {
        const root = fileURLToPath(dir);
        const assets = join(root, '_astro');
        const names = readdirSync(assets).filter((name) =>
          /^train\.[\w-]{8}\.js$/.test(name),
        );
        const [name] = names;
        if (!name || names.length !== 1) throw Error('Expected one Train module');
        const hash = createHash('sha256')
          .update(readFileSync(join(assets, name)))
          .digest('base64');
        for (const { file } of localizedPages) {
          const page = join(root, file);
          const html = readFileSync(page, 'utf8');
          const target =
            /id="train-dialog"[^>]*?data-scene="([^"]*\/_astro\/)train\.[\w-]{8}\.txt"/g;
          if ([...html.matchAll(target)].length !== 1)
            throw Error('Expected one Train shell');
          writeFileSync(
            page,
            html.replace(
              target,
              (match: string, path: string) =>
                match +
                ' data-prepare="' +
                path +
                name +
                '" data-prepare-integrity="sha256-' +
                hash +
                '"',
            ),
          );
        }
      },
    },
  };
}
