# Preview subtraction and accelerate shape operations

| Field | Value |
| --- | --- |
| Status | Length-based routing implemented and tested in production builds |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Electron. Desktop tooltip, desktop and phone shape commands |
| Owner area | SVG editing / Object panel |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/ObjectPanel.tsx`, `app/svgedit/operations/booleanOperation.ts`, `helpers/swiftray-boolean` |
| External repos | Swiftray `src/boolean_wasm`, Clipper in `third_party/clipper`, `src/curve_boolean_wasm` |

## Summary

Show the retained region in the existing subtraction hint. Benchmark the current Paper.js path against an independent Swiftray WASM build. Route all four commands by input geometry. Keep the existing fast Swiftray path for straight edges. Keep the Paper.js worker for short curves. Above a combined length of 24,000 SVG path characters, use Swiftray Skia PathOps for curved selections to reduce latency on slower computers. Preview and apply share the same decision.

## Background and current state

In `ObjectPanel.tsx`, subtract requires two closed shapes. The four buttons use `utils/convertAndBooleanOperate.ts` to convert selected text, and `booleanOperation.ts` uses the first element with following operands in reverse order. `pathActions.ts` creates a Paper project and imports and exports SVG per pair. Reversing stacking in a 40 × 30 mm and 20 × 20 mm example changes retained area from 1000 to 200 mm², with identical tooltip text.

## Goals and non-goals

Make the result predictable before clicking. Keep existing command IDs, order, gradients, undo semantics and phone layout. Inverted QR and barcode artwork can reuse the same subtraction service for plain paths. Keep procedural shape construction, STL import, text welding and machine output pipelines independent. No new dialog for ordinary clicks.

## Scenarios and acceptance criteria

1. In Objects select a rectangle from (5,5) to (45,35) mm and another from (35,10) to (55,30). Hover or focus Subtract. The result has a notch on the right and bounds 40 × 30 mm. Reverse stacking and expect a strip of 10 × 20. Esc and blur close without modifying selection, document or history. Reopening after a change cannot show the previous result.
2. Click Union, Intersect, Subtract and Exclude on separate copies. Results agree with preview and preserve holes. Three operands use existing folding order. Undo restores source elements, a single redo restores the result. Empty results must not create malformed paths.
3. Try high vertex counts, many holes, curved paths, coincident and transformed shapes. Validate regions as well as timing. Unavailable module, unsupported data, invalid values, memory or timeout must not corrupt the document. Preview must not block the UI or issue a destructive edit.
4. Subtract, unite, intersect and exclude a pair of overlapping 40 mm circles with centres 21.5 mm apart. The output must retain curved joins and have no new straight chords. Subtraction keeps six cubic spans. A small positive intersection must not disappear. Mixed, transformed and compound curves, smooth and quadratic segments, arcs, ellipses, rounded corners and outlined text all use Paper.js for small requests even when a straight shape is first.
5. Repeat with polygons, rectangles and SVG paths containing only move, line, horizontal, vertical and close commands. They retain Swiftray, including decimal and exponential coordinates. Preview and click use one immutable request. No extra prompt or switch is added.
6. Select two or more paths whose combined `d.length` exceeds 24,000 and includes a curve. Use the curve WASM for the whole operation, including when the first operand is straight. At exactly 24,000 use Paper.js. Check all four commands, hover reuse, completed empty results and switching between the two WASM binaries. A missing or failed curve module retries in the Paper worker. Never pass curved input to the polygon engine.
7. In the Web production and Electron builds, verify both independent revisions and offline source kits. A short curve must not fetch either WASM module. A large curve should load only the Skia module.

## Must not change

- `ObjectPanel.tsx`, `HintTooltip.tsx` — other controls keep tooltip contents, keyboard access, dock placement and action order. Selection inspection must not dissolve a temporary group.
- `utils/convertAndBooleanOperate.ts` and `app/svgedit/operations/booleanOperation.ts` — both sets of buttons preserve text conversion, fill, source ordering and a single history transaction. Keep the current JS fallback available.
- Web and app webpack configs and `.gitattributes` — retain the planner and tracer caches, copied files and revision binding. Build checks keep all existing checks.
- `helpers/swiftray-boolean/client.ts` → desktop preview, editor commands, inverted barcode/QR — one queue, cancellation safety, empty vs failure, replay and idle disposal. Never send curves through the polygon fallback.
- `CodeGenerator/svgOperation.ts` → regular and variable barcode generation — preserve order, negative text, original SVG fallback and empty results.
- `apps/app/webpack.config.js` → Electron worker entries — retain existing filenames and asset checks.
- `tools/swiftray-boolean/sync.mjs` → current build and CI callers retain the polygon import command and verify both deployed binaries, source archives and licenses with the same `--check` command.
- `apps/web/webpack.prod.js` → service worker caches versioned requests for both binaries on demand. Neither is precached. Existing unrelated rules remain unchanged.
- `helpers/swiftray-boolean/client.ts` → all consumers keep identical inputs, fresh-worker isolation between WASM binaries, bounded execution and the existing DOM fallback.
- `.gitattributes` → the Skia notice retains LF on Windows so its digest matches the packaged revision.

## Design and data contracts

Prepare closed path data in the selected artwork's coordinates. Compute from immutable inputs, never retaining references to SVG nodes in the worker. Return SVG geometry only. Use the same engine decision for preview and apply. Keep the desktop tooltip text when no reliable preview is available.

## Performance and packaging

Measure complex polygon, hole and curve cases using all four commands on the same host. Compare median request-to-path times including marshaling and worker round trips. Report startup separately. Use a versioned, bounded engine and verify assets in both production bundles.

## Rollout

Inspect all operands after shape conversion. Any SVG C, S, Q, T or A command, absolute or relative, selects the curve route for the whole request. Compare the sum of path string lengths with 24,000 without joining strings or parsing paths. Use Paper through the limit and Skia above it. All straight shapes continue through Clipper. The same rule covers both desktop and phone and inverted QR and barcode generation. Text conversion remains click-only. Geometry and ordering are captured before dismantling the temporary selection. Reuse the most recent preview for identical requests and discard edits if the group, members, order or geometry changed while waiting. Empty results delete the operands in one reversible command. The tooltip shows ∅ and zero dimensions for that case.

Close the Worker after 60 seconds of inactivity. Switching between Skia and Clipper terminates the previous worker because its reactor caches the first loaded binary. An unavailable module, trap, unsupported geometry or 12-second timeout on Skia retries the same request in a Paper.js worker. Cache successful fallback paths, including empty ones, for the next identical click. If both fail, retain the original main-thread fallback for the command. Restrict synchronous JS hover fallback to two small paths (up to 3,000 path characters each, without a group transform) so a failed fetch cannot cause a large synchronous edit on hover. The worker serializes each closing segment explicitly, including its Bézier handles. The polygon module's chord subdivision is never used on curves via this route.

## Earlier Clipper measurements

In Chrome 159.0.8154.59 on the same Mac, alternate the old pairwise SVG import/round/export path with requests to the real Swiftray worker. Each case has one warm-up per engine and nine paired measurements. Times below are request-to-path medians in ms, including worker transfer and serialization. The first rectangle union including startup took 13.4 ms on localhost. Tooltip delays, editor history and rendering are excluded. The first five-pair run showed 3.77× overall. Final nine-pair measurements follow.

| Fixture | Subtract JS → WASM | Union | Intersect | Exclude |
| --- | ---: | ---: | ---: | ---: |
| 2 × 2,000 polygon vertices | 34.1 → 2.6 | 31.2 → 2.5 | 30.7 → 2.3 | 33.0 → 2.8 |
| 144 holes | 7.4 → 0.5 | 6.5 → 0.4 | 6.5 → 0.5 | 6.6 → 0.5 |
| 132 + 155 cubic lobes | 15.8 → 3.9 | 14.2 → 3.9 | 14.1 → 3.5 | 14.5 → 5.2 |
| Traced lace, 1,218 contours | 327.8 → 83.3 | 304.2 → 81.8 | 308.9 → 97.5 | 314.4 → 102.8 |
| Rectangles, control only | 0.5 → 0.1 | 0.4 → 0.1 | 0.3 → 0.1 | 0.3 → 0.1 |

Sum the medians for each engine over the same four complex fixtures, excluding the control. Subtraction improved 4.26× (385.1 to 90.3 ms) and the full set improved 3.73× (1,469.9 to 394.0 ms). This clears the requested 3× threshold. Fifteen of sixteen pairs exceeded it separately. Curved exclusion improved 2.79×. The original workflow-wide choice was superseded on 2026-12-16 by node-preservation tests. The results above describe the polygon engine, which is now used only on straight geometry.

Across 20 cases, the maximum disagreement between engines was 794 pixels out of a 1,254 × 1,254 canvas at a 50% alpha threshold. Against the Boolean combination of the two rasterized inputs, no WASM disagreement occurred where both input masks had uniform fully covered or fully empty 3 × 3 neighbourhoods. Touching loops can be split differently, for example 1,249 versus 1,256 subpaths for lace exclusion. These comparisons test filled regions rather than proving identical toolpaths.

Build Swiftray commit `3945b078` with `sh src/boolean_wasm/build.sh build/boolean`. Import via `node tools/swiftray-boolean/sync.mjs ../swiftray/build/boolean` and validate via `--check` with the emitted asset directory. Web production and Electron production verified revision `193ae7caa30ed77f961d`. The shipped source kit rebuilt byte-identical WASM and archive files offline.

## Curve comparison and decision

A second size sweep found that a dense 49,942-character subtraction already took 357.6 ms in the Paper worker. A 32,126-character example took 93.1 ms. Start at 24,000 to keep the previous 15,728-character editable fixture on Paper and route both slower examples to Skia. Length predicts neither the number of intersections nor CPU speed exactly.

The size sweep used 17 two-operand subtractions in Chrome on the same machine. Times are warm medians of nine runs per engine. The full lace repeat is separate from the initial four-engine comparison below. Estimated slowdowns are extrapolations only. At six times the measured latency, the full lace case would take about 1.85 seconds in Paper and 0.25 seconds in Skia.

| Input | Total characters | Paper worker (ms) | Skia (ms) | Selected |
| --- | ---: | ---: | ---: | --- |
| Dense lobes | 15,728 | 15.4 | 3.4 | Paper |
| Dense lobes | 23,928 | 40.1 | 5.6 | Paper |
| Lace subset | 23,972 | 6.9 | 1.5 | Paper |
| Dense lobes | 24,034 | 40.5 | 5.5 | Skia |
| Dense lobes | 32,126 | 93.1 | 9.7 | Skia |
| Dense lobes | 49,942 | 357.6 | 22.1 | Skia |
| Full lace | 380,303 | 308.2 | 42.0 | Skia |

Build the curve reactor with `sh src/curve_boolean_wasm/build.sh build/curve` in Swiftray and import via `node tools/swiftray-boolean/sync.mjs --curve ../swiftray/build/curve`. Each versioned request fetches only the active binary. The Skia revision `d2fad2ea180a79b04e97` covers its WASM, offline archive and Skia notice. The existing `--check` command verifies both engines.

Use Swiftray `src/curve_boolean_wasm` (commit `f3317fa2`) for large curve requests only. More editable splits on these requests are an accepted trade-off for lower latency. Keep preview and apply consistent. The straight-edge module and its archive remain unchanged.

The shipped curve engine wraps [Skia PathOps](https://github.com/google/skia/blob/03c4671cffded59a3bb00e18bfae3c2763424fc6/include/pathops/SkPathOps.h) in a single-threaded 254,097-byte WASM module with the existing Swiftray ABI. It processes cubic curves directly, stores coordinates as floats internally, elevates quadratic output to cubic and restores nonzero winding for nested contours. [Skia's official PathKit](https://skia.googlesource.com/skia/%2B/8ce24b1d11f25a871fa23285cfd29373aa5d1d6a/site/docs/user/modules/pathkit.md) 1.0.0 is an independent packaging comparison. [Qt QPainterPath](https://doc.qt.io/qt-6/qpainterpath.html#intersected) documents possible flattening, so it was excluded. A separate reimplementation of Paper.js was unnecessary for this comparison.

Chrome 159.0.8154.59 ran 22 cases with alternating engine order, one warm-up and nine timed samples per engine. Small cases batch 12 requests per sample. The figures include parsing, path serialization and worker round trips where applicable. The editor's preview cache, rendering and undo are excluded. On the initial two-circle subtraction the three workers took 21.6, 7.6 and 12.7 ms respectively including startup. The table reports warm medians in milliseconds. The total sums eight medians for the two complex fixtures, counting each operation once.

| Case | Original DOM Paper | Paper worker | Swiftray PathOps | PathKit | Paper worker / PathOps |
| --- | ---: | ---: | ---: | ---: | ---: |
| 132 + 155 lobes, subtract | 16.4 | 14.9 | 2.9 | 4.2 | 5.14× |
| Traced lace, subtract | 336.3 | 316.8 | 42.4 | 56.3 | 7.47× |
| Both fixtures × four operations | 1,340.1 | 1,242.1 | 197.6 | 249.0 | 6.29× |

For each curve, compare endpoints and both controls to original Paper output in either direction, one-to-one within 0.001 mm per point. Subdivision can fail this test even with the same silhouette. A separate 1,254 × 1,254 raster check used a 50% alpha cutoff. The prototype had zero disagreements where the original 3 × 3 neighborhood was fully opaque or fully transparent in these 22 cases. Edge disagreement reached 1,231 pixels. Raster agreement alone cannot establish path equivalence.

- Overlapping circles produced 6, 8, 4 and 12 cubic segments with no straight chords for subtraction, union, intersection and exclusion in both workers. All controls matched within the threshold.
- On dense lobes, subtraction produced 335 cubics in Paper and 476 in PathOps. Only 194 matched one-to-one. Exclusion produced 130 versus 62 contours. Lace subtraction matched 2,829 out of 2,844 original cubics. The prototype emitted 2,859. Lace exclusion produced 1,249 versus 1,229 contours.
- Both kept the 0.001 mm-high intersection. Its left endpoint differed by 0.002959 mm along X. This observation is specific to that fixture. Include near-tangencies, shared vertices, edit handles and subpath order in future engine comparisons.

## Risks and follow-ups

Near-coincident boundaries, winding and tiny holes require region checks. Curve subdivision can increase output size. Do not infer device precision from an on-screen comparison.

## Test plan

Exercise hover, focus, Escape, changed selections, request coalescing, timeout and fallback. Twenty-two localhost cases in the Web production build covered both stacking orders, all four commands on circles and polygons, three-way union, a forced module load failure, complete removal, an ellipse inside a rounded rectangle, mixed geometry, a thin cap, all four operations on traced lace, blocked Skia loading and two dense curves just below and above the limit. Check exact preview/apply equivalence for worker subtraction and undo/redo after each edit. Electron 43.8.1 exercised the three engines over file URLs and passed all four commands on polygons, overlapping circles and lace respectively. Unit tests cover worker lifetime, path conversion, winding, transform order, stale results and code inversion.
