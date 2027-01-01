// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { existsSync, realpathSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';

/** Check resolved module paths, including aliases and linked workspace packages. */
export function isStudioModule(project: string, id: string) {
  const file = id.split(/[?#]/, 1)[0];
  if (!file || !isAbsolute(file)) return false;
  const sibling = resolve(project, '../studio');
  const inside = (target: string) => {
    const path = relative(sibling, target);
    return !isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep);
  };
  return inside(file) || (existsSync(file) && inside(realpathSync.native(file)));
}
