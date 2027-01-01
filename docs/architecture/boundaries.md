# Dependency and ownership guide

Run both `npm run boundaries:check` and `npm run lint`. The dependency graph reads Astro frontmatter and executable client scripts. It reports glob calls there as non-literal references because it cannot enumerate their targets. The graph does not parse template expressions.

ESLint covers that gap for dynamic `import()` and direct `import.meta.glob()` calls in templates, including attributes, spreads and nested JSX. The selector follows the extractor's `glob` prefix for dot calls. It does not resolve aliases or computed properties. Import explicit module paths in frontmatter and render the resulting values. Keep browser imports in client scripts. See the [regression register](../engineering/regression-register.md) for fixtures and upgrade checks.

## Workspace boundary

The public application owns the records and validators under `portfolio/src/`. The [import checker](../../portfolio/scripts/architecture/check-boundaries.ts) and [Vite configuration](../../portfolio/astro.config.mjs) reject modules from the sibling [`studio/`](../../studio/README.md) workspace. They use the same [path check](../../portfolio/scripts/architecture/workspace.ts) for resolved imports, including linked packages. Keep local drafts, preview tooling and credentials outside public routes, assets and release artifacts. The existing [visitor dialog controller](../../portfolio/src/evidence/studio.browser.ts) belongs to the website.

Studio may read the portfolio’s editorial and validation modules on the server. Keep file access, authorization for manual GitHub refreshes and temporary build management there. The editor and preview exchange draft updates on separate loopback origins. Never add the preview bridge to a public page or relax production framing rules to make local editing work. The [Studio tests](../../studio/tests/) run separately from the portfolio’s browser inventory.

## Composition and lifetimes

The [route inventory](../../portfolio/src/seo/site.ts) lists Home, Engineering and Privacy in each language for canonical links and the sitemap. Each language also has a separate 404 document outside the sitemap. Privacy and the error page share a [static frame](../../portfolio/src/components/ReadingFrame.astro) and run without client scripts.

[Engineering](../../portfolio/src/engineering/Engineering.astro) owns its controls and motion. Its browser entry is isolated from the homepage and the sky controllers. Only build code selects the language, evidence and image metadata. The depth generator and the exploded view share [the same contours](../../portfolio/src/shared/painting-contours.ts).

The homepage routes delegate to [Portfolio](../../portfolio/src/components/Portfolio.astro). Its Astro frontmatter reads snapshots and metadata. Its script loads [browser startup](../../portfolio/src/browser/start.ts), which owns the page abort signal and coordinates the two renderers. A persisted page suspends its existing controllers. A real teardown releases them.

Inside [sky](../../portfolio/src/sky), import local implementation files relatively and use `@/sky/<owner>/...` across owners. Keep portable browser primitives in `portfolio/src/shared`. Put a reusable sky-only primitive in `portfolio/src/sky/core` when it has multiple consumers. The depth manifest stays portable because build-time media validation also uses it.

| Owner      | Contract                                                                                                                                                                                                                                                                                                   |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| build      | Artwork metadata and localized Astro fragment generation. The shell and [fragment route](../../portfolio/src/pages/%5Bassets%5D/%5Bname%5D.%5Bfingerprint%5D.txt.ts) derive the fingerprint and integrity digest from the same rendered bytes. Keep scene declarations aligned with the six alias imports. |
| painting   | WebGL, fallback surfaces and the active flight collection. The hero can retain a Nursery flight after the visit ends and releases its definitions on completion or cancellation.                                                                                                                           |
| village    | Window focus, dialog shells and the base flight. The initial [village sheet](../../portfolio/src/sky/village/village.css) imports flight.css and preparation.css. Keep lower-sky focus rules last in the cascade. Sound follows desk-star-flight events.                                                   |
| entrance   | The gate owns the seven-day playback decision, tab fallback, cover and cleanup. The film owns its canvas and animation clocks. Admission borrows existing scene preparation and has no scene markup or audio dependency.                                                                                   |
| experience | The loader starts independent requests together and owns the timeout, retry and dialog cache. Each visit owns the mounted clone, bitmap, observers and cancellation signal. Only verified same-origin fragments reach the template.                                                                        |
| night      | The initial starfield loads encounters on demand. Visitor implementations belong to one deferred renderer.                                                                                                                                                                                                 |
| audio      | The initial cue interface keeps global effects and the kitten recording deferred. The soundscape loads music separately. Environmental controls load the common layer with bird and bugs.                                                                                                                  |

The loader caches successful resources per dialog. A scene can also own a separate cache. [Train](sky.md#train-artwork-across-visits) retains encoded artwork across visits in one document. [Environmental audio](sky.md#listening) retains recordings only while its mix lives. When debugging a warm reopen, check which owner released the resource before changing the loader.

## Scene changes

Atlas, Nursery, Visitor, Moonkeeper, Wind and Train each own a scene root, a deferred stylesheet and a browser entry exporting `mount`. Keep private artwork, motion and recordings within the owner. Moonkeeper path geometry is build-only. Wind and Train each load their own recording module on demand.

1. Check the [build registry](../../portfolio/src/sky/build/scene-content.ts), [dialog metadata](../../portfolio/src/sky/village/VillageScenes.astro) and [dynamic imports](../../portfolio/src/sky/experience/experience-loader.ts) together. Keep stylesheet and texture URL imports external. Use erased type imports for visit contracts.
2. Review the [independent ownership declarations](../../portfolio/scripts/performance/performance-ownership.ts) and [delivery budgets](../operations/verification-and-release.md#delivery-budgets). A source move can change Vite module IDs and compressed sizes even when entry filenames stay constant.
3. Run `npm run imports:check` and `npm run boundaries:check`. The Astro-aware graph checks nested owners, private entries and cycles. The release build and asset checker verify the actual emitted resources, hashes and deferred edges.

## Verification ownership

[Unit tests](../../portfolio/tests/unit) group portable behavior by feature and tooling responsibility. Collect expanded parameterized cases with `npx --no-install --workspace=portfolio vitest list --json --no-staticParse`. Compare names within each mapped file as a multiset because separate inputs can have identical display titles.

[Browser tests](../../portfolio/tests/e2e) group page workflows, contribution behavior, performance and sky interactions. The sky suites cover village activation, rendering, audio and individual experiences. Keep [frozen fixtures](../../portfolio/tests/fixtures/visual) and [visual snapshots](../../portfolio/tests/visual/snapshots) independent of ordinary content changes.

When moving a spec, compare project, mapped path and every nested title against the previous discovery. Recheck the explicit Firefox and WebKit selectors in [Playwright configuration](../../portfolio/playwright.config.ts). Within a revision the [report merger](../../portfolio/scripts/ci/merge-playwright.ts) requires exact native IDs and title paths from discovery and both execution groups. Never combine reports from different revisions.
