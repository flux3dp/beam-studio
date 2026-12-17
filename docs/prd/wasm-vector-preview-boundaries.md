# Workspace boundaries in local vector previews

| Field          | Value                                                                                                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Status         | Implemented and verified offline in Swiftray WASM 2.7.1                                                                                                                                                |
| Author         | Beam Studio engineering                                                                                                                                                                                |
| Created        | 2026-12-14                                                                                                                                                                                             |
| Target product | Beam Studio local Paths preview                                                                                                                                                                        |
| Owner area     | PathPreview                                                                                                                                                                                            |
| Related code   | `packages/core/src/web/app/components/beambox/PathPreview/localVectors.ts`, `packages/core/src/web/assets/assets/svg-preprocessing/worker.mjs`, `tools/svg-preprocessing/verify-vector-boundaries.mjs` |
| Companion PRD  | [Design preview](design-preview.md)                                                                                                                                                                    |
| External repos | Swiftray `codex/svg-preprocessing-v2` at `dce360fd822179f686dcfb831b95842d08d4f43e`, native boundary fix `c52001f8`                                                                                    |

## Summary

Keep vector outlines closed when independent rounding of SVG coordinates and their placement puts an edge up to 0.001 device pixel outside the workspace.

## Background and current state

For eligible flat jobs, `localPathOptions.ts#prepareLocalPaths` starts the preview. `localVectors.ts#collectLayers` expands symbol placements into detached SVGs. The local worker passes each layer to the Swiftray WASM `_planLayer` export.

In 2.7.0, `src/svg_preprocessor/divider.cpp` converted the geometry into device pixels and `src/toolpath_exporter/path-utils.cpp` clipped each segment to the workspace. A vertical stroke a few decimal places left of zero could disappear, breaking a closed contour. The two-color case #78520 lost 31.926388 mm this way.

## Goals and non-goals

Match native Swiftray's boundary handling for vector previews. Preserve the workspace, document, layer ordering and real clipping. Leave SVG import, print, engraving, native export and device control unchanged.

## Scenarios

1. Preview a rounded outline on the bed edges or a translated, rotated or scaled symbol.
2. Compare near-edge strokes, interior curves and paths crossing the workspace.
3. Preview the two-color case at its original size and as a smaller inset copy.

## Acceptance criteria

1. Use Preview → Paths on a flat job. An outline within tolerance closes exactly once per pass. The same 0.0008 canvas unit overshoot is corrected at 10 pixels/mm and remains clipped at 20 pixels/mm.
2. Preview a stroke just inside each edge, a curve following a boundary stroke and a path leaving and re-entering the bed. The interior coordinates and curve remain intact. Outside portions disappear, with a travel move across the gap. A stroke wholly beyond tolerance yields no cut.
3. Open the two-color fixture on a 400 × 375 mm Beambox. Confirm the left edge returns to its original layer and the opposite side still clips at 400 mm. The other color and both layers of a 390 mm wide copy inset 5 mm retain the previous motion sequences.

## Must not change

- `swiftray-svg.wasm` → `worker.mjs` — keep the worker ABI, vector order, repeats, travel, engraving, print and SVG division intact. Keep the existing loader compatible.
- `swiftray-svg.wasm` → `tools/svg-preprocessing/sync.mjs` — retain all required exports and validate the matching loader, binary and worker.
- `helpers/svg-preprocessing/revision.ts` → `client.ts` — use the complete asset revision for the worker cache key.
- `revision.ts` → `AboutBeamStudio.tsx` — show the bundled version and revision.
- `revision.ts` → `AboutInfo.tsx` — show the same metadata in Settings.
- `revision.ts` → `helpers/bug-report/archive.ts` — keep version and revision available for diagnostics.

## Design

Apply [the 2.7.1 patch](../../tools/svg-preprocessing/patches/2.7.1-boundary-strokes.patch) to the pinned Swiftray source. In `PathUtils::preprocessPath`, after placement, resolution scaling and curve flattening, compare each polygon vertex with the four existing limits. Snap an outside coordinate to the nearest limit only if its overshoot is at most 0.001 device pixel. Pass the resulting polygon through the existing clipper. Beam Studio keeps its original SVG and preview preparation code.

## Data contracts

The editor uses 10 canvas units/mm. The planner receives a layer resolution in pixels/mm and returns triplets of cut flag, x and y in millimetres. No new settings, messages or saved data.

## Performance and packaging

The additional pass is linear in the existing polygon vertices. The uncompressed WASM grew by 821 bytes to 11,087,524 bytes. Rebuilding the pinned 2.7.0 source with Qt 6.12.1 singlethread and Emscripten 5.0.5 reproduced the shipped loader and binary byte for byte. The 2.7.1 loader is identical. The asset revision changed from `f607636226c7aa99d3b1` to `e64ede695649be55930a`.

## Rollout

Follow [the engine refresh steps](../../tools/svg-preprocessing/README.md#refresh-the-local-engine). Verify the build before installation and repeat against the bundled assets. Carry the patch until the upstream WASM branch includes the native fix.

## Open decisions

1. ~~Expand the viewBox?~~ Rejected on 2026-12-14. Keep the exact workspace limits.
2. ~~Correct SVG commands before sending them to the worker?~~ Rejected on 2026-12-14. The reproducible WASM build lets the planner handle flattened vertices directly.

## Risks and follow-ups

An upstream refresh can reintroduce the bug even if its asset checksums are valid. Keep the geometric regression with the sync check. Artwork wider than the workspace still requires explicit placement or resizing by the user.

## Test plan and results

1. Run `node tools/svg-preprocessing/verify-vector-boundaries.mjs [build-directory]` for scenarios 1 and 2. It calls the compiled planner on synthetic SVGs and compares the emitted motion sequences. Four of six cases failed in 2.7.0. All six passed in both rebuilt and bundled 2.7.1.
2. Run `node tools/svg-preprocessing/sync.mjs --check` to verify the revision and ABI.
3. For scenario 3, compare the same detached layer SVGs in each version. Count consecutive cutting runs separately from their constituent line segments. The left stroke reconnects two runs and adds one segment. The layer with 143 paths retains its motion sequence, as do both layers in the scaled control.

| Offline replay                 | 2.7.0 runs | 2.7.1 runs | 2.7.0 cut length (mm) | 2.7.1 cut length (mm) |
| ------------------------------ | ---------: | ---------: | --------------------: | --------------------: |
| Original, 63 source paths      |        207 |        206 |         13,772.201977 |         13,804.128365 |
| Original, 143 source paths     |        792 |        792 |         18,066.302291 |         18,066.302291 |
| Original, both colors          |        999 |        998 |         31,838.504267 |         31,870.430655 |
| 390 mm inset copy, both colors |      1,110 |      1,110 |         27,996.083197 |         27,996.083197 |

The rebuilt 2.7.0 module and loader matched the installed files byte for byte. The patched 2.7.1 build passed all 41 upstream tests and all six boundary regressions. Web and desktop output directories passed the asset check. In Chrome, importing the 206-object file and requesting local paths on the 400 × 375 mm work area gave 31,838.503800 mm before and 31,870.430188 mm after, for both colour and source-layer division. The left edge regained 31.926388 mm. Both previews stopped at x = 400 mm. These totals use the live editor geometry, while the table uses previously serialized layer geometry. Neither run sent a machine job.
