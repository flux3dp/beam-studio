# Layer output summary

| Field | Value |
| --- | --- |
| Status | Implemented and verified on local Web. Native desktop verification pending |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio desktop and web, 2D design |
| Owner area | Layers panel and output checks |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/LayerPanel.tsx`, `packages/core/src/web/app/components/beambox/RightPanel/LayerPanel/OutputReview/`, `packages/core/src/web/app/actions/beambox/export/GoButton/checkObjectsOutsideWorkarea.ts`, `packages/core/src/web/helpers/layer/check-cut-layer-fill.ts` |

## Summary

Open Output summary next to New Layer to compare the active canvas’s layer settings before starting a job. This read-only view estimates inclusion and helps locate issues offline. Path Preview remains the place to inspect generated paths.

## Background and current state

`RightPanel/LayerPanel/LayerList.tsx` lists layers top first. `RightPanel/ConfigPanel/ConfigPanel.tsx` edits the selection. The existing Go checks in `app/actions/beambox/export/GoButton/handleExportAlerts.ts` count off-bed objects and identify cut layers missing vectors. Starting a job solely to find these issues would require a device.

## Goals and non-goals

Compare per-layer power, speed and passes even when objects are selected. Identify excluded and uncertain layers, retaining the original layer order. No job action, new output step, parameter editing, preview entry point, machine-order prediction or new file data.

## Scenarios and acceptance criteria

1. In Layers on a flat laser design create two layers with distinct settings, lock one and open Output summary. The current canvas name, layer names in panel order, parameters in the current units and expected inclusion appear. Locking alone does not suppress output. Escape or the back button restores the ordinary list and focus. Opening and closing preserve the list size, selection, document and undo history.
2. Hide a layer, set another to zero passes, include a reference and an empty layer. See each exclusion reason and the stored settings. A visible printer, full-color, disabled or unknown module, zero laser power or invalid settings cannot be confirmed. A printer's retained laser power cannot be shown as its print power. A legacy reference flag that disagrees with the editor's reference setting is unconfirmed. Click a layer name or use View layer to focus a name without selecting, unlocking or showing the layer.
3. Place a rectangle across the work area edge and a second on the edge. Only the first has a locate action. A transformed group counts once, including when kerf also crosses the edge. Locate pans and briefly marks the target, including locked targets, without SVG edits. For several offending objects in one layer, repeated clicks step through them. A known cutting preset containing fill alone warns on its row. Adding a visible stroke removes that warning.
4. Move an object, change settings, undo or switch to a second canvas with a duplicate layer label. The old targets disappear and the new scope is checked. A temporary multi-selection preserves known layer ownership, suspends affected geometry checks and never ungroups artwork. Unknown ownership or unreadable geometry must not imply a clean check.
5. Mobile, preview, symbol editing, rotary, curve, inner engraving, passthrough and auto feeder modes do not offer this check. Entering an unsupported mode withdraws the summary. A busy output cannot be inspected. Starting a job or preview never requires a visit here.

## Must not change

Shared paths below are relative to `packages/core/src/web/`.

- `app/components/beambox/RightPanel/LayerPanel.tsx` and `LayerPanel.module.scss` — `app/widgets/dockable/constants.tsx` retains order hint, add, drag, context actions, split sizing, short-panel scrolling and parameters in the default docked and floating panel.
- The same LayerPanel files — `app/components/beambox/RightPanel/RightPanel.tsx` retains its mobile drawer and gestures.
- `app/actions/beambox/export/GoButton/checkObjectsOutsideWorkarea.ts` — `handleExportAlerts.ts` still calls the synchronous zero-argument counter. Scope, layer eligibility, ignored objects, tolerance, rotation, kerf and warning order stay unchanged.
- `interfaces/ILang.ts` and `app/lang/*.ts` — `helpers/useI18n.ts` and `helpers/i18n.ts` keep every existing key. Only the separate output_review namespace is added in the shared translations change.

## Design and data contracts

The desktop panel starts in its ordinary list. Open a temporary, scrollable summary in the same panel. Each row keeps its live layer identity for focus and the display name for reading. Read settings through `helpers/layer/layer-config-helper.ts` and use the active scope in `app/svgedit/canvases/scope.ts`. Use the existing Go bounds calculation and the missingVectors result of getCutLayerWarnings. No success badge, file field, telemetry, history command, canvas lock or backend request. Location uses a temporary HTML outline outside the SVG. A replacement document invalidates all targets.

## Performance and packaging

Subscribe and inspect only while open. Coalesce edits, yield between batches of objects and cancel pending work when invalidated. Kerf and the cut-layer analysis are synchronous per layer.

## Rollout

Ship the view, shared bounds check and regressions together with translations. Removing the view requires no migration.

## Open decisions

1. ~~Use a separate floating window?~~ 2026-12-16. Use the existing panel to keep the drawing area clear.

## Risks and follow-ups

Machine behavior can differ from estimated inclusion. The summary links the estimate to the current canvas and directs users to Path Preview. Geometry that cannot be measured is flagged. This includes multiline text with blank lines because the editor’s bounding-box routine would temporarily fill those lines. Complex kerf calculations can fall back to nominal bounds as they do for Go.

## Test plan

- Cases 1–4. Jest model, lifecycle and bounds tests, plus the existing layer layout and cut warning suites. Web Cypress exercises the toolbar, exclusion reasons, live changes and read-only location on a local editor.
- Case 5. Jest mode and cancellation checks. Verify Go alert and order suites. Manually check narrow and floating layouts and keyboard focus in desktop builds.
