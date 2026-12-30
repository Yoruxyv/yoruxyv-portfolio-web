# README showcase

[README showcase](../../.github/workflows/readme-showcase.yml) is a separate consumer of the [verified production release](verification-and-release.md). The portfolio owns both images. The website and profile repository have no generation code. The [implementation and tests](../../scripts/showcase/) run under Node 24. They use CommonJS so the planner, tests and writer can run directly with built-in modules before any package installation.

## Review and activation

1. For owner-authored PRs in this repository, [Quality](../../.github/workflows/quality.yml) calls the [read-only Windows capture](../../.github/workflows/showcase-capture.yml) when the showcase scripts or either showcase workflow changes. It uses the latest production release, even when the PR has its own staging artifact. After merge, the owner can also dispatch **preview** on `main`. Inspect the summary, the manifest and both images in the two-day `showcase-pair-<attempt>` artifact. Inspect native playback at README width and the still with reduced motion.
2. **Publication is off by default.** Only after review and explicit maintainer approval, set the repository variable `SHOWCASE_PUBLISH` to `enabled` and have the owner dispatch **initialize** on `main`. This action refuses to replace an existing ref. Regular runs and **refresh** refuse to create a missing ref. No personal access token or cross-repository secret is needed.
3. Before updating any README, verify anonymous HTTP 200 responses, `image/webp`, the manifest hashes and both motion preferences on GitHub itself. Use a temporary review rendering in GitHub Markdown and check signed-out behavior, the destination link, alt text and animation. Confirm that the generated ref triggered neither a Quality run nor a Vercel preview. Check the two stable URLs again after a refresh. Raw CDN, GitHub proxy and browser caches may refresh at different times. An origin ref update cannot invalidate all viewers at once.
4. Change the three portfolio references together, then the three profile references in a separate PR. Retain the localized text, linked picture, media query and static fallback. Keep the historical screenshots as evidence. Neither consumer needs recurring commits.

The permanent base URL is `https://raw.githubusercontent.com/Yoruxyv/yoruxyv-portfolio-web/refs/heads/chore/readme-showcase/current/`. Append `living-painting.webp` for motion or `starry-night-hero.webp` for the fallback.

## Pull request verification

Only the [base selector](../../scripts/ci/pr-scope.ts) can grant the focused `showcase` scope. It covers the offline rendering and encoding worker and its tests, optionally with ordinary documentation. The planner, publication logic and every module imported by the writer, including `generate.cjs`, require full verification. Changes to a showcase workflow also require full verification. Documentation alone follows the existing documentation path.

Both focused and mixed showcase PRs require one trial. The quality gate checks the call result and a separate output tied to the contract tests, the release-specific tests, a validated pair digest and the uploaded review artifact. A skip, missing receipt, cancellation, failed capture or missing upload blocks the gate. The trial requires the repository owner and a same-repository branch. It has read access only. The publication workflow has no PR trigger.

## What runs

- Once enabled, completion of a successful `Quality` push, scheduled run or manual release on `main` is the only automatic trigger. No additional cron is needed. The planner checks both repository identities, run path, event, SHA and artifact IDs. A staging receipt, a non-deploying check or a superseded event cannot publish. An automatic [supersession](verification-and-release.md#superseded-releases) ends without selecting an archive, even on a partial rerun with older receipts. Manual requests can pass over up to four confirmed staging-only or superseded runs. The newest receipt still guards the writer against concurrent changes. Failed or expired evidence stops the operation. A new verified release is needed if the 14-day production archive has expired.
- The receipt binds the release manifest by SHA-256. The planner validates the complete inventory before using the English homepage. It hashes the visible markup through the hero, styles, relevant entry and lazy scripts, fonts, responsive paintings, depth map, shader and recipe. The source-link revision alone is normalized. A merged count change at the same revision wakes capture. Shared bundles can cause a conservative refresh. When adding a visual dependency, include it in the signature and test its invalidation. Version the recipe for any capture change that needs regeneration.
- The planner compares against `current/manifest.json` at one exact Git object ID. It recounts the shared gallery even on a hit. A hit skips npm, Chromium, artifact upload and publication. **Refresh** requests a fresh pair even on a hit. It never triggers a deployment. Each group of automatic captures and writers admits one running job and coalesces pending work. A fresh receipt check before capture and another immediately before the leased push reject superseded work.
- Only changed or expressly requested captures install dependencies. The browser receives a private replay of the verified files. It blocks external HTTP and WebSockets, disables service workers and uses the returning-tab entry state. The capture step receives no GitHub or Vercel credential. It runs CPU SwiftShader with real Manrope and Georgia glyphs, checks the contribution count in three places and refuses the fallback renderer.
- Only the moving replay receives an in-memory render-budget adjustment. The [adapter](../../scripts/showcase/adapter.cjs) checks the syntax of the software budget and clock functions together, allowing minifier variable renames. It changes two numeric literals only. The original module, shader and production site remain unchanged. If the contract fails, compare [the painting implementation](../../src/sky/painting/painting.ts) and the exact production module against the reviewed behavior at `39e8024`. Review the syntax changes and the new motion and still before changing the fingerprint. Do not bypass the check.
- The clock holds at the first reported second, calibrates against the actual shader uniform, then advances the original drawing callbacks over four seconds. Each of 240 screenshots is independently downsampled from 1280 × 728 to 960 × 546 and encoded with WebP photo Q85, effort 5. Delay rounding gives 16 or 17 ms per frame and 4,000 ms per loop. The still comes from a separate reduced-motion page at 1440 × 819, Q86. Checks cover every raw and decoded image and sky crop, glyphs, timing, geometry, motion, distortion, metadata and the 16 MiB gallery ceiling. The display rate depends on the viewer. A failure cannot select a slower recipe.

## Storage and recovery

The writer uses an isolated Ubuntu job with no npm installation. It checks the expected recipe, source revision, manifest digest, both file hashes, WebP containers and gallery total again. Only an authenticated Git fetch and a single explicit lease on `refs/heads/chore/readme-showcase` use the writer's push authority. The generated branch has this parentless snapshot layout.

```text
current/
  living-painting.webp
  starry-night-hero.webp
  manifest.json
previous/                 # Same files, starting with the second publication
vercel.json               # Disables deployments for the generated branch only
```

The input signature is a public SHA-256 digest. Version 2 calls it `inputSha256`. The planner also accepts the original v1 `key` and skips unchanged releases across both versions. Each new snapshot reuses the verified old `current` tree as `previous`, except on the first rotation of v1. That rotation upgrades the rollback manifest to v2 and keeps both verified WebPs byte-for-byte identical. No refresh is needed to migrate.

In the initial snapshot `70c3ea2`, line 3 of `current/manifest.json` triggered `generic-api-key`. Recomputing `signature(fromRelease(...))` from the verified `39e8024` production archive and receipt matched that value. [The exception](../../.gitleaksignore) pins only that commit, path, rule and line. Security runs both standard scans and then [tests the pinned scanner](../../scripts/showcase/secrets.test.cjs) against synthetic credentials in a temporary checkout and Git history.

No generated history is added to main. Reachable storage is two pairs plus small manifests and branch configuration, about 10–11 MB at the current budget. Old unreachable objects can persist until host garbage collection. A changed input uses one Windows capture job and one short Ubuntu writer. An unchanged input uses only Windows setup, receipt and release reads, and validation. Capture adds no work to the deployment gate or homepage.

For a failed or ambiguous push, inspect the remote ref and both manifest digests before retrying. Never delete the ref or use unconditional force. A retry must start with a fresh plan. For a visible regression, disable the publication switch with maintainer approval. Verify the previous pair against its manifest, the gallery limit and the prior successful run. After approval, restore that complete tree as `current` in one new parentless snapshot under a lease on the inspected object ID. Keep the last trustworthy tree for recovery and preserve the branch-only Vercel configuration. If no trusted previous tree exists, leave working README references intact or revert the reader changes until an approved generation is available. Confirm raw and GitHub-rendered responses again before resuming.

## Local checks

Run `node --test scripts/showcase/contract.test.cjs` from the portfolio root without any installation. For the additional browser-contract tests, use the locked dependencies, an isolated `RUNNER_TEMP` with the verified `release/` and `showcase-receipt.json`, and the deployment SHA in `REVISION`. Run `node --test scripts/showcase/capture.test.cjs`. The read-only PR job exercises the actual browser, encoder and full validation. A future local Studio preview can reuse `fromRelease`, `signature` and `generate` in a worker with an empty output path. Keep credentials and publication outside Studio.
