# Path order and progress in local preview

| Field | Value |
| --- | --- |
| Status | Implemented and verified offline in Swiftray WASM 2.7.2 |
| Author | Beam Studio engineering |
| Created | 2026-12-17 |
| Target product | Beam Studio local Paths preview |
| Owner area | PathPreview |
| Related code | `packages/core/src/web/assets/assets/svg-preprocessing/worker.mjs`, `packages/core/src/web/helpers/svg-preprocessing/revision.ts`, `tools/svg-preprocessing/verify-worker.mjs` |
| Companion PRD | [Workspace boundaries](wasm-vector-preview-boundaries.md) |
| External repos | Swiftray `dce360fd822179f686dcfb831b95842d08d4f43e` with the [2.7.1 boundary patch](../../tools/svg-preprocessing/patches/2.7.1-boundary-strokes.patch) |

## Summary

Shorten the wait for a first local vector preview and show progress within a single layer while the genetic algorithm (GA) orders paths.

## Background and current state

`PathPreview/localVectors.ts` submits the layers and the existing GA preference through `helpers/svg-preprocessing/client.ts`. In 2.7.1, `worker.mjs` reports only completed layers. Swiftray's `src/toolpath_exporter/ga-path-solver.cpp` repeatedly scans membership flags during order crossover and reconstructs path directions for every candidate. On a 20 × 20 grid, the worker spends about 1.5 seconds in the solver without sending a progress message.

## Goals and non-goals

Reduce repeated work without changing the random sequence, selection, mutation, population, stopping rules or cost objective. Keep the native exporter and machine operations outside the scope of this change.

## Scenarios and acceptance criteria

1. With local SVG processing and GA enabled, open Winter Wonderland Village on HEXA and switch from 3D to Paths. Compare the first view against the same input in 2.7.1. The preview should appear sooner, preserve the ordered motion records and report progress within each large layer.
2. Repeat with a single layer of 400 closed rectangles. Expect increasing planning percentages while the solver runs. Cancel a pending preview and start a new one. Old progress must not update the new preview.
3. Exercise open segments, exact ties, nested contours, repeated passes, tiny inputs and the existing size limits. Compare both directions and distances. With GA disabled the worker must follow the existing greedy route. Without progress requested, return only the final response.

## Must not change

- `swiftray-svg.mjs` and `swiftray-svg.wasm` → `worker.mjs` — keep the exported functions, layer settings, geometry, clipping, nesting, rasterization, print and SVG division contracts.
- `worker.mjs` → `helpers/svg-preprocessing/client.ts` — retain opt-in progress, cancellation, error recovery and transferable record buffers. Preserve the layer boundaries for multilayer jobs.
- All three assets → `tools/svg-preprocessing/sync.mjs` — verify the exact loader, binary, worker and cache key.
- `helpers/svg-preprocessing/revision.ts` → `client.ts`, `AboutBeamStudio.tsx`, `AboutInfo.tsx`, `helpers/bug-report/archive.ts` — use the same generated revision and version for the cache key and diagnostics.

## Design

Apply the [solver patch](../../tools/svg-preprocessing/patches/2.7.2-path-order.patch) after the boundary fix. An order crossover copies the selected interval from the first parent and scans the second parent at most once. If both intervals match exactly, the child is the second parent and can reuse its score until a mutation. Retain both population buffers and the membership flags across generations. Recompute the costs of all changed permutations, including replacements after a population refresh.

For exact coincident endpoints the two directions cost the same. Sum those distances in the original order. For other inputs keep both directional costs in the dynamic program. Recover the directions of the winning permutation once using the original tie rules. Preserve the greedy seed, random draws, 80 individuals and the existing generation, stagnation and elapsed-time limits.

`PathUtils::sortByDistance` counts contour groups by their size before clipping. Each solver reports completed generations divided by its maximum generation count. Completed groups contribute their full weight even on early convergence. During a synchronous `_planLayer` call the worker maps the optional `onSortProgress` callback to the current layer's share of the job, then clears it in a `finally` block. Emit increasing integer percentages below 100, at most once every 40 ms within a layer, and preserve the existing completed-layer messages. Planning can finish before the last percentage reaches 100. For example, a regular grid may satisfy the stagnation rule after just 10% of its generation budget.

## Data contracts

Retain the existing `{ kind: 'progress', percentage }` message and the nine-double record format. No new preference or persisted document fields.

## Performance and packaging

With Qt 6.12.1 singlethread and Emscripten 5.0.5, rebuilding 2.7.1 reproduced the bundled assets byte for byte. Applying both patches to the original 2.7.0 source and rebuilding also reproduced the new loader and 11,085,975-byte binary. The new worker, loader and binary use revision `dfdca0c74ac97a865364`.

On 2026-12-17, Chrome 159 with Metal on an Apple M4 Pro used a 1440 × 945 viewport, HEXA, local preprocessing and GA enabled. Each run opened 3D, entered Paths and returned to Design. Medians cover three runs per version. The Paths column measures a click through two ready animation frames. The worker column measures the simulation request through its final response. The complete returned Float64 buffers had matching SHA-256 hashes across all six runs of each case.

| Input | Paths 2.7.1 → 2.7.2 (ms) | Worker 2.7.1 → 2.7.2 (ms) | Records including home |
| --- | --- | --- | --- |
| Winter Wonderland Village, 375 paths | 2,326 → 509 | 2,249 → 445 | 14,898 |
| 20 × 20 grid, 8 mm rectangles on a 12 mm pitch | 1,565 → 174 | 1,508 → 114 | 2,002 |
| Acrylic Monstera Plant, second canvas | 148 → 126 | 80 → 55 | 34,793 |
| One quadrilateral | 63 → 60 | 3 → 2 | 7 |

## Rollout

Install the matched assets and generate a new revision with the existing [sync procedure](../../tools/svg-preprocessing/README.md#refresh-the-local-engine).

## Open decisions

1. ~~Reduce the search budget for previews?~~ Rejected on 2026-12-17. Preserve the current solver settings.

## Risks and follow-ups

The solver samples convergence after 500 ms and then at one-second intervals. Faster generations can change when it stops. In eight additional single-run comparisons of synthetic 168–512 contour sets, three orders matched exactly and five changed with less travel. Seven ran faster. In one random 512-open-segment case the solver kept improving and ran for 3.5 s instead of 1.5 s, reducing the travel cost from 1,408.19 to 1,231.45. Recheck cost and timing on large jobs when changing the solver.

## Test plan

1. To reproduce the 2.7.2 measurements, follow the [build and verification commands](../../tools/svg-preprocessing/README.md) from the older baseline and stop applying patches after `2.7.2-path-order.patch`. In that build, all 41 Swiftray tests and six workspace boundary checks passed. The Chrome worker test checks the full order and direction of eight open strokes, one and two layers of 400 rectangles, disabled GA, optional progress, repeated cuts, input limits and recovery after a failed module fetch.
2. In Beam Studio, run Jest with `--runInBand` on `helpers/svg-preprocessing/client.spec.ts` and the PathPreview suites `localVectors.spec.ts`, `PathPreview.spec.tsx` and `PreviewPreparation.spec.tsx`. All 92 tests passed. A browser cancellation at 3% followed by reopening the village also returned the original record hash.
3. Compare `_solve` with the 2.7.1 build using small open, closed, mixed and tied endpoints. In 104 comparisons covering both GA and greedy, path indices, reversal flags and travel costs matched exactly.
