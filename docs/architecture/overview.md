# Architecture and styling

## Entry points and ownership

The [repository root](../../package.json) owns the npm workspace list, dependency overrides and the [single lockfile](../../package-lock.json). Install once with `npm ci` there. GitHub workflows, documentation and licenses stay at the root.

The [portfolio package](../../portfolio/package.json) owns the Astro build, the authoritative editorial records and their validators. All locations in the table below are relative to `portfolio/`. Only verified website output enters the production package. Public routes keep their existing URL paths.

[Portfolio Studio](../../studio/README.md) is a separate, local npm workspace. Its server reads the portfolio records and reuses the [draft validator](../../portfolio/scripts/content/validate-draft.ts). The Workbench edits a temporary proposal. An isolated Astro build provides the real components, scripts, fonts and media for a second loopback origin. A preview-only bridge applies draft updates and sends selection events back to the editor. The public build has no editor entry point.

[The Astro route](../../portfolio/src/pages/index.astro) delegates to [Portfolio](../../portfolio/src/components/Portfolio.astro), which assembles the page, resolves static content and snapshots, imports the site styles, and loads [the browser entry point](../../portfolio/src/browser/start.ts) from an Astro script block. The static host serves the generated HTML, media and browser bundle. The deployed page can run without a GitHub API session.

| Location                                               | Responsibility                                                                                |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| [src/content](../../portfolio/src/content)             | Maintainer JSON, editor schemas and asset provenance.                                         |
| [src/pages](../../portfolio/src/pages)                 | Locale, scene fragment, image and indexing routes.                                            |
| [src/profile](../../portfolio/src/profile)             | About markup, styles, contact interaction, approved account and build-time profile data.      |
| [src/projects](../../portfolio/src/projects)           | Catalog validation, project cards, screenshot validation and screenshot inspection.           |
| [src/contributions](../../portfolio/src/contributions) | Archive markup, filter interaction, stories, snapshot contracts and the historical fixture.   |
| [src/activity](../../portfolio/src/activity)           | Activity timeline markup, PR title presentation and validated snapshot.                       |
| [src/evidence](../../portfolio/src/evidence)           | Detail dialogs and interactions, benchmark presentation and historical evidence.              |
| [src/components](../../portfolio/src/components)       | Page chrome, hero, closing and shared presentation.                                           |
| [src/browser](../../portfolio/src/browser)             | Browser entry, navigation and the shared native dialog binding.                               |
| [src/sky](../../portfolio/src/sky)                     | Artwork metadata, sky markup and styles, the painting and starfield renderers, and discovery. |
| [src/shared](../../portfolio/src/shared)               | Portable metadata, media paths, observation age, events and DOM helpers.                      |
| [scripts/github](../../portfolio/scripts/github)       | GitHub API acquisition, reconciliation, image preparation and atomic publication.             |

Section controllers use `.browser.ts`. The [sky runtime and scene build files](boundaries.md) have separate ownership rules. Astro frontmatter stays on the build side.

The [Colophon shell](../../portfolio/src/components/Colophon.astro) shares the [native dialog controls](../../portfolio/src/browser/dialogs.ts) with the evidence and screenshot viewers. Activating the footer button opens the shell and imports [the notes](../../portfolio/src/browser/colophon.ts) with their styles. The browser caches that module for the document. Closing during the import leaves the dialog closed when the notes arrive. A failed import leaves a localized reload message and a working close button. The [browser tests](../../portfolio/tests/e2e/portfolio/colophon.spec.ts) cover both paths.

Data acquisition writes local snapshots before Astro compiles the site. Astro frontmatter can read the snapshots, load project data and emit HTML. Astro client scripts and browser controllers use rendered data and browser APIs. The dependency checks inspect both ASTs, follow authored dependencies transitively and enforce the permitted directions.

When a checker reports a chain through a shared module, follow that chain back to its first browser entry. Move file access or acquisition into build-time code and pass the minimum rendered data the browser needs. Use `import type` for dependencies intended to disappear from the emitted module, since named-list type specifiers can preserve a module load under this project’s TypeScript settings. [Boundary checker](../../portfolio/scripts/architecture/check-boundaries.ts) · [Dependency Cruiser configuration](../../portfolio/dependency-cruiser.config.mjs)

## Development script ownership

| Directory                                            | Owns                                                                                                                  | Commands                                                                              |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [build](../../portfolio/scripts/build)               | Local live preview, hosting base paths, the Playwright static server, link checking and live artifact reconciliation. | `dev:live`, `links:check`. Playwright and CI invoke the server and reconciler.        |
| [content](../../portfolio/scripts/content)           | Authored content validation and editor schema generation.                                                             | `content:check`, `content:schema`                                                     |
| [github](../../portfolio/scripts/github)             | Public GitHub acquisition and snapshot publication.                                                                   | `sync`, `sync:profile`, `sync:activity`, `languages:generate`                         |
| [media](../../portfolio/scripts/media)               | Shipped media budgets, screenshot inspection and responsive artwork generation.                                       | `assets:check`, `media:inspect`, `python portfolio/scripts/media/generate-artwork.py` |
| [quality](../../portfolio/scripts/quality)           | Style checks and local verification orchestration.                                                                    | `style`, `quality`                                                                    |
| [architecture](../../portfolio/scripts/architecture) | Dependency checks and import normalization.                                                                           | `boundaries:check`, `imports:preview`, `imports:fix`, `imports:check`                 |
| [performance](../../portfolio/scripts/performance)   | Client graph, delivery contracts and Lighthouse.                                                                      | `assets:check`, `lighthouse:check`                                                    |
| [ci](../../portfolio/scripts/ci)                     | Browser provisioning, native test reports and reconciliation.                                                         | Verification workflow                                                                 |
| [links](../../portfolio/scripts/links)               | Rendered URL inventory and external link observations.                                                                | Links and verification workflows                                                      |
| [release](../../portfolio/scripts/release)           | Verified Vercel packaging and controlled publication.                                                                 | Quality and verification workflows                                                    |

Run the npm commands from the repository root. `npm run quality` runs the existing verification chain. The Lighthouse runner uses the build folder's static server. Acquisition modules stay within their existing dependency policy, and the sync CLI entrypoints handle orchestration.

The GitHub shared root owns the API client and atomic JSON publication. [Contributions](../../portfolio/scripts/github/contributions) owns search, reconciliation, category policy, exceptions and the generated Linguist registry. [Profile](../../portfolio/scripts/github/profile) owns account and project observation and avatar acquisition. [Activity](../../portfolio/scripts/github/activity) owns the recent-merge feed. Each feature owns its `sync.ts` entrypoint.

## CSS and responsive behavior

[The ordered stylesheet entry](../../portfolio/src/styles/portfolio.css) imports [semantic tokens](../../portfolio/src/styles/tokens.css) and [base rules](../../portfolio/src/styles/base.css) before feature styles. Cross-section selectors and shared typography belong in the base or layout styles. The hero composition, artwork, public archive, evidence and closing each own their responsive rules. About and Project styles are colocated with the components.

The [screenshot dialog](../../portfolio/src/projects/Lightbox.astro) and [copy feedback](../../portfolio/src/profile/About.astro) use `<style is:global>`. The timeline, localization preview and language menu do too. These rules participate in the initial cascade. The `where` scoping strategy does not isolate them. Check the emitted order before moving rules across files.

[Evidence dialog styles](../../portfolio/src/evidence/studio.css) own the evidence dialog, the visible story shelf rendered by [Contributions](../../portfolio/src/contributions/Contributions.astro) and the shared `.studio-trigger`. [Projects](../../portfolio/src/projects/projects.css) sets the trigger size inside project actions. Keep the shelf and trigger available before the dialog opens. The [localization preview](../../portfolio/src/evidence/LocalizationPreview.astro) owns its example layout.

Keep JavaScript-managed attributes such as `data-copy-feedback`, `data-painting-renderer` and `aria-pressed` aligned with their styles and tests. Responsive, print and reduced-motion rules belong with their feature when they have a single owner.

Run `npm run style` for native CSS, Astro style blocks and static inline style attributes. The benchmark chart’s dynamic bar width is exercised through the rendered explorer. When changing the cascade, check breakpoint edges, print, reduced motion and interactive states in addition to the approved screenshots.

## Runtime and artwork

The browser entry shares one page-lifetime abort signal with the interaction controllers. A real page teardown stops the controllers and disposes the painting and lower sky. A back-forward-cache transition suspends the existing renderers and resumes them when the cached page is restored. Dialog state, the page lifecycle and the system motion preference all feed the motion decision.

The painting can observe reduced motion before the media query emits its change event. Reconcile the page controls and renderer together at startup and on the running frame. The [motion tests](../../portfolio/tests/e2e/sky/rendering/painting.spec.ts) exercise both paths.

Native `close` events can arrive after the same dialog reopens. Check that the dialog is still closed before clearing the screenshot or project evidence. The [compatibility tests](../../portfolio/tests/e2e/portfolio/compatibility.spec.ts) wait for the queued event and check content, dismissal and focus restoration.

[The painting renderer](../../portfolio/src/sky/painting/painting.ts) follows the responsive poster selection and uses WebGL where initialization succeeds. Canvas 2D is the first fallback. The original poster stays available when animated rendering is unavailable. Visibility, texture changes and WebGL context-loss handling are explicit. [The lower sky](../../portfolio/src/sky/night/night.ts) owns its independent Canvas 2D frame loop and a static fallback.

The WebGL draw uses the approved painting and one grayscale depth texture. The shader draws the sky, localized lighting and the moon’s brush-following pulse in one pass. Recognized software WebGL renderers with a fine pointer use a smaller canvas and lower frame rate. Touch devices with software renderers use Canvas 2D to avoid blocking page interactions during shader linking and texture uploads. The hero shooting star stays in the existing CSS renderer. Regenerate the depth mask from its traced contours with `npx --no-install --workspace=portfolio tsx scripts/media/generate-painting-depth.ts`. Review its pixels and update the checksum in the depth asset manifest when the mask changes. The mask loads after the approved poster has painted. [Depth asset manifest](../../portfolio/src/shared/painting-depth.ts) · [Depth mask generator](../../portfolio/scripts/media/generate-painting-depth.ts) · [Painting shader](../../portfolio/public/media/painting-shader.glsl)

The shader fetch has a five-second timeout. Depth image decoding runs alongside it and can finish after cancellation. A responsive poster change refreshes the WebGL texture and texel spacing or rebuilds the Canvas patches. If WebGL fails or loses its context, the renderer releases GPU resources and tries 2D, replacing the canvas if the old one refuses a different context type. If that fails too, the poster remains visible.

A Nursery release closes the dialog before handing its SVG definitions to the painting. The painting retains up to two active flights. Completion, cancellation, eviction or a 7.5-second safety timer removes the stamp and releases those definitions. Only a completed flight records the memory. If a flight cannot start, the [Nursery](../../portfolio/src/sky/nursery/nursery.ts) marks the opener and records the release immediately when the document is visible.

For a stopped or missing renderer, inspect the painting’s `data-painting-renderer` and `data-motion` attributes, the page’s `motion-off` state, the system media query and whether a modal is open. Test reduced motion and a missing graphics context through the same page entry. For modal problems, check the opener, the restored focus, and the native `open` state. [Native dialog controller](../../portfolio/src/browser/dialogs.ts) · [Renderer lifecycle tests](../../portfolio/tests/e2e/sky/rendering/renderer-lifecycle.spec.ts)
