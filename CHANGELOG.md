# Changelog

All notable changes to A Living Starry Night are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased](https://github.com/Yoruxyv/yoruxyv-portfolio-web/compare/eeb641d2cfae9b95e2fd2d47113ceb2607d6cd6a...HEAD)

### Changed

- **A faster way to green** follows four recorded checks across Lantern Bay. Bridge lanterns show each browser job, and the village lights up when final verification passes. The story explains how a shorter wait used more machine time.

## [1.1.0](https://github.com/Yoruxyv/yoruxyv-portfolio-web/compare/v1.0.0...eeb641d2cfae9b95e2fd2d47113ceb2607d6cd6a)

### Added

- **First Light** wakes the painted village over 3.64 seconds on an eligible visit. Playback or Escape starts a seven-day pause when local storage is available. Return visits leave the date unchanged. Reduced motion skips the entrance. ([#99](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/99), [#101](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/101))
- **The Celestial Atlas** celebrates new discoveries with localized illustrations and optional chimes. Finding all fourteen reveals a golden ending. Existing saved memories carry over. ([#108](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/108))
- **Behind the Engineering** tells three interactive stories about the painting’s depth, the fairy’s motion on a phone and the time spent waiting for automated checks. ([#114](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/114))
- **About** offers native viewing and download of one reviewed English CV from all three language versions. ([#113](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/113))
- **Privacy** explains hosting, browser storage and visitor choices. **The Missing Star** guides visitors home from a localized 404 page with a constellation that stays still under reduced motion. ([#123](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/123), [#124](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/124))
- Indonesian and Simplified Chinese editions of the README accompany the English original. ([#74](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/74))

### Changed

- On the first click or tap in each window, the golden fairy becomes a star in **Star Nursery**, a moth in **Midnight Visitor**, a koi in **Moonkeeper**, petals in **What the Wind Kept**, a headlight in **The Sea Between Stops** or a constellation in **Celestial Atlas**. Reopening a window uses a shorter flight. Keyboard users and visitors who prefer reduced motion or forced colors skip the long journey. ([#107](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/107))
- Recent work discovers public personal projects automatically and ranks confirmed merges. The list excludes the portfolio and GitHub profile repositories. Semantix is marked as paused in all three languages. ([#75](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/75), [#80](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/80), [#102](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/102))
- The archive, profile and contact sections share more of their responsive styles. Build checks enforce Astro import boundaries and keep scene components, styles and localized page lists in sync. ([#81](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/81), [#97](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/97))
- Full PR checks split browser tests across four groups and run link verification alongside them. Documentation and isolated tooling changes can use focused checks. Live HTML budget checks now cover revision changes and retain diagnostics. ([#84](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/84), [#111](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/111), [#112](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/112))
- The portfolio and profile READMEs share a four-second, 60 fps painting preview and a still image generated from verified production builds. The capture runs separately from the website. ([#118](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/118), [#121](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/121))

### Performance

- Eligible desktops can prepare a sample of the kitten’s room during idle time, even when First Light is skipped. The train can start drawing the coast during the entrance or after a sustained hover. Preparation yields to input and releases unused canvases. ([#85](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/85), [#88](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/88), [#101](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/101))
- On supported portrait touch screens, Star Nursery and Midnight Visitor defer work on hidden layers. Desktop startup staggers the header and village map, and WebGL requests parallel shader completion before linking when available. ([#104](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/104), [#105](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/105), [#106](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/106))
- The archive uses compact UTC dates in its markup. Lossless WebP copies of the Tachyron and Semantix screenshots and a shared SVG for monochrome technology icons reduce delivery costs. ([#110](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/110), [#113](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/113))

### Fixed

- Navigation and introductory text have stronger contrast over the moving painting. Enhanced actions appear only when ready, while ordinary links, language choices and contact details remain available without JavaScript. ([#126](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/126), [#127](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/127))
- Late close events no longer clear reopened project dialogs. Copy feedback and fallback actions stop when the page is discarded. ([#79](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/79), [#94](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/94))
- A failed train preparation can recover on selection with fresh integrity checks. The bells account for paused canvases when sizing their drawing surface, and Moonkeeper keeps both ripples visible until the last wave finishes. ([#89](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/89), [#103](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/103), [#129](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/129))
- Production verification retries a stale cached homepage only after matching the previous deployment’s exact bytes. Link audits follow the live deployment and distinguish known scanner refusals from broken destinations. ([#82](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/82), [#115](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/115), [#116](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/116))
- Browser reports use each group’s latest attempt. The showcase and link audits select the deployment receipt from the successful publication attempt, even after a rerun. ([#117](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/117), [#130](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/130))

### Security

- Staging and production checks verify response headers for framing, content sniffing, referrer handling, permissions and content security. Credential scans cover generated site files before upload and distinguish public showcase digests from secrets. ([#122](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/122), [#128](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/128))
- Updated the development-only minimatch dependency and its required transitive dependencies to address a lint tooling advisory. ([#125](https://github.com/Yoruxyv/yoruxyv-portfolio-web/pull/125))

## [1.0.0](https://github.com/Yoruxyv/yoruxyv-portfolio-web/releases/tag/v1.0.0) - 2026-12-16

First stable release of A Living Starry Night.

### Added

- **Interactive artwork:** A responsive interpretation of Vincent van Gogh's _The Starry Night_, featuring six village experiences, hidden discoveries and the Celestial Atlas.
- **Developer portfolio:** Selected projects, engineering evidence, recent activity and an open-source contribution archive linked to merged pull requests.
- **Sound of the Night:** An optional ambient soundtrack with original compositions and environmental audio.
- **Colophon:** An immersive editorial experience exploring the painting, artistic craftsmanship and musical influences, including Yorushika and n-buna.
- **Localization:** English, Indonesian and Simplified Chinese support throughout the portfolio.
- **Accessibility:** Keyboard navigation, accessible dialogs, reduced-motion preferences and responsive interaction controls.
- **Rendering and performance:** Depth-aware rendering, procedural artwork, on-demand experience loading, resource caching and WebGL, Canvas 2D and static rendering fallbacks.
- **Engineering architecture:** Feature-layered Astro and TypeScript implementation with enforced dependency boundaries and resource budgets.
- **Quality assurance:** Automated unit, browser, visual regression, accessibility, performance and security verification.
- **Discoverability:** Localized search metadata, structured data, sitemap and social sharing previews.
- **Documentation:** Comprehensive engineering guides, interactive README showcase, licensing scope and artistic credits.
