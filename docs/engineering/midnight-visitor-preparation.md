# Midnight Visitor graphics preparation

**4196 is the preferred performance candidate.** During [2.5 seconds of mouse movement](#first-glow-during-mouse-movement), all 12 passes completed on 4196 and none completed on 4194. The median worst gap from click through the first interactive second fell from 69.4 to 48.6 ms. Immediate activation still peaked near 69 ms. [Memory qualification](#memory-and-decision) includes a 157.6 MiB excess over 4191 on a fourth visit, above the 96 MiB limit.

**4194 remains the approved rendering reference.** In the December 25 comparison with 4192 it reduced the total number of prepared in-flight gaps over 50 ms from nine to four across twelve openings. Its sample used 53.9 and 62.3 MiB less peak private memory than 4192 in two matched measurements. One independent repeat showed a slower first fully presented response. These results do not guarantee uninterrupted motion.

The [4190 study](midnight-visitor-performance.md) covers the merged first opening. [4191](midnight-visitor-continuity.md) separates more of the concealed SVG paints. The owner preferred its cadence. These local builds share the 4191 scene schedule and load the same four resources on selection.

| Preview | Invisible graphics sample      | Role                                                 |
| ------- | ------------------------------ | ---------------------------------------------------- |
| 4192    | 254 × 144, 15 steps            | Owner-approved visual and prepared-opening reference |
| 4193    | Same files as 4192             | Fresh review of the approved build                   |
| 4194    | 127 × 72, 13 steps, wall last  | Approved rendering reference                         |
| 4195    | 254 × 144, 13 steps, wall last | Larger experiment, preserved for comparison          |
| 4196    | Same sample and order as 4194  | Allows idle work during ordinary mouse movement      |

Only the dimensions of the masked sample differ between 4195 and 4194. Both retain the original visible resolution. Measurements in the December 24 sections below follow the **build** to its current port. Older logs use 4193 for the smaller sample on December 24 and then for the larger sample until the December 25 review. During review, 4193 serves the unchanged 4192 fixture. All 88 files matched byte for byte. Its numbers below come from 4192 and count only once.

[Mouse movement](#first-glow-during-mouse-movement) · [Memory decision](#memory-and-decision) · [4194 confirmation](#december-25-confirmation-of-the-approved-sample) · [Method](#method-and-reproducibility) · [Delivery](#delivery-and-ownership)

## Where the cost comes from

A fresh Chrome process can hit expensive first-use graphics programs even when the scene is already cached. In the previous restart experiment, caching files alone left 85 program stores during the opening, the same as loading the page alone. A previous real visit reduced this to one store and a 28 ms flight peak. That experiment also warmed other browser state. These one-off controls establish a reason to investigate native painting. They do not predict a typical visitor's savings.

In the 4192 study, 14 matched pairs with a five-second dwell reduced the median flight peak from 69.5 to 48.6 ms relative to 4191. Across those flights the count of gaps over 50 ms went from 25 to zero. The complete peak fell from 69.5 to 54.7 ms. The first response still exceeded 50 ms in 13 of 14 prepared trials. The median immediate flight peak barely changed in 12 pairs.

That pass also charged visitors who never selected the kitten. Two idle comparisons showed **68.5 MiB** extra peak private memory each. GPU process memory grew in steps during the arch, sill and clipped wall draws. One 83.4 ms interval overlapped a 73 ms raster flush during the final shelf step. In other traces this step contained two cache stores and a roughly 39 ms flush. A callback with spare CPU time cannot tell whether the graphics queue has drained.

## What runs on a desktop

4196 keeps the graphics work and visible scene from 4194. The [mouse movement follow-up](#first-glow-during-mouse-movement) changes one scheduling condition.

- The initial page carries a [small inert template](../../portfolio/src/sky/village/VisitorSample.astro). The [controller](../../portfolio/src/sky/experience/preparation.ts) consumes its contents once. Without eligibility the page releases those nodes. There is no hidden room, extra canvas, extra WebGL context, speculative scene import or added timer on the activation path.
- A fine hover pointer, normal motion and colors, width over 800 CSS pixels, height of at least 500, pixel ratio at most 1.25, at least 8 reported GiB of memory and eight logical processors are required. The connection must report 4G with no saving preference. Missing idle APIs, hidden or unfocused pages, open dialogs and hovering over Train prevent work. This is a conservative device filter. The page cannot inspect free GPU memory, power supply or driver load.
- After load plus 260 ms, an actual [WebGL painting draw](../../portfolio/src/sky/painting/painting.ts) can offer one idle slot. More than 2 ms must remain, with at least 78 ms between steps. On 4194 every pointer move defers the next opportunity by at least 410 ms. On 4196 a mouse move with no buttons pressed leaves that opportunity intact. There is no second frame loop or catch-up burst.
- The [masked box](../../portfolio/src/sky/village/preparation.css) measures 127 × 72 CSS pixels on 4194 and 4196. Thirteen steps cover the panel, wash, light primitives, grain, trim, sill, clipped lines, supports, books, strokes and finally the underlying radial background. Drawing the background last keeps the final two expensive operations on separate paints on the reference machine. Browser scheduling and cache reuse can differ.
- A press, click, key, focus change, wheel, scroll, lost context, page exit, visibility change, resize or change of the watched preferences cancels work. So does the 4.3 second deadline from initialization. The owner removes the sample, pending idle callback, expiry, listeners and painting hook. Browser caches have their own lifetimes. The common desktop checks and cleanup also serve Train, which keeps its separate trusted pane dwell, network rules and timeout.
- The real 1,460 ms journey and 460 ms return are independent of preparation. The same four files are requested on selection. The mounted scene retains the 160 ms eligibility check and short fallback. The path, light keyframes, interaction, audio and live SVG geometry use the original inputs. There is no extension, forced wait or dependency on a successful pass.

## December 24 experiments

The following observations came from exploratory screens, separate from the paired measurements. They include results that went in the wrong direction.

| Change to the masked sample                                             | Observed result                                                                                                                                              |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Keep full dimensions and remove the earlier groups before each new draw | 62.5 ms flight peak. The work returned to the rise.                                                                                                          |
| Keep only the shell, lights and a few shelf shapes                      | Roughly 63–76 ms flight peaks in several variants. Individual isolated samples sometimes did better.                                                         |
| Halve both dimensions while retaining the geometry                      | 48.6 and 41.7 ms flight peaks in two screens. The large late memory ramp disappeared, but the final flush could still contain two compilations.              |
| Delay the background while preserving its stacking order                | A diagnostic trace put the two final raster flushes at 20.1 and 22.0 ms, 104 ms apart. Keeping a small set of curved strokes retained useful initialization. |
| Strip more of the sill and grain                                        | Several variants lost both late store events. A smaller DOM alone was an unreliable guide to the best opening.                                               |

The sample leaves out decorative leaves and most grain detail. All reductions apply exclusively to the invisible sample. The visible artwork still comes from the verified Visitor fragment.

## December 24 paired measurements on the smaller sample

Two primary comparisons each used **12 independently matched pairs** against 4192 with six starts per order. The times in the table are medians of per-run measurements in ms. Brackets give the 95% paired bootstrap interval for the difference in medians, 4194 minus 4192, resampling whole pairs 12,000 times. Small samples make estimates of rare stalls particularly uncertain.

| Metric                                  | 4192 immediate | 4194 immediate | Difference interval | 4192 after 5 s | 4194 after 5 s | Difference interval |
| --------------------------------------- | -------------: | -------------: | ------------------- | -------------: | -------------: | ------------------- |
| Peak before click, from WebGL readiness |           15.9 |           17.4 | [−0.6, 4.3]         |           48.4 |           41.7 | [−6.9, −0.1]        |
| First response including partial        |           65.8 |           60.8 | [−7.2, −0.6]        |           56.9 |           51.3 | [−8.1, −1.4]        |
| First complete response                 |           66.0 |           74.5 | [−2.4, 10.1]        |           56.9 |           51.9 | [−7.3, −1.4]        |
| Peak in flight                          |           62.5 |           69.4 | [−3.5, 7.0]         |           48.6 |           48.6 | [−3.5, 0.0]         |
| Complete opening peak                   |           67.3 |           69.4 | [−1.3, 6.7]         |           56.4 |           51.9 | [−9.9, −2.0]        |
| Complete opening excess above 50 ms     |           30.7 |           25.0 | [−13.9, 3.6]        |            6.9 |            1.9 | [−9.9, −2.6]        |
| First interactive second peak           |           20.9 |           20.9 | [0.0, 3.5]          |           20.9 |           20.9 | [−3.4, 6.9]         |
| First pointer delivery                  |            4.0 |            4.1 | [−2.8, 2.3]         |            3.0 |            4.8 | [−0.9, 3.5]         |
| Usable controls                         |        1,481.1 |        1,478.6 | [−8.2, 5.7]         |        1,481.6 |        1,477.5 | [−11.4, 5.6]        |

Neither version guarantees a smooth first click. In the immediate trials, 4194 began just one preparation step in all 12 runs. The earlier scheduler started one in two runs. The candidate had a worse median flight peak and first complete response, even though the first partial response came sooner. The worst complete peak rose from 73.8 to 83.3 ms. All 12 openings per build had a gap above 50 ms. The data allow both a modest regression and little change.

With time to prepare, every pass completed. Median removal occurred at 1,617 ms on 4192 and 1,358 ms on 4194, relative to the WebGL readiness mark. The largest preparation raster flush per run fell from a median 39.1 ms to 20.1 ms. The worst measured pre-click interval dropped from 62.5 to 41.9 ms. The one remaining in-flight gap over 50 ms in the candidate was 55.6 ms near arrival, about 1.17 seconds after the click. Nine of 12 prepared candidate openings still had a gap above 50 ms including the initial response. The 33 ms aspiration is unmet.

### Continuity beyond the single largest gap

Counts over thresholds below are totals across all 12 openings in each column. Other values are medians of the 12 per-opening statistics. The complete window includes the click through the first interactive second.

| Metric                                  |    4192 immediate |    4194 immediate |     4192 prepared |     4194 prepared |
| --------------------------------------- | ----------------: | ----------------: | ----------------: | ----------------: |
| Complete intervals >16.7 / 33.3 / 50 ms |    308 / 131 / 27 |    308 / 136 / 26 |     301 / 98 / 15 |     315 / 108 / 9 |
| In-flight intervals >50 ms              |                18 |                16 |                 5 |                 1 |
| Interval median / p95 / p99 (ms)        | 6.9 / 27.8 / 41.7 | 6.9 / 27.8 / 45.3 | 6.9 / 27.7 / 37.3 | 6.9 / 27.8 / 41.7 |
| Full / partial presentations            |         245 / 5.5 |           245 / 5 |           262 / 3 |         256 / 3.5 |
| Reported dropped sequences              |                89 |                88 |                68 |                75 |
| Longest estimated missed refresh streak |               8.5 |                 9 |                 7 |               6.5 |
| Worst observed peak (ms)                |              73.8 |              83.3 |              97.2 |              55.6 |

Fewer long gaps came with **more moderate gaps** in the prepared runs. The p99 difference was +4.4 ms [1.9, 7.2]. The median flight peak held, but claiming uniformly smoother motion would overlook the extra 17–50 ms interruptions. Including the pre-click window and the gap spanning the click, median total excess was 22.9 versus 19.4 ms with a broad difference interval [−20.8, 13.2].

### What remains at the click

A presentation interval can start before the click and end after it. Counting the **entire** interval gives a different picture from counting only the delay after the click. The prepared median spanning the click went from 72.9 to 69.4 ms, with a difference interval of [−17.4, 13.9]. All 12 prepared candidate runs had a gap over 50 ms by that definition. In the immediate trials the corresponding median changed from 76.4 to 24.3 ms. Some of those next frames were already in progress. They do not establish when the first fairy pixel appeared.

In the five-second trials the median number of graphics program stores during opening increased from 66.5 to 69. The single long prepared arrival gap on 4194 overlapped 41.5 ms of raster flush work. In the immediate trials both versions still had a median of 79 stores. Fourteen long candidate intervals began during the rise, with up to 72.2 ms of flush overlap in an 83.3 ms interval. The traces show where the renderer waited. Cache stores and GPU-process flush spans alone cannot identify an exact shader or measure time on the physical GPU.

The median interval from pointer down to click changed from 0.7 to 1.3 ms for immediate activation, and from 0.7 to 0.6 ms when prepared. The click never waits for a sample. The first interactive pointer measurement in the main table concerns the kitten after the flight.

## December 24 private memory and cleanup

Twelve further fresh pairs measured an idle page without an opening. They used both orders equally, separately from frame timing. Sample the sum of Windows private bytes in the browser, renderer and GPU processes about every 79 ms. Verify the same process IDs throughout. Subtract the median on a blank same-origin page for each launch, then take the peak from load through the first four seconds after renderer readiness. This estimates the browser cost of the whole page. It excludes utility processes, cannot measure physical VRAM directly and may miss shorter spikes.

| Measurement (MiB)                               |  4192 |  4194 | Difference | 95% paired interval |
| ----------------------------------------------- | ----: | ----: | ---------: | ------------------- |
| Median page peak above blank                    | 265.6 | 229.9 |      −35.7 | [−60.2, −12.1]      |
| Highest page peak above blank                   | 290.9 | 235.9 |      −55.0 | —                   |
| Median page level at the 1 s follow-up          | 263.0 | 228.0 |      −35.0 | [−59.5, −10.7]      |
| Median further growth from early page to peak   |  61.6 |   8.2 |      −53.4 | [−54.9, −49.3]      |
| Median change in GPU process during preparation |  50.9 |  −2.2 |      −53.0 | [−53.8, −51.7]      |

Every candidate peak was lower than its paired reference. The median of the paired savings was 56.6 MiB. The difference between the two medians was smaller because the early GPU process clustered near either 250 or 290 MiB, unevenly across arms. The last two rows use the median at 100–410 ms after readiness as the early reading. GPU change compares this with 3,100–4,100 ms. The first steps may have already run in the early window. These rows help locate the change and cannot be subtracted from the historical 68.5 MiB estimate.

Two longer idle comparisons also included 4191. Its growth after the early reading was 1.0 and 1.4 MiB, versus 8.6 and 8.7 MiB for 4194. At the 30 s follow-up the respective page levels were 111.5 and 113.0 MiB for 4191, 107.7 and 117.8 MiB for 4192 and 111.2 and 114.2 MiB for 4194. Another complete block overlapped an unrelated game at the end. Its raw samples are separate from qualification. Its 4192 and 4194 peaks were 290.9 and 229.1 MiB. Measurements resumed after a quiet GPU check with a replacement block in the same order.

The cleanup runs used 500 ms medians ending 1, 10 and 30 seconds after the 4.15 s readiness checkpoint or dismissal. The 30 s reading precedes forced garbage collection. Afterward we collected the JavaScript heap once to check retained nodes and listeners. Idle runs of both versions had 4,425 nodes and 148 listeners.

- In two early abandonment pairs, wheel input at about 0.95 s interrupted steps seven or eight. Removal was observed within 13–15 ms of sending the wheel command on 4194 and 9–14 ms on 4192. No scene requests or live sample remained. The 1 s page levels were 272.3 and 242.8 MiB on 4192 and 274.5 and 232.7 MiB on 4194. The 30 s levels were 145.6 and 152.6 versus 146.7 and 139.5 MiB. Both ended with 4,435 nodes and 194 listeners. Scrolling also activates ordinary page features.
- Interrupting the eleventh step at about 1.3 s in one more pair gave 1 s levels of 294.9 and 233.5 MiB, then 156.7 and 155.6 MiB at 10 s and 143.1 and 142.3 MiB at 30 s. The early saving faded as both browsers released resources.
- In one full visit and dismissal pair the peak rose by 828.7 MiB above blank on 4192 and 820.7 MiB on 4194. The respective levels went from 820.3 and 813.7 MiB after one second to 191.7 and 193.1 MiB at ten seconds and 176.4 and 178.5 MiB at thirty seconds. Each retained 5,062 nodes and 161 listeners with the four deferred resources loaded once. Neither retained a visible scene, active sample or flight.

The smaller sample chiefly avoids a temporary allocation. The longer observations provide no consistent evidence of faster reclamation after abandonment or a smaller fully open scene. Browser and driver caches can outlive the DOM. No graphics context is forcibly lost on exit.

### Visitors who never open the scene

Twelve additional matched pairs compared 4191 with the smaller 4194 sample. Observe the first five seconds after WebGL readiness without scripted input. Median first contentful paint went from 480 to 478 ms, difference interval [−26, 18]. WebGL readiness went from 846.7 to 833.6 ms [−42.5, 26.1]. Median peak gaps were 41.6 and 41.7 ms and p99 was 34.8 ms on both. Counted presentations rose from 270 to 283.5. A sample update can cause an additional presentation between ordinary painting frames. These observations do not indicate that the ambient animation itself runs faster.

Three pairs received keyboard input. Two candidate passes canceled before the first draw. One of those had 14 gaps over 50 ms and a peak of 263.6 ms. Its activation-free page never attached a sample, so the gaps cannot be attributed to drawing one. The cause is unresolved. The other 23 runs had no gap above 50 ms. Excluding all three keyed pairs in a sensitivity check gave the same 41.6 and 41.7 ms median peaks and 476 versus 484 ms first contentful paint. No tested idle page requested a deferred scene. The measurements cover one machine with cached local files on disk in fresh Chrome processes. They cannot rule out costs on other drivers or slower connections.

## December 24 opening at different times

Two exploratory four-way comparisons used both orders. At two seconds the result favored 4192. The following medians are milliseconds. These short screens can reveal failure modes but do not estimate how often they occur.

| Scenario                        |    4190 |    4191 |    4192 |    4194 |
| ------------------------------- | ------: | ------: | ------: | ------: |
| Flight peak after 2 s           |    65.9 |    62.5 |    48.7 |    55.5 |
| Complete peak after 2 s         |    76.2 |    67.3 |    48.7 |    61.6 |
| Controls usable after selection | 1,481.4 | 1,473.6 | 1,483.7 | 1,480.2 |
| Warm complete peak              |    20.8 |    27.8 |    20.9 |    41.6 |
| Warm controls usable            |   610.0 |   611.3 |   608.2 |   612.6 |
| Hover peak without selection    |    41.6 |    38.2 |    45.1 |    34.8 |
| Mobile complete peak            |   177.1 |   177.1 |   187.5 |   177.1 |
| Mobile controls usable          | 1,570.6 | 1,583.8 | 1,580.7 | 1,566.1 |

In two more pairs at each shorter delay, interrupting the sample at 500 ms raised the median complete peak from 57.2 to 66.0 ms and excess from 10.2 to 16.0 ms. At one second the peak changed from 62.5 to 69.4 ms and excess from 13.7 to 25.7 ms. The median first response including partial delivery went from 51.2 to 49.7 ms and from 49.5 to 48.2 ms. These are reasons to check fast selections by hand. Both builds can still hit a long rise while the sample is incomplete.

The emulated touch device used 390 × 844 CSS pixels, DPR 2, fourfold CPU throttling and 160 ms latency at 4 Mbit/s. The emulator reported DPR 2.0000000298. The external analysis compared its native single-precision value and retained the original capture. All eight trials skipped the sample and desktop schedule. The ordinary fallback still had a median six intervals over 50 ms on both 4192 and 4194. These are desktop emulation results. They cannot predict performance on a physical phone.

No hover trial requested scene files or exceeded 50 ms during hover. A separate move and scroll test against 4191, 4192 and 4194 measured respective median wheel handler delays of 9.8, 10.3 and 9.9 ms. The next presentation took 15 and 149 ms in the two 4194 runs. Both of the other versions also had long gaps near scroll. The largest scrolling gap per run had medians of 170.5, 184.0 and 135.4 ms. These small samples cannot isolate a cause or rule out a scroll regression.

### Two-second confirmation

The two-second screen gave a different answer from the primary five-second comparison. We ran ten additional independent matched pairs in balanced order. The median complete peak changed from 56.2 to 52.7 ms in the ten new pairs [−9.7, 2.0]. Combining the original two and the ten confirmations gives the following descriptive estimates. The decision to extend this comparison followed the initial unfavorable result.

| At two seconds, 12 pairs                    |    4192 |    4194 | Difference interval (ms) |
| ------------------------------------------- | ------: | ------: | ------------------------ |
| Flight peak                                 |    48.7 |    48.6 | [0.0, 0.0]               |
| Complete peak                               |    54.9 |    54.2 | [−7.1, 6.9]              |
| Worst complete peak                         |    90.3 |    97.2 | —                        |
| Gaps above 50 ms in flight, total           |       4 |       4 | —                        |
| Gaps above 50 ms through interaction, total |      12 |      19 | —                        |
| Excess above 50 ms, total                   |   130.6 |   161.2 | —                        |
| Median excess                               |     4.9 |     4.4 | [−7.1, 9.0]              |
| First pointer after arrival                 |     5.7 |     5.6 | [−2.4, 5.9]              |
| Controls usable                             | 1,475.9 | 1,477.3 | [−7.5, 4.8]              |
| Warm complete peak                          |    20.9 |    27.8 | [0.0, 6.9]               |
| Warm controls usable                        |   612.7 |   613.6 | [−2.1, 4.0]              |

All warm journeys lasted 460 ms. One candidate return had a 62.5 ms gap. No other return exceeded 50 ms. The largest candidate gap in the first opening occurred about 717 ms into the crossing. It contained no graphics program stores and only 3.7 ms of traced flush overlap. Its cause is unresolved. Counting every gap and keeping that run makes the two-second results less favorable than the medians alone suggest.

## December 25 confirmation of the approved sample

The owner chose **4194** for its visible artwork, 1,460 ms first flight, 460 ms return, concealed paint order and smaller sample. The personal review and measurements answer different questions. The owner perceived smooth motion. A cold process could still miss several presentations in a row.

We captured 12 fresh matched triplets per activation time. The six permutations of the approved sample, the earlier reference and the large alternative each ran twice. All 72 first openings are included. The method below uses distinct full and partial presentation timestamps. The earlier reference was measured at 4192. Its copy on 4193 adds no observations. The tables give medians in milliseconds unless marked otherwise. Intervals use the difference in medians, **4194 minus the earlier reference**, from 12,000 resamples of whole matched sets. The largest 4195 sample is included to show what happened when only the masked dimensions increased.

| Five seconds after WebGL readiness | 4192 / 4193 |    4194 |    4195 | 95% interval |
| ---------------------------------- | ----------: | ------: | ------: | ------------ |
| Peak before click                  |        48.4 |    41.7 |    41.7 | [−12.3, 0.0] |
| First presented response           |        54.0 |    53.0 |    53.6 | [−7.0, 2.3]  |
| First complete response            |        55.9 |    53.0 |    53.6 | [−8.5, 3.6]  |
| Flight peak                        |        48.6 |    48.6 |    48.6 | [−7.0, 0.1]  |
| Complete opening peak              |        55.0 |    53.9 |    54.1 | [−9.1, 1.5]  |
| Excess above 50 ms                 |         6.4 |     3.9 |     4.1 | [−12.0, 1.9] |
| First interactive second peak      |        27.8 |    20.9 |    20.9 | [−6.9, 3.5]  |
| First pointer delivery             |         5.2 |     5.3 |     4.6 | [−5.5, 3.1]  |
| Controls usable                    |     1,481.6 | 1,480.8 | 1,484.4 | [−6.8, 5.0]  |
| First contentful paint             |         506 |     466 |     492 | [−110, 18]   |

| Immediate activation          | 4192 / 4193 |    4194 |    4195 | 95% interval  |
| ----------------------------- | ----------: | ------: | ------: | ------------- |
| First presented response      |        64.0 |    61.3 |    63.8 | [−7.6, 2.7]   |
| Flight peak                   |        69.4 |    69.5 |    69.4 | [0.0, 13.9]   |
| Complete opening peak         |        69.4 |    69.5 |    69.4 | [0.0, 10.5]   |
| Excess above 50 ms            |        33.3 |    25.2 |    36.5 | [−13.7, 12.7] |
| First interactive second peak |        20.9 |    20.8 |    24.3 | [−6.9, 0.0]   |
| First pointer delivery        |         5.6 |     6.4 |     5.5 | [−0.5, 2.9]   |
| Controls usable               |     1,480.4 | 1,475.1 | 1,481.4 | [−9.3, 0.8]   |

| Across 12 openings                            |    4192 immediate |    4194 immediate |    4195 immediate |     4192 prepared |     4194 prepared |     4195 prepared |
| --------------------------------------------- | ----------------: | ----------------: | ----------------: | ----------------: | ----------------: | ----------------: |
| Flights with a gap over 50 ms                 |                12 |                12 |                12 |                 4 |                 2 |                 2 |
| Flight gaps over 50 ms, total                 |                27 |                23 |                21 |                 9 |                 4 |                 5 |
| Complete gaps over 16.7 / 33.3 / 50 ms, total |    315 / 136 / 33 |    298 / 142 / 35 |    310 / 146 / 34 |    309 / 113 / 21 |    308 / 120 / 14 |     296 / 97 / 15 |
| Excess above 50 ms, total (ms)                |             474.7 |             641.7 |             454.8 |             213.9 |             126.1 |             144.2 |
| Worst complete interruption (ms)              |              97.3 |             111.2 |              90.2 |              90.3 |              83.4 |             104.2 |
| Interval median / p95 / p99 (ms)              | 6.9 / 27.8 / 45.3 | 6.9 / 27.8 / 48.6 | 6.9 / 27.8 / 45.7 | 6.9 / 27.8 / 41.7 | 6.9 / 27.8 / 41.7 | 6.9 / 27.7 / 41.6 |
| Median full / partial presentations           |         245.5 / 6 |         244.5 / 6 |           242 / 5 |         259.5 / 3 |           256 / 6 |           263 / 6 |
| Median dropped sequences                      |                90 |                91 |                91 |                75 |              80.5 |              72.5 |
| Median missed refreshes / longest streak      |         106.5 / 9 |         105.5 / 9 |         110.5 / 9 |            96 / 7 |            97 / 7 |          90.5 / 7 |
| Median interval spanning the click (ms)       |              76.4 |              20.8 |              69.4 |              62.5 |              69.4 |              76.4 |

In this series, 4194 had 56% fewer prepared flight gaps above 50 ms and 41% less summed excess over the complete prepared opening. Ten of its twelve prepared openings still had a gap above 50 ms when the click response is included. The number of intervals over 33.3 ms and the median dropped sequence count also increased. The 33 ms target and continuous motion on every cold opening remain unproven. The 1.1 ms improvement in the median complete peak is smaller than the uncertainty.

All 36 prepared passes finished. Median sample removal was at 1,620 ms on 4192, 1,365 ms on 4194 and 1,359 ms on 4195 relative to readiness. Median largest preparation flushes were 38.8, 20.4 and 34.1 ms. The smaller sample traded some first-use setup after selection for a shorter preparation flush. Its median number of program stores was 17 before and 69 after selection, compared with 19 and 66 for both larger samples. The live artwork and trajectory were the same.

### Interpreting the outliers

On immediate selection 4194 started one sample step in 11 visits and none in the other. The worst visit included a 97.2 ms rise gap, a **111.2 ms** gap starting at +428.4 ms, then a 111.1 ms gap at +574.2 ms. The last two overlapped 106.7 and 106.9 ms of raster flushes, four and ten program stores and 15 and 14 dropped sequences. The final resource had arrived at +16.4 ms. The worst prepared interruption started at +664.3 ms. It lasted 83.4 ms, overlapped 72.4 ms of flushes and four stores, with the last file complete at +19.6 ms. These spans implicate graphics work on a shared queue. They cannot assign an exact hardware execution time to a particular SVG path.

The input log flagged three sets at each dwell with extra pointer movement. A sensitivity calculation using only the other nine gave immediate median complete peaks of 69.4 ms for both 4192 and 4194 and prepared peaks of 53.6 versus 55.5 ms. The small change in prepared median reversed direction. One immediate block also registered 11% Chrome 3D activity in the check after the block. Keep those observations, including the unfavorable tails.

A five-set follow-up repeated the affected block and one earlier set in the original orders. It paused for personal review after one set. Chrome 3D activity reached 55% in the post-run checks, so these repeats are reported separately. The worst 4194 gap took 118.0 ms at +681 ms, including 113.3 ms of raster flush overlap and eight program stores. The largest gaps on 4192 and 4195 were 111.1 and 145.9 ms. Several runs saw additional user input. Ambient load is a possible contributor, and the data cannot quantify its share.

### Independent immediate-opening repeat

After the background activity cleared, a further 12 pairs used only the earlier reference and the frozen 4194 build, six starts per order. All 24 launches used the paced schedule, the 6.944 ms refresh interval and a fresh visible Chrome process. None had an extra input more than 20 ms before click or reported trace loss. The results below stand on their own. They do not replace the earlier triplets or the high-load repeats.

| Immediate, 12 new pairs                      |    4192 / 4193 |           4194 | 95% interval, 4194 minus reference |
| -------------------------------------------- | -------------: | -------------: | ---------------------------------- |
| First response including partial (ms)        |           63.3 |           60.2 | [−5.1, 1.1]                        |
| First fully presented response (ms)          |           64.4 |           73.7 | [3.6, 13.2]                        |
| Flight peak (ms)                             |           69.4 |           69.4 | [−6.9, 3.5]                        |
| Complete peak (ms)                           |           69.4 |           69.4 | [−6.9, 2.7]                        |
| Complete excess over 50 ms (ms)              |           31.8 |           30.3 | [−14.3, 5.3]                       |
| p95 / p99 (ms)                               |    27.8 / 41.7 |    27.8 / 45.1 | —                                  |
| First interactive second peak (ms)           |           20.9 |           20.9 | [−3.5, 0.0]                        |
| First pointer delivery (ms)                  |            2.7 |            5.8 | [0.6, 4.5]                         |
| Controls usable (ms)                         |        1,478.1 |        1,480.8 | [−4.1, 8.0]                        |
| Total flight gaps over 50 ms                 |             16 |             20 | —                                  |
| Total complete gaps over 16.7 / 33.3 / 50 ms | 319 / 132 / 27 | 321 / 131 / 31 | —                                  |
| Total excess over 50 ms (ms)                 |          367.0 |          403.5 | —                                  |
| Worst complete gap (ms)                      |           69.5 |           83.3 | —                                  |

The first response counted partial presentations. Restricting that measurement to fully presented frames gave a 9.3 ms regression in this series. The earlier immediate comparisons gave changes of +8.5 and −3.2 ms. The 3.1 ms increase in first pointer delay was also larger here. Read these results alongside the unchanged median complete peak and the limits of a frame trace. We cannot identify the first changed fairy pixel from a partial presentation. The 83.3 ms interruption began 632 ms after the click and included 75.1 ms of raster flush overlap and six program stores. That visit contained seven gaps above 50 ms and 128.8 ms of excess. It is included. An immediate opening is still the weak case.

### Graphics trace and fallback checks

A separate detailed capture on 4194 recorded a 62.5 ms interruption starting 1.6 ms after click. The renderer main thread ran tasks for 22.0 ms, the GPU main thread for 43.8 ms and raster flushes covered 29.7 ms. Another 62.5 ms gap at +335 ms overlapped 0.8 ms of renderer tasks, 62.2 ms of GPU tasks, 59.3 ms of raster flushes and three program stores. The last resource had finished at +14.1 ms. Thread spans overlap and cannot be summed. This supports the earlier shelf-paint diagnosis. The application cannot force the compositor to present between graphics tasks. The trace overhead and sample size preclude using this run as an estimate of typical frame times.

Additional checks used two pairs per scenario, independently of the primary comparisons. After a two-second dwell the complete peaks were 56.3 and 118.1 ms on 4192 and 52.9 and 51.9 ms on 4194. The associated warm peaks were 27.7 and 20.8 versus 34.8 and 20.9 ms. Neither return series had a gap over 50 ms. Median warm readiness was 611.5 versus 612.1 ms. The first journeys ran for 1,460 ms and each return ran for 460 ms. The earlier twelve-pair warm comparison above still includes a 62.5 ms 4194 interruption.

On the same throttled touch emulation as the December 24 comparison, all four new visits bypassed graphics preparation and the paced desktop schedule. The median complete peak was 180.6 ms on both builds. Usable controls took 1,579.4 versus 1,578.3 ms and the first interactive second reached 88.7 versus 101.0 ms. The fallback still has long interruptions. Two matched emulations establish that it runs, with too little information to claim a mobile speedup or equivalent latency on physical devices.

### Fidelity and lifecycle

A fixed clock sampled 11 flight positions, three reveal positions and two settled states at each of 1,036 × 703 CSS pixels with DPR 1.25, 844 × 640 with DPR 2 and a 390 × 844 touch layout with DPR 2. Compare animation keyframe hashes, normalized scene markup and device-scale pixels. A separate test compared the empty sample, its thirteen steps and its removal with an empty background at DPR 1, 1.25 and 2. All 45 mask comparisons changed zero pixels.

- For 4192 versus 4194, all 48 scene and trajectory comparisons matched. Flight and fade differences were at most one channel level. Settled differences reached 64 pixels and eleven channel levels.
- For the approved 4194 preview versus its release build, all 48 scene and trajectory comparisons matched. All 33 flight images matched exactly. Two fade images differed by one channel level in at most 16 pixels. The six settled images differed in 3–32 pixels. The largest difference was twelve levels in an 8 × 4 pixel rectangle at the bottom of the phone capture. The render assets were byte-identical. The data show small repeat-capture variation and do not establish pixel identity after landing.

The [unit tests](../../portfolio/tests/unit/sky/preparation.test.ts) cover idle callback ownership, input, timeout, loss of eligibility, page disposal and Train priority. [Keyboard activation](../../portfolio/tests/e2e/sky/village/preparation.spec.ts) checks mask, inert state, hit testing, cleanup, deferred requests and restored focus. The [stage checks](../../portfolio/tests/e2e/sky/village/adaptive.spec.ts) exercise early, late, touch and skipped arrivals. Local browser diagnostics also exercised wheel, scroll, page exit, blur, resize, an interrupted first opening, retry, reduced motion and unavailable capabilities. The mounted scene retains its existing integrity check. Preparation reads only the local inert template. It has no dynamic HTML input or network path.

## December 25 memory qualification

Measure total private bytes of the fresh Chrome browser, all its renderers and its GPU process on Windows. Track each PID and sample roughly every 79 ms. Confirm that the process list never changes. Utility processes and dedicated video memory are outside these counters. A short-lived spike between samples may escape observation. JavaScript cannot enforce a cap on the browser.

Run two orders per scenario. In the first, start 4191, 4194 and 4192 in that order, one at a time. Then reverse the order. The earlier 4195 comparison used separate 4191 controls in both orders. Each launch starts on a same-origin blank text page. Force collection only on that blank page and after the final natural recovery reading. The gate uses **raw differences in total private bytes** at matching points. Subtracting each launch’s blank level is a separate sensitivity check. Negative values indicate that the control used more memory.

- For completion without activation, measure from navigation through 60 seconds after sample removal. Align the 4191 control at 1,360 ms after WebGL readiness for the 13-step sample and 1,617 ms for the 15-step sample. For abandonment, move onto the trigger about 770 ms after readiness and scroll 135 ms later. Use the observed removal time on the sample pages and wheel dispatch plus 12 ms on the control.
- Measure the median of each process sum over the last 500 ms before 10, 30 and 60 seconds. On the uninterrupted page, follow this with four visits and Escape dismissals. Check focus restoration, unlock, resource reuse, removal of the scene, flight, paint holds and sample. Wait ten seconds after every dismissal and measure again after 30 and 60 seconds on the fourth. Count each visit’s peak individually, including the interval after dismissal. No successive visit starts until after its preceding ten-second reading.
- Keep both orders, all visits and every individual budget exceedance. These are small repeated measurements. The maxima apply to the observed runs and do not bound untested hardware or a longer session. The target at 60 seconds is separate from the three hard limits.

| Maximum additional MiB relative to 4191 | Peak |     10 s | 30 s | 60 s |
| --------------------------------------- | ---: | -------: | ---: | ---: |
| Agreed limits and target                |   96 |       32 |   20 |   10 |
| 4194, completed preparation             | 13.2 |      4.2 |  5.7 |  5.3 |
| 4194, abandoned preparation             | 44.7 |      8.3 |  5.8 |  6.8 |
| 4194, eight visits                      | 87.9 |      6.4 | −1.8 | −1.7 |
| 4192 / 4193, completed preparation      | 75.5 |     15.0 | 11.7 | 13.5 |
| 4192 / 4193, abandoned preparation      | 45.5 |      8.2 |  5.5 |  7.3 |
| 4192 / 4193, eight visits               | 25.5 |      8.0 |  4.8 |  4.9 |
| 4195, completed preparation             | 65.7 |     11.0 | 11.9 | 12.0 |
| 4195, abandoned preparation             | 29.4 |      2.3 |  6.4 |  5.5 |
| 4195, eight visits                      | 34.3 | **46.9** |  7.3 |  7.7 |

The 4194 preparation peaks were 449.4 and 445.4 MiB, respectively **10.6 and 13.2 MiB above 4191** and **53.9 and 62.3 MiB below 4192**. The first comparison started higher in GPU memory than some previous runs. These figures come from fresh matched controls. They are separate from the historical 68.5 MiB estimate.

One fourth visit on 4194 reached 1,002.0 MiB while its matched 4191 visit reached 914.1 MiB. The difference of 87.9 MiB was 92.0 MiB after blank adjustment. A second visit in the other order showed the opposite extreme at −88.0 MiB. Across the eight visits the median difference in peaks was −1.7 MiB. Comparing maxima over entire sessions instead gave 1,016.9 against 1,021.7 MiB and 1,011.1 against 1,012.0 MiB. The smaller sample saves preparation memory. It does little to change the much larger allocation while the room is open.

In both 4194 sessions, the four scene resources loaded once. The listener count held at 161 after every dismissal. The node count went from 5,062 to 5,063 on the second dismissal and then held. Both sessions ended with 2.8 MiB of JavaScript heap after collection. No sustained accumulation appeared in four visits. Both abandonment runs removed the sample after step eight, 14 and 12 ms after wheel dispatch. Neither requested the scene. The approved sample stayed within all 36 measured limits and targets, including after subtracting the blank-page level. The earlier 4192 build exceeded the 60-second target by 3.5 MiB in one idle trial.

The 4195 limit violation occurred ten seconds after the first dismissal in one order. Total private memory was 402.8 versus 355.9 MiB. The renderer accounted for about 30.7 MiB of the difference, the GPU process 15.2 MiB and the browser 1.4 MiB. Component medians need not sum to the median total. Both JavaScript heaps measured about 2.8 MiB at that point and had 161 listeners. The reverse-order difference was 2.1 MiB. This is consistent with varying native resource retention. The traces do not establish a specific leaking object. Blank adjustment still left a 43.9 MiB difference in the failing trial. The larger sample remains excluded.

## Method and reproducibility

For the offline release, use Node 24.23.0 from `.nvmrc`, the existing lockfile, `PORTFOLIO_BASE=/`, `PORTFOLIO_REQUIRE_LIVE=0` and `PORTFOLIO_INDEXING_AT_EDGE=1`. Run `npm run quality:build` and preserve the resulting `portfolio/dist` outside the working tree. Run the [Visitor activation tests](../../portfolio/tests/e2e/sky/experiences/visitor.spec.ts) and [village tests](../../portfolio/tests/e2e/sky/village) against this build. The [static server](../../portfolio/scripts/build/static-server.ts) can serve the preserved copies separately. Never publish the historical 4192 fixture. It reused an earlier immutable script name for different local test bytes.

1. Build the three locale pages from the same offline content and pinned Node version using `npm run build:release`. Serve each copy on an isolated loopback origin. Preserve the separately reviewed 4192 fixture, which includes a local-only modification of the earlier output. The candidate uses a normal source build with regenerated asset names.
2. Use one fresh visible Chrome 153.0.8010.48 process per arm on AC power, 144 Hz, native 125% scaling, 1,036 × 703 CSS pixels, zoom 1, hardware rasterization and ANGLE D3D11 on AMD Radeon. Verify display state and competition between small blocks. Wait if another automated browser is active, an unrelated GPU engine is busy or resources are low. Reserve at least 8 GiB of free memory and commit capacity. Record all trials, including failures.
3. Start CDP tracing before navigation with `benchmark`, `blink.user_timing` and `gpu`. Mark load and the first observation of a ready WebGL renderer. Activate the center of the Visitor trigger immediately or 5,000 ms after readiness. Mark the actual click, animation start, landing and unlock. Deliver 17 pointer samples during the first interaction. Run screencasts, memory sampling and detailed tracing separately.
4. Pair renderer `PipelineReporter` begin and end events by local ID. Count each presented end timestamp once, preferring a full result if full and partial coincide. Count unique dropped sequences separately. Measure response from click to the first presentation whose sequence began after click. The first visible pixel can differ. Use the recorded animation clock for flight and the later of readiness, unlock and animation completion plus 1,000 ms for the end. Clip intervals at window edges for peaks and excess. Use intervals with two presentation endpoints for percentiles. Estimate missed refreshes by rounding the interval divided by the observed refresh period, less one, bounded below by zero. The ambient painting intentionally updates below 144 Hz.
5. Keep outliers. One additional attempt stopped presenting 3.29 seconds **before** activation despite a focused, visible document. It produced no measurable opening. The raw trace was kept, and a fresh matched pair replaced the missing observation. A separate 4192 screen reached 284 ms before activation after the sample had been removed. That trial is retained as exploratory evidence. No missing endpoint is scored as a short frame.

## Delivery and ownership

The [page module manifest and template hashes](../../portfolio/scripts/performance/performance-ownership.ts) include the controller and inert markup. Parse the three release pages and the three frozen-content pages, remove the new template from each serialized inventory and compare against the previous six hashes. They match. No existing template or [performance limit](../../portfolio/scripts/performance/performance-contract.ts) changed. The controller shares desktop checks and cleanup with Train. The flight module uses local references to six Math functions without changing arithmetic, control points, timing or keyframes.

| Initial cost in bytes        |   4190 |   4191 |   4192 |   4194 |  Limit |
| ---------------------------- | -----: | -----: | -----: | -----: | -----: |
| Decoded JS                   | 39,446 | 39,446 | 40,960 | 40,634 | 40,960 |
| Brotli JS                    | 14,712 | 14,712 | 15,175 | 15,158 | 15,360 |
| Decoded CSS                  | 82,820 | 82,820 | 83,519 | 83,524 | 84,992 |
| Brotli CSS                   | 16,856 | 16,856 | 17,032 | 17,004 | 17,408 |
| English initial text, Brotli | 56,512 | 56,564 | 58,627 | 58,327 | 61,440 |

These are comparable local builds of the smaller sample and its controls. The frozen 4194 release and its fresh rebuild matched on all 88 files. The local preview differs only by an indexing tag on the three HTML pages. In the release configuration with indexing at the edge, English initial text weighs 58,205 compressed bytes. The largest localized HTML payload is 27,299 of 28,672 bytes and the largest initial text payload is 59,461 of 61,440.

Every visitor downloads the markup and controller. The following costs are for 4194. Relative to 4191, the English initial text grew by 1,763 compressed bytes, including 446 bytes of JavaScript. Relative to 4192, the change saves 300 compressed bytes of text, including 17 bytes of JavaScript. The decoded JS margin recovered 326 bytes and compressed JS has 202 bytes free. Both margins remain tight.

## First glow during mouse movement

The same 4194 build can feel different depending on what happens before the click. A steady stream of mouse moves resets the 410 ms quiet period until the visitor presses the button or the 4.3 second preparation window expires. A stationary pointer usually allows the whole sample to run. Neither pattern explains every interruption. The original personal review did not include a trace of that visit.

The experiment changes only the [pointer movement handler](../../portfolio/src/sky/experience/preparation.ts). A mouse moving with no buttons down leaves the next idle slot intact. Pen, touch, drag and unidentified input keep the 410 ms postponement. Press, scroll, focus loss, Train exclusion and all other eligibility and disposal rules remain in force. The 260 ms startup guard, 78 ms spacing, real WebGL draw, idle deadline and one-pass limit still apply. Spare CPU time cannot guarantee spare GPU time.

If a press interrupts the pass, the existing owner synchronously releases the invisible sample and cancels future callbacks. The browser can reuse graphics programs that it has already initialized. No graphics handle, extra scene or hidden sample survives under application ownership. Waiting for the remaining work would delay the click. Keeping the sample attached would add resource overlap without guaranteeing cache reuse.

### Matched results

Use the [same release build, hardware and presentation method](#method-and-reproducibility) as above. Compare frozen 4194 at `d29695f` with 4196, a separate release containing the mouse movement change. Run 12 independent pairs per scenario, six starts per order, one fresh visible Chrome process per arm. In each cell the first value is 4194 and the second is 4196. Times are medians in milliseconds. A completed pass means all 13 groups were submitted and the sample was removed before the press. It does not measure completion on the GPU.

| Scenario                             | Completed out of 12 | First full response | Peak in 200 ms from click | Peak in 200 ms from animation start | Flight peak | Complete peak |
| ------------------------------------ | ------------------: | ------------------: | ------------------------: | ----------------------------------: | ----------: | ------------: |
| Immediate after WebGL readiness      |               0 / 0 |         74.8 / 71.6 |               55.6 / 62.2 |                         41.7 / 48.5 | 69.4 / 69.4 |   69.4 / 69.4 |
| Quick approach after visible content |               0 / 0 |         66.3 / 59.3 |               62.5 / 59.0 |                         48.6 / 41.6 | 62.5 / 62.5 |   67.9 / 62.5 |
| Continuous mouse travel, 2.5 s       |              0 / 12 |         53.5 / 41.8 |               41.7 / 27.8 |                         41.7 / 27.8 | 69.4 / 48.6 |   69.4 / 48.6 |
| Stationary, 5 s                      |             12 / 12 |         54.7 / 53.4 |               54.1 / 53.4 |                         34.7 / 34.8 | 48.6 / 48.7 |   54.2 / 53.4 |

| Across 12 trials        | Click-window gaps over 50 ms | Flight gaps over 50 ms | Complete gaps over 50 ms | Total excess over 50 ms | Worst complete gap |
| ----------------------- | ---------------------------: | ---------------------: | -----------------------: | ----------------------: | -----------------: |
| Immediate               |                      10 / 10 |                17 / 21 |                  27 / 30 |           336.5 / 383.3 |        76.4 / 76.5 |
| Quick approach          |                        9 / 9 |                22 / 21 |                  29 / 29 |           367.9 / 701.8 |       76.2 / 159.7 |
| Continuous mouse travel |                        0 / 0 |                 15 / 3 |                   15 / 3 |           243.1 / 113.9 |       83.3 / 118.0 |
| Stationary              |                       9 / 11 |                  2 / 2 |                  11 / 13 |             58.5 / 64.2 |        63.3 / 69.4 |

Start mouse travel after WebGL readiness. Move at about 60 events per second across the painted sky, then approach the pane during the last 23% of the path. For the quick approach, begin the same path as soon as Chrome reports first contentful paint and travel for 280 ms. The actual median click occurred 521 and 515 ms after the reported paint timestamp. The immediate click used the first opportunity after detecting the ready renderer, about 383 and 381 ms after paint. Test delays model the visitor, with no application delay. An earlier diagnostic that clicked immediately after the load event ran 150–241 ms before visible content in all four trials. It is a separate startup stress case.

The first full response requires a completely presented frame whose sequence began after the click. The gap measures include partial presentations and clip intervals at the window boundaries. Neither establishes the exact first changed pixel. Count all pauses above the threshold, including those on both sides of the start of motion. The complete window runs continuously through the first second after reveal and unlock.

During continuous movement the median complete peak fell by 20.8 ms (nominal 95% paired bootstrap interval −24.3 to −17.3). The initial glow peak fell by 13.9 ms (−20.8 to −10.4). The first fully presented response fell by 11.7 ms (−17.4 to −5.6). Use 12,000 resamples of complete pairs and compute the difference of medians within each resample. Ten flights with a gap above 50 ms became two. Eleven of twelve complete peaks improved. The largest experimental interruption was still 118 ms. Across the other three scenarios the complete peak intervals all included zero.

The main benefit requires time before activation. Under continuous movement the median number of graphics program stores during the opening fell from 76.5 to 68, even though the sample was gone at least 1.16 seconds before the click. Median raster flush overlap during the first 200 ms of motion fell from 116.5 to 88.2 ms. The cost before activation rose from 87.8 to 211.7 ms of flush overlap across the sweep. The pre-click median peak was 34.8 ms on both builds, with no pre-click gap over 50 ms. Median p95 mouse delivery was 7.0 and 6.9 ms. This work can occur even if the visitor never opens the kitten.

The same sweep had usable controls at 1,477.8 and 1,478.0 ms. The first interactive second peaked at 20.9 and 27.8 ms (change interval −3.5 to +6.9). First pointer delivery was 5.8 and 5.9 ms. On immediate clicks it was 2.8 and 6.1 ms (change interval −0.2 to +5.3). The immediate click still had a median of 79 program stores on both builds. The quick approach usually reached the panel and wash, before the light samples at steps three through five. A single experimental trial with a 159.7 ms interruption drove much of its cumulative excess. Excluding that pair solely as a sensitivity check gives 332.8 and 234.7 ms. The full comparison retains it.

An interrupted preliminary series included a 363.3 ms gap on 4194 with delays already present before the click. The resource guard stopped that series. A separate WebGL readiness timeout during the matched series left one unpaired experimental sweep. The trial and failure were retained separately and a fresh full pair replaced the missing comparison. Additional physical cursor input occurred in some trials. Removing entire pairs with extra movement did not reverse the direction of the sweep result. The sample is too small to establish the rate of rare interruptions.

### Quick approach outlier

The 159.7 ms gap started 826.7 ms after the click, during the crossing. The last local response arrived by +15.3 ms, the scene was ready at +41.3 ms and the sample had already been removed before the click. Chrome recorded 23 dropped sequences during the gap. One GPU-process `DXGISwapChainImageBacking::Present` call overlapped 143.3 ms of it with 0.7 ms of thread CPU time. A wait or descheduling is plausible. The trace cannot identify the reason. The longest such call in the paired 4194 opening took 22.6 ms.

The first 69.7 ms of the same opening showed a different pattern. Raster flushes occupied 32.8 ms and there were four graphics program stores. Across all nine gaps over 50 ms in this visit, raster flushes overlapped 685.5 ms of 917.0 ms. No extra pointer movement, focus loss or page long task was observed in flight. A presentation call alone does not explain the entire slow visit.

Four more independent pairs repeated the 280 ms approach, starting each build first twice. Keep this small confirmation separate from the 12 primary pairs. The GPU check before the block passed. Immediately afterward Chrome 3D activity reached 11% and returned to 8% at the next check. The checks cannot rule out short bursts of contention.

| Quick approach repeat           |    4194 |    4196 |
| ------------------------------- | ------: | ------: |
| Median peak before click (ms)   |   163.2 |   172.5 |
| Median first full response (ms) |    62.0 |    79.6 |
| Median complete peak (ms)       |    69.4 |    70.1 |
| Complete gaps over 50 ms        |      17 |      11 |
| Summed excess above 50 ms (ms)  |   211.1 |   441.0 |
| Worst complete gap (ms)         |    83.3 |   249.9 |
| Median usable controls (ms)     | 1,481.6 | 1,484.9 |

The 249.9 ms interruption began at +777.5 ms. It included 35 dropped sequences, 56.1 ms of raster flushes and 186.7 ms in presentation calls. The longest such call began at +839.0 ms and lasted 184.6 ms with 0.9 ms of thread CPU time. A separate 152.8 ms gap at +1,069.1 ms included 147.6 ms of raster flushes. The sample was removed 1.6 ms before click, all files arrived by +19.7 ms and the scene was ready at +49.9 ms.

In both severe 4196 cases the longest call started around +840 ms, near the [concealed kitten paint](../../portfolio/src/sky/visitor/visitor.css). Both had reached the first two sample groups. The timing alone cannot attribute the wait to the kitten, earlier preparation or a driver. Among the 16 quick openings per build, two on 4196 and none on 4194 exceeded 100 ms. The median longest presentation call was 38.9 versus 38.6 ms. The quick-click results leave a risk of rare, materially worse pauses even though the primary median improved.

For comparison, the longest in-flight presentation call across the other 72 primary traces, covering immediate activation, continuous movement and stationary dwell on both builds, lasted 54.5 ms. This comparison uses GPU-process calls beginning between click and the end of the flight. A frame can also wait for rasterization or other work outside those calls.

### Scheduling alternatives and cross-checks

In the 81 trials that started a pass, the first group was unmasked 556–690 ms after load. Removing just the 260 ms wait left one step available on both sides of two immediate pairs. Waiting for the existing WebGL draw was the stronger condition on this machine. In all 96 primary trials the last local scene response finished within 20 ms of the click and the 160 ms mount check admitted the paced schedule. These timings do not establish the state of a hosted visit.

The following screens used two pairs per case and do not qualify a release on their own.

- A separate experiment offered one extra idle callback when Chrome reported first contentful paint. The quick approach advanced from two steps to three, but long complete-opening gaps rose from two to six and the median complete peak rose from 53.7 to 66 ms. Immediate clicks advanced from one step to two with the same 66 ms median peak. Keep the existing startup gate.
- Putting the wisp and kindle first in the hidden sample cut the median first full response from 74.7 to 60 ms on the quick approach. The glow peak barely moved (45.2 to 45.0 ms), and each build still had five long complete-opening gaps across those two trials. Moving the arch and book strokes earlier also gave inconsistent results during 850 ms of movement. Keep the original order.
- With that order and the mouse rule alone, a continuous 850 ms approach reached ten steps versus one on 4194. First full response fell from 65.9 to 39.6 ms. A 3.2 second approach with two pauses reached 13 steps versus five and the complete peak fell from 66 to 48.6 ms. These cases illustrate why partial progress can matter even when preparation does not finish.
- Return flights peaked at 20.8 and 20.9 ms and used the 460 ms clock. Both emulated phone pairs skipped preparation and pacing, with six complete gaps over 50 ms per opening. Complete peaks were 173.6 and 180.6 ms. This is a fallback check on a throttled desktop, with no claim of a mobile speedup.

For the first flight the duration was always 1,460 ms. At 19 timeline positions on each of the desktop, high-density and touch layouts, all 57 scene and trajectory comparisons matched. Fifty-one image pairs matched exactly. Five differed by one channel level in at most 37 pixels. At 550 ms after landing one high-density reference differed in 320,964 pixels. The experimental image matched the archived 4194 release byte for byte. Both builds matched again at 1,210 ms. Four independent captures at 550 ms and a second reading of each held pose all matched the archive. This supports transient capture variation. Both builds disable the sample at this density.

The source build passed the delivery contract without changing limits. Initial JavaScript costs 40,677 decoded and 15,159 Brotli bytes, leaving 283 and 201 bytes respectively. The largest localized initial text costs 59,449 of 61,440 compressed bytes. The visible assets and deferred code match 4194 after accounting for generated names and integrity references. The only executable change is the mouse check. The experiment makes no new network request and adds no allocation to the activation path.

### Memory and decision

Repeat the [private-memory protocol](#december-25-memory-qualification) against 4191, with ordinary mouse movement during preparation. For interrupted preparation, move for 710 ms, approach the pane for 135 ms and scroll. For a complete pass, move for about 1.24 s, then wait until the sample has been released. Align the 4191 control at 1,360 ms. Run each case in both orders. Follow each completed pass with four activations. Include the dismissal interval in each peak. Compare the unrounded sums over the browser, renderer and GPU processes. The table gives maximum paired changes in MiB, with the 30 and 60 second dismissal readings taken after the fourth visit.

| Case                             |      Peak | 10 seconds | 30 seconds | 60 seconds |
| -------------------------------- | --------: | ---------: | ---------: | ---------: |
| Hard limits and 60-second target |        96 |         32 |         20 |         10 |
| Completed preparation            |      55.9 |       11.1 |       18.5 |        9.9 |
| Interrupted preparation          |      10.9 |        4.7 |        5.0 |        4.4 |
| Eight visits                     | **157.6** |       27.1 |        3.0 |        3.0 |

On the fourth visit in the first order, the experiment peaked at 1,047.6 MiB against 890.0 MiB. The GPU process accounted for 155.8 MiB of the 157.6 MiB difference. Forty-nine consecutive samples over about four seconds exceeded the control peak plus 96 MiB. The difference between peaks before dismissal alone was 118.9 MiB. Correcting for the blank page still left a 154.4 MiB peak difference. One corrected preparation reading at 60 seconds was 12.0 MiB, above the 10 MiB target.

Reversing the order gave a fourth-visit difference of 14.7 MiB. Across the eight visits the median peak difference was 43.0 MiB. Comparing session maxima instead would give +44.3 and −1.5 MiB, hiding the individual failure. The experiment finished both sessions with 161 listeners, 5,062 nodes and 2.8 MiB of collected JavaScript heap. Neither four-visit sequence showed sustained growth. This does not rule out a longer-term leak or identify a particular driver allocation. The sample was released before the first visit and never re-created on the later visits.

### Matched memory follow-up

The two original fourth visits to **the same 4191 control** peaked at 890.0 and 988.4 MiB. That 98.4 MiB change included a 100.1 MiB increase in GPU-process memory. The corresponding 4196 peaks fell from 1,047.6 to 1,003.1 MiB. Both sides contributed to the swing from +157.6 to +14.7 MiB. The control has no graphics sample or pointer scheduling rule. This demonstrates variability in the existing render path. It cannot establish which native allocation changed or exclude an effect from preparation.

For a direct comparison, rotate the launch order through 4191, 4194 and 4196, then 4194, 4196 and 4191, then 4196, 4191 and 4194. Use the same hardware checks and a fresh browser for each build. After WebGL readiness, move the cursor across the sky for 1.24 seconds. Use the same recovery checkpoints as above. Schedule the first click 64.3 seconds after readiness for every build so the slower preparation also gets a full minute after removal. This wait belongs exclusively to the measurement. Open for 2.15 seconds on the first visit and 1.25 seconds on each return, dismiss with Escape and verify focus and cleanup before continuing.

Each cell below is the largest **paired difference** in MiB for that checkpoint. The first four rows use the agreed 4191 baseline. The last two isolate the difference between the two mouse policies. The three launches per build provide three independent sessions, with four correlated visits in each.

| Fresh comparison               | Peak |     10 s | 30 s | 60 s |
| ------------------------------ | ---: | -------: | ---: | ---: |
| 4196 minus 4191, preparation   | 57.7 |     12.1 | 10.5 | 10.8 |
| 4196 minus 4191, twelve visits | 73.1 |     12.2 |  1.9 |  2.2 |
| 4194 minus 4191, preparation   | 54.5 |     11.7 | 18.2 | 16.9 |
| 4194 minus 4191, twelve visits | 92.8 | **44.3** | 11.6 | 11.6 |
| 4196 minus 4194, preparation   |  6.6 |      2.0 |  2.0 |  1.2 |
| 4196 minus 4194, twelve visits | 20.7 |     19.7 |  1.2 | −0.4 |

The first set included extra pointer movement on 4191 and 4194 and a key event on 4194 after preparation. In this set 4194 retained 421.7 MiB ten seconds after its first dismissal against 377.3 MiB on 4191. Keep that hard-limit failure, even though the input differed. The other two sets had no additional input between the scripted mouse travel and the first click. Neither repeated this failure. The three 4196 preparation readings at 60 seconds were +10.8, +3.6 and +10.7 MiB against the 10 MiB target.

Across the 12 matched visits, 4196 peaks ranged from 68.0 MiB below to 73.1 MiB above 4191, with a median difference of +3.4 MiB. Relative to 4194 the range was −92.5 to +20.7 MiB with a median of −1.8 MiB. Resampling entire sets of three browsers, including all four visits together, gives descriptive 95% percentile intervals of [+2.4, +6.5] and [−23.6, +1.4] respectively. With only three independent sets these intervals cannot characterize rare failures. The fourth-visit differences against 4191 were +6.2, +2.3 and +73.1 MiB. In that last pair, the GPU process accounted for +74.0 MiB at the two total peaks.

The 4196 pass finished 1,217–1,244 ms after readiness. The 4194 pass finished after 2,654–2,667 ms. Every pass ran once, each document loaded four scene resources only after selection and every dismissal restored focus. The final collected 4196 heaps measured 2.7–2.8 MiB with 5,062 nodes and 168 listeners, including seven measurement listeners. In one 4196 session and one 4191 session extra nodes remained at the first ten-second reading and cleared by the second. No sustained growth appeared in these four-visit sessions.

**4196 is approved for hosted review. Production approval remains open.** The 157.6 MiB peak did not recur in 12 new visits. It remains one hard-limit failure in the 20 measured 4196 visits across the two protocols. The data show substantial browser-managed variability, with no demonstrated accumulating sample or repeatable peak increase caused by the mouse rule. The 96 MiB peak, 32 MiB at ten seconds, 20 MiB at thirty seconds and 10 MiB target at one minute remain unchanged. No historical exception has been granted. The additional ten-second failure on 4194 also matters when considering the fallback.

### Local verification for hosted review

The release build matched all 88 files of the approved 4196 preview. The only executable difference from 4194 is the pointer rule. The [preparation unit tests](../../portfolio/tests/unit/sky/preparation.test.ts) cover idle timing and cancellation. The [browser cancellation check](../../portfolio/tests/e2e/sky/village/preparation.spec.ts) supplies eligible device values and idle time so the test can exercise cleanup on a software renderer. The [release procedure](../operations/verification-and-release.md) documents the separate browser, fixture and hosted environments.

| Check                  | Local result                                                                                                                                       |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source and coverage    | All 494 tests in 35 files passed. Formatting, schema, imports, boundaries, lint, styles and type checks passed with one existing deprecation hint. |
| Release                | Static links, assets and delivery limits passed using checked-in content. No budget changed.                                                       |
| Production browsers    | 240 Chromium, 57 Firefox and 63 WebKit cases passed, including keyboard, accessibility, reduced motion, touch, cancellation and recovery.          |
| Separate browser cases | Full Chrome passed back/forward restoration. Firefox and WebKit intentionally skip that case. Both frozen benchmark cases passed.                  |
| Visual regression      | Eight Windows checks passed against the existing references. The pinned Linux comparison runs separately in CI.                                    |
| Lighthouse             | Five measured runs per profile averaged 100 desktop and 98.4 mobile. Accessibility scored 100 throughout.                                          |
| Security               | The lockfile audit found no vulnerabilities. Workflow lint with ShellCheck and both Gitleaks scans passed.                                         |

The fixture launcher initially failed during module discovery. Both unchanged tests passed with the ES module configuration. The system npm installation failed to load its own dependency before starting the audit. The user-installed npm completed the audit with the same lockfile and severity threshold. These checks do not measure presentation continuity or waive the memory criteria.
