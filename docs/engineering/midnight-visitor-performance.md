# Midnight Visitor first opening

24 December 2026 · Local release builds against [merged main at e75be44](https://github.com/Yoruxyv/yoruxyv-portfolio-web/commit/e75be44e2c0fe826da6553212f8157a391269723)

The approved desktop schedule is **4190**. It splits the first SVG paints while the room is concealed and changes when the room requests its own layer. The 1,460 ms journey, visible fade, interaction and artwork are unchanged. In the [final comparison](#final-cross-browser-check), the median peak in the first second after opening fell from 83.3 to 27.8 ms relative to 4189. The flight peak fell from 79.9 to 69.5 ms, with more uncertainty and slower intervals during the rise and arrival.

The numbers identify local release builds. **4188** is merged main, **4189** is the first schedule and **4190** is the [revised room layer schedule](#room-layers-and-the-first-second-of-interaction). Each comparison used its own fresh browser processes. Compare builds within each series.

Later studies cover the [4191 paint schedule](midnight-visitor-continuity.md) and [graphics preparation in 4192 through 4196](midnight-visitor-preparation.md). The results below describe the original 4190 release.

## First study of 4189 against merged main

The longest gap during the first fairy flight fell in all 12 immediate desktop pairs. The median fell from **181 to 76 ms**. The largest benefit came during the rise and crossing. The browser still held some frames for several refresh periods. The median number of opening gaps longer than 50 ms rose from five to seven, while their total time beyond 50 ms fell from 410 to 87 ms. Controls took about 1.48 seconds to become usable on both builds.

## Why the first opening catches

The previous three 4186 Visitor traces followed Train in the same Chrome process. Recomputing their crossing peaks gave 111, 118 and 111 ms. A 104.2 ms interruption in a separate detailed capture overlapped 98.3 ms of raster flushes on Chrome's GPU thread and 0.8 ms of renderer main-thread tasks. In this comparison Visitor opens **first** in a fresh process. In a separate detailed trace of merged main, a 173.6 ms gap overlapped 163.7 ms of raster flushes and 2.8 ms of renderer work. The timings overlap and can include driver waits. They cannot establish physical GPU utilization or identify one particular shader.

Delaying the kitten alone moved a 139 ms interruption from around 647 ms after the click to a 132 ms interruption around 822 ms. Earlier stalls remained. Disabling the stage animations, including the stagger, produced one 549 ms interruption. Suppressing the room left a 222 ms kitten interruption. These isolated trials suggest that some graphics initialization is shared across paints. A hidden group becoming visible can also force a tile to be painted again. Moving the original six stages farther apart had already [failed to improve the previous comparison](midnight-frequencies-performance.md#scheduling-the-first-draw).

In the same diagnostic series the baseline flight peak was 181 ms. It was 153 ms with a transparent backdrop, 174 ms without a group of lights and 174 ms without some decorations. All three still had a 139 ms crossing gap. Each variant ran once to locate expensive work. None of those visual changes is in the candidate.

## Scheduling the same art

[Visitor](../../portfolio/src/sky/visitor/visitor.ts) borrows Train's approach of separating expensive first draws while the scene is covered. It uses the existing [visibility animation](../../portfolio/src/sky/visitor/visitor.css) on the mounted SVG. The panel, wall, arch, clipped window, decorations, lights and ivy appear in successive paint groups. The field, body, head, muzzle and eyes follow separately. These offsets give the browser opportunities to submit smaller batches. Chrome can still combine work across deadlines.

- A fine pointer with hover, a viewport wider than 800 px and at least 500 px high, and an animation clock below 160 ms at mount qualify. The last scheduled paint begins 875 ms after mount, leaving about 95 ms or more before the nominal 1,130 ms landing. In two trials with about 340 ms to readiness, using the longer schedule unconditionally increased the landing peak from 42–49 ms to 90–97 ms. Late mounts retain the existing schedule.
- All holds require `boarding` without `landing`. A skipped or interrupted flight removes them immediately. The [journey](../../portfolio/src/sky/experience/journey.ts) still owns the 1,460 ms flight, 310 ms reveal and input release. No timer or readiness dependency was added. Reopens and keyboard entry bypass the holds.
- The full-size room and field retain their original layers during the fade. Removing those hints changed pixels in controlled captures. Promoting the room only at landing produced a 104 ms reveal interruption in one trial. The existing layer release can still cause a pause just after opening.
- Visitor keeps the four on-selection requests. There is no speculative fetch, hidden clone, graphics allocation or cache on hover. Reading the module early would leave the costly first SVG raster work at activation. Painting ahead would expose the village to that same workload.

## Immediate desktop results

Each cell measures the median of per-visit results in milliseconds. Phase peaks clip presentation gaps to the indicated interval from the actual wisp start. The full flight includes gaps that cross phase boundaries. Changes are the median of candidate minus baseline within each pair. Intervals use the third and tenth ordered differences of 12 independent pairs, with nominal 96.1% coverage for a continuous population median.

| Measurement                                   | Merged main | Candidate | Paired change |        Interval |
| --------------------------------------------- | ----------: | --------: | ------------: | --------------: |
| Initial glow, 0–200                           |       137.5 |      76.5 |         −54.2 |  −61.3 to −47.2 |
| Rise, 200–500                                 |       180.6 |      62.5 |        −114.6 | −132.0 to −97.3 |
| Crossing, 500–950                             |       152.8 |      59.0 |         −90.3 |  −97.2 to −83.2 |
| Arrival, 950–1,200                            |        41.0 |      45.2 |          +1.4 |    −1.4 to +9.8 |
| Dispersal, 1,200–1,460                        |        34.7 |      34.7 |           0.0 |   −14.0 to +1.3 |
| Whole flight peak                             |       180.6 |      76.5 |        −100.7 | −118.1 to −90.2 |
| Flight interval p95                           |        46.3 |      53.6 |          +8.2 |   −3.9 to +10.0 |
| First full presentation after click           |        68.7 |      71.5 |          +0.1 |    −8.5 to +7.6 |
| Click to usable controls                      |     1,482.4 |   1,479.0 |          −2.0 |   −17.3 to +5.6 |
| Peak during reveal through opening completion |        48.6 |      48.6 |           0.0 |   −13.9 to +7.0 |
| Peak in the following 420 ms                  |       104.1 |      99.8 |          −6.5 |  −53.1 to +14.6 |
| Peak from click through those extra 420 ms    |       180.6 |     107.6 |         −79.9 |  −90.3 to −48.7 |

There was little evidence of a change in the number of presentations. The median count within the flight went from 105 to 107.5, with a paired change of +2 (−11 to +19). Counting only timestamps with at least one full presentation gave flight peaks of 184.1 and 76.5 ms, improving in all 12 pairs. The worst candidate flight still reached 132 ms.

The median paired change in cumulative time above 50 ms was −304.9 ms (−412.2 to −247.4). The number of gaps over 50 ms increased by a median of 1.5 per pair (+1 to +4). Someone sensitive to repeated shorter pauses may still find the flight uneven.

| Flight peaks in pair order, rounded ms |   1 |   2 |   3 |   4 |   5 |   6 |   7 |   8 |   9 |  10 |  11 |  12 |
| -------------------------------------- | --: | --: | --: | --: | --: | --: | --: | --: | --: | --: | --: | --: |
| Merged main                            | 188 | 194 | 167 | 208 | 181 | 174 | 181 | 181 | 208 | 174 | 188 | 174 |
| Candidate                              | 104 |  76 |  76 |  90 | 132 |  76 |  76 |  69 |  76 |  76 |  83 |  76 |

## Hover, returns and fallback

By default each entry below gives the median of the longest gap in a flight. For hover alone, the measurement covers the 2.3 seconds before leaving. Intervals use the second and ninth paired differences in order for 10 pairs (97.9% nominal coverage), or the range for six pairs (96.9%).

| Case                                | Pairs |  Main | Candidate | Paired change |        Interval |
| ----------------------------------- | ----: | ----: | --------: | ------------: | --------------: |
| Desktop click after dwelling        |    10 | 191.0 |      83.4 |        −111.1 | −326.9 to −83.3 |
| Hover without activation            |     6 |  38.4 |      38.4 |           0.0 |    −6.6 to +6.9 |
| Same-document return, 460 ms flight |    12 |  20.8 |      20.8 |          −0.1 |    −6.9 to +7.0 |
| Touch emulation                     |    10 | 184.0 |     184.0 |         +13.9 |  −13.9 to +34.7 |
| Touch emulation follow-up           |    12 | 180.6 |     180.5 |          −6.9 |   −20.9 to +6.9 |
| Late desktop response               |     6 | 156.3 |     149.3 |         −10.4 |  −76.4 to +27.7 |

The dwell runs used ordinary hover on both builds. All 10 paired peaks improved, with a 491.5 ms worst case on main and 222.2 ms on the candidate. Two main runs took over 300 ms just to finish setup. No outlier was excluded. Median usability after dwell was 1,480 versus 1,479 ms. Reopens were usable in 610 versus 611 ms. None of the 12 hover-only runs requested Visitor or the shared runtime.

Touch used visible Chrome on the laptop at 390 × 844, DPR 2, 4× CPU slowdown, 160 ms latency and 4 Mbit/s download. Every emulated phone retained the original schedule. The first series showed more cumulative time beyond 50 ms from click through 420 ms after opening in nine of ten pairs. The paired change was +39.9 ms (+12.5 to +143.7). A separate follow-up reversed the order pattern in blocks of four and found less excess in nine of twelve pairs, −51.0 ms (−141.5 to +4.5). Median time to usable controls changed from 1,575 to 1,581 ms in the first series and 1,584 to 1,579 ms in the second. Neither a stable improvement nor a stable regression is established on mobile. Physical phones remain unmeasured.

With 240 ms latency and 4 Mbit/s on desktop, every candidate took the shorter schedule. The median reveal peak was 45.2 versus 48.6 ms. One previous block ended with Chrome reporting 13% 3D engine activity, above the workload check. Its six pairs remain separate (159.7 versus 145.9 ms flight peaks). The table uses the independent repeat that passed both checks.

## Memory after opening and dismissal

Four separate alternating pairs sampled private bytes for Chrome's browser, renderer and GPU processes about every 84 ms. The process set stayed constant within each run. The pointer left the window after 2.3 seconds of hover and returned to click 1.4 seconds later. Measurement continued for 30 seconds after dismissal and covered three more openings. The table gives medians in MiB and the observed range of paired differences. Four pairs cannot establish a narrow memory bound.

| Private memory                          |    Main | Candidate | Paired change |         Range |
| --------------------------------------- | ------: | --------: | ------------: | ------------: |
| Before click                            |   422.9 |     405.8 |         −14.2 | −48.7 to +4.1 |
| Peak while open                         | 1,004.1 |   1,014.9 |         +13.9 | +5.4 to +19.2 |
| Peak increase over pre-click            |   581.6 |     610.7 |         +33.4 | +4.7 to +54.0 |
| Peak through 30 seconds after dismissal | 1,015.0 |   1,045.4 |         +34.2 | +8.3 to +40.5 |
| At 30 seconds                           |   375.2 |     380.8 |          +7.2 | −3.5 to +16.5 |

Most of the peak was in Chrome's GPU process. Private bytes include driver allocations and caches, and do not measure physical VRAM. Both builds were still hundreds of MiB above their own idle level a second after dismissal. By 10 seconds the median changes from idle were −25 and −10 MiB. After the fourth dismissal and a requested garbage collection, both builds had zero scene and flight elements, 160 listeners and 5,061 DOM nodes in every run. The page keeps the verified template for reopens. This short check cannot rule out long-session growth.

## Delivery and ownership

The [release contract](../../portfolio/scripts/performance/performance-contract.ts) is unchanged. Visitor activation charged 5,243 → 5,338 Brotli bytes of JS against 5,376, and 1,975 → 2,132 bytes of CSS against 3,072. Maximum localized activation text was 15,100 → 15,352 against 16,384. The 38-byte script margin is small. Check the built files again after any shared runtime change.

All three localized SVG fragments were byte-identical. The other JavaScript bundles and localized pages matched after normalizing generated asset names and the Train script integrity value. The [browser tests](../../portfolio/tests/e2e/sky/village/adaptive.spec.ts) hold the fragment request and set the wisp clock independently of the JavaScript landing timers to exercise both schedules, keyboard interruption and cleanup.

## Visual checks

In a separate Chrome comparison, freeze JavaScript time, seed the kitten's random input, place a uniform background behind the dialog and seek the actual animations. Compare five flight times and four reveal or settled poses at four desktop sizes and one phone size. All 45 pairs matched the 1,460 ms animation keyframes and scene markup after excluding the scheduling attribute. Full-resolution screenshots during the covered flight differed by at most one level per 8-bit channel. The panel paints at opacity 0.004, so changing which shapes have painted can affect rounding.

One capture 85 ms into the fade at 844 × 640, DPR 2 differed by more than two levels on 4,782 of 2,160,640 pixels, with a maximum channel difference of 26. The other 19 reveal and settled pairs differed by at most two levels. Repeating that high-density pose with four captures per build gave three exact candidate matches to the reference and one with 21 pixels differing by at most three levels. The larger difference did not recur. Its cause is unresolved. These captures cannot establish identical pixels in every presented frame.

## Repeating the comparison

1. Use separate `npm run build:release` outputs with the same checked-in content and the [loopback server](../../portfolio/scripts/build/static-server.ts). Serve gzip responses. Start visible Chrome with a fresh profile and browser process for each build in each pair. Alternate which build runs first. Reserve same-document reopening for the warm comparison. Avoid running tests and builds alongside measurements.
2. Check AC power, 144 Hz and Windows GPU engine counters before and after each series. The local check flags a non-system graphics engine over 10% and checks for an active game. Boundary checks cannot exclude transient contention. Here Chrome 153.0.8010.48 reported hardware rasterization and compositing on AMD Radeon graphics via ANGLE D3D11. Verify the page is focused and visible, WebGL is active and the trace's median scheduler period is about 6.944 ms.
3. On desktop use 1,036 × 703 CSS px at DPR 1.25. Start after network idle, WebGL readiness and another 300 ms. Hit the actual moving window center with a mouse. Use a 2.3 second dwell for the hover cases. For the return, dismiss with Escape and wait 1.2 seconds before clicking again.
4. Record raw CDP traces with `benchmark,blink.user_timing`. Pair `PipelineReporter` begin and end records by local ID in the click renderer. Keep distinct end timestamps of full and partial presentations. Include waits at both window boundaries. Use the wisp's animation start time and duration for the flight. The first full frame uses the first complete presentation whose pipeline began after click. Chrome's presentation reports cannot certify scanout or a distinct fairy pose on every frame.
5. Measure usability at the latest of setup completion, inert release and the end of the reveal. The opening spans click through the later of usability and flight completion. Check both the release and the next 420 ms. Sum only the part of each opening gap above 50 ms for the excess metric. Use detailed GPU tracing and controlled screenshots separately from qualification.

These are exploratory results from one machine. The intervals have no adjustment for multiple comparisons. Keep all pairs, including unusual stalls. Hardware, shader caches, background load and browser updates can change the outcome.

## Room layers and the first second of interaction

The follow-up kept both release directories intact. Port 4188 corresponds to merged main, 4189 to the first schedule and 4190 to the revised schedule. The tables in this section cover the revised schedule before a [WebKit correction](#final-cross-browser-check). All three builds used the same local content. Relative to 4189, only the Visitor stylesheet and its references in three HTML pages changed. All 84 other files matched byte for byte. The first revision cost 2,239 Brotli bytes of CSS, up 107. The script still cost 5,338 bytes and the largest localized activation cost 15,459 bytes of text. The limits are unchanged.

### Why the room paints twice

Chrome's layer tree showed the room merging back into the stage as boarding ended. In a detailed 4189 trace, an 89.8 ms gap starting 1,504 ms after click overlapped 77.5 ms of GPU raster flushes and 9 ms of renderer main-thread work. Keeping either the field or the dialog on a separate layer left a roughly 76 ms interruption. Keeping the room separate cut it to 35 ms, but changed the edges of the finished artwork at several sizes. Retaining both layers changed the kitten image too. Delaying the merge would leave interaction vulnerable to the same work later.

The [revised CSS](../../portfolio/src/sky/visitor/visitor.css) paints the room into the stage first, while the panel is at opacity 0.004. The panel shadow begins 175 ms after mount. The shelves, vase, curtains, hanging stars and glass have separate offsets. At 714 ms the room requests a layer with a zero-distance transform. That leaves the rest of the concealed interval for the kitten and the normal handoff. The transform and shadow rules only apply during boarding before landing. The browser sees the original layer hints during the visible fade and the original settled styles when input is released. Chrome decides whether to allocate, reuse or repaint a tile.

In the 187 ms around input release, from 12 ms before to 175 ms after, the detailed 4189 and 4190 captures had 94.7 and 20.2 ms of GPU raster flushes respectively. Shader cache stores in that interval fell from five to zero. The full interval from click through the first second after completion still had 851 and 865 ms of flushes, with 77 stores in both. The revised run also had a 94.6 ms initial wait. These single diagnostic captures illustrate the scheduling tradeoff. The lighter traces below determine the comparison.

This uses the existing mounted scene. Hovering still starts no work for Visitor. The hidden paints need the actual stage, its final dimensions and the graphics context. Fetching a script on intent cannot supply those. Painting a second scene would introduce a second allocation and make hover compete for the GPU.

### New comparison

The same AC, display, GPU, browser and presentation checks applied. Each comparison used three fresh visible Chrome processes. Every six comparisons covered all six orders once. After the reveal each run attempted a sweep of 17 real pointer positions over the field, starting about 58 ms later and spanning 864 ms. The touch case used a drag. The combined interval runs continuously from click through one second after opening completion. It counts a gap crossing that boundary once. Separate checks covered the remaining open time and 320 ms after dismissal. This longer interval and the new input distinguish the results from the first study.

The table shows medians from 12 immediate comparisons. Times are milliseconds. The last column gives the median change from 4189 within each comparison and the nominal 96.1% interval. Counts and times come from the same raw presentation timestamps.

| Immediate desktop               |    4188 |    4189 |    4190 |   Paired change vs 4189 |
| ------------------------------- | ------: | ------: | ------: | ----------------------: |
| Flight peak                     |   173.7 |    76.4 |    69.4 |   −10.4 (−20.9 to +0.1) |
| Initial glow                    |   137.6 |    76.4 |    48.6 |  −27.8 (−27.8 to −20.8) |
| Rise                            |   173.7 |    62.5 |    66.0 |    +6.9 (−13.9 to +7.0) |
| Crossing                        |   138.9 |    55.6 |    48.6 |     −7.0 (−13.9 to 0.0) |
| Arrival                         |    40.3 |    47.2 |    43.0 |     −3.4 (−6.9 to +1.6) |
| Dispersal                       |    31.3 |    27.8 |    28.5 |      0.0 (−5.6 to +7.0) |
| Gaps over 50 ms during flight   |       4 |     5.5 |       2 |         −2.5 (−5 to −1) |
| Gaps over 50 ms through opening |       5 |       6 |       3 |         −2.5 (−5 to −1) |
| First presentation              |    61.7 |    61.1 |    62.7 |     +1.6 (−1.9 to +4.9) |
| First full presentation         |    63.3 |    64.0 |    74.3 |    +7.0 (−1.0 to +10.6) |
| Usable controls                 | 1,478.2 | 1,473.1 | 1,473.0 |     +0.2 (−5.0 to +6.6) |
| Reveal peak                     |    45.1 |    48.6 |    41.7 |      −6.9 (−6.9 to 0.0) |
| Peak in next second             |    86.2 |    89.6 |    27.8 |  −64.0 (−75.7 to −47.8) |
| Combined peak                   |   173.7 |    93.7 |    69.4 |   −24.3 (−34.9 to −7.0) |
| Combined gaps over 50 ms        |       6 |       7 |       3 |         −3.5 (−6 to −2) |
| Combined excess above 50 ms     |   409.4 |   110.8 |    43.3 | −70.3 (−105.9 to −39.5) |
| Combined interval p95           |    13.9 |    40.8 |    33.3 |     −6.9 (−8.3 to −1.8) |
| Peak during dismissal           |    55.5 |    55.6 |    55.0 |      0.0 (−9.1 to +8.6) |

The combined peak improved in all 12 comparisons with 4189. The worst revised run still held a frame for 90.3 ms. The flight peak improved in eight pairs and its interval includes zero. The glow improved consistently, while the rise sometimes took longer. The median number of presentations during flight fell from 113 to 104.5 and rose from 127.5 to 136.5 in the next second. Across the combined interval the count stayed near 242.

All three builds received all 17 pointer moves on every immediate opening. The median delay between the first pointer move's event timestamp and the capturing listener fell from 35.3 to 4.8 ms. The median paired change was −28.3 ms (−39.4 to −18.6). The delay measures event delivery within Chrome. It cannot establish when the corresponding kitten pose reached the display.

Two additional checks tested the sensitivity of the result. Using only fully presented frames gave combined peaks of 93.7 and 69.5 ms on 4189 and 4190. Extending the original interval through dismissal gave 93.7 and 69.4 ms. Every pair improved in both checks. Using 33⅓ ms as the cutoff instead of 50 ms gave 305 and 163 ms of combined excess respectively.

Ten immediate traces had no earlier presentation timestamp before the click. All presentation endpoints after click had matching starts. Excluding the first 100 ms kept the combined peak advantage in all 12 pairs. In that narrower window the remaining flight peak was 62.5 ms on 4189 and 69.4 ms on 4190, with six pairs faster and six slower. The early glow accounts for much of the flight peak improvement.

After a 2.3 second hover, six comparisons gave combined peaks of 180.5, 76.4 and 66.0 ms respectively. The median paired change from 4189 was −10.4 ms. The six differences ranged from −13.9 to approximately zero. The count of gaps over 50 ms in that interval fell from seven to three. The median dismissal peak in that series rose from 34.7 to 38.2 ms. The 12 warm returns in the immediate series had flight peaks of 20.8, 20.9 and 20.8 ms and usable controls at 610.2, 609.3 and 609.5 ms.

### Hover and fallback checks

Each row covers six comparisons under the original network and touch settings. The last column gives the change from 4189 within each comparison, summarized by the median and full range. All times are milliseconds.

| Check                            |    4188 |    4189 |    4190 |  Paired change vs 4189 |
| -------------------------------- | ------: | ------: | ------: | ---------------------: |
| Hover without activation, peak   |    39.4 |    34.9 |    41.6 |    +6.6 (−6.7 to +6.9) |
| Touch emulation, combined peak   |   180.6 |   165.2 |   179.3 | +14.1 (−62.5 to +73.5) |
| Touch emulation, usable controls | 1,567.8 | 1,584.7 | 1,577.9 | −10.5 (−38.6 to +25.2) |
| Late response, combined peak     |   173.6 |   142.4 |   149.3 |  +3.5 (−34.8 to +41.6) |
| Late response, usable controls   | 1,477.4 | 1,476.7 | 1,473.8 |   −2.9 (−14.0 to +9.4) |

All 18 abandoned hovers avoided Visitor and shared runtime requests. Each touch and late-response run retained the original short schedule. Both fallback cases had higher median combined peaks on 4190, with three pairs faster and three slower than 4189 in each case. The unchanged 4188 build had one 1,492 ms touch-emulation interruption. It remains in the results. The sample is too small to establish a stable fallback cost. Physical phones remain untested.

### Memory and visual checks

Three additional comparisons rotated build order, sampled the same Chrome processes throughout each run at roughly 81 ms intervals and included a sweep over the kitten before dismissal. This table reports private memory in MiB. The last column gives the median paired difference and observed range. The sample is too small for a precise memory bound.

| Private memory                          |    4188 |    4189 |    4190 |  Paired change vs 4189 |
| --------------------------------------- | ------: | ------: | ------: | ---------------------: |
| Before click                            |   390.3 |   389.9 |   374.3 | −18.4 (−24.3 to +42.6) |
| Peak while open                         | 1,021.8 | 1,020.9 | 1,031.2 |  +13.3 (+8.5 to +15.8) |
| Peak increase over pre-click            |   634.7 |   632.7 |   659.9 | +31.6 (−26.8 to +32.8) |
| Peak through 30 seconds after dismissal | 1,029.0 | 1,020.9 | 1,042.7 | +15.1 (+12.9 to +28.0) |
| At 30 seconds                           |   379.6 |   388.1 |   381.0 |   +0.4 (−16.6 to +6.2) |

All nine runs ended after four dismissals with no scene or flight elements, 160 listeners and 5,061 DOM nodes after garbage collection. The peak increase is real in these runs. Short-term recovery does not rule out growth in longer sessions.

Seven layouts covered five flight times and five reveal or settled poses each. The same fixed-clock method as above confirmed identical journey keyframes and scene markup, excluding the scheduling attribute, in all 70 comparisons with 4188. During the covered flight the maximum difference was one level per channel. The room transform, layer hints and shadow matched the reference in every visible pose. Three visible captures differed by more than two levels on four, four and 32 pixels respectively. Independent repeats of the two flagged sizes also showed variation between captures of unchanged main. The 4190 differences did not repeat consistently. The checks support retaining the artwork but cannot guarantee identical pixels on every device.

## Final cross-browser check

WebKit promoted the room early when the layer animation specified only its starting value. Giving both ends the same value keeps the transform off until that animation finishes. On Chromium, Firefox and WebKit the [five scheduling tests](../../portfolio/tests/e2e/sky/village/adaptive.spec.ts) passed for early, skipped, late, compact and touch openings. The delayed journey and delivery checks also passed. In Chrome, fixed-clock checks at two pixel densities showed the transform off at 710 ms after mount, on at 720 ms and off during the visible fade. All 24 comparisons with merged main matched the journey keyframes and scene markup apart from the scheduling attribute. The largest screenshot difference was one level per channel.

The only release differences from the first revision were the explicit end selector and the resulting references in three HTML pages. Relative to 4189, 84 of 88 files in the measured 4190 build still matched byte for byte, including every script and SVG fragment. CSS cost 2,241 Brotli bytes, up 109 from 4189. JavaScript cost 5,338 bytes. The largest localized activation cost 15,461 bytes of text.

The corrected package had six new comparisons in all six build orders. Arrival was slower than 4189 in all six, while the earlier study found a faster arrival in eight of twelve. One more rotation brought the final series to twelve. The table includes both rotations and excludes the earlier version. Its intervals use the same third and tenth ordered paired differences. Treat them as exploratory because the sample was extended after examining the first six. The hover, touch, late-response and memory checks above were run on the first revision.

| Final desktop package, ms unless indicated |    4188 |    4189 |    4190 |  Paired change vs 4189 |
| ------------------------------------------ | ------: | ------: | ------: | ---------------------: |
| Flight peak                                |   187.5 |    79.9 |    69.5 |   −6.9 (−20.9 to +6.9) |
| Initial glow                               |   134.0 |    79.9 |    58.4 | −21.4 (−34.8 to −13.8) |
| Rise                                       |   187.5 |    62.5 |    69.5 |    +7.0 (0.0 to +13.9) |
| Crossing                                   |   145.8 |    59.0 |    48.6 |    −7.0 (−13.9 to 0.0) |
| Arrival                                    |    36.9 |    40.3 |    47.2 |   +6.9 (+0.2 to +20.7) |
| Dispersal                                  |    34.7 |    27.8 |    34.7 |     0.0 (−0.1 to +6.9) |
| Gaps over 50 ms during flight, count       |     4.5 |       6 |       4 |           −2 (−4 to 0) |
| Gaps over 50 ms through opening, count     |       5 |     6.5 |       5 |           −2 (−3 to 0) |
| First full presentation                    |    71.6 |    70.1 |    69.0 |    0.0 (−3.1 to +12.1) |
| Usable controls                            | 1,480.3 | 1,483.8 | 1,476.8 |   −2.4 (−12.2 to +6.3) |
| Peak in first second after opening         |    76.4 |    83.3 |    27.8 | −55.6 (−62.5 to −48.6) |
| First pointer move delivery delay          |    11.8 |    19.8 |     4.8 |  −16.0 (−27.0 to −8.1) |
| Combined peak                              |   187.5 |    90.3 |    70.0 |  −13.9 (−27.7 to +7.0) |
| Combined gaps over 50 ms, count            |       6 |     7.5 |       5 |          −3 (−4 to −1) |
| Combined time beyond 50 ms per gap, summed |   457.8 |   131.6 |    74.6 |  −60.2 (−81.0 to −2.3) |
| Combined interval p95                      |    16.8 |    41.7 |    34.7 |   −6.4 (−13.2 to −0.5) |
| Peak during dismissal                      |    54.6 |    54.6 |    49.1 |   −3.9 (−11.9 to +1.8) |

In the first six comparisons the flight peak fell from 86.8 to 79.9 ms and the combined peak from 90.3 to 83.4 ms. Both measures improved in only three of those pairs. The median count of gaps over 50 ms during flight rose from 6 to 6.5. The second six had flight peaks of 76.4 and 69.5 ms and combined peaks of 86.8 and 69.5 ms. Flight counts fell from 5.5 to 4. The paired arrival penalty narrowed from 14.5 ms to 0.7 ms. The worst 4190 flight was 111 ms during the rise. A separate run had a 121.8 ms wait after click and took 142.6 ms to present the first full frame.

Across the twelve comparisons with 4189, the flight peak improved seven times, the combined peak nine times and the first second after opening all twelve times. The combined count of gaps over 50 ms improved ten times and tied twice. The worst 4190 pause in that first second was 48.6 ms. All 36 runs delivered the same 17 planned pointer positions within that second. Two runs of 4188 also registered extra movement after the measurement window. The median number of presentations fell from 107 to 97 during the flight, rose from 125.5 to 136 during interaction and stayed near 233 overall.

The benefit during flight depends heavily on the initial glow. Twenty-one traces had no presentation before the click. All presentation endpoints after the click had matching starts. Excluding the first 100 ms left peaks of 68.6 and 69.5 ms during flight. From 200 ms to the end of the flight, the peak improved in only one pair, though the median count over 50 ms fell from 4.5 to 3. Measuring from 900 ms through dispersal without cutting a gap at the arrival boundary gave the same 62.5 ms peak on both builds. The visible fade had medians of 41.7 and 45.2 ms, with a paired median difference of zero.

Counting only full presentations gave combined peaks of 90.3 and 73.0 ms. Extending the combined window through dismissal gave 90.3 and 70.0 ms. The twelve warm returns had median flight peaks of 20.8 ms for all builds. Warm controls were usable at 610.5, 611.5 and 611.7 ms respectively. Median warm dismissal rose from 45.9 to 51.5 ms, with a paired change of +4.8 ms (−6.9 to +25.4).

### Release accounting after review

The PR separates reading the optional flight clock from the 160 ms eligibility check to remove a nested branch in `mount`. The measurements above refer to the preserved 4190 build. The PR keeps the same clock access, cutoff, CSS, artwork and journey. After accounting for asset names and integrity references, only the Visitor script differs. It costs 5,341 Brotli bytes against the 5,376-byte limit. CSS remains at 2,241 of 3,072 bytes and the largest localized activation costs 15,464 of 16,384 bytes. No delivery limit changed.

### Recommendation

Use 4190 for eligible first desktop openings. It reduced the frequency and cumulative duration of long interruptions and improved delivery of the first pointer movement. The memory comparison indicates a small peak cost. The evidence for a lower flight peak alone is weaker. The rise and arrival each cost about one additional refresh interval in the final comparison. Late arrivals and touch devices retain the short schedule.
