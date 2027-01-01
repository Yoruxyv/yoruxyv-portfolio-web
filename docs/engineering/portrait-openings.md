# First openings on portrait touch screens

The village uses the [same journey](../architecture/sky.md#one-dialog-many-visits) on every eligible first pointer visit. On a narrow, high-density portrait touch screen, Star Nursery and Midnight Visitor avoid drawing some layers before they are useful. Nothing is selected by phone model, frame rate, CPU count or reported memory.

## Drawing and ownership

[Flight styles](../../portfolio/src/sky/village/flight.css) own the shared eligibility condition. It requires a portrait viewport at most 480 CSS pixels wide, a coarse primary pointer, no hover on any input, density of at least 2 dppx, normal colors and motion allowed. A secondary fine pointer alone does not exclude touch. The user’s motion switch and the journey attribute must also permit the treatment. The Nursery image additionally requires touch points.

- While a selected dialog is boarding without its scene, keep only the empty panel transparent. Native modal focus, backdrop, sound clock and the top-layer fairy remain independent. Mounting restores the normal low-opacity paint. Landing, skip, failure, timeout and close still belong to the [loader](../../portfolio/src/sky/experience/experience-loader.ts).
- [Visitor](../../portfolio/src/sky/visitor/visitor.css) leaves its two absolute SVG roots out of the first field measurement until the same resize pass assigns their view boxes. The field retains its size. If the wisp is younger than 160 ms at mount, the room and kitten use the same smaller paint groups as an early desktop opening. The short schedule remains available for late loads and visits without that clock.
- [Nursery depth](../../portfolio/src/sky/nursery/nursery-depth.ts) reads eligibility after the existing field-size reads. It serializes one clone of the integrity-verified [static SVG](../../portfolio/src/sky/nursery/NurseryDepth.astro) into a visit-local SVG image. It preserves the outer percentage sizing and nested view boxes. It adds no network request, alternate artwork, bitmap downsampling or persistent cache. The original stays in the scene. The image has no accessible name, focus or pointer target.
- Only the covered, pending state may suppress the original before a successful load. The 800 ms timeout is a fallback, independent of the reveal clock. A late result cannot replace the vector at landing. The original vector is also the fallback if local blob images are unavailable or disallowed. Keep the image policy unchanged.
- While using inline depth, a scene layer hint can keep the background together. Once the image is installed, release the hint so the caption and heading can rasterize at the reveal scale. The [mounted visit](../../portfolio/src/sky/nursery/nursery.ts) owns resize and suspension. Cleanup removes the image and its source, clears handlers and the timer, restores the vector and revokes the URL. No derived resource enters the reusable template. A normal return uses inline artwork.

Keep artwork self-contained when editing the template. Preserve the existing 20 light tracks, 1,460 ms journey, 310 ms reveal, pointer and keyboard behavior, first-frame drawing, storage, audio and First Light policies. The initial script does not import the image helper. Charge its bytes to Nursery together with the shared scene runtime.

## Visitor during the fairy flight

The shared light and the destination both contribute to the opening. In a diagnostic run on `16d0bf2`, holding the verified Visitor fragment until after the flight left the native dialog, backdrop and all 20 lights running. The longest gap during travel dropped to about 7 ms on both desktop and portrait emulation. The first complete browser response still took 61 and 66 ms respectively. Hiding the lights as well shortened those responses to 36 and 31 ms. Restoring the room brought back the large travel gaps. Hiding the lights alone left long gaps during scene preparation.

The 20 light layers each painted once in the detailed portrait capture. The renderer had already submitted several delayed frames. In one 215 ms gap, Chrome reported 213 ms from drawing to swap start, overlapping a 212 ms raster flush on the GPU service thread. These intervals overlap and can include waiting. They cannot establish hardware execution time or identify a specific shader.

The short schedule first paints the lantern, lights and glass together and later introduces the entire kitten field. Separating just the room still left a 153 ms interval near the first field paint. Separating just the field left a 167 ms interval during room preparation. [The existing sequence](../../portfolio/src/sky/visitor/visitor.css) separates both groups and initially paints the room into its stage. The room gets its own layer after the ivy, before the crossfade. The last eye hold ends 960 ms after mount. The [mount check](../../portfolio/src/sky/visitor/visitor.ts) uses the portrait policy and the wisp clock, leaving at least 10 ms before the 1,130 ms reveal point on the authored timeline. Skipping or landing cancels every hold. No new resource, preparation pass or additional timer is needed.

### Isolating the schedule against `16d0bf2`

The first comparison changed the portrait schedule alone, before the desktop investigation narrowed the glass path and moved pointer eligibility to CSS.

Two blocks of six and four pairs used fresh headless Chrome 153 processes and temporary profiles on Windows, AMD Radeon D3D11 hardware acceleration, 144 Hz feedback, and a 392 × 740 touch viewport at DPR 2.75. Both release builds used the same saved content and loopback gzip server. A returning tab marker isolated the first tap from First Light. All four resources transferred on every visit. Each block balanced launch order and retained every pair. These results measure desktop emulation.

| Per-visit measurement, median in ms unless noted       |   Main | Smaller groups |
| ------------------------------------------------------ | -----: | -------------: |
| Longest gap overlapping travel, wisp +155 to +1,340 ms | 204.85 |          86.81 |
| Longest gap clipped to tap +400 to +800 ms             | 152.76 |          86.81 |
| Summed excess over 50 ms through the flight            | 384.03 |          58.31 |
| Summed excess over 20 ms through the flight            | 608.30 |         382.13 |
| Count over 20 through 50 ms                            |      2 |             19 |
| Longest gap during the reveal                          |  48.63 |          48.63 |
| Longest gap in the first usable second                 |  48.61 |          20.82 |

Travel peaks fell in all ten pairs. The median paired reductions were 118 ms in the first block and 73 ms in the second. The worst candidate gap was 118 ms. More short pauses remained, especially toward the end of the turn. The median paired change in first full feedback was −0.3 ms and controls became usable 5.1 ms later. The separate 1,460 ms flight and 310 ms reveal clocks did not change.

Chrome presentation feedback cannot identify which pixels changed. In two separate pairs of browser frame captures, the largest step of the bright core between 290 and 1,140 ms fell from 64 to 28 and 52 to 21 CSS pixels. Recording can itself skip frames. These are sampled jumps in captured images, with no physical display or phone claim.

To reproduce the timing comparison, follow the procedure below with Visitor selected first. Align the existing animation’s start time to the trusted click. Include full and partial presentations from the page renderer, collapse shared presentation endpoints, and keep the original interval when it overlaps travel. For the 400–800 ms check count only the overlap. For summed excess, clip to click through the end of the flight before subtracting the threshold from each interval. Run the [portrait tests](../../portfolio/tests/e2e/sky/experiences/portrait.spec.ts) for the density, 159/160 ms cutoff and interrupted opening. Recheck touch, thermal behavior and memory on a physical device before drawing conclusions about Android.

### Combined check in portrait emulation

A second comparison included the revised glass geometry and the shared CSS eligibility flag. On four fresh pairs at the same portrait size the median peak during travel fell from 215 to 76 ms. The gap clipped to 400–800 ms after the tap fell from 180 to 76 ms. All four pairs improved on both measures. The median peak during the reveal fell from 56 to 49 ms. The median first complete response was 68 ms on both builds.

There are still more gaps of 20–50 ms, a median of 20.5 per flight versus 2.5. Summed time beyond 20 ms fell from 644 to 378 ms. The staged paints spread work across more of the flight. These are separate runs from the schedule comparison above. The old phone measurements cannot qualify either revision on Android.

### Desktop comparison

The first portrait-only change had a 6.8 ms higher paired median travel peak in six desktop pairs, even though the desktop paint sequence was unchanged. The largest outlier was already slow before mount. Intervals starting before click also overstated the apparent early difference. Checking the whole flight still exposed repeated waits near the glass.

Removing both ivy groups left the expensive raster operations. Removing the glass changed them. The [room](../../portfolio/src/sky/visitor/VisitorRoom.astro) now paints the glaze with a six-sided path under the original arch clip. The gradient bounds are unchanged. Cutting the upper corners outside the curve’s control points preserves the visible geometry. In diagnostic traces, widening the rectangle retained two roughly 21 ms GPU service flushes. The shaped fill left one near 11 ms. This does not identify an individual shader.

Eight fresh pairs at 1536 × 730 and DPR 1.25 used the same direct-opening method. The two four-pair blocks had typical reporting intervals near 7.8 and 6.9 ms. In the window from 580 to 740 ms after mount the median peak fell from 61 to 35 ms, improving in six pairs. The median travel peak fell from 66 to 55 ms, improving in five. Accumulated time beyond 50 ms fell in all eight. The reveal remained mixed, with a paired median increase of 3.5 ms and a worst candidate interval of 77 ms. The first usable second had a paired median improvement of 3.5 ms. The browser can still hold a pose during the turn.

Opening immediately after First Light gave different results. In the first two pairs, the longest travel gap rose from 62 to 83 ms and from 49 to 63 ms. Swapping the two glass shapes under both entrance schedules did not reproduce a consistent penalty. Four more pairs in that series had median peaks of 62 and 56 ms. Two pairs improved by less than 0.1 ms. The reveal improved in all four, from 52 to 42 ms by medians. The paired median change in time to usable controls was +1 ms. These observations leave uncertainty about the cost of opening during preparation. Captured desktop movement also remained uneven, including a 166 CSS pixel step in one recording. Browser feedback and frames sampled by a recorder cannot certify display continuity.

### Phase 9 qualification on desktop and phone

The maintainer approved the shaped glass and portrait pacing for production qualification, accepting a shorter initial pause and a less continuous turn on the phone. Each cell compares Visitor medians on `16d0bf2` and the candidate. Direct openings bypassed First Light. All visits transferred fresh scene files and used the 20 original light tracks.

| Visitor measurement                            | Desktop direct, 4 pairs | Desktop after First Light, 2 pairs | Phone direct, 4 pairs |
| ---------------------------------------------- | ----------------------: | ---------------------------------: | --------------------: |
| Longest travel gap, ms                         |           59.05 → 55.55 |                      59.02 → 48.63 |        108.32 → 79.16 |
| Largest estimated step at 290–1,140 ms, CSS px |           70.96 → 54.47 |                      53.06 → 48.60 |           18.2 → 25.7 |
| Summed excess over 20 ms, ms                   |         297.82 → 298.02 |                    252.41 → 259.55 |       358.07 → 468.58 |
| Summed excess over 50 ms, ms                   |           12.50 → 11.19 |                        9.02 → 0.80 |         66.68 → 62.10 |
| Longest gap in the first usable second, ms     |           20.84 → 20.84 |                      20.84 → 20.84 |         58.35 → 75.01 |

On desktop, foreground Chrome 153 used hardware acceleration at 1536 × 730 and DPR 1.25. The longest gap overlapping the glass paint window, 580–740 ms after mount, fell in all four direct pairs, from 59.03 to 41.68 ms by median. After First Light the two pairs split, with medians of 48.62 and 41.66 ms. Both travel peaks fell, though both visits accumulated more time above 20 ms.

The physical vivo ran Android 15 and Chrome 159 at 392 × 740 and DPR 2.75 while charging at low battery. Fresh USB loopback visits bypassed the tab’s HTTP cache and balanced order. The first Visitor pair had a longer separation. Timing began at click, about 290 ms after touch on both builds. The peak in the first 600 ms fell in all four pairs, from 108.32 to 54.98 ms by median.

During the turn at 800–1,000 ms after the wisp started, the moving halo was at full opacity. The median peak gap rose from 29.6 to 79.2 ms and distinct presentation endpoints fell from 10.5 to 5. Two further pairs changed only portrait pacing. Enabling it shortened both early pauses but increased the turn peaks from 25 ms to 83 and 58 ms.

Step estimates interpolate the authored path at the latest reported frame start for each presentation endpoint. Phone keyframes differed by less than 0.024 CSS px. The largest estimated steps followed the long gaps, with adjacent presentations only 17–25 ms apart. Chrome cannot establish which poses reached the screen.

In four phone pairs, Train’s first complete response took longer in every pair, from 203 to 216 ms by median. Its first usable second improved in every pair, from 96 to 67 ms at the peak. Six alternating visits per build restored focus and both page canvases after each close. At 60 seconds JavaScript heaps measured 2.04 and 1.87 MiB respectively. Android graphics and process memory remain unmeasured.

## Earlier phone measurements and scope

Four balanced pairs per scene on a vivo V40 Lite with Android 15 and Chrome 159 compared the earlier isolated treatments against production at `fc952d53`. Each trial used a fresh document with primed HTTP assets at 392 × 740 CSS pixels and DPR 2.75. These are medians in milliseconds except for the interval count. Each reference had its own controls.

| Prototype vs production      | Longest gap | Summed excess above 50 ms | Count over 20 through 50 ms | Reveal peak | First usable second peak |
| ---------------------------- | ----------: | ------------------------: | --------------------------: | ----------: | -----------------------: |
| Nursery with SVG image       |   183 → 163 |                 183 → 113 |                   13.5 → 17 |     58 → 17 |                  71 → 46 |
| Visitor with geometry change |   208 → 179 |                 299 → 221 |                     45 → 47 |     42 → 33 |                  54 → 58 |

The first 600 ms contained every peak. The initial recovering frame had begun its commit before observed mounting. Visitor’s second substantial gap remained in every pair, with a median of about 133 ms after the change. The related frame had already been submitted before that gap. Much of the interval overlapped draw to swap, which can include waiting. The traces cannot identify exclusive GPU time or prove a hardware limit. Removing the later kitten reveal would miss this interval.

Shorter pauses were more frequent. The result does not imply a uniformly smooth animation. The Nursery prototype used a separate image observer and retained the layer hint during reveal.

## Integrated release on the same phone

The visit-owned Nursery image and layer release were tested together with the Visitor change. Two uninterrupted, opposite-order pairs per scene compared this release with `fc952d53`. A cooler was running. The phone used normal motion, WebGL and AC charging, with Android thermal status zero at the recorded checks. The HTTP cache was bypassed in the test tab. All seven checked resources transferred on every visit. Browser, font and shader caches could persist between visits.

| Production → candidate | Longest gap (ms) | Excess above 50 ms (ms) | Excess in first 600 ms (ms) | Count over 20 through 50 ms |
| ---------------------- | ---------------: | ----------------------: | --------------------------: | --------------------------: |
| Star Nursery           |  200.03 → 166.46 |         212.53 → 183.16 |             183.38 → 158.14 |                 12.5 → 13.5 |
| Midnight Visitor       |  195.94 → 179.17 |         271.81 → 245.87 |             255.04 → 229.17 |                 45.5 → 46.5 |

These are medians on one phone. They cannot be combined with the primed prototype results. The first usable second changed little. The initial recovery began drawing before the observed scene mount. Its gap mostly preceded the fairy’s takeoff, when the glow and backdrop were already changing. Visitor still had substantial pauses during ascent and three intervals over 50 ms overlapping bright travel across the two visits. Presentation feedback does not identify the displayed poses.

Reusing the page gradients on a separate layer later shortened the first draw in four paired comparisons. It also increased the wait for feedback during Visitor’s flight from 400 to 800 ms in both orders. That experimental layer is excluded. The approved path keeps the page’s normal layer lifetime and full rendering resolution. In matched software Chromium samples, Nursery text returned to production sharpness. Some antialiased planet-edge pixels still differed from production.

Completed visits use the short return path. A cancellation before the first usable handoff can leave the journey eligible for retry. Earlier prototype drags and memory samples cannot establish resource recovery for the integrated build. Test that separately on the target device.

## Desktop and resource checks

An initial version applied a new selector to unsized Visitor roots on desktop and fell back to the default display. In four cached desktop pairs its first response was slower by a median paired 14.8 ms. The deferred [Visitor stylesheet](../../portfolio/src/sky/visitor/visitor.css) now places that selector inside a coarse-pointer media query. The existing flight policy still decides eligibility. The guard leaves the desktop roots under their original rules, keeps the selector in the deferred scene and adds ten Brotli bytes to that stylesheet. On supported portrait touch screens the declaration and selector are unchanged. The phone table measures the build before this guard.

Use separate fresh Chrome processes for each desktop visit. Verify hardware compositing, rasterization and WebGL, a fine pointer, no touch, normal motion and the same 1,536 × 730 CSS viewport at DPR 1.25. Require at least 80% CPU idle over the preceding 1.6 seconds and no competing timing job. Compare two reversed orders per scene and cache state, then reverse those orders in a second set. Start a third set with Visitor to vary which scene goes first. Leave all four deferred resources untouched for a cold visit or fetch them once before opening for a cached visit. Confirm the expected positive or zero transfer on each, a visible focused dialog, the original inline artwork, equal canvas dimensions, a 20-track journey and successful dismissal.

The table shows median paired differences in milliseconds across 48 desktop visits after the guard. Each row has six pairs against `fc952d53`. Positive values mean more time on the candidate.

| Scene and cache | First response | Longest gap | Excess above 50 ms |
| --------------- | -------------: | ----------: | -----------------: |
| Nursery cold    |          −0.13 |       +0.03 |              +0.03 |
| Nursery cached  |          −1.73 |       +6.94 |              −2.13 |
| Visitor cold    |          −5.75 |       +0.06 |              +9.12 |
| Visitor cached  |          +0.03 |       −7.01 |             −13.20 |

The cached Visitor response penalty did not recur consistently. Three of six pairs were slower. Nursery’s cached peak increased in three pairs. Visitor’s cold excess increased in four pairs, with the direction reversing across runs. These samples rule out neither small effects nor individual stalls. They do not establish a desktop speedup.

Five openings and dismissals per scene in isolated software Chromium at the phone viewport restored focus and canvas counts after every close. The candidate created one temporary Nursery image URL, revoked it and reused the inline vector on return. After collection, JavaScript heaps were approximately 2.70 MiB for Nursery and 2.77 MiB for Visitor on both releases. Those measurements cover the browser heap only. Android renderer, graphics memory, drag behavior and thermal recovery need separate physical verification.

## Reproducing the comparison

1. Pin identical source inputs, localized live snapshots, release flags and browser versions for baseline and candidate. Validate the release inventory, JS ownership, integrity metadata and existing delivery budgets. Serve the two verified outputs on separate loopback origins with the same compression and caching policy.
2. Use an authorized portrait touch device with normal browser and display settings. Check battery health, charging state and Android thermal status throughout. Stop on a warning or competing measurement. Keep failed attempts and resume only with matching conditions. Never clear personal browsing data.
3. Use a new owned test tab, isolate the first visit in a fresh document and hold First Light state constant. Alternate AB then BA within each scene. Discard calibration from the scores. Confirm zero transfer on the four scene resources for primed visits. For uncached HTTP, disable cache only on the owned target before navigation, verify response sizes and positive transfers, then restore it. This does not simulate a cold browser process or an internet connection.
4. Align a trusted activation mark to Chrome frame reporters from the corresponding renderer and layer tree. Pair start and end events within each reporter lifetime. Deduplicate shared presentation endpoints, include partial presentations and retain dropped-frame counts separately. From dispatch through the first usable second, report the largest interval and sum `max(interval − 50 ms, 0)`. Count intervals over 20 through 50 ms separately. Retain the first 600 ms, second recovery, reveal and usable second as separate windows. Browser feedback cannot establish exact screen scanout.
5. Separate detailed traces from scoring. Check cancellation, late delivery, failed image setup, visibility, resize, preference changes, gestures and five open-close cycles. Confirm the original inline scene on returns, disappearance of the clone after close and recovery of canvas counts. Compare memory with renderer identity and baseline drift visible. Process memory alone cannot prove a leak or a saving.
6. Run [image lifecycle tests](../../portfolio/tests/unit/sky/nursery-depth.test.ts) and [portrait browser tests](../../portfolio/tests/e2e/sky/experiences/portrait.spec.ts) alongside the existing browser and visual suites. Compare the same animation times and native-density crops of the title, caption, rings and planet boundary. Verify desktop default and narrow mouse input separately and repeat cold desktop timings without concurrent work before claiming parity.
