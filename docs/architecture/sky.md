# The painting, village and night sky

## Rendering surfaces

```mermaid
flowchart LR
  P[Responsive poster] --> B[Deferred renderer startup]
  B --> G[WebGL program and textures]
  B -->|No usable WebGL| C[Canvas patches]
  G -->|Setup failure or context loss| C
  C -->|Unavailable| P
  G --> F[Presented frame]
  C --> F
  F -->|Pause or hide| S[Stop frame work]
  S -->|Eligible again| F
```

[Painting](../../portfolio/src/sky/painting/painting.ts) keeps the poster underneath startup. Follow `afterPosterPaint`, `boot` and `present` for the handoff. The [shader](../../portfolio/public/media/painting-shader.glsl) samples painting and depth in one pass. Normalized input follows the displayed surface even when the drawing buffer shrinks. Check current image selection, depth decode and context loss before debugging a static poster. [Renderer policy](overview.md#runtime-and-artwork) explains software GPUs. [Painting and lifecycle specs](../../portfolio/tests/e2e/sky/rendering) cover fallback and motion changes.

[Artwork coordinates](../../portfolio/src/sky/build/artwork.ts) locate real buttons over painted panes. The desk, Wind and Train hints follow the arch, rotation and offset of the painted pane on hover. The full 44 px button still accepts clicks and taps, and keyboard focus shows the hint. [Discovery](../../portfolio/src/sky/village/discovery.ts) binds the moon and the [personal desk note](../../portfolio/src/sky/village/Desk.astro) directly. The note uses localized profile copy. A section link closes the desk and queues its own jump after the page unlocks scrolling. A new modal or page teardown cancels the jump.

[Village windows](../../portfolio/src/sky/village/village.ts) record the button center for the short golden hop. A first eligible pointer activation in any of the six deferred scenes starts a [1,460 ms journey](../../portfolio/src/sky/experience/journey.ts) from the painted pane. The first completed visit consumes the long entrance for that scene in this document. Later pointer visits and the personal desk use the 460 ms hop. Keyboard activation, retry, reduced motion and forced colors skip the cinematic entrance. If the popover or animation API is unavailable, the pointer uses the CSS fallback.

[Flight styles](../../portfolio/src/sky/village/flight.css) load with the village. The dialog owns a temporary inert, accessibility-hidden popover with 20 lights. A common set of adaptive spline samples drives the wisp and seven trailing lights using transform and opacity. The named backdrop animation drives the existing sound cue. The [loader](../../portfolio/src/sky/experience/experience-loader.ts) starts preparation concurrently. Keep the full-size panel paintable at low opacity, disable pointer interaction and keep the prepared scene inert. After initial painting, suspend hidden scene loops except Atlas until the reveal. Train spaces canvas batches and staggers its hidden controls.

[Afterglow](../../portfolio/src/sky/village/Afterglow.astro) selects the illustration for each window. The popover clones only the selected drawing. Its stylesheet supplies deferred paths and joins the running flight clock. At 1,070 ms the bloom begins to take the shape of the illustration. Each finished light removes itself. The drawing can continue while the loader waits for a verified scene.

The loader clears the status after a verified mount. During boarding the dialog ignores pointer input, even when Close has focus. Escape uses the dialog close path. Start the reveal once the mount and the 1,360 ms flight checkpoint are both ready, with up to 64 ms for clock alignment. The scene stays inert through the 310 ms fade. Check the visit again before enabling interaction.

Ordinary artwork clears 370 ms after landing starts. Moonkeeper keeps the last ripple until its animation ends, bounded by the original 8,450 ms flight guard. Neither artwork cleanup nor sound playback delays input. The loader independently owns the eight-second load deadline, localized status and Retry. Cancellation, resize, page exit, visibility, motion preference changes and non-Escape keyboard input can release the flight. See the [arrival measurements](../engineering/cinematic-arrivals.md) and check [activation, focus and discovery](../../portfolio/tests/e2e/sky/village) under delayed delivery.

## One dialog, many visits

```mermaid
flowchart TD
  O[Open or retry] --> L[New visit signal and eight second timer]
  L --> M[Runtime and selected module]
  L --> R[Cached package or verified fragment and optional texture]
  L --> C[Stylesheet and optional sound controls]
  M --> P[Present while active]
  R --> P
  C --> P
  P --> A[Clone, mount, resize and sync]
  A --> K[Cache successful package]
  L -->|Timeout or failure| X[Abort and offer retry]
  X --> O
  K -->|Close| D[Abort visit and retire clone]
  D --> O
```

[VillageScenes](../../portfolio/src/sky/village/VillageScenes.astro) supplies URLs and digests from the [build registry](../../portfolio/src/sky/build/scene-content.ts) and texture metadata. The [loader](../../portfolio/src/sky/experience/experience-loader.ts) starts independent work together. [Verified fetch](../../portfolio/src/sky/core/verified.ts) requires same origin, rejects redirects and passes integrity to Fetch. The loader reads the entire verified body before [presentation](../../portfolio/src/sky/experience/experience.ts) checks its plain-text MIME type and parses the trusted fragment. Stylesheet links and dynamic imports use separate browser loading paths.

A failed immutable response can survive in the HTTP cache, even though Fetch correctly refused its contents. After an active visit fails, the next attempt requests fresh fragment and texture bytes until setup succeeds. It keeps the original URLs, same-origin policy, redirect refusal and integrity metadata. A successful package and loaded stylesheet remain reusable.

The Train preparation map distinguishes a missing preflight, a pending or rejected preflight, and a verified module. A real selection during or after an unsuccessful preflight owns a fresh verified request before the literal import. This avoids feeding a rejected immutable response to the document module map. It never waits for the speculative task. A failed new check leaves Retry available. Previously failed module evaluation can still require a new document.

Train can repeat its small fragment GET once while the original wisp is flying. The waiting illustration cannot extend that allowance. A Fetch TypeError can represent interruption, redirect refusal or failed integrity. Only a successful verified response can proceed. Both attempts share one timer and one visit signal. A late failure or a second failure exposes the localized Retry control. Preparation, imports, stylesheets, sound and texture requests never start an automatic repeat. Direct openings and the other scenes retain explicit recovery.

To reproduce the cache failure locally, build a release and run `npm run test:e2e -- --project=chromium --grep "rejected immutable Train script"`. The [cache test](../../portfolio/tests/e2e/performance/performance.spec.ts) serves a private copy with an invalid script, restores the server file and reads the stale entry using only the HTTP cache. A successful selection replaces that entry before importing. Intercepted requests disable HTTP caching in Playwright, so the routed cases separately check the request sequence, integrity options and manual retry after another rejection. A normal prepared visit still transfers the program once.

Run `npm run test:e2e -- --grep "Train fragment recovery"` to exercise the [journey cases](../../portfolio/tests/e2e/sky/experiences/train.spec.ts) across all three engines. The checks distinguish a reset from a body read failure, verify the original light survives recovery, close while the replacement is in flight and reject invalid content. These controlled failures demonstrate possible causes of a loading error. The localized status alone cannot identify which resource failed.

A queued import can outlive close. The eight-second timer covers mounting as well as resource loading. Check both signal and open state before publishing. A pending stylesheet is removed on abort. A successful link, clean template and compressed texture can survive reopen. Each visit gets a clone and optional fresh bitmap. Register partial cleanup before asynchronous work. Abort closes a late bitmap and removes a pending clone immediately. A completed clone can fade for 160 ms unless a reopen clears it first. Hidden or suspended visits cancel active work and synchronize paused state. A motion preference change also calls `sync`. Read `still()` for that preference separately from the paused flag. A pending load stopped on pagehide can restart on pageshow. Test timeout, failed setup and stale responses with [Nursery loading](../../portfolio/tests/e2e/sky/experiences/nursery-loading.spec.ts).

## Scene reference

Each linked entry exports `mount`. Its sibling scene template and deferred CSS own markup and styling. The visit supplies resize observation, a motion query and cancellation. Use [art direction](../provenance/village-after-dark-art.md) when checking a change.

| Experience                                                      | State and resources                                                                                                                                                                                                                                                      | Browser check                                                                                      |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| [Star Nursery](../../portfolio/src/sky/nursery/nursery.ts)      | `nursery-formation.ts` classifies aspect-corrected traces. Light and SVG shapes form a creation. A completed release records a star and a spiral can also record the nebula. See [flight ownership and fallback](overview.md#runtime-and-artwork).                       | [Early release and teardown](../../portfolio/tests/e2e/sky/experiences/nursery-loading.spec.ts)    |
| [Midnight Visitor](../../portfolio/src/sky/visitor/visitor.ts)  | `visitor-motion.ts` models the kitten and `visitor-art.ts` updates SVG parts. Accepted pets accumulate across visits. The third-stroke sound counts within a visit.                                                                                                      | [Visitor](../../portfolio/tests/e2e/sky/experiences/visitor.spec.ts)                               |
| [Moonkeeper](../../portfolio/src/sky/moonkeeper/moonkeeper.ts)  | Build-only paths, `moonkeeper.webp` and the canvas painter support reflection alignment. The motion model reports the koi encounter. Cancel captured drags on suspension and keep hit testing aligned when slow frames shrink the buffer.                                | [Integrity, resize and cancellation](../../portfolio/tests/e2e/sky/experiences/moonkeeper.spec.ts) |
| [What the Wind Kept](../../portfolio/src/sky/wind/wind.ts)      | `wind-art.ts` draws from one verified `wind.webp`. A sweep can strike the bells together. Keep the six invitations separate from the five voices. Release stage and seal buffers on dismissal.                                                                           | [Sweep and weather](../../portfolio/tests/e2e/sky/experiences/wind.spec.ts)                        |
| [The Sea Between Stops](../../portfolio/src/sky/train/train.ts) | `train-art.ts` schedules carriage and coast drawing. `train-stroke.ts` distinguishes marks and loops. See [artwork reuse](#train-artwork-across-visits) for the two cache lifetimes. Four distinct reveals set the journey mask, so repeating one stop cannot finish it. | [Train](../../portfolio/tests/e2e/sky/experiences/train.spec.ts)                                   |
| [Celestial Atlas](../../portfolio/src/sky/atlas/atlas.ts)       | `folio.svg` and `binding.ts` supply the book artwork. A narrow layout uses one leaf. Keep the nebula entry hidden until the star is earned. Mark an unread page read on visible render with the index closed.                                                            | [Turns, blocked storage and reset](../../portfolio/tests/e2e/sky/experiences/atlas.spec.ts)        |

[Lower sky](../../portfolio/src/sky/night/night.ts) owns a separate canvas and clock. A nonzero scroll offset and more than 12 CSS pixels of viewport below the hero trigger the [encounter layer](../../portfolio/src/sky/night/encounters.ts). The import is attempted once per engine. Failure leaves the starfield running. Routes, brush, links and accessible controls share that host. The [brush](../../portfolio/src/sky/night/night-brush.ts) caches painted stamps by name until abort. The [mobile planet](../../portfolio/src/sky/night/visitors/night-planet.ts) can use a scrolling canvas between frames and falls back to the fixed sky if its context is unavailable. The swallow and answering star join six travellers including the planet, letter, comet, ray, kite and jelly. Check [encounter tests](../../portfolio/tests/e2e/sky/rendering/encounters.spec.ts) for scrolling and input and [unit cases](../../portfolio/tests/unit/sky) for portable motion and persistence rules.

[Memories](../../portfolio/src/sky/core/memories.ts) validates fourteen absent, unread or read slots plus the pet count and hexadecimal train mask. Preserve slot order across languages. Blocked storage falls back to document state. Storage and pageshow refresh the belfry. The [book controller](../../portfolio/src/sky/atlas/atlas.ts) keeps the last page index in module memory for this document. Reopening starts at the cover and uses the bookmark when opening the book. A new document loses that position even when the saved memories remain. Confirmed reset clears both. The desk note is independent of progress.

### Discovery notifications

[Gathering Light](../../portfolio/src/sky/village/keepsake.ts) reacts to a local change from absent to unread. The storage write and belfry refresh finish before the village receives the page number and the new record. A discovery inside a dialog waits for its close event before the first import. Several discoveries share that import and keep their original order. The [page order](../../portfolio/src/sky/build/pages.ts) supplies both the book and the [localized captions](../../portfolio/src/sky/build/captions.ts). Only the book marks a page read.

The last transition to fourteen occupied slots queues _Until the Last Light_ behind the final memory. The count ignores the two partial-progress slots. Checking the record from each transition keeps a two-page release in order even if the import resolves after both writes. Checking current progress again before presentation drops reset entries and ordinary pages already read. A complete save, a storage event and a page restore never create a discovery. Reset makes every page earnable again. There is no additional saved flag.

Each item settles for 300 ms. The normal display lasts 3.2 seconds, the completion display five seconds and the fade 350 ms. Hover or focus on the dismiss control holds the reading timer. The illustration lets pointer input through. A single polite status announces the localized text without moving focus. Escape or the dismiss button advances the queue. An overlay or hidden page suspends a visible card and silences its chime. Resuming skips the announcement and sound. The queue releases its stylesheet, nodes, observer, listeners and timers at the end of the sequence or document lifetime. The [notification tests](../../portfolio/tests/e2e/sky/experiences/keepsake.spec.ts) exercise those transitions.

[Celestial Memory and its completion variation](../../portfolio/src/sky/audio/chimes.ts) borrow the active waveform session and palette. Only a running session supplies the instrument. The notification does not open a device, write sound preferences or take ownership of scene audio. Preparation can overlap settling. A delayed module misses that entrance and never plays a late strike. Dismissal fades the independent output, and muting ends the shared session. Both variations use finite reflections and synthesized tones.

## First Light

The [entrance gate](../../portfolio/src/sky/entrance/gate.ts) owns the seven-day playback decision, the per-tab fallback, its independent deadline and restoration of the underlying page. Only the first animation tick or Escape records the week. The [engineering record](../engineering/first-light.md) describes the clocks, failure paths, preparation and verification. The existing window journeys still belong to the experience loader.

On fine hover-capable screens wider than 800 CSS pixels the page and the header resume painting separately. The map follows at lift and the sticky header at 18% of the film, while the sky is opaque. A late frame can cross more than one threshold. The existing opacity tracks still control what becomes visible.

## Portrait touch openings

The [portrait opening policy](../engineering/portrait-openings.md) keeps the native dialog and first-flight clock. Flight CSS owns eligibility for the temporary shell, Visitor’s first measurement and paint groups, and the Nursery background. The Nursery visit owns its local image, fallback vector and cleanup. Nothing is cached across visits beyond the usual scene package.

## Midnight Visitor first paint

[Visitor](../../portfolio/src/sky/visitor/visitor.ts) samples the wisp clock and the computed `--flight-paced` policy once at mount. Only a finite, nonnegative age can admit [staged SVG paints](../../portfolio/src/sky/visitor/visitor.css). A missing or invalid clock, an unqualified layout or a late response keeps the short schedule. No Visitor request starts on hover.

- Policy 1 keeps the strict 160 ms cutoff. It applies to the existing portrait flight and to fine, hover-capable layouts over 800 CSS pixels wide and at least 500 tall that do not qualify for policy 2. The room starts at 154 ms and requests a separate layer at 872 ms.
- [Flight CSS](../../portfolio/src/sky/village/flight.css) selects policy 2 on the same large fine-hover layout only through 1.25 dppx, with no coarse pointer reported, motion enabled and forced colors off. The empty shell stays transparent until the scene mounts. The curved glass group uses near-opaque compositing and a paced room requests its layer at mount. At 580 ms or later the short schedule applies.

The layer and glass rules follow current capabilities. A completed policy 2 flight earns the room hint on short returns, including Enter at restored focus. The loader releases the exact clone returned by `present` and caches only the reusable package. Cancellation, failure, a skipped flight and a keyboard-first visit cannot earn the hint. No hint keeps a detached room alive.

During the first seconds after load, [one optional pass](../../portfolio/src/sky/experience/preparation.ts) can initialize graphics on a qualifying desktop. A WebGL draw can reserve one idle callback. Only that callback may advance the [inert sample](../../portfolio/src/sky/village/VisitorSample.astro). The [transparent mask](../../portfolio/src/sky/village/preparation.css) keeps it outside the visible composition. This has a cost even when the visitor never opens the window. It makes no scene requests.

Moving the mouse with no buttons down leaves the next slot available. Other pointer movement postpones it by at least 410 ms. A connected cover absorbs accidental input. The gate handles Escape synchronously and releases its Train work. If the room pass is still active, it can use the same idle path after 320 ms of quiet. A shallow document scroll on a direct visit withdraws its pending idle slot and restarts the quiet period. A press outside the cover, real focus change, other keyboard input, deep or nested scroll, loss of eligibility, page cancellation or the original 4.3-second deadline ends the pass. Selecting a window never waits. See the [mouse movement comparison](../engineering/midnight-visitor-preparation.md#first-glow-during-mouse-movement) for earlier measurements.

The glass gradient covers the same 950 × 642 bounds as the dust. Its upper corners stop outside the Bézier control points, so the original clip still shapes the arch. The pattern and window behind the glass keep their original rectangles.

The panel shadow has its own 175 ms delay. The title, ornament, books, room, kitten and both eye instances share a sequence whose last highlight starts at 1,196 ms. Policy 2 keeps these offsets through flight age 111 ms. Older admitted arrivals scale them by `(1307 - age) / 1196`, leaving room for the final 1 ms step before the 1,360 ms landing. These are scheduled delays. The browser can still paint late. Landing or skipping clears the holds, and the existing 310 ms control deadline never waits for a paint. See the [preparation measurements](../engineering/midnight-visitor-preparation.md) and [handoff tests](../../portfolio/tests/e2e/sky/village/adaptive.spec.ts).

## Train before selection

The [build hook](../../portfolio/scripts/build/train-intent.ts) records the fingerprinted Train entry and its integrity value on the Train shell before release inventory capture. On an eligible, focused desktop the [loader](../../portfolio/src/sky/experience/experience-loader.ts) can check that script after a trusted mouse stays over the painted pane for 450 ms. It requires fine hover, normal motion, at least 8 GiB reported memory, four logical processors, a supported viewport and density, and no reported slow link or data saving. An unknown memory class takes the ordinary path. Only a verified immutable response can trigger the literal import. All markup, styles, audio and the shared runtime wait for selection.

[Preparation](../../portfolio/src/sky/train/train-art.ts) advances the original coast and rain generators only when frames and idle deadlines allow. The foreground stays on the visit path because separating its overlapping strokes across idle callbacks changes antialiasing at some display scales. It rejects estimates above 1.5 million glass pixels or a reduced backing scale. A small temporary composition never touches the displayed glass. A mouse selection can take matching, healthy layers mid-generator and finish them in the visit. Selection never awaits the dwell or an idle callback. The original readiness signal still requires a complete first draw.

On a qualifying first visit, the entrance can instead preflight that same Train script. It borrows the existing painting callbacks and preparation work, requests no other scene assets and transfers at most one matching set of generators to an actual visit or later dwell. Its passive hold expires after 35 seconds at the latest.

The 6.4 second hover lifetime starts on entry. Leaving before selection, changing focus, visibility or dimensions, scrolling, keyboard input, context loss and teardown can retire the attempt. Abort shrinks every unclaimed surface. Once the request starts, another hover cannot restart it. This work is separate from the completed visit's PNG cache.

### Measured trade-offs

The [Midnight Frequencies study](../engineering/midnight-frequencies-performance.md) explains the rendering schedule, matched opening measurements and how to repeat the Train probe.

In the 24 December 2026 local 144 Hz comparison, the median of the worst presented intervals during a prepared Train opening fell from 305 ms on Phase 2 to 90 ms on 4187. The median worst hover interval rose from 35 to 83 ms. Across 12 paired mobile emulations, the first fully presented frame arrived a median 60 ms later. The longer first opening added roughly 0.7–0.8 seconds before controls were usable. One of six immediate desktop openings had a 597 ms interruption. These Chrome measurements cannot guarantee a particular display cadence or physical phone result.

An abandoned eligible hover added 98–110 MiB to peak browser private memory relative to Phase 2 in four matched pairs. At 30 seconds the median extra was 15.4 MiB, with two pairs above 16 MiB. Both pairs observed for 50 seconds fell below 16 MiB by then. Canvas teardown passed, but browser reclamation time varied. Keep hover qualification, expiry, cancellation and exclusive surface ownership intact. Check the [delivery limits](../operations/verification-and-release.md#delivery-budgets) separately from animation pacing.

## Train artwork across visits

[The carriage renderer](../../portfolio/src/sky/train/train-art.ts) draws the coast procedurally. Two kinds of reuse keep that work off the input path.

- **During a visit**, up to three coast canvases serve the current stop, departing stop and preview. A new preview can repaint a spare canvas without disturbing the transition. Gesture feedback and resize finish synchronously.
- **Between visits**, the loaded module keeps one set of lossless PNG blobs in the current document. On teardown, [Train](../../portfolio/src/sky/train/train.ts) asks a completed carriage to snapshot the stop-zero coast, foreground strip and droplets before shrinking its canvases. The cache holds no live canvases or animation state. Reloading or navigating to a new document starts cold. The Atlas journey mask persists separately.

The key is the glass width and height in CSS pixels plus the effective backing scale. That scale depends on device density and the remaining canvas pixel budget. A mismatch bypasses the saved set. The next snapshot replaces it. Resizing during a visit rebuilds synchronously, without awaiting cached images.

A cold opening draws one 173 × 173 seeded grain tile. The temporary preview and the full-size glass use the same pattern. A hover preview has no live glass and creates its own pattern. If pattern creation returns null, both fills use transparent ink.

A matching opening copies the available slots. The coast can decode while the grain is generated. Once the coast is complete, the foreground and rain can decode concurrently. Each decode draws into its own visit-owned canvas and closes the bitmap even on cancellation. Both layers must finish before the first composition. A pending or failed encode, an evicted initial coast or a decode failure leaves that layer to the original drawing routine.

Late encoders write only to their own array. On dismissal, a completed visit can fill a previously empty slot from a matching PNG that finished during the visit. This avoids a second encode without waiting or replacing live pixels. A slot that failed decoding still needs a fresh snapshot. Dismissal during setup releases partial surfaces without publishing an incomplete carriage.

This trades some first-dismissal encoding work for less procedural painting on reopen. To measure it, separate cold open, first close and same-size reopen, then vary the glass dimensions. Compare the [recorded trade-offs](../engineering/experience-activation.md#train-artwork-reuse) and [activation tests](../../portfolio/tests/e2e/sky/village/activation.spec.ts) for interrupted painting, size changes and late decode cleanup.

## Listening

```mermaid
flowchart LR
  Saved[Saved on] --> Standby[Wait for trusted interaction]
  Standby --> Device[Resume Web Audio]
  Press[Enable waveform] --> Device
  Device --> FX[Foreground cues]
  Device --> Music[Deferred music module]
  Music -->|Opus supported| Play[Verified current track]
  Play --> Next[Prepare next track]
  Next -->|Ready| Fade[Equal power overlap]
  Fade --> Play
  Next -->|Late| Play
  Scene[Wind or Train gesture] --> Mix[Scene device and recordings]
```

[Startup](../../portfolio/src/browser/start.ts) imports [soundscape](../../portfolio/src/sky/audio/soundscape.ts) on demand or to restore standby. A saved switch allows mute before a device opens. A trusted click away from the switch, Enter or Space resumes standby. A second press can cancel pending startup. Resume has a three-second guard. Missing Web Audio leaves the visual experience usable. [Cues](../../portfolio/src/sky/audio/cues.ts) keeps a replaceable player so silent scenes need no synthesizer. A new effect fades the previous output including its reflection. The first kitten playback has an 850 ms fetch and decode window. A successful decode stays available for this document. The stroke counter belongs to the sound session and is keyed by the visit signal, independently of saved pet progress.

[Music](../../portfolio/src/sky/audio/music.ts) checks Opus support independently. Follow the score order, ducking levels, six-second transition and two-playhead recovery in [Sound of the Night](../provenance/sound-of-the-night.md#continuous-music). Opening a desk or experience dialog changes music gain. A cue does not seek the track. Blur silences effects. Hidden playback saves position and releases players and object URLs. Page exit closes the device. Check [music and soundscape tests](../../portfolio/tests/e2e/sky/audio) separately when effects work but tracks are silent.

[Scene controls](../../portfolio/src/sky/audio/sound.ts) share mute preference but own a separate context and stop on blur or visit abort. [Environment](../../portfolio/src/sky/audio/environment.ts) combines shared bird and insect recordings with each scene's recording table.

The scene device has a five-second startup guard. Weather changes cancel pending work and wait 125 ms before arranging new layers. Each uncached decode shares a 6.5-second deadline with its transfer. The mix keeps encoded bytes and up to three decoded recordings across weather changes. Stopping the mix clears both caches. Verify a failed layer and a weather change while loading. Preserve [Wind](../provenance/wind-recordings.md), [Train](../provenance/train-recordings.md) and [sample credits](../../THIRD_PARTY_NOTICES.md). The software header does not license recordings or linked songs.
