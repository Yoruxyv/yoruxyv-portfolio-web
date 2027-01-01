# Golden fairy arrivals

28 December 2026 · [Merged baseline 333a715](https://github.com/Yoruxyv/yoruxyv-portfolio-web/commit/333a71548a80b62269c5c1312fadade7f875b3d7) · [First Light](first-light.md) · [Delivery limits](../operations/verification-and-release.md#delivery-budgets)

## The first opening

The first pointer visit in a document can play a full journey. The existing [loader](../../portfolio/src/sky/experience/experience-loader.ts) starts the selected transfers before measuring the pane. It still owns the verified fragment, optional texture, stylesheet, module, timeout, retry and visit signal. The modal owns focus. The temporary manual popover is inert, hidden from assistive technology and transparent to input.

[Journey](../../portfolio/src/sky/experience/journey.ts) samples one path for the wisp and its seven followers. The artwork enters the last 390 ms of the 1,460 ms flight. The reveal waits for a verified mount and a flight timer. At 1,360 ms the timer checks the star’s animation clock once. If it trails the checkpoint by more than 4 ms, the timer waits up to 64 ms more, even if the clock remains suspended. An early mount waits behind the light. On a late mount the drawing keeps moving without replaying the departure. During [boarding](../../portfolio/src/sky/village/flight.css) the dialog has `pointer-events: none`. Close can own focus, but its position is not a reliable pointer target. Escape still dismisses the dialog. The loader clears the loading status after mount and keeps the scene inert through the 310 ms reveal. It rechecks visit ownership before enabling interaction. A fast first pointer visit consequently takes about 230 ms longer than the merged 1,130 ms reveal schedule. Mount readiness and usable time measure different things.

The eight-second loader deadline still owns failure. The visit signal removes the popover and cancels its timers. Escape closes the dialog, while other keys can skip the effect. A resize, page suspension or motion preference change can also release the flight. The loader checks the visit again after each wait. A late response cannot unlock the next visit. Each finished light leaves the popover. The Train fragment can recover automatically once while the wisp exists. After that, a transfer failure exposes Retry even if the drawing is still waiting. Retry needs no second flight.

Moonkeeper marks the last ripple with `data-finale`. A late paint can delay both rings past the usual 370 ms cleanup timer, so the inert artwork stays until that ripple emits `animationend`. A separate 310 ms timer releases boarding after landing starts. If the animation never runs, the original 8,450 ms flight deadline removes the artwork.

The [soundscape](../../portfolio/src/sky/audio/soundscape.ts) listens for the backdrop’s `desk-star-flight` animation when an audio session exists. A separate 1,200 ms timer stops the flight voice. Cancellation or animation end can stop it earlier. The 1,460 ms backdrop, the wisp and the audio device have separate clocks. Silence tells us nothing about input readiness.

A prepared module can still need image decoding, canvas drawing or graphics submission. [First Light](first-light.md) admits optional work under device, delivery and frame limits. Measure the cold crossing, reveal and first usable second separately from cached visits. Preloading cannot guarantee uninterrupted frames.

Keyboard, reduced motion and forced colors bypass the long effect. Successful pointer reopens use the existing 460 ms cue. These choices are independent of First Light's seven-day admission policy.

## Where the drawings live

[Afterglow](../../portfolio/src/sky/village/Afterglow.astro) selects a small, inert SVG composition by scene. [LightInks](../../portfolio/src/sky/village/LightInks.astro) defines the shared light, gradients and reusable marks once. Only the selected clone animates. The destination stylesheet carries its remaining curves and motion. Copying the quoted path strings to the SVG `d` attribute works in WebKit as well as Chromium and Firefox. The loader applies them to the current popover only. A late stylesheet joins the running clock via `--ink-lag`. Until the drawing is complete the two ember groups carry the light. A cancelled first visit can reuse a finished stylesheet without inheriting the previous offset.

| Destination           | Drawing                                                                       | Handoff                                                                                 |
| --------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Midnight Visitor      | [Moth](../../portfolio/src/sky/village/arrivals/Moth.astro)                   | The moth shrinks toward the kitten's target as the interactive moth appears.            |
| The Sea Between Stops | [Headlight](../../portfolio/src/sky/village/arrivals/Headlight.astro)         | The lit carriage and reflection move through the glass.                                 |
| Moonkeeper            | [Koi](../../portfolio/src/sky/village/arrivals/Koi.astro)                     | The tail keeps swimming until the fish dives into two expanding rings.                  |
| Star Nursery          | [Star](../../portfolio/src/sky/village/arrivals/Star.astro)                   | Dust gathers, the star contracts and its light spreads into the sky.                    |
| What the Wind Kept    | [Petals](../../portfolio/src/sky/village/arrivals/Petals.astro)               | Seven petals turn at different rates and scatter across the painted chimes.             |
| Celestial Atlas       | [Constellation](../../portfolio/src/sky/village/arrivals/Constellation.astro) | The traced bird settles on the miniature pages. The reader still opens the actual book. |

When editing a drawing, keep every deferred path paired with its selector in the destination stylesheet. The [adaptive checks](../../portfolio/tests/e2e/sky/village/adaptive.spec.ts) hold the stylesheet and fragment separately, check path lengths while the destination is still pending and exercise cancellation with a cached stylesheet. The gallery has no preview controls or diagnostic flags in the site build.

## Native comparison

The local comparison used release builds at the same loopback URL, identical offline content and fresh Chrome 153.0.8010.48 profiles on Windows with AMD Radeon graphics via ANGLE D3D11. Browser rasterization and GPU compositing were enabled. The viewport was 1,536 × 730 CSS pixels at DPR 1.25. A blank frame sequence verified the 144 Hz cadence. A foreground check sampled the browser process throughout each valid visit. Interrupted runs were excluded. Click measurements used a returning tab and normal cold scene resources. Separate memory runs included the entrance.

Chrome frame reports were anchored to the pane click and filtered to the page renderer. Reports for the same presentation time count once. The first full frame after boarding can still show a barely lit pane. The onset estimate uses the illumination keyframes and the range of animated frame starts associated with each presentation. The first movement sample follows the 155 ms lift. The fast segment spans 420–900 ms on the wisp clock. Transformation begins at 1,070 ms. A gap can straddle two segments. Press latency ends at the next fully presented frame committed after pointer down. These are browser observations. They cannot identify the exact instant that a person saw a pixel.

The isolation study compared main with the production candidate before the final ring and Retry changes. Values are medians of cold visits in milliseconds. Each pair reads **main → candidate**. Frame, movement start and usable time are relative to click. The other columns show the largest presentation gap per visit within each phase. The first 300 ms column includes gaps that start before the first full frame. Gathering starts at that frame and ends at 280 ms on the light clock. Movement begins at the first presented sample past lift and ends at 1,340 ms. The crossing is a subset of the flight. The small sample counts help distinguish large repeatable pauses from single observations.

| Scene      | Visits | Frame   | First 300 ms | Gathering | Movement start | Movement | Crossing | Transformation | Reveal  | Usable        |
| ---------- | ------ | ------- | ------------ | --------- | -------------- | -------- | -------- | -------------- | ------- | ------------- |
| Visitor    | 3 → 4  | 74 → 74 | 49 → 56      | 49 → 49   | 207 → 209      | 70 → 66  | 69 → 66  | 7 → 24         | 35 → 42 | 1,463 → 1,691 |
| Train      | 3 → 5  | 69 → 77 | 56 → 70      | 56 → 70   | 208 → 218      | 63 → 56  | 63 → 42  | 7 → 7          | 21 → 21 | 1,461 → 1,693 |
| Moonkeeper | 2 → 3  | 81 → 80 | 90 → 90      | 90 → 90   | 234 → 216      | 14 → 14  | 7 → 14   | 7 → 7          | 14 → 35 | 1,469 → 1,692 |
| Nursery    | 2 → 3  | 72 → 71 | 208 → 194    | 208 → 194 | 301 → 300      | 7 → 56   | 7 → 56   | 7 → 7          | 7 → 14  | 1,465 → 1,694 |
| Wind       | 1 → 1  | 73 → 76 | 56 → 69      | 56 → 56   | 191 → 187      | 14 → 14  | 7 → 14   | 7 → 14         | 7 → 28  | 1,471 → 1,694 |
| Atlas      | 2 → 3  | 71 → 75 | 222 → 222    | 222 → 222 | 339 → 332      | 10 → 14  | 10 → 14  | 7 → 14         | 7 → 7   | 1,464 → 1,698 |

The first Train press took 149 → 72 ms. Visitor took 27 → 28 ms. During the first usable second, the largest interval fell from 153 to 76 ms for Train and stayed at 28 ms for Visitor. At 144 Hz a single refresh is about 6.94 ms. Shorter gaps can still interrupt a fast crossing.

## Rendering isolation

An isolated control retained acquisition, the dialogue shell, the selected stylesheet, backdrop and popover. It omitted bitmap creation, the visible scene copy and its renderer. A hidden marker satisfied the same readiness contract. The shell itself was transparent. The same flight clock triggered landing. Control measurements stop at the handoff because the placeholder has no interactions. None of the control code is in the shipped loader.

| Scene      | Control visits | First 300 ms, candidate → control | Fast crossing, candidate → control |
| ---------- | -------------- | --------------------------------- | ---------------------------------- |
| Visitor    | 2              | 56 → 21                           | 66 → 28                            |
| Train      | 2              | 70 → 42                           | 42 → 35                            |
| Moonkeeper | 1              | 90 → 21                           | 14 → 14                            |
| Nursery    | 1              | 194 → 63                          | 56 → 56                            |
| Atlas      | 1              | 222 → 35                          | 14 → 7                             |

Moonkeeper, Nursery and Atlas saw their largest gaps start about 100, 85 and 91 ms after click. The light may already be visible during this interruption. A 10% opacity threshold for the origin glow gives ranges of 100–188, 85–279 and 82–317 ms respectively. These intervals precede the first sampled movement in the table. Counting the full pause as a freeze of the moving fairy would overstate that problem. Counting it as invisible would also overstate the result.

In separate diagnostic traces, the longest individual main-thread layout took 1.1 ms for Nursery, 9.1 ms for Atlas and 2.9 ms for Moonkeeper during startup. The respective GPU command flushes reached 168, 105 and 36 ms. The long frames were submitted well before the corresponding swaps. GPU work can hold up the compositor even when the JavaScript mount has completed. The traces do not separate shader compilation from all other driver work. The homepage painting and night loops pause on modal open. The control retains their shutdown and the backdrop, so any remaining gap cannot be attributed to the fairy alone.

Nursery's early GPU raster flushes totaled 228 ms in the first 350 ms and 65 ms in the control. During 700–920 ms they still totaled 119 and 117 ms respectively. Both bursts began near the miniature's desktop visibility change. The second hitch survived removal of the entire scene. These totals are nested within GPU tasks and must not be added to presentation gaps.

The separate first-frame trial kept fetches immediate, lit the first keyframe and yielded a rendering opportunity before template work. The origin became easier to identify, but the pause could move later. A blanket wait before every mount was rejected. Train also returned to its original opening batches after the experimental pause concentrated a 90 ms gap near 965 ms in three cold visits. A cold coast now submits at the existing layer boundaries during a gesture. Touch gives the first mark a paint opportunity before opening the audio device. Explicit sound controls keep direct activation.

Nursery's two rings gave a narrower test. Preparing their layers at startup produced a 299 ms early gap and a first movement sample at 455 ms. At the original time, promoting both rings or omitting just their shadow still gave 49 ms during crossing. Making the borders transparent reduced that to 21 ms. Each was a single foreground diagnostic. An intermediate build used a clipped gradient on fine-pointer browsers that supported painting the border area.

### Intermediate ring comparison

Two valid **foreground** visits to the clipped rings showed a smaller first hitch but the same worst interval. Each number below is in milliseconds. Excess sums the part of each presentation interval above 20 ms within the specified window. The crossing includes all interruptions, including a third, shorter gap in some visits. The median excess through unlock fell from 281 to 273 ms. Two trials do not establish a consistent change across the whole opening.

| Star Nursery at 144 Hz    | First hitch near 775 ms | Second hitch near 840 ms | Crossing excess | Reveal |
| ------------------------- | ----------------------- | ------------------------ | --------------- | ------ |
| Main, two visits          | No gap over 20          | No gap over 20           | 0               | 7      |
| Candidate, three visits   | 49                      | 56–62                    | 64–76           | 14     |
| Clipped bands, two visits | 28                      | 56                       | 43–44           | 14     |

In the two clipped-band visits, the first complete frame came at 71 and 72 ms. The opening gaps lasted 174 and 215 ms. The first movement samples came at 287 and 315 ms. The handoff finished at 1,694 and 1,695 ms. The subsequent second had no gaps above 8 ms.

The same cold GPU stalls reproduced in a separate headless run of installed Chrome on the same AMD D3D11 hardware. Detailed traces enabled GPU events. The three confirmation visits each measured 144 Hz to the nearest hertz on a blank page. Keep them separate from the foreground series. Each timing is in milliseconds.

| Star Nursery                   | First 300 ms | Movement starts | Crossing | Transformation | Reveal | Usable | Total excess | Longest GPU flush during crossing |
| ------------------------------ | ------------ | --------------- | -------- | -------------- | ------ | ------ | ------------ | --------------------------------- |
| Per-side colors, one visit     | 236          | 307             | 49       | 7              | 21     | 1,690  | 311          | 49                                |
| Clipped bands, median of three | 229          | 310             | 35       | 7              | 28     | 1,693  | 275          | 31                                |

In these detailed background runs the crossing fell to 35 ms in all three visits. The reveal gap increased by about one refresh and total excess fell in all three. The shorter worst interval did not carry over to the foreground results. In a separate comparison without detailed GPU tracing, one background Nursery visit had a 131 ms gap starting 887 ms after unlock. The corresponding peaks were under 8 ms in the two follow-ups.

Moonkeeper's foreground reveal showed a 35 ms gap on the candidate against 14 ms on main. It remained at 35 ms without the destination. In three headless visits it reached 56 ms within the first few frames of the ripple. In diagnostic runs, layer promotion left that gap unchanged. Omitting both shadows reduced it to 21 ms and visibly dimmed the water. A full-resolution vector alternative with two Gaussian blurs reduced it to 42 ms but changed the edge and brought no consistent improvement in total excess through unlock.

### Accepted rendering corrections

The last pass separated the two ring edges in accelerated headless Chrome. Removing just the dotted edge left a 35 ms crossing interval. Removing just the solid edge left 42 ms. Keeping both glows with neither edge reduced it to 14 ms. [Star](../../portfolio/src/sky/village/arrivals/Star.astro) now draws the arcs and round dots in its centered SVG. The [same animation](../../portfolio/src/sky/nursery/nursery.css) turns the inner orbit and its soft shadow together. The existing path loader supplies the curves. [Koi](../../portfolio/src/sky/village/arrivals/Koi.astro) draws two waves from one profile of translucent strokes, retaining the bright rim, dive point and [independent expansion times](../../portfolio/src/sky/moonkeeper/moonkeeper.css). This avoids two new blur passes at landing. The first prototype with an empty viewport omitted the waves. Its timing was discarded. The adaptive tests check the ripple viewport when both animations start and the center of both star orbits during a delayed handoff.

The final foreground session interleaved ten cold visits at 144 Hz. Each scene had one fresh main visit, one visit to the approved intermediate build and three visits to the corrected release. All retained focus and hardware rasterization with no trace loss. The table gives medians in milliseconds for this session only. The earlier samples above provide the wider comparison. At 144 Hz, 28 ms spans about four refreshes.

| Scene and build             | First frame | First 300 ms | Movement start | Crossing | Transformation | Reveal | Usable | Excess to unlock |
| --------------------------- | ----------- | ------------ | -------------- | -------- | -------------- | ------ | ------ | ---------------- |
| Nursery, main               | 66          | 187          | 309            | 7.5      | 7              | 7      | 1,463  | 214              |
| Nursery, clipped rings      | 71          | 187          | 286            | 56       | 7              | 21     | 1,694  | 262              |
| Nursery, SVG orbits         | 76          | 194          | 313            | 28       | 7              | 28     | 1,692  | 247              |
| Moonkeeper, main            | 81          | 83           | 234            | 7        | 7              | 14     | 1,472  | 132              |
| Moonkeeper, blurred ripples | 84          | 76           | 195            | 14       | 7              | 35     | 1,692  | 135              |
| Moonkeeper, stroked ripples | 78          | 76           | 196            | 14       | 7              | 28     | 1,692  | 122              |

Nursery's two crossing gaps became one 28 ms gap near 800 ms in all three visits. Crossing excess fell from 43 to 8 ms. A 28 ms reveal gap remained near 1,385 ms, up from 14–21 ms with clipped rings. The first 300 ms varied from 187 to 215 ms before the first sampled movement. The peak in the first usable second stayed under 9 ms.

Moonkeeper's 35 ms gap near the beginning of the reveal became a 28 ms gap starting 1,618–1,635 ms after click, late in the dive. The first usable second followed the lake's approximately 21 ms presentation cadence on all three builds. These small samples show a repeated difference from main at reveal in both scenes. They do not establish uninterrupted playback. The maintainer accepted the remaining crossing and reveal differences for review. The corrections add no wait and change neither the 1,460 ms path nor the readiness condition.

### Touch emulation

Headless Chromium used touch at 392 × 740 CSS pixels and DPR 2.75. These visits used the Canvas 2D homepage fallback. The following medians use the same phase definitions as the foreground table. The Train illustration was the only change between the last two builds and applies to coarse pointers. Each pair reads **main → corrected**.

| Scene      | Visits | First frame | First 300 ms | Movement | Crossing | Transformation | Reveal  | Usable        | Press    |
| ---------- | ------ | ----------- | ------------ | -------- | -------- | -------------- | ------- | ------------- | -------- |
| Visitor    | 3 → 2  | 40 → 40     | 24 → 25      | 22 → 20  | 19 → 19  | 18 → 19        | 22 → 22 | 1,474 → 1,710 | 44 → 43  |
| Train      | 3 → 3  | 40 → 43     | 50 → 50      | 32 → 33  | 22 → 19  | 32 → 27        | 21 → 22 | 1,469 → 1,703 | 129 → 84 |
| Moonkeeper | 1 → 1  | 38 → 45     | 50 → 50      | 34 → 32  | 19 → 19  | 28 → 25        | 22 → 24 | 1,471 → 1,703 | —        |
| Nursery    | 1 → 1  | 39 → 41     | 24 → 25      | 27 → 19  | 19 → 19  | 27 → 24        | 19 → 22 | 1,473 → 1,709 | —        |
| Wind       | 1 → 1  | 38 → 43     | 51 → 49      | 36 → 33  | 18 → 18  | 35 → 29        | 22 → 18 | 1,470 → 1,703 | —        |
| Atlas      | 3 → 2  | 41 → 48     | 29 → 28      | 20 → 21  | 19 → 21  | 18 → 20        | 19 → 19 | 1,480 → 1,713 | —        |

The 166–174 ms Visitor interruption from earlier touch work did not reproduce in this setup, including on main. Train did show a repeatable new gap. While the invisible headlight was composited, three visits showed about 66 ms starting around 244 ms after tap. Applying the existing touch visibility rule to Train keeps the headlight out of early paint until 1,030 ms on its own clock. The flight, resource requests and reveal run on their existing schedule. Three cold visits then showed 31–34 ms in movement and under 30 ms in each later phase. First-gesture timing remains variable. In the first usable second Train's median peak was 68 ms against 123 ms on main. One corrected visit reached 186 ms, and one main visit reached 269 ms.

## Memory and ownership

A separate trace-free pair used the same candidate as the isolation study at 1,416 × 870, DPR 1. Both runs were on AC power, kept one focused window and retained the same browser, renderer and GPU process group throughout each run. The longest sampling interval was 93 ms or less. The control reported 4 GiB to disable optional preparation. The admitted visit completed First Light and handed off 11 coast and 7 rain steps. The two visits used the same release, with three alternating Train and Visitor pairs followed by Moonkeeper, Nursery, Wind and Atlas. The ring paint and end-of-flight light cleanup changes came after this pair.

| Windows private commit in MiB | Control  | Admitted | Difference | Existing allowance |
| ----------------------------- | -------- | -------- | ---------- | ------------------ |
| Through film end + 2 s        | 516.94   | 585.66   | +68.72     | +112               |
| Later, before selection       | 516.94   | 578.85   | +61.91     | +96                |
| Across the ten visits         | 1,136.71 | 1,118.31 | −18.40     | +96                |
| 10 s after last close         | 553.62   | 509.44   | −44.18     | +32                |
| 30 s                          | 480.87   | 458.81   | −22.06     | +20                |
| 60 s                          | 444.59   | 439.92   | −4.67      | +10 diagnostic     |

Both pre-selection comparisons use the [full control maximum](first-light.md#session-and-preparation-checks). The control's later window alone peaked at 506.77 MiB. Recovery uses medians within 480 ms of the checkpoint. Process totals include browser and driver caches. Individual later visits varied considerably. Nursery reached 994.06 MiB against 750.46 MiB in the control. Wind reached 883.01 against 748.26 and Atlas reached 800.66 against 684.71. The whole walk peaked in the first Train and Visitor sequence. Every dismissal restored focus, removed the scene and popover and left only the homepage among large canvas backing stores. No forced collection was used. One pair cannot establish a retention trend.

## Delivery and limitations

The offline-only art preview undercounted the authenticated page. With the saved live content its Indonesian and Chinese HTML exceeded the existing Brotli limit by 759 and 962 bytes. Moving curves into the already selected CSS and escaping the two official project SVG data URLs directly recovered space. The build test still hashes the decoded brand files against the approved bytes. No image resolution, recording, delivery threshold or source verification rule changed.

The local release with 49 saved contributions and four activity records used up to 29,632 of 29,696 Brotli bytes of HTML. The [hosted live build](https://github.com/Yoruxyv/yoruxyv-portfolio-web/actions/runs/52288295815/job/161705331525) used 51 contributions and four activity records. Rebuilding its saved snapshot reproduced the 29,707-byte Chinese page, 11 bytes over budget. Moving the waves' shared stroke profile and the moth's wing curves into the existing Moonkeeper and Visitor stylesheets brought the same page to 29,603 bytes. The loader fills both mirrored wings from one set of curves. The change adds no requests. At fixed animation times the wave crops matched in all three engines. The moth crops matched in Firefox and WebKit and differed by at most one intensity level in Chromium.

On that snapshot Moonkeeper and Visitor used 2,037 and 2,893 of their respective 3,072 activation CSS bytes. Linked JavaScript used 17,401 of 17,408 compressed bytes and 47,094 of 47,104 decoded bytes. Linked CSS used 17,396 of 17,408 compressed bytes. Asset fingerprints, source revision and changes in live content can affect compressed size. Check the exact deployment build every time.

The approved D preview remains frozen outside the project. The final correction changed only the three localized HTML documents and the two destination stylesheets in the offline release. All scripts and binary assets matched the approved intermediate build. At DPR 1.25 the new strokes change some edge pixels and the ripple's light distribution. Against that intermediate build the mean absolute RGB channel differences in the Nursery crop at 1,820 ms were 0.47, 1.08 and 0.45 out of 255 in Chromium, Firefox and WebKit. The ripple crop at 198 ms after landing differed by 1.32, 1.43 and 1.21 respectively. Fixed-time images check artwork and alignment only.

Touch tests use browser emulation. Physical vivo V40 Lite verification is deferred to the maintainer on production after merge. Emulated frame and input results do not establish phone performance.
