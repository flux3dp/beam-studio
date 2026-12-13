# Per-layer kerf compensation

| Field | Value |
|---|---|
| Status | Implemented and verified offline in Chrome and Jest on 2026-12-13 |
| Author | Codex |
| Created | 2026-12-13 |
| Target product | Beam Studio desktop and web |
| Owner area | Layer settings, prepared SVG, vector preview |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/ConfigPanel/AdvancedBlock.tsx`, `app/svgedit/kerf/jobScene.ts`, `app/svgedit/kerf/geometry.ts`, `app/svgedit/svgcanvas.ts`, `app/components/beambox/PathPreview/localVectors.ts`, `helpers/layer/layer-config-helper.ts` |
| Companion | [SVG preprocessing](svg-preprocessing-v2.md) |

## Summary

A layer can specify the full width of material removed by a cut, in mm. Generate the compensated outline on the temporary job scene. The design dimensions and editable original stay intact. Zero is the default.

## Background and current state

Paths in this document are relative to `packages/core/src/web/` unless specified. `app/actions/beambox/export-funcs.ts:130–137` and `export-funcs-swiftray.ts:96–101` ask the SVG serializer to build a job with `expandDashes`. `app/svgedit/svgcanvas.ts:1439–1454` currently expands dashes before bitmap and optional clipping preparation. Local simulation in `app/components/beambox/PathPreview/localVectors.ts` makes its own active-canvas copy and restores the actual vectors behind symbol display caches. `app/svgedit/dashes/geometry.ts` provides Paper.js paths and affine transforms. The project already bundles JS Clipper in `helpers/clipper/clipper_unminified.js`.

## Goals and non-goals

Use the same compensated geometry for both path engines and vector simulation. Expose the parameter on ordinary laser layers in Advanced, including mobile and deferred editing. Keep bitmap, filled artwork, open strokes, printing, UV, Promark, inner engraving and machine settings independent. Kerf is a layer-specific adjustment. Material presets do not supply or reset it. Project generation and file import do not automatically choose a width.

## Scenarios and acceptance criteria

1. Open a laser layer's Advanced settings. Enter 0.20 mm for an unfilled 20 × 10 mm closed rectangle. Both job preparation and vector preview must produce 20.20 × 10.20 mm. Changing back to zero restores the original job. Save, reopen and verify the design is still 20 × 10 mm and the layer retains the requested width.
2. Put a 4 mm hole inside the rectangle. Its compensated span is 3.80 mm regardless of winding. An island inside that hole expands. Containment applies between separate objects on the same layer. Separate layers use independent widths.
3. Transform a group with rotation, reflection or nonuniform scale. Reuse the same symbol at two scales. The normal distance remains 0.10 mm in bed space in every instance. Original definitions, other instances and inactive canvases stay unchanged.
4. Add an open line, a filled outline, an image and a closed dashed stroke. Preserve the first three. Offset the complete closed stroke before segmenting its dash pattern. Leave printing, full-color, disabled and hidden layers unchanged.
5. For ambiguous self-crossings, intersecting contours, collapsed holes, loss of topology or an unsupported vector reference, stop preparation with a localized error. Do not send an uncompensated or partial result. Retain the original geometry and allow the user to lower the width or correct the artwork.
6. Edit multiple compatible laser layers in the desktop or mobile panel. One undo restores all previous values. Mixed module selections must not write to print layers. Cancel a modal edit without writing, then reopen and save. Show values in mm on parameter labels.
7. Generate a box with a positive compensation radius. Setting a positive layer width on that kit must stop the job with instructions to set the layer to zero or regenerate without generator compensation. A zero radius or zero layer width must allow the other adjustment.
8. Enter vector simulation with a compensated shape. The size shows up to three decimal places without trailing zeros. The machine task preview retains its existing whole-mm ceiling. A failed local calculation returns to 3D with one specific message. A failed machine job exits Paths with no duplicate generic warning.

- Place a closed cut at the bed edge and enable 0.2 mm kerf. Go must count the object once when compensation crosses the edge, even within a group. Zero kerf preserves edge contact.

## Must not change

- `checkObjectsOutsideWorkarea.ts` → `handleExportAlerts.ts` — preserve nominal warnings and active-layer filtering. `kerf/jobScene.ts` → serializer and local paths — retain identical offset points and error handling.

- `interfaces/ILayerConfig.d.ts` and `helpers/layer/layer-config-helper.ts` used by layer creation and duplication — older documents read as zero, duplicating a layer copies its value.
- ConfigPanel and NumberBlock using these helpers — maintain history, deferred writes and preset names. Invalidate time estimates on width edits.
- `app/components/beambox/RightPanel/ConfigPanel/AdvancedBlock.tsx` used by the desktop, mobile and modal panels — existing laser settings remain available. Leave printing, Promark and UV controls intact.
- `app/svgedit/text/paramsLabel.ts` used by parameter text and its settings — existing label selections retain order and units.
- `app/components/dialogs/MaterialTestGeneratorPanel/TableSettingForm.tsx` used by material and inner engraving tests — retain the previous axis order, choices and translations. Type the label map against the existing table axes so new panel fields do not become axes.
- `app/svgedit/svgcanvas.ts` used by Ghost and Swiftray job serialization — use identical compensated outlines once. Expand the temporary layer bounding box to cover new extents, retaining raster and open-path bounds.
- Save, autosave, SVG export and clipboard callers of the serializer — keep the editable geometry.
- `app/svgedit/dashes/jobScene.ts` used by job generation and vector simulation — preserve segmentation, units, phase and symbol ID rewriting. Only reuse a caller-provided detached copy on the explicit kerf path.
- Generated scenes using the dash helper — unchanged behavior and no implicit layer width.
- `app/actions/beambox/export-funcs.ts` used by Ghost jobs and Beam Easy — restore temporary edits and stop before upload on kerf failure. Generated calibration scenes still bypass canvas processing.
- `app/actions/beambox/export-funcs-swiftray.ts` used by task generation — retain existing non-kerf error handling and cleanup, withhold upload on kerf failure and defer clipping for compensated scenes. Promark framing remains independent.
- `app/components/beambox/PathPreview/localVectors.ts` used by `PathPreview.tsx` — preserve cancellation, unsupported-job rejection, timings, order and repeats.
- `app/components/beambox/PathPreview/PathPreview.tsx` used by the preview tabs — leave task dimensions, playback and send controls intact. Show a kerf error only once even when caught by the exporter first.
- `app/components/beambox/SvgEditor/TimeEstimationButton.tsx` used by the editor — return to idle after a kerf rejection with no duplicate generic alert. Keep cancellation and unrelated errors unchanged.
- `packages/core/public/js/lib/svgeditor/sanitize.js` used by file opening — retain `data-kerf` on layer groups. No new shape attributes.
- `app/lang/en.ts`, `app/lang/zh-tw.ts` and `interfaces/ILang.ts` used by the panel and the two preview paths — use optional localized labels with English fallback.

## Design

Clone only for an eligible nonzero layer. Prune other canvases. Traverse visible unfilled geometry and local references in the temporary scene. Resolve every shape in bed coordinates, using 10 canvas units per mm. Flatten curves with a bounded bed-space tolerance and use integer JS Clipper offsets. Test boundaries before and after offset and require containment to survive. Depth parity determines the sign. Restore the original winding and map the result back to the local coordinate system. Keep untouched geometry, transforms, style, layer settings and IDs where possible. Dashes, optional clipping and bitmap processing remain downstream. Shared symbol definitions must never be changed in-place.

## Data contract

`data-kerf` is the full width in mm on the layer group. The input uses 0–100 mm, 0.01 mm steps and three decimal places even under inch preferences. The absent value is zero. The internal offset is `width × 10 / 2` canvas units, negated at odd depth. The prepared copy consumes the setting and delivers ordinary paths. The box generator's `data-box-kit` version 1 `radius` is checked through `helpers/boxgen/boxKitData.ts`. A positive radius together with a nonzero width blocks preparation. No new backend behavior or machine command is requested.

## Performance and packaging

Use the bundled JavaScript Clipper and Paper.js. A document with no enabled kerf returns the original scene. Flatten in bed coordinates with a 0.01 canvas unit flatness target, then scale to 1,000 integers per canvas unit. Use a miter limit of 4. A layer is limited to 3,000 rings, 100,000 edges, 30,000 visited elements, 60 levels of nesting and 8 MiB of path data counted in JS string units. Sweep segment bounds and limit candidate work before invoking containment or offset operations. Abort over-limit jobs with the unsupported-geometry message.

## Rollout and open decisions

1. Add persisted fields, controls, parameter units and localization.
2. Test the detached geometry, error behavior and both serialization entry points.
3. Validate representative scenes in the editor. Keep the default at zero.

Open decision 1. Should a future release offer a separate manual direction per object for non-nested parts? This version uses even/odd containment on each laser layer.

## Risks and follow-ups

Only explicitly closed contours on the same layer determine nesting. A separately drawn inner part is treated as a hole, so place independent parts on separate layers. Flattening approximates curves. Extremely tight corners or channels can lose detail. Reject self-crossings, touching or crossing rings, collapsed or split holes and changed containment. Masks, clipping on a closed cut, unsupported filters, CSS transforms, singular transforms, missing references and symbols requiring viewBox placement stop preparation. This operates on normalized editor paint attributes, inline styles and inherited group properties. It does not evaluate an external CSS cascade. Older generator output lacking kit metadata cannot be recognized as pre-compensated.

## Test plan

Test edge contact and grouping in checkObjectsOutsideWorkarea with real offsets.

Scenarios 1–5 and 7 use `app/svgedit/kerf/jobScene.spec.ts` and the existing dash suite. Scenarios 1 and 6 use the AdvancedBlock, NumberBlock, paramsLabel and layer-config-helper suites. Scenarios 5 and 8 use the localVectors, PathPreview, export-funcs and TimeEstimationButton suites. The material test generator panel and table suites cover the unchanged axis selector. On 2026-12-13, 12 targeted Jest suites passed all 177 tests with `--runInBand`.

In local Chrome with all WebSockets blocked, entered 0.2 mm in the Traditional Chinese advanced panel, undid to 0, redid to 0.2, downloaded a .beam file and reopened it. The original 100 × 60 mm rectangle and 20 × 20 mm hole retained their dimensions. The temporary job SVG before and after reload and the simulation worker input before reload agreed on 100.2 × 60.2 mm and 19.8 × 19.8 mm. The simulation panel displayed 100.2 × 60.2 mm. A positive kit radius and a separate collapsing hole each produced one localized error. The mocked Ghost failure test confirmed zero uploads and cleanup. Physical output and backend-generated machine code remain untested.
