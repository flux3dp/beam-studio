# Common-line cutting

| Field | Value |
|---|---|
| Status | Implemented and verified offline on 2026-12-14 |
| Author | Codex |
| Created | 2026-12-14 |
| Target product | Beam Studio desktop and web |
| Owner area | Layer settings, prepared SVG and vector simulation |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/ConfigPanel/AdvancedBlock.tsx`, `app/svgedit/svgcanvas.ts`, `app/components/beambox/PathPreview/localVectors.ts`, `helpers/layer/layer-config-helper.ts` |
| Companion PRDs | [Kerf](layer-kerf.md), [Dashes](dashed-lines.md) |

## Summary

Offer **Merge shared edges** on individual laser layers. With it enabled, overlapping portions of solid, straight cut strokes run once per layer pass. The design and editable shapes remain intact. The default is off.

## Background and current state

Paths below are relative to `packages/core/src/web/` unless specified. Case #79712 has 40 adjacent 70 × 20 mm rectangles. Cutting all outlines travels 7,200 mm per pass. Their 66 shared edges account for 3,120 mm of duplicate travel. These numbers exclude rapid moves and all text. The unavailable font prevents verifying the complete document.

`app/actions/beambox/export-funcs.ts` and `export-funcs-swiftray.ts` request `getSvgString({ expandDashes: true, … })`. The job branch of `app/svgedit/svgcanvas.ts` runs kerf, dash and bitmap preparation. `app/components/beambox/PathPreview/localVectors.ts` builds a separate active-canvas copy for simulation. Both need the same treatment. The existing `ScoreOnlyBlock.tsx` in ConfigPanel demonstrates history and deferred edits.

## Goals and non-goals

Reduce duplicate exposure without changing the design. Preserve per-layer passes, ordering of objects and unrelated artwork. No automatic cleanup, snapping, gap closing, path reordering, kerf calculation, curve approximation, material preset changes or backend protocol additions. A job can contain both merged and deliberately repeated cuts on separate layers. There is no way to infer intent for two identical strokes within an enabled layer.

## Scenarios

1. A sign maker lays out adjacent rectangular tags, then checks the job and its time estimate.
2. A designer deliberately doubles part of a cut or sets multiple passes.
3. Imported straight outlines meet at different angles, have different tessellation or overlap only in part.
4. A project combines artwork, groups and different operations or canvases.
5. A user reopens, edits or duplicates a project after turning the option on.
6. A very large or unsupported document must retain its geometry.

## Acceptance criteria

1. Create a 4-column × 10-row edge-to-edge grid of 70 × 20 mm unfilled rectangles. With the switch off, verify 7,200 mm. Open the laser layer's Advanced section and turn on **Merge shared edges**. Inspect Paths and the prepared SVG for either job engine. Expect 4,080 mm of cut travel, including every interior divider once and all exterior segments. Recalculate time after toggling. Travel and acceleration may prevent a proportional reduction in total duration. All 40 rectangles must remain individually editable.
2. Place coincident straight strokes in one layer. With Repeat set to 2 and the switch on, one copy runs per pass. The hint warns that intentional duplicates also merge. Disable it or separate the strokes onto independent layers to retain both. With nonzero layer kerf the option is inactive and existing kerf rules, including rejection of touching contours, apply.
3. Overlap intervals 3–7 and 10–0 mm on the same line. Verify total travel of 10 mm with no bridging move across an already covered interval. Repeat after rotating, reflecting or scaling a group. Verify reversed, nested, triple and split overlaps. Crossing lines, endpoint contact, gaps and distinct parallel strokes remain unchanged.
4. Add filled, rounded, dashed, mixed-curve, clipped, referenced, hidden and bitmap elements. Their original processing continues and they cannot suppress a cut. Place a transparent line before a coincident opaque line. Test RGB and HSL with an alpha component, mixed colours and padded attribute values. The opaque line must survive. Only enabled visible ordinary laser layers on the requested canvas participate. Never merge across layers, even with identical parameters. Ignore printing, UV, Promark, reference, zero-repeat and inner engraving work.
5. Toggle two compatible layers from desktop or mobile and undo in one step. A deferred panel edit writes only on Save. Mixed modules cannot be toggled together. Save and reopen a project, duplicate a layer and verify its switch and original shapes. Turn it off and restore full travel. Legacy files remain off.
6. Exceed a per-layer work limit. That whole layer must retain its unmerged geometry. Malformed or unsupported shapes must never lose any part as a side effect of handling a neighbour.

## Must not change

- `interfaces/ILayerConfig.d.ts` and `helpers/layer/layer-config-helper.ts` → layer creation and duplication — preserve old defaults, module settings and all pre-existing values.
- Same helpers → ConfigPanel store and history — retain multi-selection, staged edits, preset names and estimate invalidation.
- `app/svgedit/text/paramsLabel.ts` → label editor and generated text — leave available keys, existing order and units intact.
- `packages/core/public/js/lib/svgeditor/sanitize.js` → project opening — allow the new setting on groups only and preserve the existing whitelist.
- `app/components/beambox/RightPanel/ConfigPanel/AdvancedBlock.tsx` → desktop, mobile and modal panels — leave existing kerf, score, printing and special-model controls intact.
- `app/lang/*.ts` and `interfaces/ILang.ts` → settings panel — supply a localized label and warning without changing other translations.
- `app/svgedit/kerf/jobScene.ts` → serialization and simulation — reuse only a detached copy created for common lines, preserving kerf errors, per-layer isolation and full precision.
- `app/svgedit/svgcanvas.ts` → Ghost job and estimate generation — leave inactive jobs, repeat counts, bounds, kerf and dash handling intact.
- `app/actions/beambox/export-funcs-swiftray.ts` → task and framing preparation — defer clipping for jobs with enabled merging. Preserve ordinary clip preparation, cleanup and existing kerf, bitmap and dash conditions.
- `app/svgedit/svgcanvas.ts` → Swiftray jobs and estimates — preserve bitmap and clipping preparation and produce the same straight geometry as Ghost.
- Same serializer → save, autosave, clipboard and SVG export — serialize all original shapes and transforms.
- `app/components/beambox/PathPreview/localVectors.ts` → PathPreview — preserve cancellation, worker ordering, repeat values, supported job checks and simulation fallback.
- `helpers/layer/check-cut-layer-fill.ts` → Start — share the layer eligibility rules. Kerf disables common-line intent, leaving explicit cutting presets active.
- Colocated specs for panel, layer helpers and simulation — keep previous assertions for unrelated functionality.

## Design

Run a single helper before kerf and dash processing in the two job preparation paths. Only clone the source when the option applies. Prune to the requested canvas. Leave symbol definitions, references and referenced targets alone. Walk ordinary groups and inherit editor paint and transforms. Accept unfilled straight lines, sharp rectangles, polygons, polylines and paths composed exclusively of move, line, horizontal, vertical and close commands. Skip entire paths with curves. Reject unsupported paint effects, SVG units or transforms conservatively.

Compare in bed space using the affine transform chain. Index straight strokes by direction and offset and verify collinearity numerically before subtracting positive-length interval overlaps. Never quantize output coordinates to a spatial grid. Interpolate retained spans on the original local segment. Keep untouched elements, emit disconnected portions as independent moves on a replacement path and remove only completely covered geometry from the job. Keep the parent, attributes and transforms. Plan changes for the entire layer before applying them.

## Data contracts

`data-common-line="1"` on a layer group enables merging. Zero or absent means off. The config key is `commonLine`, a time-related boolean independent of presets. Job copies consume the flag. One mm is ten SVG units. The collinearity check permits only floating-point noise, at most 0.00001 SVG unit perpendicular separation. No gap is bridged. Layer repeat, speed and power remain the engine's responsibility.

## Performance and packaging

No new dependencies. Reuse the existing transform and shape readers, Paper.js and svg-pathdata. Limit a layer to 30,000 nodes, 60 nesting levels, 100,000 edges and 8 MiB of path data measured in JS string units, with at most 512,000 units per shape. Group by dominant axis, slope rounded to 10 decimals and intercept rounded to six. Verify both endpoints against the indexed line. Bucket boundaries may leave a near-duplicate intact. Sort intervals within each line to avoid pairwise checks for grids or identical copies. Leave an over-budget layer unmodified. The default-off path avoids geometry traversal.

## Rollout

1. Add the disabled-by-default, localized, persisted control and tests.
2. Integrate shared preparation with both job paths and verify the anonymous rectangle grid.
3. Validate representative outputs offline before production rollout. No firmware change.

## Open decisions

1. Should a later version highlight merged edges individually or offer per-object exceptions? This release uses the per-layer switch and existing path simulation.

## Risks and follow-ups

Opening contours may affect downstream path ordering and rapid travel. Review Paths before sending. A cut shared by two parts removes material on both sides. Separate layers or disable merging when duplicates are intentional or compensation matters. Shared symbol instances, styled or clipped geometry and curves may still cut twice. This feature targets normalized editor SVG, without an external CSS cascade. Very large scenes may fall back to unmerged geometry.

## Test plan

- Scenarios 1–4 and 6 — generated fixtures in `app/svgedit/commonLine/`, asserting lengths, coordinates, active canvas, exclusion cases and source immutability. Include a dense duplicate case.
- Scenarios 1–2 — verify worker simulation input and repeat in `PathPreview/localVectors.spec.ts`. Exercise existing job, kerf, dash and time-estimation suites in band.
- Scenario 5 — ConfigPanel tests, layer helper round trip, whitelist check and label regression tests. Verify saved SVG contains editable shapes and the setting.
- Use synthetic geometry in the repository. No customer files, uploaded jobs or hardware runs.

### Offline results

On 2026-12-14 all 220 tests across 12 targeted Jest suites passed with `--runInBand`, including XML reopening through the shipping sanitizer. Targeted ESLint passed. The local Swiftray analyzer processed the original rectangle layer after detached common-line preparation. The analyzer ran offscreen for fbb1b with path reordering disabled. All 40 shapes remained active with unchanged bounds, no skipped strokes and 160 → 94 marked segments. At 10 mm/s the estimate went from 732.22 to 416.93 seconds. Cut length changed from 7,200 to 4,080 mm for one pass and 14,400 to 8,160 mm for two. The text and other artwork were excluded. The check does not cover hardware, actual elapsed time, or the full source document.

An offline Chrome import of #79712 also verified 160 → 94 → 160 segments when switching the option on and back off. All 40 editable shapes remained and the project serializer retained the opt-in flag. An unpainted or transparent stroke must never cover another cut. Shape defaults follow SVG defaults unless the object inherits explicit editor paint.
