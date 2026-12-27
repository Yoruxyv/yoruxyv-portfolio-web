# First openings on portrait touch screens

The village uses the [same journey](../architecture/sky.md#one-dialog-many-visits) on every eligible first pointer visit. On a narrow, high-density portrait touch screen, Star Nursery and Midnight Visitor avoid drawing some layers before they are useful. Nothing is selected by phone model, frame rate, CPU count or reported memory.

## Drawing and ownership

[Flight styles](../../src/sky/village/flight.css) own the shared eligibility condition. It requires a portrait viewport at most 480 CSS pixels wide, a coarse primary pointer, no hover on any input, density of at least 2 dppx, normal colors and motion allowed. A secondary fine pointer alone does not exclude touch. The user’s motion switch and the journey attribute must also permit the treatment. The Nursery image additionally requires touch points.

- While a selected dialog is boarding without its scene, keep only the empty panel transparent. Native modal focus, backdrop, sound clock and the top-layer fairy remain independent. Mounting restores the normal low-opacity paint. Landing, skip, failure, timeout and close still belong to the [loader](../../src/sky/experience/experience-loader.ts).
- [Visitor](../../src/sky/visitor/visitor.css) leaves its two absolute SVG roots out of the first field measurement until the same resize pass assigns their view boxes. The field retains its size. The room, kitten, animation schedule, live descriptions, input and audio use the existing implementation.
- [Nursery depth](../../src/sky/nursery/nursery-depth.ts) reads eligibility after the existing field-size reads. It serializes one clone of the integrity-verified [static SVG](../../src/sky/nursery/NurseryDepth.astro) into a visit-local SVG image. It preserves the outer percentage sizing and nested view boxes. It adds no network request, alternate artwork, bitmap downsampling or persistent cache. The original stays in the scene. The image has no accessible name, focus or pointer target.
- Only the covered, pending state may suppress the original before a successful load. The 800 ms timeout is a fallback, independent of the reveal clock. A late result cannot replace the vector at landing. The original vector is also the fallback if local blob images are unavailable or disallowed. Keep the image policy unchanged.
- While using inline depth, a scene layer hint can keep the background together. Once the image is installed, release the hint so the caption and heading can rasterize at the reveal scale. The [mounted visit](../../src/sky/nursery/nursery.ts) owns resize and suspension. Cleanup removes the image and its source, clears handlers and the timer, restores the vector and revokes the URL. No derived resource enters the reusable template. A normal return uses inline artwork.

Keep artwork self-contained when editing the template. Preserve the existing 20 light tracks, 1,460 ms journey, 310 ms reveal, pointer and keyboard behavior, first-frame drawing, storage, audio and First Light policies. The initial script does not import the image helper. Charge its bytes to Nursery together with the shared scene runtime.

## Measurements and scope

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

An initial version applied a new selector to unsized Visitor roots on desktop and fell back to the default display. In four cached desktop pairs its first response was slower by a median paired 14.8 ms. The deferred [Visitor stylesheet](../../src/sky/visitor/visitor.css) now places that selector inside a coarse-pointer media query. The existing flight policy still decides eligibility. The guard leaves the desktop roots under their original rules, keeps the selector in the deferred scene and adds ten Brotli bytes to that stylesheet. On supported portrait touch screens the declaration and selector are unchanged. The phone table measures the build before this guard.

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
6. Run [image lifecycle tests](../../tests/unit/sky/nursery-depth.test.ts) and [portrait browser tests](../../tests/e2e/sky/experiences/portrait.spec.ts) alongside the existing browser and visual suites. Compare the same animation times and native-density crops of the title, caption, rings and planet boundary. Verify desktop default and narrow mouse input separately and repeat cold desktop timings without concurrent work before claiming parity.
