// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { writeFileSync } from 'node:fs';
import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
} from '@playwright/test/reporter';

export const browserShards = [
  'chromium-1',
  'chromium-2',
  'chromium-3',
  'chromium-4',
  'compatibility-1',
  'compatibility-2',
  'compatibility-3',
  'compatibility-4',
] as const;

/** Unfiltered discovery sets neither variable. Never infer a missing shard part. */
export function shardName(group?: string, part?: string) {
  if (group === undefined && part === undefined) return null;
  const name = browserShards.find((id) => id === `${group ?? ''}-${part ?? ''}`);
  if (!name) throw new Error('Unknown browser shard');
  return name;
}

/**
 * Write discovery or execution evidence keyed by project-specific Playwright IDs.
 * Keep traces, screenshots and error details on their originating runner.
 */
export default class InventoryReporter implements Reporter {
  private suite?: Suite;

  onBegin(_config: FullConfig, suite: Suite) {
    this.suite = suite;
  }

  onEnd(result: FullResult) {
    if (!this.suite) throw new Error('Missing Playwright suite');
    const shard = shardName(
      process.env.PORTFOLIO_BROWSER_GROUP,
      process.env.PORTFOLIO_BROWSER_PART,
    );
    const tests = this.suite.allTests().map((test) => ({
      id: test.id,
      title: test.titlePath().slice(1),
      status: test.results[0]?.status,
      duration: test.results[0]?.duration,
      attempts: test.results.length,
    }));
    writeFileSync(
      `playwright-${shard ?? 'inventory'}.json`,
      JSON.stringify({
        shard,
        status: result.status,
        tests,
        run: process.env.GITHUB_RUN_ID,
        attempt: Number(process.env.GITHUB_RUN_ATTEMPT),
        revision: process.env.PORTFOLIO_SOURCE_REVISION,
        build: process.env.BUILD_SHA,
      }),
    );
  }
}
