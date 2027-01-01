// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
import { fileURLToPath } from 'node:url';
import { register } from 'tsx/esm/api';

// Read portfolio-owned TypeScript contracts using the portfolio's own aliases.
register({
  tsconfig: fileURLToPath(new URL('../../../portfolio/tsconfig.json', import.meta.url)),
});
