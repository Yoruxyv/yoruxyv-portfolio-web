# First Light

First Light wakes the village on the first eligible visit. The 3.64-second entrance is a deliberate cost even when the visitor never opens a window. Count it when measuring access to a scene. Returning visitors can go straight to the page while eligible desktops prepare some graphics in the background. The [Phase 6 comparison](#phase-6-covered-painting) explains which cold-start pause improved and which one remains.

The [golden fairy arrivals](cinematic-arrivals.md) cover the six first-opening transformations after selecting a window. The entrance and the shorter cue on a return visit have separate clocks.

## Seven days from playback

[Page startup](../../portfolio/src/browser/start.ts) invokes [the gate](../../portfolio/src/sky/entrance/gate.ts) from the existing external entry. The static homepage remains usable without JavaScript. The existing `sessionStorage` key `first-light.entered` consumes this tab’s opportunity on navigation. Reload, history, fragments, restored scroll, a hidden document, motion and accessibility preferences, existing focus and unsupported capabilities keep their original protections. A bypass in this tab does not start a week. An opener may copy session storage.

A canonical positive millisecond timestamp in `localStorage` under `first-light.played` suppresses an eligible film until exactly 604,800,000 ms after playback. Ordinary visits do not write or renew it. The first tick records playback even if the visitor interrupts the film later. Escape also records it during setup. A pre-start error leaves the previous value alone. The gate rechecks immediately before writing in case another tab started meanwhile. Two simultaneous starts can still race because Web Storage has no atomic check and set. Malformed, fractional or future values leave the next eligible visit free to play. Moving the clock backwards can replay the film and moving it forwards can expire the week.

The gate can use the tab alone if origin storage fails and the origin alone if tab storage fails. When neither works the page stays available. A readable but unwritable store can allow setup and then release the page at the first tick. Clearing storage may allow a new entrance. The timestamp is readable within this origin and expires logically. It can remain on disk until replaced or cleared. There is no identifier, cookie, transmission, stored artwork or saved graphics readiness flag. A current 13-digit value and its key occupy 31 UTF-16 code units before storage overhead. Discovery, audio and preferences retain their separate owners.

The localized cover is a focusable modal host. It makes the underlying body children inert and records exactly which nodes it owns, including late arrivals. It does not take ownership of existing inert state. Scroll locking is scoped to the cover and the document while the cover exists. Browser zoom stays available. Escape ends the entrance. The cover has no visible skip control. A remembered sound preference remains armed through accidental gestures without creating a device for the entrance.

The gate owns an independent 1,800 ms module deadline and a final safety deadline of at most 5,000 ms from setup. [The stage](../../portfolio/src/sky/entrance/stage.ts) uses a fixed timeline and a separate recovery margin. Timers provide recovery when the browser can dispatch tasks. They cannot interrupt a blocked browser thread. Completion, failure, lost context, changed preferences, navigation, hiding, a significant resize or removal of the cover releases owned state. Late module resolution cannot reattach a finished gate.

## Painted composition

The stage uses the live painting crop, real village panes and measured window positions. [Motion](../../portfolio/src/sky/entrance/motion.ts) defines the 3,640 ms route and the order in which the painted village awakens. [Light](../../portfolio/src/sky/entrance/light.ts) paints the static night once and uses a second surface for the moving fairy and illumination. The density ceilings of 1.1 and 1.65 and nominal pixel ceilings of 1.35 and 1.85 million come from the reviewed prototype. The nominal surface limits imply about 12.2 MiB for two single RGBA buffers before rounding. Browser copies, internal textures, the small atlas and the homepage painting add to that figure. Abort cancels the clock, releases the three backing stores and removes the scoped styles along with the host.

The original [window journey](../../portfolio/src/sky/experience/journey.ts) owns its separate 1,460 ms clock. Only a real selection starts the scene delivery transaction. It starts independent requests before computing the selected window's animation geometry. The visit signal, response validation, late-result guards, retry budget and interaction handoff remain in the [loader](../../portfolio/src/sky/experience/experience-loader.ts). A scene still waits for its own readiness and the original reveal. The entrance never selects a scene.

## Bounded graphics work

- The [native Visitor pass](../../portfolio/src/sky/experience/preparation.ts) owns its inert sample and uses the painting’s existing draw hook. The covered path reports progression, completion and removal to the film. Only a connected cover shields accidental input. The gate dismisses and cancels film work on Escape without waiting for any optional work. A trusted handled Escape from the just-removed host can leave an unfinished room pass eligible. It withdraws the pending idle grant. It cannot create another pass, revive an aborted owner, keep Train sheets or extend the deadline.
- [Admission](../../portfolio/src/sky/entrance/admission.ts) observes the entrance clock. It waits for a run of stable frames, allows a single outstanding idle job, rejects stale, timed-out and too-small grants and backs off after expensive work or a long frame. At 144 Hz a display period is about 6.94 ms. A fixed requirement of 7 ms of idle time would often be unattainable. The adaptive floor starts at 2 ms and incorporates the observed period and cost. Admission ends at 92% progress even when unfinished.
- [The desktop path](../../portfolio/src/sky/entrance/start.ts) requires a focused visible document, fine hover, the existing desktop screen gate, normal motion and colors, at least eight reported logical processors and 8 GiB, a usable native idle API, WebGL painting, a 4G effective connection and no data-saving preference. It accepts DPR 1 or 1.25 and at most 3.5 million viewport pixels. A low positive downlink estimate requires independent fresh same-origin timing evidence. [Resource Timing](https://www.w3.org/TR/resource-timing/#dom-performanceresourcetiming-transfersize) reports 0 bytes for local cache hits and 300 for validation. Neither qualifies, even when the encoded size still describes a large cached body. Without enough fresh samples, graphics work waits for the ordinary path. Missing capability data takes the ordinary path. The film works independently on mobile.
- Only the build-selected Train program can be requested early. The optional path checks the same-origin path, fingerprint, SHA-256 metadata, redirect policy, success status, URL, immutable cache policy, script MIME and continuing eligibility before calling the same literal import as activation. An early fetch followed by import can create two timing entries. Check real transferred bytes. Train and Visitor markup, scene styles, Visitor modules, shared activation code and sound are outside this permission. A user who previously enabled sound retains the existing preference behavior.
- [The ticket sample](../../portfolio/src/sky/entrance/sample.ts) shares the real ticket’s [rim and wave](../../portfolio/src/shared/stamp.ts) and paint variables. The filled marks around the ring live only in the Train fragment. It runs only after the native Visitor sample finishes and relinquishes its layer. The sample is inert and masked. No live scene, texture cache or audio device is constructed for it.
- [Train](../../portfolio/src/sky/train/train-art.ts) advances its existing coast and rain generators in bounded steps. The film keeps the same canvases and iterators without requesting a pattern snapshot after each step. Dwell and paced openings keep their snapshot requests. The foreground remains on the activation path. The optional [lease](../../portfolio/src/sky/entrance/lease.ts) is passive and lasts at most 35 seconds after successful completion. Deep scroll, unrelated input, focus loss, zoom, changed dimensions, page lifecycle and capability changes can reclaim it sooner. A trusted 450 ms Train dwell or a visit can take ownership only at an exact matching size with intact contexts. No owner can consume the same work twice. Unclaimed surfaces shrink on release. Existing post-visit PNG reuse is separate.

## Desktop glow and lift

On fine, hover-capable screens wider than 800 CSS pixels, the [gate](../../portfolio/src/sky/entrance/gate.css) keeps the header laid out but hidden for a little longer than the window map. The [stage clock](../../portfolio/src/sky/entrance/stage.ts) restores the page, map and header on the first available ticks at or after 408.408, 480.48 and 655.2 ms respectively. One late tick can pass several thresholds. The sky normally starts fading at 990.08 ms and the header’s opacity track starts its fade at 84.6% of the film. Removing the gate clears every hold, including on Escape, a failed mount and a context loss.

In the [main](https://github.com/Yoruxyv/yoruxyv-portfolio-web/actions/runs/52749658900/job/163264851009) and [profile PR](https://github.com/Yoruxyv/yoruxyv-portfolio-web/actions/runs/52760842029/job/163301366176) failures the backdrop was covered but the map returned under a partially transparent sky. Native opacity can advance while the stage waits for its next callback. Keep the sky track paused at full opacity through the tick that restores the header. On the following tick it joins the original start time, even if the browser missed the normal fade boundary. The route, keyframes and 3,640 ms finish stay fixed. The [missed-lift regression](../../portfolio/tests/e2e/sky/village/entrance.spec.ts) delays callbacks while the native veil advances and checks both the covered transition and the subsequent fade. A style sample cannot establish physical display timing.

An omission test on the merged release put a pause around the first covered page paint, before the first moving trail stroke. Withholding only the header or only the hero actions helped. Removing the masked shell alone left the pause. Revealing the header with the map was inconclusive in four pairs and increased the median interval overlapping lift. The separate cue keeps those first uses apart without another surface or work loop.

In eight fresh pairs against `16d0bf2`, the longest interval overlapping 250–480.48 ms of the film fell in seven. The medians were 94 and 59 ms. Four standalone pairs went from 115 to 52 ms and four followed by a real opening went from 73 to 66 ms. The longest candidate interval still reached 97 ms. The next phase through 850 ms improved in six pairs. Count the whole interval on either side of a phase boundary. A long wait can contribute to both phases. The median paired change in navigation-to-release was −5.9 ms.

A separate four-pair check after extracting the cue helper used the same thresholds and a Visitor opening after the film. The glow peak improved twice and worsened twice. The medians were 59 and 56 ms but the paired median change was +3.5 ms. Lift improved in three pairs, from 59 to 38 ms by medians. The paired change in accumulated time above 20 ms between glow and release was +19 ms. The improvement around the crest did not consistently reduce waits across the entire entrance.

The glow was also visible in two separate pairs of screencasts. Near its crest, the longest interval between bright-core samples overlapping 300–540 ms fell from 128 to 49 ms and from 136 to 72 ms. This includes intervals ending after 540 ms. Later sampled movement was mixed and the capture itself can skip frames.

A separate check matched the foreground light’s drawing ticks to Chrome reports with a commit. Compare the latest matching pose per presentation, including the largest position change during acceleration and the faster flight. At 1536 × 730, the median crest interval fell from 52 to 49 ms but improved in only two of four pairs. Through 972 ms the largest step fell from 39 to 24 CSS pixels in medians, improving in every pair. During the faster flight it rose from 36 to 44 pixels. In two additional pairs at 1416 × 870 and DPR 1 the crest interval grew from 69 to 83 ms, with one first pose already past 250 ms. This check left the crest improvement uncertain across layouts. Keep the two measurement methods separate because a background update can arrive while the light holds its previous pose.

Except for the second layout above, these are local Chrome presentation reports on Windows at 1536 × 730 CSS pixels, DPR 1.25 and approximately 144 Hz using AMD Radeon D3D11. Compare fresh processes in both orders, anchor to the first stage frame and check the first sky separately from the visible glow. The early wait before the sky is drawn and later interruptions remain. Browser feedback does not establish panel timing. See the [gate tests](../../portfolio/tests/e2e/sky/village/entrance.spec.ts) for release and visibility checks. The Phase 6 results below describe their original builds.

### Checking the missed lift

The [showcase PR](https://github.com/Yoruxyv/yoruxyv-portfolio-web/actions/runs/52922509162/job/163846147995) and [main](https://github.com/Yoruxyv/yoruxyv-portfolio-web/actions/runs/52934093717/job/163885505017) both preserved the cover and resumed fading. The traces recorded only a failed comparison of the two start times. Replaying the main build in Chromium 159 with a first frame of `858.2` ms gave `858.1999999999999` for the veil and `858.2` for the sky. Both received exactly `858.2` and reported the same elapsed time on the resumed frame.

[Blink snaps a start near the current timeline time](https://github.com/chromium/chromium/blob/159.0.8154.6/third_party/blink/renderer/core/animation/animation.cc#L1398-L1409) to avoid a [phase error at zero](https://github.com/chromium/chromium/commit/6dcd098b77ba906af2e1171dd90f5737cc9207ab). The veil can take that path. The held sky receives a past time and uses the [millisecond conversion](https://github.com/chromium/chromium/blob/159.0.8154.6/third_party/blink/renderer/core/animation/animation_time_delta.h#L26-L55). Converting timeline microseconds directly to seconds or going through milliseconds can produce different doubles. A different first frame can make the old comparison pass on an unchanged rerun.

After a release build, run `npm run test:e2e -- sky/village/entrance.spec.ts --grep "a missed lift"`. To reproduce the distinction in isolation, assign one frame’s timestamp to two document animations, one in that callback and the other in the next. Compare their starts across fractional timestamps. The regression uses the original callback timestamp for two effect-free native clocks, one per assignment frame. Each layer must match its own reference exactly. On failure, inspect the expected and actual starts, signed difference, timeline, playback state and opacity. Keep the cover check at restoration and check the same held fade on the very next callback. Waiting for a later frame could hide a late start.

## Phase 9 foreground results

Fresh Chrome 153 processes on Windows compared `16d0bf2` with the approved candidate in both orders. Each visit held the foreground on AC power with AMD Radeon D3D11 acceleration. The two standard pairs continued to [Visitor](portrait-openings.md#phase-9-qualification-on-desktop-and-phone) and the four wide pairs to [Train](midnight-frequencies-performance.md#phase-9-wide-desktop-confirmation). One wide baseline launch timed out waiting for foreground selection before navigation and was repeated.

| Median per entrance, baseline → candidate | 1536 × 730, DPR 1.25 |   1416 × 870, DPR 1 |
| ----------------------------------------- | -------------------: | ------------------: |
| Peak glow gap, ms                         |        55.59 → 45.14 |      100.70 → 59.04 |
| Peak acceleration gap, ms                 |        48.62 → 41.66 |      100.70 → 59.04 |
| Largest acceleration step, CSS px         |        39.90 → 34.23 |       34.80 → 31.74 |
| Peak fast flight gap, ms                  |        41.63 → 45.12 |       48.62 → 48.59 |
| Largest fast flight step, CSS px          |        43.78 → 43.83 |       43.81 → 47.93 |
| Peak fade gap, ms                         |        34.73 → 27.75 |       34.72 → 34.72 |
| Summed excess over 20 ms, ms              |      158.37 → 141.11 |     214.56 → 176.95 |
| Summed excess over 50 ms, ms              |          5.59 → 0.00 |       63.18 → 13.19 |
| Navigation to film end, ms                |  3,833.00 → 3,840.05 | 3,808.20 → 3,828.95 |

Match the latest drawn pose to each Chrome presentation with a commit. The stage clock divides the sample into glow (250–480.48 ms), acceleration (480.48–972.24 ms), fast flight (972.24–2,600 ms) and fade (2,600–3,380 ms). A gap spanning lift counts in both adjacent peaks. For summed excess, clip each interval to 250–3,380 ms and count only the time above the threshold once.

Both standard pairs and three of four wide pairs had shorter glow and acceleration gaps. The largest fast step grew in three wide pairs. The median time from navigation to film end rose on both layouts. These small samples cannot establish a faster entrance or show which poses reached the display.

### Foreground memory

At 1416 × 870 and DPR 1, each workload had one pair on the candidate. The control reported 4 GiB through `navigator.deviceMemory` to disable extra preparation. Values are differences in Windows private commit across Chrome’s browser, renderer and GPU processes in MiB. Compare each phase’s maximum with the matching control maximum. Recovery compares medians around each checkpoint after film end or final dismissal.

| Workload                                           | Early peak | Later preselection peak | Scene peak |   10 s |  30 s |           60 s |
| -------------------------------------------------- | ---------: | ----------------------: | ---------: | -----: | ----: | -------------: |
| [Existing limits](#session-and-preparation-checks) |       +112 |                     +96 |        +96 |    +32 |   +20 | +10 diagnostic |
| No selection                                       |     +77.24 |                  +72.13 |          — | +14.34 | +9.49 |          +0.47 |
| Six alternating Train and Visitor visits           |     +77.97 |                  +71.72 |     −59.42 |  +2.26 | +1.09 |          −3.33 |

Both completed films stayed within the limits and met the one-minute diagnostic target. The early allowance ends two seconds after the film or at selection, whichever comes first. The scene peak reached 1,141.42 MiB against 1,200.84 MiB in the control. These readings include process caches. Headless recovery varied, and these two foreground pairs leave abandonment and mobile memory unmeasured.

## Phase 9B WebGL startup

The [painting renderer](../../portfolio/src/sky/painting/painting.ts) requests `KHR_parallel_shader_compile` once on its own context before compiling either shader. [Chromium 153](https://chromium.googlesource.com/chromium/src/+/refs/tags/153.0.8010.48/third_party/blink/renderer/modules/webgl/webgl_rendering_context_base.cc#5070) creates the asynchronous completion query only when the extension is enabled at link time. If the request comes later, [completion polling](https://chromium.googlesource.com/chromium/src/+/refs/tags/153.0.8010.48/third_party/blink/renderer/modules/webgl/webgl_program.cc#69) can issue synchronous program queries.

The poster stays in place during polling. The four-second deadline and task yields are unchanged. Without the extension the renderer skips polling. Both paths check `LINK_STATUS` before configuring and uploading textures. The [lifecycle tests](../../portfolio/tests/e2e/sky/rendering/renderer-lifecycle.spec.ts) exercise the call order, pending link, missing extension, failed setup, invalid shader and context loss.

Two foreground pairs compared `873a4be` with the correction in opposite visit orders on Windows with Chrome 153, AMD D3D11 and a 144 Hz display at 1536 × 730 CSS pixels and DPR 1.25. The original renderer made eight and seven synchronous `GLES2Implementation::GetProgramiv` calls on the main thread (10.92 and 36.89 ms total wall time per visit). The correction made none in either trace. A separate headless sequence recorded eight calls on the original, zero after the correction and eight after restoring the original. These are internal calls. JavaScript still polls for completion and verifies the link. Shader readbacks matched across all three runs at standard, wide and emulated portrait sizes.

### Presentation and interaction

Eight paired desktop visits through First Light, a wheel scroll and Visitor used fresh Chrome processes, evenly split between the two [Phase 9 layouts](#phase-9-foreground-results). Count each distinct full or partial presentation timestamp once. For excess, sum only the portion of each interval above 20 ms after clipping it to the measurement window.

| Desktop median in ms                                                    | Original | Corrected |
| ----------------------------------------------------------------------- | -------: | --------: |
| First Light excess, 250–3,380 ms from the stage clock                   |   174.55 |    159.04 |
| Peak gap from wheel input to selection                                  |    13.90 |     13.92 |
| Visitor peak gap, 155–1,340 ms from flight start                        |    59.05 |     62.50 |
| Visitor excess, click through the end of flight                         |   254.38 |    296.08 |
| Click to first full feedback with a commit after controls became usable | 1,522.12 |  1,523.48 |
| Peak gap in the first usable second                                     |    27.79 |     27.79 |

The film row uses seven pairs because one control’s first feedback arrived at 270.88 ms. Visitor excess rose in all four initial comparisons on separate loopback origins. One corrected visit had a 152.77 ms gap. In four follow-up pairs on a single origin, reversing the order within each layout, both travel peak and excess fell in three pairs. The median paired change in excess was −28.58 ms in that check. The initial slowdown did not consistently repeat. These small samples cannot establish perceptually smoother motion.

In one wide Train pair the travel peak was 34.72 ms on both builds. Pointer down to full feedback went from 359.75 to 394.40 ms. A returning Visitor pair skipped First Light and had 69.5 ms travel peaks on both builds. Back/forward restoration kept the same document and WebGL renderer without replaying the film.

On a physical vivo V40 Lite with Android 15 and Chrome 159 the extension was unavailable in both builds. Direct link checks took 13.7 and 13.4 ms. The film, star interaction, swipe, Visitor pet, Train stroke and warm reopenings worked. First full feedback came later and flight excess rose in both scenes. Peak turn gaps fell from 83.36 to 75.01 ms in Visitor and 175.02 to 149.98 ms in Train. There was one pair per scene with USB interruptions between visits and a charging change for Visitor. This verifies the fallback on this phone. It cannot establish a mobile performance gain.

### Foreground memory after the correction

The [same control and limits](#foreground-memory) apply to both workloads on the corrected build. Each row compares one matched pair in MiB.

| Workload                                 | Early peak | Later preselection peak | Scene peak |   10 s |   30 s |  60 s |
| ---------------------------------------- | ---------: | ----------------------: | ---------: | -----: | -----: | ----: |
| No selection                             |     +65.39 |                  +57.74 |          — | +17.26 | +14.38 | +5.00 |
| Six alternating Train and Visitor visits |     +77.41 |                  +69.84 |     −46.94 |  −1.57 |  −2.37 | −2.05 |

An earlier idle comparison spanned a change in desktop workload. It exceeded the 30-second limit (+21.03 MiB) and the one-minute diagnostic target (+12.17 MiB). The matched comparison reversed the order under stable conditions. A control with a sampling gap over 300 ms was discarded and repeated. Both matched pairs stayed within the limits and met the diagnostic target.

## Phase 6 covered painting

The first sky and the page underneath it can compete for graphics work. The reference build (F) restored the entire page on the first available tick at or past half of `lift` (240.24 ms). In separate diagnostic visits, delaying the covered page paint moved a substantial pause with it. The very early pause remained when a separate probe held the poster's decode promise open to prevent the page's WebGL renderer from starting. Hardware acceleration stayed enabled. The evidence does not isolate a particular shader or driver operation.

The approved build (M) uses two thresholds on the existing [stage clock](../../portfolio/src/sky/entrance/stage.ts). On hover-capable screens wider than 800 CSS pixels with a fine primary pointer, the [gate stylesheet](../../portfolio/src/sky/entrance/gate.css) hides the covered page without changing layout. The site resumes painting at 85% of `lift` (408.408 ms), then the window map at `lift` (480.48 ms). Both changes happen on the next available tick, which can be the same tick on a busy browser. The sky stays opaque until 990.08 ms. The map keeps its geometry and running animations. Removing the cover releases both visibility rules even before the first tick. No renderer signal, extra timer or persistent graphics cache is involved.

### Cold browser results

Eight matched pairs on the same Windows laptop gave the following medians in milliseconds. The second pause shrank in all eight pairs. Across the film, cumulative time beyond 50 ms per interval fell by about 42%. The largest interruption barely changed in the paired comparison. The first pause grew by about one refresh period in the median pair.

| Chrome presentation interval                             |     F |     M |
| -------------------------------------------------------- | ----: | ----: |
| Peak starting before 200 ms                              | 156.3 | 163.2 |
| Peak starting 200–990 ms into the film                   | 159.7 |  62.5 |
| Peak after 990 ms                                        |  27.8 |  27.8 |
| Largest gap during the film                              | 159.8 | 163.2 |
| Sum of excess over 50 ms during the film                 | 216.0 | 125.7 |
| Sum of excess over 50 ms through the first usable second | 229.2 | 144.4 |

The median paired change in time from selection to usable controls was −0.1 ms. One immediate Train response took 63.7 ms on M versus 14.0 ms on F. A prepared Visitor visit still showed an 83.4 ms gap after landing. A cold browser may hesitate even with cached files. Faster openings and uninterrupted motion are not guaranteed.

In an earlier comparison of returning visits, the median peak during homepage preparation was 21.1 ms with only the playback policy, 34.7 ms with the fuller sample and 27.8 ms with F's smaller sample. M retains that direct path. That study measured six visits per version in the 700–4,300 ms window before selection at five seconds. Its results are separate from the eight cold pairs.

### Reproducing the comparison

Use identical release inputs and the same source revision metadata for both builds. The F reference uses a single `data-backdrop` change at `lift / 2` with no `data-map` selector or write. All other runtime inputs match. Check file digests before testing. The split added 36 Brotli bytes and 61 decoded bytes to cumulative JavaScript with the entrance on the measured inputs. The initial integration reproduced all 90 release files of M with those inputs.

During review, the room-to-stamp transition moved into `finishRoom` in the [Visitor pass](../../portfolio/src/sky/experience/preparation.ts). The extraction kept the same conditions, cancellation signal and delays. With matching inputs the entry script grew by three decoded bytes. The remaining differences were generated filenames, references and integrity metadata. On desktop and emulated touch, the updated build matched M at 17 points on the timeline and in eight full captures per viewport. The hardware numbers above describe the original M build.

Use a fresh accelerated Chrome process and profile per visit with matching compressed local servers. The study used Chrome 153.0.8010.48, AMD Radeon graphics through ANGLE D3D11, a 1920 × 1080 display at 144 Hz and a 1536 × 730 CSS viewport at DPR 1.25. The machine was on AC power. The OS and driver caches were left intact. Randomize the order within each pair. Repeat each of immediate Train, immediate Visitor, Train after five seconds and Visitor after five seconds twice. Send a real 180 CSS pixel wheel gesture, allow 160 ms to settle and select the pane. Include the flight, landing and a full usable second.

Trace from navigation. Match Chrome `PipelineReporter` events to the document renderer and layer tree. Count unique full and partial presentation endpoints, keeping full endpoints separately for input response. Include the full duration of gaps crossing the film boundaries. Classify the second peak by the gap's start relative to `first-light-start`. For cumulative excess sum `max(0, gap − 50 ms)`. Check Windows foreground window and process ownership independently of browser focus. Exclude ownership loss, sampling holes of 300 ms or more, missing marks, invalid activations and trace loss. Keep diagnostic probes and screenshots separate. The foreground sampler also recorded process memory, but only the separate trace-free walks were used to check the memory limits. The intervals describe browser presentation feedback, with no direct optical measurement.

Separate trace-free walks covered abandonment, six alternating openings and Escape. The control ran the same M film with `navigator.deviceMemory` reporting 4 GiB to disable preparation. The largest observed private-commit differences for M were +32.2 MiB during use and +12.9, +8.4 and +8.0 MiB at 10, 30 and 60 seconds. Temporary scene and sample nodes were released. Each condition had one walk per version. F's Escape walk was +10.7 MiB at 60 seconds, above the +10 MiB diagnostic target. The [recovery limits](#session-and-preparation-checks) still apply. The native sky comparison and the stepped desktop and emulated touch comparisons matched F. These checks leave physical phone performance unmeasured.

## What to measure

Run against a release build with immutable fingerprinted assets. A development server or a synthetic idle callback cannot establish admission. Preserve the exact browser version, viewport, display frequency, GPU backend, AC state, background workload and build hashes. Use fresh foreground Chrome processes. Alternate matched orders and keep incomplete pairs separate.

1. On the public homepage and the release, record navigation, first paint, eligibility, lock duration, input, full presentation feedback, the flight, reveal, scene readiness and one interactive second. Compare both earliest access and selection at the same navigation age. A faster animation segment cannot compensate for a slower complete journey without an explicit product decision.
2. Read the GPU process and browser presentation feedback from a lossless trace with `benchmark,blink.user_timing`. Align to the document time origin. Treat animation callbacks and long tasks as diagnostic clues. They cannot establish frame presentation. Report peak intervals, the interval crossing the press and the complete interactive tail. Keep networked and local comparisons separate.
3. Inspect `first-light-start`, `first-light-end`, `first-light-held`, `first-light-release` and `first-light-handoff` marks. A hold alone proves no reuse. Handoff details record coast and rain work transferred, including partial work. Count fresh and cached resource responses separately.
4. Measure no selection through a minute, Escape, deep scroll, cold and repeated Train and Visitor visits, and a minute after final dismissal. Record process private bytes and GPU process memory separately. They overlap. Compare against the same film without added preparation and inspect remaining nodes and surfaces. Avoid forced collection.
5. Repeat with touch, rotation, keyboard, storage denial, reduced motion, history, blocked assets, cancellation and late resolution. Keep deliberate pose sampling, clock controls and screenshots out of timing trials. Device emulation exercises layout and policy. Physical mobile thermal and GPU behavior require a device.

## Release checks

Run `npm run quality:source`, `npm run build:release`, `npm run links:check`, `npm run assets:check`, `npm run test:e2e` and `npm run lighthouse:check` using the repository setup. Run the pinned visual comparisons as described in [the visual test instructions](../../portfolio/tests/visual/README.md). The targeted first-visit tests are in [entrance.spec.ts](../../portfolio/tests/e2e/sky/village/entrance.spec.ts). Existing steady-state clock and hover tests can use a returning tab. They do not substitute for first-visit checks.

The [performance contract](../../portfolio/scripts/performance/performance-contract.ts) charges each locale for the linked page, the first visit including the stage and an admitted desktop including Train. The activation inventory still charges the complete Train distribution. The [release limits](../operations/verification-and-release.md) apply to each cumulative step independently. Keep the linked gate, stage and conditional Train body in the accounting even when a local run hits the HTTP cache.

## Historical comparison with First Light 07 on port 4211

The 07 and 08 sections below describe earlier builds against `56242955613b77dd8db904cc4c69283fef812095`. Their timings and delivery limits belong to those revisions.

On 26 December 2026, the reviewed integration and an independently applied patch produced the same 89 release files on the offline fixture. The local review archive is named `ready-07`. Its `REPRODUCE.md` describes the hardware controls, scripts, frame ledger and results below. Large traces, browser profiles and captured public content are outside the repository. The reviewed runtime was served on port 4211, alongside the adaptive prototype on 4204 and the approved 07 prototype on 4205.

The hardware run used fresh visible Chrome 153 processes on AC, AMD D3D11 at 1920 × 1080 and 144 Hz, with a 1536 × 730 CSS viewport at DPR 1.25. The table gives the longest presentation interval in milliseconds within the trusted press through the first usable second. It includes the part of a gap overlapping the start or end of the window. These are five paired triplets from the frozen schedule in `perf/runs/extra-final`. They are checks for regressions with very limited statistical power.

| Scene and delay                  | Adaptive | Approved | Integrated |
| -------------------------------- | -------: | -------: | ---------: |
| Train immediately                |     83.4 |     69.4 |       62.5 |
| Train after 2 s                  |     90.3 |     73.8 |       76.1 |
| Train after 30 s                 |     83.3 |     62.5 |       69.4 |
| Visitor after 2 s, first order   |     76.6 |     68.8 |       75.7 |
| Visitor after 2 s, reverse order |     76.3 |     69.5 |       68.8 |

All five integrated visits recorded 13 native Visitor groups. The three Train selections accepted coast and rain generator counts of 11 and 5, 11 and 4, and 10 and 0 respectively. Each included one transferred Train program and one cache response. The later triplet demonstrates partial reuse at 30 seconds. No observation guarantees graphics driver residency or a complete background paint. Different runs reached the first full presentation after a press in 18–98 ms. The first usable second peaked at 35 ms or less on these five visits.

The live comparison used separate Chrome processes and the actual public homepage. Both pane centers required a 180 CSS pixel scroll. Scrolling as soon as each page was available interrupted the public Visitor pass after one group. In a control with scrolling near 4.25 seconds and selection near 4.56 seconds after navigation, both pages reached 13 groups. Train's opening peak changed from 90.3 to 55.6 ms and Visitor's from 62.4 to 55.6 ms. This is one example per scene. Real network versus localhost delivery, browser caches and input order limit what can be attributed to the entrance. Reproduce both sequences before inferring a benefit.

### Costs recorded for 07

- The first available Train and Visitor selections in the live study reached usable scenes at 3.89 and 2.76 seconds after navigation. The integrated examples took 5.61 and 5.57 seconds. The cover also holds a visitor who never opens a window. Reloads and bypasses avoid the stage.
- Four of the five local integrated visits had early presentation gaps of 299–340 ms during the initial glow. The approved examples in the same triplets had entrance peaks of 90–104 ms. Maximum integrated gaps after the 480 ms lift point were under 49 ms in this sample. Separate instrumented launches found synchronous homepage WebGL acquisition lasting 200–350 ms. This is a plausible contributor, with no direct attribution of an individual gap to a shader or raster operation. Moving a wait before first paint would still count against navigation.
- In the first valid deep-scroll pair against the same film without added preparation, private commit rose by 94.9 MiB at peak and by 46.7, 24.8 and 13.0 MiB at 10, 30 and 60 seconds. This earlier integration relinquished its hold within 47 ms. Windows private memory includes driver and process caches. A release mark does not prove reclamation. Keep foreground mismatches separate.
- The maximum offline text totals were 60,748, 69,215 and 80,142 compressed bytes in linked, film and admitted modes. Cumulative Brotli JavaScript was 16,413, 24,880 and 35,807 bytes. All three exceed the existing 15,360 byte script ceiling. Live activity content can also consume linked page headroom. The integration leaves the approved limits in force.

The visual checks matched 25,487 route samples and 381,245 canvas instructions against 07. Paired screenshots at 410, 1,700, 2,500, 2,880 and 3,310 ms on desktop and an emulated phone matched the two entrance canvas pixels and sampled control states with parallax alignment. The animated painting below the canvases still varied. These checks complement the pinned visual suite and a physical phone review. They cannot establish mobile GPU behavior, battery consumption or a guarantee of smoothness.

## First Light 08 and the covered homepage

The integrated entry runs after parsing the page. The approved prototype begins loading its film at the start of the body. In the integration the first film paint can coincide with the homepage's first raster work and synchronous WebGL setup. Two instrumented integrated launches spent 349 and 353 ms in the first WebGL context request. One included a 333 ms GPU command buffer wait before shader compilation. Moving the request in isolation shortened that call while large presentation gaps remained. These traces support competition for early graphics work. They do not establish a shader defect or a second renderer.

The 08 correction restored the site and window map together on the first tick at or after 240.24 ms, halfway to lift. [Phase 6](#phase-6-covered-painting) later separated those two changes. The [entrance tests](../../portfolio/tests/e2e/sky/village/entrance.spec.ts) check geometry, opacity, interaction isolation and restoration.

### Repeatable comparison

Build the release at the root URL and serve the static files locally. Use a fresh visible, accelerated Chrome process and a new profile for each visit. Counterbalance all six orders of the approved prototype, first integration and correction. Use immediate Train, Visitor after two seconds, Train after two seconds, immediate Visitor, immediate Train and Visitor after two seconds. Start tracing before navigation. Keep the real wheel and pointer actions, the 1,460 ms flight, panel completion and first usable second. Reject missing presentation coverage, data loss, hidden documents and failed activations. Record Windows foreground ownership independently.

Compare navigation to the first full Chrome presentation and first contentful paint alongside the longest interval between presentations during the film. Report the opening 480 ms separately from the remainder. Keep crossing intervals and the original start of navigation. Inspect context calls and GPU waits in separate diagnostic traces to avoid instrumenting the comparison itself.

On the 144 Hz Windows laptop, six fresh triplets gave median first full presentations of 407, 284 and 230 ms in prototype, integration and correction order. Median in-film peaks were 104, 236 and 160 ms. The correction reduced the paired median peak by 73 ms. One block regressed by 62 ms and one changed by less than 0.1 ms. The corrected late-film peak stayed below 49 ms. The prototype still delivered a more continuous opening glow. Browser visibility and Windows foreground ownership disagreed in these timing trials, so these are browser pipeline results with no panel-level qualification.

Three Train flights per build had median peak gaps of about 62.5 ms. For Visitor the integrated and corrected medians were 55.6 ms for the flight, with a 10 ms increase in median time to the first full presentation after input. One paired screening visit per other scene and one Projects navigation showed no established general benefit. Keep the other four scene programs on demand.

The maximum localized offline text sizes are now 60,738, 69,233 and 80,129 Brotli bytes for linked, entrance and admitted routes. The corresponding JavaScript sizes are 16,418, 24,913 and 35,809 compressed bytes and 44,517, 64,267 and 90,625 decoded bytes. These exceeded the pre-integration delivery limits. Compare the approved release contract below.

### Foreground memory follow-up

Six accepted launches compared this integration with the approved film without its extra plan. Require the exact visible Windows browser window and PID to hold the foreground for seven seconds before navigation and at every subsequent sample. Disable browser focus emulation, verify the CDP process set, and reject changes of owner or AC power. A second GPU PID at the first Train checkpoint invalidated the initial control. Only that control was repeated. Keep this nonconsecutive pair separate from the historical samples.

The no-selection peak was +103.2 MiB of browser, renderer and GPU private commit, over the +96 MiB limit for this comparison. The excess fell to +26.8, +8.3 and +0.2 MiB at 10, 30 and 60 seconds after the film. The hold expired at 35 seconds. After two Train and two Visitor openings in alternation, the last one-minute residual was +9.98 MiB. Escape left +15.9 MiB after a minute, above the +10 MiB target. Deep scrolling released the hold in about 41 ms and left +5.7 MiB after a minute. Each workload has one pair. The peak exceeded the original hard limit. The Escape residual still misses the diagnostic target. A process memory reading includes caches and does not identify a retained scene resource on its own.

### Interpreting the memory readings

The hard peak compares each process group's maximum private commit in the same phase. During the visit without selection, those maxima were 593.46 and 696.63 MiB. GPU process private commit at the respective peaks differed by 98.07 MiB. The candidate exceeded the control maximum plus 96 MiB in 22 consecutive samples spanning 1.69 seconds. At five seconds after release the median difference at that particular age was still +110.29 MiB, as control memory had also fallen. A difference of maxima and a difference of simultaneous medians answer different questions. Keep both in reports. Do not add dedicated or shared graphics allocations to private commit.

Escape left differences of +9.83 MiB in the renderer, +5.15 MiB in the GPU process and +0.93 MiB in the browser at one minute. These readings include allocator and graphics caches. The [ownership tests](../../portfolio/tests/e2e/performance/entrance.spec.ts) keep references to large detached 2D sheets across Escape. They check immediate reduction to a single pixel, absence of a hold, removal of the samples and no revival after the original finish time. They also exercise a real immutable HTTP response, cache reuse, dwell and keyboard selection. The clock, device signals and idle grants are controlled to reach this optional path on CI. Use native trials for timing and memory.

The pre-selection maximum occurs before the 35-second expiry. Escape bypasses that hold entirely. Shortening the lease cannot fix either observation and could discard reusable work during browsing. The excess over the original cap was larger than the nominal single-buffer storage of the static night layer. No change to the artwork, retention, pixel density or preparation schedule follows from these samples. Repeat a matched pair if the residual grows, ownership changes or the presentation changes.

### Authenticated release snapshot

On 26 December 2026 the release used the same profile, activity and contributions captures as its unmodified control. The following counts are cumulative bytes for the page and its automatic text resources. Each file is compressed separately. The optional Train script remains fully charged to a cold activation.

| Visit               | English Brotli | Indonesian Brotli | Chinese Brotli | JavaScript Brotli | JavaScript decoded |
| ------------------- | -------------: | ----------------: | -------------: | ----------------: | -----------------: |
| Control             |         59,186 |            60,234 |         60,357 |            15,191 |             40,723 |
| Linked page         |         60,827 |            61,886 |         62,008 |            16,418 |             44,517 |
| With film           |         69,322 |            70,381 |         70,503 |            24,913 |             64,267 |
| With film and Train |         80,218 |            81,277 |         81,399 |            35,809 |             90,625 |

Use the repository's authenticated content workflow, keep the three generated inputs constant across both builds and compare the output of `npm run assets:check` against the offline fixture. Reconcile the three page hashes before using browser and Lighthouse results. Capture both first and returning tabs. Ordinary content changes can alter the compressed HTML and push totals across a limit. These measurements were collected before the approved limits were applied.

## Session and preparation checks

The playback decision and [Visitor eligibility](../../portfolio/src/sky/experience/preparation.ts) are independent. The direct page uses at most one pending native idle request after a WebGL draw. Timed-out grants or grants with at most 2 ms left do no work. Shallow scrolling up to 55% of viewport height pauses the current pass until at least 320 ms after the latest wheel or scroll. A deep scroll, zoom gesture, nested scroll, untrusted scroll, selection, focus change, resize, hidden page, context loss, capability change or expiry releases ownership. The budget is 4.3 seconds from the original claim even when the film is dismissed early.

A direct visit can sample the shared stamp only after the room has released its layer and the page is partway down the hero. The sample omits decorative stock, glass trim and extra lights. The mask remains inert and outside hit testing. No scene fetch, sound, Train preflight or 35-second lease follows this direct path. The ordinary 450 ms Train dwell and actual selection still have their own verification and handoff. The historical comparisons in this document describe their own builds.

On `pagehide`, release the entrance, room pass and unclaimed Train work even if the browser keeps the document in its back/forward cache. A persisted `pageshow` resumes the existing painting. It must leave the cover removed, the original playback timestamp unchanged and the pass stopped. The [handoff tests](../../portfolio/tests/e2e/performance/entrance.spec.ts) exercise these event handlers with a controlled clock. For a browser cache check, navigate away during playback, go back and confirm `pageshow.persisted` before treating it as a cache restoration.

### Why the ticket stays on its existing rendering path

A local 144 Hz comparison on 26 December 2026 tried a temporary compositing hint on the hidden ticket SVG. It disappeared before landing and left the visible stamp pixels and the twenty sets of fairy keyframes intact. Yet the first second after an immediate Train opening showed 48–63 ms presentation gaps in all five trials with the hint. The same interval stayed around 28 ms on the guarded reference. An improvement confined to the stamp did not justify moving work next to interaction. Keep the full room pass, the smaller direct sample, the original scene CSS and the original flight clock. Check both the flight and the following second when revisiting this decision.

The integrated release keeps every experience activation limit. The approved [delivery ceilings](../operations/verification-and-release.md) cover the linked page, the additional film and the cumulative admitted desktop path. Each includes its own JavaScript and combined checks. The linked budget also applies on a first visit.

Use `desktopPeakLimit` when comparing matched Windows private-commit samples in MiB against the same film with the extra preparation disabled. Only a normally completed, admitted desktop film may reach +112 MiB over the control pre-selection maximum from navigation through completion plus two seconds. End that exception at selection if earlier. Keep +96 MiB for later pre-selection samples, all abandonments and scene peaks. Recovery limits remain +32 MiB after 10 seconds and +20 MiB after 30 seconds. The one-minute +10 MiB diagnostic target remains unchanged. The 08 Escape result of +15.9 MiB and F's +10.7 MiB exceeded it. M's largest measured one-minute residual was +8.0 MiB. Do not infer a mobile allowance or use process sums as a live browser allocation limit.

Run the [entrance](../../portfolio/tests/e2e/sky/village/entrance.spec.ts), [preparation](../../portfolio/tests/e2e/sky/village/preparation.spec.ts) and [handoff](../../portfolio/tests/e2e/performance/entrance.spec.ts) tests. In a fresh browser profile, open the bare homepage, then reload, switch languages and open another independent tab. Only the first visit should play. Repeat from a fresh profile and press Escape. Scroll and tab immediately. Check a deep link before a new independent visit, storage denial, exact expiry, motion changes, focus loss and a return through history. Verify release, cancellation and normal window use even with no work completed. Compare presented frames on a real foreground display separately from deterministic test clocks.
