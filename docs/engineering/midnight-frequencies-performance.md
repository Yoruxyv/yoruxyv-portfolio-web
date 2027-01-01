# Midnight Frequencies performance study

24 December 2026 · Local measurements of the approved 4187 experience

For a visitor who lingered over the Train window, the median worst gap between presented frames during opening fell from **305 to 90 ms**. Some work moved into hover. The first opening now gives the fairy a full **1.46 seconds** on screen and takes roughly 0.7–0.8 seconds longer to reach usable controls. A mobile tap took longer to produce a complete frame. The measurements below explain why we kept the journey and where pauses remain.

The [earlier activation study](experience-activation.md) describes resource scheduling and artwork reuse. The [performance engineering guide](performance-engineering.md) covers the wider page. This study keeps their baselines separate. Version numbers identify preserved local builds. Phase 2 (4177) includes working-tree changes beyond the base commit. Checking out the parent of this change alone cannot reconstruct it.

## Why the fairy could freeze

The static portfolio ships three locales. The painted village, its controls and the opening effect must work before a deferred scene has loaded. On selection, the browser must fetch and verify the fragment, load code and styles, mount a real dialog and paint its contents. Train also builds full-resolution coast, carriage and rain layers. A short 460 ms hop could coincide with a burst of first-use raster work. Yielding JavaScript between strokes alone could still leave the browser processing several surfaces together.

In a separate diagnostic trace of 4186, a 173.6 ms Train gap began about 506 ms after selection, shortly after the first glass draw. Renderer main-thread work overlapped 0.4 ms of the gap. Chrome's GPU thread overlapped 173.5 ms, including 143.3 ms in a raster flush. These nested timings point to submission contention. They include possible driver waits and cannot identify a specific shader or measure GPU occupancy. A Wind layer inspection found all 20 lights eligible for compositing with stable paint counts. A composited light can still hold its last pose while presentation stalls.

## From painted window to usable scene

1. [Village activation](../../portfolio/src/sky/village/village.ts) distinguishes pointer selection from keyboard entry. The painted panes of the desk, Wind and Train determine hover hints while their full 44 px buttons accept clicks and taps. Keyboard focus still exposes the hint. Train, Wind, Visitor, Nursery, Moonkeeper and Atlas each receive one long entrance on an eligible first pointer visit. A completed visit consumes that entrance for the document. The desk and later pointer visits retain the short hop. Keyboard entry, retries, forced colors and reduced motion skip the cinematic path.
2. [Journey](../../portfolio/src/sky/experience/journey.ts) positions a temporary inert, accessibility-hidden popover above the dialog. The glow rises from the pane, hooks across the painting, curls at the center and dissolves. The guide blends 76% of its accumulated distance with 24% of a smooth distance ramp. A cubic B-spline smooths the resulting controls. For each 60 ms span, a midpoint error over 0.38 CSS pixels triggers subdivision down to 15 ms. The wisp and seven lights share the samples with 24 ms offsets. Ten sparks, the window glow and the arrival bloom complete the 20 elements. Web Animations moves their transforms and opacity. The [backdrop animation](../../portfolio/src/sky/village/flight.css) preserves the sound cue and the short CSS fallback.
3. The [loader](../../portfolio/src/sky/experience/experience-loader.ts) starts selected resources together. The full-size panel can paint faintly while inert. After first paint the [scene runtime](../../portfolio/src/sky/experience/experience.ts) pauses concealed loops except Atlas. At 1,130 ms the landing timer consults the actual animation clock once, allowing up to 64 ms of alignment. Arrival and preparation must both be ready for the 310 ms crossfade. At 1,540 ms a guard removes the temporary layer even if events fail. Outstanding setup retains the existing localized status, eight-second deadline and retry.
4. Escape closes the dialog. Keyboard interaction, resize, visibility or motion changes can release the flight early. Each visit owns its abort signal. A stale import cannot publish over a newer visit. Abort removes pending styles and clones and closes late bitmaps. A successful template, stylesheet and encoded texture may survive. Reopening removes a retiring clone before it can compete for focus.

### What idle preparation may own

The [build hook](../../portfolio/scripts/build/train-intent.ts) pins the fingerprinted Train script and its SHA-256 integrity value in the shell. A trusted mouse must remain over the exact pane for 450 ms. The [eligibility checks](../architecture/sky.md#train-before-selection) require focus, fine hover, idle callbacks, normal motion, sufficient viewport and memory, supported density and no reported slow connection or saving preference. Unknown memory takes the ordinary path. Only the same-origin, integrity-verified, immutable response qualifies for import. Markup, styles, shared runtime and audio still wait for selection.

There is one speculative request opportunity per document. The 6.4 second lifetime starts at entry. Leaving before selection, blur, scrolling, keyboard input, resize or teardown can abort it. [Preparation](../../portfolio/src/sky/train/train-art.ts) skips reduced backing scales and estimates above 1.5 million glass pixels. Frame and idle callbacks advance the existing coast and rain generators. A small scratch composition never paints the visible glass. Selection can take healthy partial layers with matching dimensions and scale, removing them from the speculative owner before abort shrinks the rest. A click never waits for dwell or idle work.

### Scheduling the first draw

[Train](../../portfolio/src/sky/train/train.ts) spaces eligible batches with an animation frame, a 65 ms fallback if that frame fails to arrive, and an 8 ms pause. It paces for up to 905 ms on desktop or 438 ms on coarse pointers while boarding, then uses the ordinary bounded scheduler. Snapshot requests at existing drawing boundaries give the browser opportunities to submit work. They cannot force the GPU to finish. [Concealed controls](../../portfolio/src/sky/train/train.css) enter in stages from 135 to 768 ms. The first complete composition remains a prerequisite for readiness.

Keep overlapping foreground strokes together. An idle split changed edge antialiasing at some scales. A trial spreading Visitor SVG groups kept its peak at 104 ms and increased cumulative excess over 50 ms from 160 to 174 ms, so we dropped it. Small size probes such as sharing clamps (13 Brotli bytes) or grouping backdrop rules (9 bytes) could not close the initial code deficits. Dropping layers or deferring the first-click handler would compromise fidelity or responsiveness.

On close a completed carriage may retain one set of lossless PNG blobs keyed by glass size and backing scale. Visit canvases shrink. Matching visits decode available layers, close each bitmap and redraw missing or failed slots. A late encoder writes only to its own set. [Artwork reuse](../architecture/sky.md#train-artwork-across-visits) is independent of preselection and persistent journey progress.

### Phase 9 ticket ring experiment

On a cold Train opening, a long raster flush coincided with the stamp appearing 768 ms after mount. Omitting the dashed circle alone reduced that flush from about 43 to 6 ms. Splitting the stroke or embedding the same vector kept most of the cost. The [ticket](../../portfolio/src/sky/train/TrainScene.astro) instead repeats a filled one-unit arc at radius 18. Its rotation advances by three units of arc at build time. The [ring test](../../portfolio/tests/e2e/sky/experiences/train.spec.ts) checks all 38 marks and the shorter final gap. The native stroke and the filled outline differ slightly at antialiased edges. No separate asset or retained bitmap is needed.

Against the saved Phase 9 checkpoint, the median longest interval overlapping mount +745–945 ms fell from 42 to 7 ms in four fresh desktop pairs at 1536 × 730, DPR 1.25. The largest estimated step during travel fell from 39 to 28 CSS pixels. The stamp window also improved after the entrance, at 1416 × 870 and in portrait emulation. In the latter two layouts the longest travel intervals grew earlier in the opening. Swapping just the ring between builds reproduced the stamp improvement without a consistent effect on those earlier pauses. The slight edge differences passed visual review.

### Phase 9 wide desktop confirmation

Four matched pairs compared `16d0bf2` with the approved candidate in both orders at 1416 × 870, DPR 1. Each fresh foreground Chrome visit selected Train one second after [First Light](first-light.md#phase-9-foreground-results). Both builds handed off prepared artwork. These results cover the combined changes after the film.

| Median per opening                                             |  Baseline | Candidate |
| -------------------------------------------------------------- | --------: | --------: |
| Longest gap during travel, 155–1,340 ms of flight              |  62.54 ms |  34.72 ms |
| Longest gap at the stamp, 745–945 ms after mount               |  62.50 ms |   6.98 ms |
| Largest estimated central step, 290–1,140 ms of flight         |  41.90 px |  15.04 px |
| Accumulated delay beyond 20 ms per interval through flight end | 130.34 ms |  88.76 ms |

All four measures improved in every pair. Estimate steps in CSS pixels from the actual keyframes and the latest compositor animation frame start per presentation time. One candidate step still reached 43.70 px. The median time to usable controls stayed near 1.47 seconds.

The initial response was slower in every pair. From the trusted click to the first `STATE_PRESENTED_ALL` report whose commit began after the boarding mutation, the median rose from **50.38 to 54.97 ms**. Requiring a frame start at or after the click instead gave 50.38 and 55.03 ms. Filter raw reports before merging equal presentation times. Otherwise a frame begun before the click can hide a qualifying report at the same instant. Two candidate visits then waited another 41.7 ms for the next presentation. Neither proxy identifies the first changed pixel. The historical study below retains its original artwork and definitions.

## Matched Train measurements

The study used Windows on AC power, a Ryzen 9 5900HX, accelerated AMD Radeon graphics via ANGLE D3D11, Chrome 153.0.8010.48 and Node 24.18.0. The game was closed. Block checks showed 144 Hz and no competing heavy 3D workload. Every trial's median browser refresh period was 6.944 ms. Background interruptions within a trial remain possible. No video capture or parallel suite ran during timing.

The same loopback gzip server served all three frozen builds. A fresh page reached network idle and WebGL readiness, then settled for 300 ms. There were 84 openings, all retained with the expected intent state and no reported trace loss.

- **Prepared desktop** used visible Chrome at 1,036 × 703 CSS pixels, DPR 1.25, unthrottled network and 2.3 seconds over the exact pane. The same dwell was applied to the baseline even though it did no intent work.
- **Mobile** used accelerated headless Chrome, touch at 390 × 844, DPR 2, 4× CPU slowdown, 160 ms latency and 4 Mbps down. Each of these two conditions used 12 matched triplets of Phase 2, 4186 and 4187, with all six orders twice.
- **Immediate desktop** used six alternating Phase 2 and 4187 pairs without intentional dwell. It does not cover clicks during navigation.

Chrome's `PipelineReporter` records in the click renderer identify presented updates. Pair begin and end by local ID, discard dropped frames, deduplicate presentation times and clip intervals at both edges of each window. A **gap** is the longest interval in one trial. **First full** counts the first completely presented pipeline that began after the click. **Usable** is the latest of status clearing, interaction unlock and scene entry animation end. The opening includes flight completion if later. These are browser proxies. They cannot tell us the first changed pixel, physical scanout, exact stationary pose duration or field INP.

All times below are milliseconds. Columns give group medians except the last, which is the largest opening gap observed. Flight windows have different lengths across designs.

| Condition | Build   | First full |  Usable | Flight gap | Opening gap | Worst seen |
| --------- | ------- | ---------: | ------: | ---------: | ----------: | ---------: |
| Prepared  | Phase 2 |       24.2 |   653.0 |      122.4 |       304.6 |      337.5 |
| Prepared  | 4186    |       51.7 | 1,466.2 |       90.3 |        90.3 |      485.3 |
| Prepared  | 4187    |       51.6 | 1,463.0 |       90.3 |        90.3 |       97.2 |
| Immediate | Phase 2 |       36.1 |   695.5 |      126.6 |       328.8 |      406.1 |
| Immediate | 4187    |       76.2 | 1,469.0 |      100.7 |       100.7 |      597.2 |
| Mobile    | Phase 2 |      116.7 |   832.1 |       55.6 |       242.4 |      287.1 |
| Mobile    | 4186    |      176.7 | 1,543.3 |      125.0 |       164.9 |      201.0 |
| Mobile    | 4187    |      171.6 | 1,547.8 |       90.3 |       158.5 |      197.2 |

### Paired opening gaps

Each pair of columns shows the same round for one condition. Different conditions were run separately. Retaining the individual peaks makes the spread and the immediate outlier visible without the traces.

| Round | Prepared Phase 2 | Prepared 4187 | Mobile Phase 2 | Mobile 4187 | Immediate Phase 2 | Immediate 4187 |
| ----: | ---------------: | ------------: | -------------: | ----------: | ----------------: | -------------: |
|     1 |           337.51 |         83.32 |         284.73 |       97.21 |            317.38 |          90.27 |
|     2 |           307.83 |         90.28 |         107.53 |      187.67 |            348.31 |          90.26 |
|     3 |           305.56 |         90.26 |         263.19 |      158.18 |            340.29 |          97.23 |
|     4 |           187.51 |         83.34 |         107.10 |      164.42 |            312.50 |         104.17 |
|     5 |           183.04 |         90.27 |         266.44 |      197.22 |            187.57 |         104.23 |
|     6 |           195.01 |         97.19 |         226.03 |       90.29 |            406.12 |         597.17 |
|     7 |           326.39 |         90.32 |         111.14 |      157.23 |                 — |              — |
|     8 |           192.94 |         69.43 |         109.55 |      158.82 |                 — |              — |
|     9 |           311.10 |         90.26 |         113.27 |      172.38 |                 — |              — |
|    10 |           299.68 |         90.25 |         263.90 |      154.58 |                 — |              — |
|    11 |           305.51 |         90.25 |         258.82 |       97.25 |                 — |              — |
|    12 |           303.72 |         90.28 |         287.11 |      161.96 |                 — |              — |

### What the differences support

For each round subtract the reference from 4187, then take the median of those differences. This can differ from subtracting the two group medians. Intervals use the third and tenth ordered differences for 12 pairs or the two endpoints for six. Nominal coverage for a continuous population median under independent pairs is 96.1% and 96.9% respectively. The comparisons are exploratory, share one machine and have no adjustment for multiple comparisons.

- **Prepared.** All 12 opening peaks fell against Phase 2. The paired change was −214 ms (−221 to −104). Hover peaks rose from 34.8 to 83.3 ms, a paired +48.4 ms (+41.6 to +48.6). Across the whole dwell and opening, summing only each interval's excess above 50 ms gave a median 334 to 178 ms. The prepared peak change from 4186 was inconclusive at −0.01 ms (−6.94 to +6.93), retaining its 485 ms outlier.
- **Immediate.** Five of six peaks improved. The paired change of −218 ms (−258 to +191) remains uncertain. In round six a 597 ms gap spanned roughly 304–902 ms after clicking, followed by 174 and 326 ms gaps. The trace cannot establish cause or frequency. The first full frame was consistently later by a paired 34 ms (+18 to +51).
- **Mobile.** The paired opening change from Phase 2 was −87 ms (−136 to +57). The first full frame arrived later in all 12 pairs, a median +59.7 ms (+50.8 to +68.9). Against 4186, the equal-duration flight peak improved in all 12 pairs by a median 34.7 ms (7.0 to 48.6), while the complete opening difference remained uncertain. A separate two-sample 4187 warm desktop check gave medians of 610 ms to usable and a 23 ms opening peak.

### Loading and memory

Median navigation requests stayed at eight on both profiles. Encoded body bytes grew from 541,653 to 544,996 on desktop and 375,531 to 378,874 on mobile, including each profile's chosen images. Pre-input layout shift medians stayed at zero. Paired pre-input LCP changes were +16 ms (−12 to +44) and +14 ms (−68 to +52). The runs could not resolve a consistent navigation slowdown. Desktop main-thread task time across dwell and opening rose from 345 to 497 ms. More work can run even when the worst interruption shrinks.

Four separate matched abandoned-hover comparisons sampled private bytes across Chrome's browser, renderers and GPU process about every 63 ms. Subtract each trial's pre-hover level, then subtract Phase 2's change. Extra peaks during dwell were 104.6, 109.5, 102.3 and 97.8 MiB. At 30 seconds the differences were 16.7, 14.0, −4.4 and 25.7 MiB. Only two pairs ran to 50 seconds (−6.5 and 15.7 MiB). A 16 MiB reclamation bound is unproven. Two four-open sequences on 4187 ended with zero Train fields. Releasing canvases does not guarantee immediate browser reclamation. The samples cannot measure physical VRAM or exclude long-session leaks.

## Delivery decision

The [contract](../../portfolio/scripts/performance/performance-contract.ts) changes nine limits. Values are bytes, using per-file Brotli quality 11 unless decoded. Each measurement is the maximum across locales for the local release builds with both accessibility corrections and the scene lifecycle helper. Extracting the helper added 35 decoded bytes to shared scene JS. The matched timings above used the frozen rendering build. Fingerprints and content can change compressed sizes between builds.

| Scope                                | Previous cap |            Checked-in |         Authenticated | Approved cap | Authenticated margin |
| ------------------------------------ | -----------: | --------------------: | --------------------: | -----------: | -------------------: |
| Initial JS                           |       12,288 |                14,735 |                14,735 |       15,360 |                  625 |
| Initial CSS                          |       16,384 |                16,856 |                16,856 |       17,408 |                  552 |
| Initial decoded JS                   |       34,816 |                39,446 |                39,446 |       40,960 |                1,514 |
| Initial decoded CSS                  |       81,920 |                82,820 |                82,820 |       84,992 |                2,172 |
| Initial text                         |       57,344 |                57,814 |                59,068 |       61,440 |                2,372 |
| Train JS                             |       11,264 |                12,304 |                12,304 |       12,800 |                  496 |
| Train decoded JS                     |       26,624 |                29,125 |                29,125 |       30,208 |                1,083 |
| Train activation text                |       16,384 |                17,056 |                17,056 |       17,664 |                  608 |
| Wind / Visitor / Moonkeeper JS, each |        5,120 | 5,124 / 5,243 / 5,171 | 5,124 / 5,243 / 5,171 |        5,376 |      252 / 133 / 205 |

Phase 2 had only 10 JS and 3 CSS Brotli bytes to spare on entry. The spline, fallback, intent and cancellation code must be available at selection. Train adds paced rendering and layer ownership. The shared runtime's pause and resume logic also counts toward three other scenes. The separate caps leave modest room for compression variation. The total initial text limit combines the unchanged 28,672 HTML bytes, including the 2,048 activity allowance, with the two new code limits.

The old policy flagged 32 checks on checked-in content and 33 after authenticated refresh. English initial text accounted for the extra failure. Both builds passed the revised policy with zero issues. [Accounting](../../portfolio/scripts/performance/performance-accounting.ts) still charges the full Train module even when prepared. Other scenes retain the 5,120 JS ceiling. [Boundary tests](../../portfolio/tests/unit/performance/performance-report.test.ts) and [browser checks](../../portfolio/tests/e2e/performance/performance.spec.ts) protect owner, request and [delivery limits](../operations/verification-and-release.md#delivery-budgets).

## Fidelity and regression checks

The 4186 and 4187 Train renderers matched all 56 controlled full-resolution PNG hashes, including restore, across 1,181 × 582 and 684 × 976 drawing surfaces. Eight Linux visual cases passed using ten unchanged reference images. This checks selected poses and layouts. It cannot establish continuous motion.

[Activation tests](../../portfolio/tests/e2e/sky/village/adaptive.spec.ts) exercise all six entrances. Local checks included Chromium, Firefox and WebKit, cancellation during partial preparation, stale responses, retry, resizing, history restoration, audio, focus return, reduced motion and forced colors. Atlas now leaves focus on Close while its cover is inert, then Tab reaches the cover. Keyboard reopening still targets it directly. The Chinese email link's accessible name includes its visible label. Automated axe checks found no violations for the three localized pages and six dialogs under the selected WCAG 2.0/2.1 A and AA rules. Physical phones, contrast and screen-reader behavior still warrant manual review.

## Repeating the measurement

Use the [development setup](development.md), installed Chrome and a trusted root-based static build. Start at the repository root with Node 24.18 or later in the 24.x line. Run the probes from the application directory. Keep content, build flags, browser and hardware fixed across builds. Use AC power, a quiet foreground browser, motion enabled and a verified accelerated WebGL surface. Record actual display refresh and viewport. Avoid screen capture during timing.

```sh
npm run build:release
cd portfolio
node --import tsx scripts/performance/midnight-frequencies.ts immediate dist
node --import tsx scripts/performance/midnight-frequencies.ts prepared dist
node --import tsx scripts/performance/midnight-frequencies.ts mobile dist
node --import tsx scripts/performance/performance-report.ts dist
cd ..
```

The [optional probe](../../portfolio/scripts/performance/midnight-frequencies.ts) launches fresh Chrome, serves the supplied directory on loopback with gzip and immutable fingerprinted scripts, and prints one JSON result per opening. No trace files are saved. The server default elsewhere is unchanged. The probe samples the core opening metrics only. It does not automate memory sampling, hardware qualification or the entire historical experiment. [Synthetic cases](../../portfolio/tests/unit/performance/midnight-frequencies.test.ts) check trace interpretation without running the expensive Chrome matrix in CI.

1. For comparison, substitute the directory of each build you have preserved. Alternate the pair order, or balance all six permutations for triplets. Record failed trials separately. Retain valid slow trials. Compare the same conditions across builds.
2. Verify the reported period, focus, viewport and DPR. Expect `trainScriptBeforeClick` only for eligible prepared builds. A completed request alone cannot prove that idle drawing finished. Check the [request tests](../../portfolio/tests/e2e/performance/performance.spec.ts) for eligibility and the [activation tests](../../portfolio/tests/e2e/sky/village/activation.spec.ts) for interrupted painting and reuse. Keep ineligible runs separate. Treat missing trace events or an unsupported Chrome schema as instrumentation failures.
3. Compare per-round differences in `openingPeakMs`, `hoverPeakMs`, `firstFullMs` and `usableMs`. Check the worst individual run as well as medians. Revisit all six windows manually, including an abandoned hover, Escape during flight and a warm reopen. A sub-50 ms gap remains an aspiration. The browser cannot promise it on every device.
