# Canvas tools and layer time estimates

| Field | Value |
| --- | --- |
| Status | Implemented and verified in the web app on 2026-12-18 |
| Author | Codex |
| Created | 2026-12-18 |
| Target product | Beam Studio web and Electron |
| Owner area | Canvas chooser, Design and Paths |
| Related code | `packages/core/src/web/app/components/beambox/{CanvasesPanel,SvgEditor,PathPreview,RightPanel/ConfigPanel}`, `packages/core/src/web/app/actions/beambox/export-funcs.ts`, `packages/core/src/web/helpers/svg-preprocessing/client.ts` |

## Summary

Keep Material Test at the preset. Move the two drawing tools to the canvas row menu. Show the time for each output layer at the result of Estimate time and under Estimated time in Paths.

## Background and current state

Paths below are relative to `packages/core/src/web`. Under `app/components/beambox`, `RightPanel/ConfigPanel/ConfigPanel.tsx` previously put two CraftEntry buttons under the generator. `CanvasesPanel/CanvasRow.tsx` already opens an actions menu. `SvgEditor/TimeEstimationButton.tsx` previously received only total seconds. `PathPreview/prepareTask.ts` builds the timeline, while `PathPreview/SidePanel.tsx` displays the total and motion statistics.

## Goals and non-goals

Make the most expensive layers easy to identify. Preserve the engine total, the path, and all job operations. No per-layer conversion, new device commands, persisted attributes or changes to geometry.

## Scenarios and acceptance criteria

1. Open the laser layer inspector. Material Test still opens the generator. Resize slots & tabs and Check cutouts appear together under the canvas row's ellipsis, absent below the preset. Open each tool on another canvas and verify that the named drawing is used. A blocked switch opens no workshop. Inner engraving omits both commands. Object shortcuts still work.
2. Estimate a design with two different layers, including with every object selected. Keep the selection and show the same rows. Hover the result or use the keyboard to read their display names, colors and durations in processing order. Escape dismisses the list. Clicking the estimate recalculates. Edits and canvas changes invalidate both the total and details, even during a calculation.
3. Open Preview → Paths. Expand the layer times below the total, scrub and play, then collapse. The whole job's rows remain stable during playback. Repeat on another canvas and with local browser paths. Long names wrap, long lists scroll and a short nonzero time is distinguishable from zero.
4. Exercise missing or malformed metadata and a format with no reliable layer boundaries. Keep the total and all normal controls. Never show stale, invented or partial rows.

## Must not change

Under `app/components/beambox` unless qualified, including colocated regression specs.

- `RightPanel/ConfigPanel/ConfigPanel.tsx` → `RightPanel/LayerPanel.tsx` — keep material selection, test grid, sample comparison, parameter writes and mobile panel items.
- `RightPanel/ConfigPanel/ConfigPanel.tsx` → `RightPanel/ObjectPanel.tsx` — modal changes still wait for Save.
- `app/components/CraftTools/entry.tsx` → `PathPreview/index.tsx` — Check cutouts remains a button in the model preview.
- `app/components/CraftTools/entry.tsx` → `app/components/dialogs/MaterialTestGeneratorPanel/index.tsx` — Sample artwork still closes the generator before opening the workshop.
- `app/components/CraftTools/entry.tsx` → `app/pages/Beambox.tsx` — keep the workshop lazy and preserve draft handling.
- `CanvasesPanel/CanvasRow.tsx` → `CanvasList.tsx` — keep row activation, keyboard navigation, drag and thumbnail visibility. Hide the hover hint while its menu is open.
- `CanvasesPanel/CanvasList.tsx` → `CanvasesPanel.tsx` — retain pane and compact navigation and only query the selected row for drawing tools when opening its menu.
- `CanvasesPanel/useCanvasMenuItems.ts` → `CanvasList.tsx` — keep rename, duplicate, compare, move, delete, focus and canvas locks in the pane and compact chooser.
- `app/actions/beambox/export-funcs.ts` → `SvgEditor/TimeEstimationButton.tsx` — one conversion, existing connection and cancellation handling, unchanged total. Other export and upload APIs remain intact.
- `app/contexts/TimeEstimationButtonContext.tsx` → `SvgEditor/SvgEditor.tsx` and `TimeEstimationButton.tsx` — retain numeric events, edit generation and canvas invalidation.
- `SvgEditor/TimeEstimationButton.tsx` and its styles → `SvgEditor.tsx` — retain keyboard focus, recalculation, live announcements and responsive layout. Return multi-selected objects to their layers before the empty check, restoring the group only while the same selection is current.
- `PathPreview/parseFcode.ts` → `prepareTask.ts` — preserve all arrival records and offsets while optionally tracking legacy movement weights.
- `PathPreview/parseFcode.ts` → `sliceFcode.ts` — preserve block parsing and the restart byte ranges.
- `PathPreview/parseFcode.ts` → `app/actions/beambox/export/shortJob.ts` — preserve reader and content entry framing for travel-only checks.
- `PathPreview/prepareTask.worker.ts` → `helpers/fcode/getLayerTimes.ts` — the optional timing request returns rows only and never blocks ordinary preview parsing.
- `PathPreview/prepareTask.ts` → `prepareTask.worker.ts` → `runTask.ts` — same records, transferables, positions, timeline, slicing inputs and cancellation.
- `PathPreview/localVectors.ts` → `localPathOptions.ts` → `PathPreview.tsx` — preserve detached scene, kerf validation, progress and whole-job fallback.
- `assets/assets/svg-preprocessing/worker.mjs`, `helpers/svg-preprocessing/{client,revision}.ts` → `PathPreview/localVectors.ts` — same simulation record bytes, limits and travel. Keep the cache revision current.
- The same worker and client → `helpers/svg-preprocessing/preprocess.ts` — preserve SVG division, text handling and recovery.
- `PathPreview/PathPreview.tsx` → `PathPreview/index.tsx` — retain playback caching by canvas, restart, preparation and output routes.
- `PathPreview/SidePanel.tsx` → `PathPreview.tsx` — keep travel, distance, legend, switches and output controls.
- `app/lang/*.ts` and `interfaces/ILang.ts` → Design and Paths — additive translations only.

## Design

Use the canvas chooser's existing switch and dismissal paths before opening the workshop. Share one compact list with aligned clock values, layer swatches and proportional indicators. Use a popover in Design and a collapsed disclosure in Paths. In both cases reveal already computed data on demand.

## Data contracts

`helpers/fcode/layerTimes.ts` defines a layer's display name, optional color and finite, nonnegative seconds. Read per-task INFO from FCode v2 and later. Preserve the original job total independently, as setup and return moves may fall outside the layer blocks. For local paths, associate each emitted layer's final movement with the existing cumulative timeline, including all its repeats. Omit layers with no records. For FCode v1, `helpers/fcode/snapshotLegacyLayers.ts` records active-canvas output order and power, resolving temporary selection groups on a copy. Require a matching sequence of power limits. Estimate each layer's share of total time from its physical travel distances and feeds, including the final trip home in the last layer. Promark GCode lacks reliable layer boundaries and keeps its total only.

## Performance and packaging

Reuse the existing task for the breakdown. For files over 1 MiB, requests from Design use the preview worker with a ten-second fallback to total only. Transfer only one boundary per local layer alongside the existing data. Do no work proportional to the number of movements during hover or playback. Regenerate the worker revision using the existing WASM bundle.

## Rollout

Ship the two editor entry points, data adapters, UI and translations together. No preference or migration.

## Open decisions

1. ~~Should missing layer times be approximated by dividing the total evenly?~~ No. Use only supported timing data (2026-12-18).

## Risks and follow-ups

Older formats and third-party task files can lack layer identities. Preserve total-only results when the mapping is ambiguous. Check theme contrast, small screens, multi-canvas display names and scroll interaction.

## Test plan

1. Run CanvasesPanel, ConfigPanel and existing Workshop tests. Exercise the compact chooser.
2. Run estimate button, context and export tests, including same-duration replacements and stale completions.
3. Verify the timeline against known records, mixed artwork and repeats. Exercise the disclosure, keyboard controls, dark theme and actual browser simulation.
4. Run task parsing and preview regressions with invalid and missing metadata, verify worker revision and run lint.

On 2026-12-18, all 882 tests and 39 snapshots in 77 targeted suites passed in band. The development web build, packaged SVG worker revision check and workspace lint passed. Core and web type checks returned the same diagnostics as HEAD. Hardware execution was outside the test plan.

Chrome with a local FLUXGhost instance produced identical Design and Paths rows for a three-layer Beambox II document and a nine-layer beamo document with all nine objects selected. The selection survived the estimate. Opening Check cutouts from the first canvas while editing the second switched back to the first. With all WebSockets blocked, the dark-theme Paths view showed the three local layer estimates.
