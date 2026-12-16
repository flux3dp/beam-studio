# Cutting layers without vector strokes

| Field | Value |
|---|---|
| Status | Second batch |
| Author | Codex |
| Created | 2026-12-14 |
| Target product | Beam Studio desktop and web |
| Owner area | Start job preflight |
| Related code | `packages/core/src/web/helpers/layer/check-cut-layer-fill.ts`, `packages/core/src/web/app/actions/beambox/export/GoButton/handleExportAlerts.ts` |

## Summary

On Start, list all active cutting layers that only have engraving artwork. Offer Cancel first and require a deliberate choice to proceed.

## Background and current state

Case #76992 includes filled artwork without cutting strokes. A legacy document can lack the material key, so intent cannot be reconstructed from its appearance alone. In `check-cut-layer-fill.ts` the existing optional reminder describes longer processing for filled artwork even if there is no cutting stroke at all. It also runs when a preset is chosen.

## Goals and non-goals

Help a user notice the difference before sending a job. Do not trace, create or modify strokes, infer intent from speed, power or a free-form name, or promise a particular physical result.

## Scenarios and acceptance criteria

1. Draw a filled rectangle or import a bitmap, select a built-in cutting or kiss-cut preset, then press Start. Even after dismissing the old reminder permanently, a warning identifies the layer and suggests a stroke without fill or tracing. Enter, Escape and closing cancel. Continue proceeds to the next check.
2. Give two such layers different names and add a third with both a vector stroke and a fill. Start shows one warning listing the first two. With just the third layer, only the original optional reminder applies.
3. Test a nested group, a referenced symbol with a bitmap cache, a wireframe vector and a clip definition. Only the drawn artwork counts. A stroke inside a group with hidden or collapsed visibility must not suppress the missing-vector warning. A hidden, non-repeated, reference, print or empty layer must never trigger the new warning.
4. Use a normal engraving preset or an unlabeled legacy project. No warning until the user selects a cutting preset or explicitly enables merging shared edges on that layer.

## Must not change

- `helpers/layer/check-cut-layer-fill.ts` — ConfigPanel and MaterialPicker/applyMaterialPreset retain the existing preset selection reminder and opt-out. The existing shape and white-fill rules remain available.
- `app/actions/beambox/export/GoButton/handleExportAlerts.ts` — handleExportClick still stops immediately on false. Preserve power, work-area, focus, feeder, lens and speed checks in order.
- `app/svgedit/commonLine/eligibility.ts` — job preparation and preflight agree about disabled output layers. Kerf disables merging only. It does not cancel a cutting preset.
- `app/lang/*.ts`, `interfaces/ILang.ts` — existing callers, translation keys, placeholders and the older warning remain unchanged.

## Design and data contracts

Inspect the active canvas at Start. Read the existing layer configuration and SVG presentation. Follow local references with cycle protection. Distinguish painted bitmaps and fills from stroke-only shapes. Exclude non-rendering definitions. Treat an explicit choice to merge shared edges as cut intent. Use the existing alert buttons and return a boolean. No new persisted preference, telemetry, server call or document migration.

## Performance and rollout

Only inspect relevant layers. Short-circuit on a usable stroke when checking for missing vectors. Ship with the second batch and no engine dependency.

## Open decisions

1. Custom material types need an explicit cut or engrave field before unlabeled presets can be classified reliably.

## Risks and follow-ups

The check runs on the design before clipping, fonts and conversion. Stroke appearance alone cannot prove that the final toolpath survives clipping or that material will separate. Preserve the preview as the final way to inspect the job.

## Test plan

Map cases 1 and 2 to GoButton/handleExportAlerts.spec.ts, cases 1–4 to helpers/layer/check-cut-layer-fill.spec.ts. Validate the legacy artwork without sending it to a machine.

Offline Chrome verification on 2026-12-14 used the original BEAM and AI files from #76992. Both opened with three visible layers and no preset keys. Neither showed a warning on appearance alone. Assigning the built-in cutting preset identified all three layers in a single warning. Cancel had focus and Escape returned false. The AI file retained its separate work-area warning ahead of this check. No device was connected.

For the Start → Continue path, use a numeric ID or an ID containing a colon on a referenced symbol. The next speed check must resolve both href forms without interpreting the ID as a CSS selector. It restores bitmap previews even if reading a vector fails. A move-only path, zero-length line, degenerate rectangle or single-point polyline alongside a bitmap cannot count as a usable stroke.
