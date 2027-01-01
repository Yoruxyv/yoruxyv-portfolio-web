# Midnight Visitor frame continuity

This is the 4191 study. The [follow-up on 4192 through 4196](midnight-visitor-preparation.md) tests the masked graphics preparation proposed at the end of this report.

24 December 2026 · **4191 is a local experiment. Keep 4190 in production.**

The [approved 4190 schedule](midnight-visitor-performance.md) and its original preview remain intact. The [merged release](https://github.com/Yoruxyv/yoruxyv-portfolio-web/commit/dc40d926942255c7c1d33610f5fea5e63fcdc643) includes a small [clock refactor](midnight-visitor-performance.md#release-accounting-after-review). The measurements below compare that exact release against the same source with the experimental stylesheet. Both use the original 1,460 ms first flight and 460 ms return.

4191 reduced the median number of long gaps, especially after a dwell. The median worst interruption on immediate opening stayed near 69.5 ms and the worst observed gap grew. See the [paired results](#paired-results) and [decision](#decision).

## What blocks presentation

A first pointer activation opens the modal and starts the compositor animations in [journey.ts](../../portfolio/src/sky/experience/journey.ts). The [loader](../../portfolio/src/sky/experience/experience-loader.ts) requests the shared presenter, Visitor code, verified localized fragment and CSS together. The room mounts inert. The first paint of its SVGs shares the GPU process with the animated light even though that light already has independent compositor animations. The crossfade can start at 1,130 ms once the scene is ready. The controls unlock after the fade. The first pointer movement can introduce further graphics work.

The [live site](https://yoruxyv.dev/) identified the same revision. All five sampled resources matched the local production build by SHA-256, including the initial script and all four activation resources. All five fresh hosted trials without a primed cache used the paced schedule. The final activation resource finished 59.5–73.1 ms after clicking. The light clock read 41.6–48.6 ms at mount, well inside the 160 ms cutoff. This observation only covers the connection tested. In a detailed pair at 1,036 × 703 CSS pixels, hosted and local flight peaks were 97.2 and 69.5 ms. In the smaller 1,036 × 647 window, two cold hosted runs reached 69.5 and 62.5 ms versus 69.5 ms each locally. After 4.8 seconds of dwell, peaks were 62.5 and 55.5 ms hosted versus 69.4 and 62.5 ms locally. These small samples show interruptions on both paths.

A single detailed merged trace shows why splitting one paint cannot settle the whole opening. Offsets below use the pointer click as zero. Each row is one gap in delivered frames. GPU raster flushes and graphics program windows overlap. The artwork column uses paint records and controlled omissions where available. A nearby paint alone does not establish which draw created a program.

| Start (ms) | Gap (ms) | Main thread (ms) | GPU raster flushes (ms) | Program stores | Nearest work           |
| ---------: | -------: | ---------------: | ----------------------: | -------------: | ---------------------- |
|        0.5 |     62.5 |             25.3 |                    28.1 |              5 | Dialog and first light |
|      160.2 |     48.6 |              1.7 |                    44.2 |              6 | Stage                  |
|      278.3 |     48.6 |              0.9 |                    46.1 |              5 | Room frame             |
|      361.6 |     69.5 |              3.0 |                    62.1 |              3 | Shelves                |
|      799.2 |     48.7 |              2.1 |                    36.9 |              3 | Field                  |
|      854.8 |     55.5 |              4.1 |                    49.6 |              5 | Kitten                 |
|      965.8 |     69.5 |              0.1 |                    67.0 |              5 | Gaze                   |
|    1,160.3 |     55.6 |              8.2 |                    44.9 |              4 | Landing                |

In that gaze gap, 65.6 ms elapsed inside graphics program cache load-to-store intervals. Ten compositor animation sequences began, ten dropped and the renderer submitted no new compositor frame during the gap. Temporarily hiding the gaze removed the corresponding cluster of five stores. The early shelf interruption persisted. The unmodified trace contained 79 stores, each bracketing six ANGLE worker tasks. Its longest flush without a store took 3.8 ms. These are wall times on GPU process threads. Load-to-store intervals include time beyond compilation. Neither physical GPU busy time nor exact shader source is available from these traces.

For a separate hosted control, two fresh Chrome profiles first fetched the four resources without rendering the scene. The next process in each profile used the disk cache and still reached 76 and 83 ms in flight. Two other profiles first rendered and dismissed the scene. Their next processes reached 28 ms each. A further detailed comparison recorded zero transfer bytes for all four resources in both arms, 86 versus three graphics program cache stores and 890 versus 39 ms inside cache load-to-store intervals. This implicates first-use graphics setup. Prior rendering also warms other browser state. These small cache controls cannot predict how long a particular driver or profile retains programs.

## What changed in the experiment

Only the on-demand [Visitor stylesheet](../../portfolio/src/sky/visitor/visitor.css) changes in the compiled assets. The three pages reference its new filename. All other release files match, including the SVG fragments in every locale and every JavaScript bundle. Visitor CSS grows from 2,241 to 2,352 Brotli bytes. The largest localized activation costs 15,575 of the existing 16,384 bytes. Initial JavaScript and CSS stay at 14,712 and 16,856 bytes.

The existing early, fine-pointer desktop gate still owns the extra holds. Stage, text and title ornament appear in separate paints under the concealed panel. One book on each shelf goes first. The limbs, tail, head and rim light enter separately. The gaze supplies an inherited CSS custom property to both SVG `use` instances. Local selectors inside each instance use that property to separate the clipped iris, gaze highlights and pupil gradient. A selector starting at the dialog cannot cross the SVG instance boundary on its own.

The final 1 ms hold ends 960 ms after its animation starts. The original 160 ms eligibility guard leaves nominal room before landing. Frame scheduling can consume that margin, so the landing class still releases all holds unconditionally. A skipped or cancelled journey also clears the gate. Application code schedules no new tasks and adds no fetches, persistent layers or event listeners. The approved room layer handoff, light keyframes, 1,460 ms clock, 460 ms reopening, interaction and fallback paths remain in place.

## Alternatives and their costs

- Forcing more layers on the light produced an 83 ms flight peak and 129 estimated missed refresh opportunities in one diagnostic. Concealing the entire room left a nearly uninterrupted crossing, but also removed the interactive scene. Intervals with no moving content after that diagnostic cannot be interpreted as slow presentations.
- Removing SVG clips reduced the diagnostic store count from 79 to 58 and left a 62 ms flight peak. It violates the artwork requirement. Splitting book strokes from their backgrounds sometimes grouped eight program setups at the first curtain paint. One such interruption reached 111 ms. An experimental run with a different split included a 417 ms post-opening gap spanning several browser threads. Its cause is unresolved. The run is retained.
- Previewing just the room during a qualified hover produced 42 ms flights but 76 and 83 ms hover interruptions. A hover abandoned without clicking reached 69 ms. The diagnostic injected local markup without charging network time, so even that optimistic setup moved the problem. Preparing just the light left 63 and 69 ms flight peaks. Neither approach ships.

## Longer first flights

Diagnostic builds stretched travel between 140 and 1,140 ms using a smooth cubic time map. They preserved the endpoints and aligned landing with the final 330 ms. Each cell below is one exploratory first opening. Read each triplet as **complete peak in milliseconds / gaps over 50 ms / excess in milliseconds**. Each round measured the original paint schedule and a version with paints spread into the extra time. The second round used finer paint groups.

| First flight | Added time | Original schedule, round 1 | Spread, round 1 | Original schedule, round 2 | Finer groups, round 2 | Controls with finer groups |
| ------------ | ---------: | -------------------------: | --------------: | -------------------------: | --------------------: | -------------------------: |
| 1,800 ms     |     340 ms |                69 / 5 / 45 |   104 / 5 / 139 |               83 / 8 / 161 |           69 / 4 / 52 |                   1,815 ms |
| 2,000 ms     |     540 ms |                76 / 6 / 85 |     76 / 3 / 51 |                69 / 3 / 51 |           63 / 2 / 22 |                   2,027 ms |
| 2,200 ms     |     740 ms |                63 / 3 / 34 |     69 / 3 / 55 |                69 / 4 / 50 |           69 / 2 / 38 |                   2,232 ms |

Even the most favorable 2,000 ms result still had two long gaps. Longer preparation can separate queued paints but cannot subdivide a single expensive GPU operation. No duration qualified for adoption. An adaptive clock would need to predict the cost before departure. HTTP cache state and time since page load proved unreliable indicators of first-use graphics work. None of these time maps are in 4191.

## Measurement protocol

Run the same production build twice with and without the stylesheet change. Serve immutable copies on loopback. Use the English page, visible Chrome 153.0.8010.48, AMD Radeon graphics via ANGLE D3D11, hardware GPU compositing and rasterization, native 125% scale, 100% zoom, a 1,036 × 703 CSS pixel viewport and AC power at 144 Hz. Check resources, AC, refresh and competing GPU engine activity around bounded batches. Launch one new browser per build per pair. Alternate order. Wait for network idle and WebGL, then allow 300 ms or 4.8 seconds before a real pointer click without deliberate hover. Use the same 17 pointer movements after reveal. The immediate runs also measure a reopening on the same page. Persistent-profile controls used their own matched window sizes and are reported separately.

For the main comparisons, record CDP `benchmark` and `blink.user_timing` events. Join `PipelineReporter` begin and end events in the clicked renderer. Deduplicate presented endpoints at the same timestamp. Include partial presentations and report a separate full-only analysis. Count dropped sequences by start time. Measure gaps between successive presentations, including the clipped edges of each measurement window. Count excess as the sum of time beyond 50 ms per gap. Estimate missed refresh opportunities by rounding each gap to the measured 6.944 ms period and subtracting one, bounded at zero. These estimates differ from dropped sequences. Some intervals need no update. A presentation records a new browser frame. It cannot prove which pixels changed.

The complete window starts at the click and ends one second after the later of control readiness and flight completion. Readiness includes resource setup, removal of inert state and completion of the visible reveal. First response uses the first presented sequence that began after activation. First pointer delay measures time from the event timestamp to the capture listener. Record separate detailed runs with compositor, Viz, raster, layer, ANGLE and GPU events to attribute work. Record screen images separately to avoid charging capture to the measured releases. Keep completed outliers. Resample matched pairs with replacement 12,000 times for percentile 95% intervals on the difference between medians. Small samples leave wide uncertainty about tails.

## Paired results

Twelve independent pairs per primary scenario. Values are medians in milliseconds except counts. Changes and intervals use unrounded data. Interval percentiles are computed per run before taking the median. Full and partial presentations below count distinct timestamps, with full taking precedence at a shared timestamp.

| Immediate first opening        | Merged |   4191 | Change [95% interval] |
| ------------------------------ | -----: | -----: | --------------------: |
| First presented response       |   67.5 |   66.0 |      −1.5 [−4.4, 2.2] |
| Flight peak                    |  69.44 |  69.47 |    0.03 [−0.03, 17.3] |
| Flight gaps over 50 ms         |      3 |      2 |            −1 [−3, 0] |
| Complete peak                  |  69.45 |  69.47 |    0.02 [−0.03, 17.3] |
| Gaps over 16.7 ms              |     25 |     25 |             0 [−1, 2] |
| Gaps over 33.3 ms              |   13.5 |     12 |        −1.5 [−5, 1.5] |
| Gaps over 50 ms                |      4 |      3 |            −1 [−2, 0] |
| Cumulative excess over 50 ms   |   53.2 |   39.9 |   −13.3 [−21.4, 27.3] |
| Interval p95                   |   31.3 |   28.0 |      −3.3 [−6.9, 6.9] |
| Interval p99                   |   52.8 |   47.0 |     −5.8 [−10.2, 6.5] |
| Dropped sequences              |    107 |     99 |        −8 [−13.5, 13] |
| Estimated missed opportunities |    117 |    112 |          −5 [−12, 15] |
| Controls usable                | 1481.0 | 1482.8 |       1.7 [−5.8, 9.7] |
| First second after opening     |   27.8 |   27.8 |         0 [−3.5, 3.5] |
| First pointer delay            |    5.8 |    5.3 |      −0.5 [−2.7, 2.3] |
| Warm flight peak               |   20.8 |   20.8 |     −0.01 [−3.5, 3.5] |
| First contentful paint         |    476 |    478 |           2 [−48, 32] |

The interval median was 7.0 ms and the typical longest missed streak was nine refresh opportunities in both arms. The merged build had 235.5 full and 6.5 partial-only presentations, versus 236.5 and 7.5. Counting only full presentations gave the same median peaks. The worst observed complete gaps were 194.4 and 215.3 ms in the same pair. The peaks began at +796.1 and +772.3 ms respectively. The four activation resources finished within 16 ms of the click in both runs. Neither reported a long task. These lightweight traces cannot attribute that particular outlier to the GPU. The candidate had two other runs above 97 ms. All are included. Twelve pairs give limited precision on rare interruptions.

After 4.8 seconds on the page, median complete peaks were 63.4 and 69.4 ms, a change of +6.1 ms [−5.9, 7.0]. The number of gaps over 50 ms fell from 3.5 to 2 and cumulative excess fell from 42.3 to 31.5 ms, a change of −10.8 ms [−23.0, −0.8]. A shorter sum of interruptions can coexist with a longer individual gap.

One detailed candidate run split the five gaze setups into four flushes of 9.7, 13.5, 18.4 and 21.0 ms. The first shelf paints still incurred adjacent flushes of 38.8 and 20.1 ms. The two raster tasks for the same room layer and source frame began at +337.1 and +337.2 ms. Their GPU flushes started at +348.5 and +389.1 ms, so the second began almost 52 ms after its raster task started. During the overlapping 62.5 ms presentation gap, the compositor thread was active for 0.14 ms, eight sequences dropped and there were no renderer submissions. Changing which book, side or orientation went first repeatedly produced the same two-plus-one program setup. Occasionally the compositor presented between the two flushes. That favorable ordering was unreliable.

Counting each gap once by its start time, the twelve immediate openings had 51 and 40 gaps over 50 ms. The crossing improved from 16 to five, while the rise worsened from 15 to 20. Summed excess across the twelve openings rose from 848.7 to 932.2 ms despite the lower median. After dwell, the count fell from 45 to 26 and summed excess fell from 504.4 to 347.7 ms. Eleven of twelve candidate flights in each series still had a gap over 50 ms.

The five immediate phase peaks changed from 48.6, 69.4, 48.6, 41.6 and 28.5 ms to 48.6, 69.5, 48.6, 40.3 and 34.7 ms in order from glow to dispersal. The median total time inside gaps over 50 ms fell from 253.7 to 188.9 ms. The reveal peak stayed close to 42 ms and warm complete peaks were 24.3 and 24.6 ms. The independent dwell series did not reproduce a shorter rise. Its median rise peak increased from 62.5 to 69.4 ms.

## Fallback, interaction and visual checks

These smaller diagnostics use separate fresh processes. They cannot establish device-wide benefits.

- In a shorter 1,036 × 647 desktop window, a fresh profile produced a gap just after controls unlocked on both builds. The 83.3 and 78.7 ms gaps contained single flushes lasting 71.1 and 64.9 ms, with four program stores each. Removing just the concealed shrink in a separate diagnostic cut a 90.3 ms post-opening peak to 27.8 ms. Two curtain gaps then reached 62.5 and 55.6 ms. Estimated missed opportunities increased from 90 to 101. Removing the transform altogether produced a 387 ms interruption involving several threads without a corresponding store. That experiment stopped. The cause remains unresolved. The original layer handoff stays in place.
- In two hover-only pairs, 2.3 seconds over the target and departure requested no Visitor assets. Median hover peaks were 35.1 and 34.9 ms. With activation after hover, flight peaks were 62.5 and 66.0 ms.
- At 240 ms simulated latency and 4 Mbit/s on desktop, the clock passed 160 ms before mount in all four cases. The short schedule produced three complete peaks around 139 ms and one at 759 ms on the candidate. That gap began at the click, before any of the new holds could apply. It included renderer tasks of about 217 and 299 ms. The cause is unresolved. All four runs count.
- At 390 × 844, DPR 2, 4× CPU slowdown, 160 ms latency and 4 Mbit/s, all four emulated mobile trials used the short schedule. The two-pair medians for the complete peak were 170.1 and 142.9 ms. The first second after opening went from 77.6 to 92.7 ms and control readiness from 1,566 to 1,581 ms. Physical mobile hardware remains untested here.

In 112 fixed-clock comparisons across seven layouts, including high density and phone sizes, scene markup and fairy keyframes matched throughout. For 77 concealed and 21 fade samples the largest difference was one channel level. A strict zero-difference screen check failed. Two settled captures each differed by more than two levels in an 8 × 4 pixel rectangle below the panel, with a maximum of ten levels. Repeating the unchanged baseline produced the same size patches, including the exact same location on the short desktop. The evidence is consistent with run-to-run variation. It does not establish pixel identity.

## Memory and teardown

In two additional matched pairs, browser, renderer and GPU process IDs were stable. Sampling their combined Windows private bytes about every 79 ms gave median peaks of **+654.5 and +646.5 MiB** relative to pre-click idle. GPU process private bytes alone peaked at +627.4 and +615.7 MiB. These counters include browser allocations and can miss shorter peaks. They do not measure dedicated video memory. The two-pair difference is too small to infer a memory saving.

One second after dismissal, median residuals were +652.8 and +642.6 MiB. At ten seconds they were −2.5 and +4.4 MiB. At thirty seconds they were −15.8 and −15.4 MiB. Negative deltas reflect changes in other browser allocations. No forced JavaScript collection occurred during this recovery period. After collection, both builds retained about 0.3 MiB more JavaScript heap and 631 more nodes than before opening. Three more openings and dismissals added one node and brought total heap growth to 0.4 MiB. Listener counts returned to 160. No live scene, flight, open dialog or paint hold remained after closing.

## Decision

Keep the approved 4190 schedule in production. **4191 did not reach the 30% peak or 50% cumulative excess reduction milestones.** Immediate median excess fell by about 25%, with substantial uncertainty. The 33 ms peak, zero long interruptions and 25 ms post-opening targets all remain unmet.

Every one of the 48 first openings needed more than 50 ms for a presented response to the click. A 30% reduction from 69.45 ms would require a complete peak of at most 48.6 ms. Even the diagnostic that suppressed the scene but retained the backdrop had a 55.8 ms initial gap. Additional time later in the flight cannot repair this first response. The shelf also requires several first-use programs before its first full paint. CSS can group the draws, but the application cannot force Chrome to present between them.

The closest measured control to the desired motion was a previous real render followed by a fresh process, at about 28 ms in flight and 37–38 ms over the complete opening. Matching that state for an immediate first click would require doing graphics work before demonstrated intent or changing the first visible composition. A narrowly scoped pre-render of the initial composition on eligible desktops would be a smaller experiment than preparing the entire room. Its benefit is unproven. It would spend graphics time and memory on visitors who never open the scene, and the hover experiment shows the risk of simply moving the pause. No such preparation ships. The measurements establish a limit of the tested schedules on this machine, without ruling out future renderer or driver changes.
