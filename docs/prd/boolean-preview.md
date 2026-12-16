# Preview subtraction and accelerate shape operations

| Field | Value |
| --- | --- |
| Status | Implemented and measured on the third batch branch |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Electron. Desktop tooltip, desktop and phone shape commands |
| Owner area | SVG editing / Object panel |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/ObjectPanel.tsx`, `app/svgedit/operations/booleanOperation.ts`, `helpers/swiftray-boolean` |
| External repos | Swiftray `src/boolean_wasm`, Clipper in `third_party/clipper` |

## Summary

Show the retained region in the existing subtraction hint. Benchmark the current Paper.js path against an independent Swiftray WASM build. Use the native path for all four editor shape commands when the complex-workload speedup is at least 3× and geometry checks pass.

## Background and current state

In `ObjectPanel.tsx`, subtract requires two closed shapes. The four buttons use `utils/convertAndBooleanOperate.ts` to convert selected text, and `booleanOperation.ts` uses the first element with following operands in reverse order. `pathActions.ts` creates a Paper project and imports and exports SVG per pair. Reversing stacking in a 40 × 30 mm and 20 × 20 mm example changes retained area from 1000 to 200 mm², with identical tooltip text.

## Goals and non-goals

Make the result predictable before clicking. Keep existing command IDs, order, gradients, undo semantics and phone layout. Inverted QR and barcode artwork can reuse the same subtraction service for plain paths. Keep procedural shape construction, STL import, text welding and machine output pipelines independent. No new dialog for ordinary clicks.

## Scenarios and acceptance criteria

1. In Objects select a rectangle from (5,5) to (45,35) mm and another from (35,10) to (55,30). Hover or focus Subtract. The result has a notch on the right and bounds 40 × 30 mm. Reverse stacking and expect a strip of 10 × 20. Esc and blur close without modifying selection, document or history. Reopening after a change cannot show the previous result.
2. Click Union, Intersect, Subtract and Exclude on separate copies. Results agree with preview and preserve holes. Three operands use existing folding order. Undo restores source elements, a single redo restores the result. Empty results must not create malformed paths.
3. Try high vertex counts, many holes, curved paths, coincident and transformed shapes. Validate regions as well as timing. Unavailable module, unsupported data, invalid values, memory or timeout must not corrupt the document. Preview must not block the UI or issue a destructive edit.

## Must not change

- `ObjectPanel.tsx`, `HintTooltip.tsx` — other controls keep tooltip contents, keyboard access, dock placement and action order. Selection inspection must not dissolve a temporary group.
- `utils/convertAndBooleanOperate.ts` and `app/svgedit/operations/booleanOperation.ts` — both sets of buttons preserve text conversion, fill, source ordering and a single history transaction. Keep the current JS fallback available.
- Web and app webpack configs and `.gitattributes` — retain the planner and tracer caches, copied files and revision binding. Build checks keep all existing checks.

## Design and data contracts

Prepare closed path data in the selected artwork's coordinates. Compute from immutable inputs, never retaining references to SVG nodes in the worker. Return SVG geometry only. Use the same engine decision for preview and apply. Keep the desktop tooltip text when no reliable preview is available.

## Performance and packaging

Measure complex polygon, hole and curve cases using all four commands on the same host. Compare median request-to-path times including marshaling and worker round trips. Report startup separately. Use a versioned, bounded engine and verify assets in both production bundles.

## Rollout

Prefer the same Swiftray Worker for all four editing commands, both desktop and phone, and for the plain-path subtraction used by inverted QR and barcode generation. Text conversion remains click-only. Geometry and ordering are captured before dismantling the temporary selection. Reuse the most recent preview for identical requests and discard edits if the group, members, order or geometry changed while waiting. Empty results delete the operands in one reversible command. The tooltip shows ∅ and zero dimensions for that case.

Close the Worker after 60 seconds of inactivity. A trap, unsupported geometry, unavailable module or 12-second worker timeout leaves Paper.js available for the command. Restrict JS hover fallback to two small paths (up to 3,000 path characters each, without a group transform) so a failed fetch cannot cause a large synchronous edit on hover. Native paths explicitly return to their starting points. Continuous uncut cubic spans retain controls, with sections at intersections computed on chords. The subdivision threshold is 0.025 document units (0.0025 mm), and the integer grid spacing is 0.0001 units. Those numbers describe computation, not physical tolerance.

## Routing decision and measurements

In Chrome 159.0.8154.59 on the same Mac, alternate the old pairwise SVG import/round/export path with requests to the real Swiftray worker. Each case has one warm-up per engine and nine paired measurements. Times below are request-to-path medians in ms, including worker transfer and serialization. The first rectangle union including startup took 13.4 ms on localhost. Tooltip delays, editor history and rendering are excluded. The first five-pair run showed 3.77× overall. Final nine-pair measurements follow.

| Fixture | Subtract JS → WASM | Union | Intersect | Exclude |
| --- | ---: | ---: | ---: | ---: |
| 2 × 2,000 polygon vertices | 34.1 → 2.6 | 31.2 → 2.5 | 30.7 → 2.3 | 33.0 → 2.8 |
| 144 holes | 7.4 → 0.5 | 6.5 → 0.4 | 6.5 → 0.5 | 6.6 → 0.5 |
| 132 + 155 cubic lobes | 15.8 → 3.9 | 14.2 → 3.9 | 14.1 → 3.5 | 14.5 → 5.2 |
| Traced lace, 1,218 contours | 327.8 → 83.3 | 304.2 → 81.8 | 308.9 → 97.5 | 314.4 → 102.8 |
| Rectangles, control only | 0.5 → 0.1 | 0.4 → 0.1 | 0.3 → 0.1 | 0.3 → 0.1 |

Sum the medians for each engine over the same four complex fixtures, excluding the control. Subtraction improved 4.26× (385.1 to 90.3 ms) and the full set improved 3.73× (1,469.9 to 394.0 ms). This clears the requested 3× threshold. Fifteen of sixteen pairs exceeded it separately. Curved exclusion improved 2.79×. The engine is selected for the workflow as a whole.

Across 20 cases, the maximum disagreement between engines was 794 pixels out of a 1,254 × 1,254 canvas at a 50% alpha threshold. Against the Boolean combination of the two rasterized inputs, no WASM disagreement occurred where both input masks had uniform fully covered or fully empty 3 × 3 neighbourhoods. Touching loops can be split differently, for example 1,249 versus 1,256 subpaths for lace exclusion. These comparisons test filled regions rather than proving identical toolpaths.

Build Swiftray commit `3945b078` with `sh src/boolean_wasm/build.sh build/boolean`. Import via `node tools/swiftray-boolean/sync.mjs ../swiftray/build/boolean` and validate via `--check` with the emitted asset directory. Web production and Electron production verified revision `193ae7caa30ed77f961d`. The shipped source kit rebuilt byte-identical WASM and archive files offline.

## Risks and follow-ups

Near-coincident boundaries, winding and tiny holes require region checks. Curve subdivision can increase output size. Do not infer device precision from an on-screen comparison.

## Test plan

Exercise hover, focus, Escape, changed selections, request coalescing, timeout and fallback. Browser validation covered both stacking orders, all four commands, three-way union, a forced module load failure, complete removal, an ellipse inside a rounded rectangle, and traced lace. Check exact preview/apply equivalence for native subtraction and undo/redo in each case. Electron 43.8.1 loads the real worker and binary over file URLs. Unit tests cover worker lifetime, path conversion, winding, transform order, stale results and code inversion.
