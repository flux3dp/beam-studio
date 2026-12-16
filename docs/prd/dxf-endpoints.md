# Check DXF polyline endpoints

| Field | Value |
| --- | --- |
| Status | Implemented and verified on localhost Web. Native desktop verification pending |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Electron, desktop layout |
| Owner area | DXF import |
| Related code | app/svgedit/operations/import/importDxf.ts, app/components/dialogs/DxfUnitDialog/index.tsx |

Paths are relative to `packages/core/src/web/` except for `apps/`.

## Summary

Inspect source endpoints without changing geometry. Limit inspection to visible top-level, planar, straight LWPOLYLINE records. Exclude blocks, hidden and curved entities.

## Background and current state

The unit picker reports width and height. A closed rectangle and a nearly closed rectangle can have identical extents.

## Goals and non-goals

Keep the existing workflow available. The new control is optional. No changes to saved file formats, machine commands or global shortcuts.

## Scenarios and acceptance criteria

Open DXF → Drawing units → Check endpoints. Import closed, 0.20 and 2.00 mm gap specimens with identical 80 × 40 mm bounds. Expect a closed flag, 0.20 mm and 2.00 mm respectively. Select a row and enlarge the endpoints. Change units to cm and expect 2.00 mm for the smaller gap. A coincident pair without the closed flag remains open. Invalid scale hides stale distances. Ignore and import must produce identical paths.

## Must not change

- importDxf.ts — import and drop callers keep the unit scale, text inclusion, centerline, cancellation and final conversion paths.
- DxfUnitDialog/index.tsx — dialog-caller keeps its original selection payload. Existing measurements stay available when there are no eligible records.
- DxfUnitDialog/index.module.scss — existing controls retain their width, focus order and error state.
- app/lang and interfaces/ILang.ts — all locale consumers retain existing wording and interpolation parameters.

## Design and data contracts

Read parsed entity flags and source vertices. Render a bounded SVG overview with a focused view and layer identifier. Display skipped scope. Do not infer intent or repair gaps. Test mixed layers, zero gaps, small positive gaps, unit changes and closed paths.

## Rollout and risks

Ship as an additive control in the existing editor. Check small desktop panels, keyboard focus and localized text. No migration or new service required.

## Open decisions

1. Native desktop validation remains separate from local Web verification.

## Verification on 2026-12-16

Local Web retained 240, 239.8 and 238 mm of linework after inspection of the three 80 × 40 mm drawings. Unit changes updated the displayed gap. A source with coincident endpoints and no closed flag remains open.

## Test plan

Use focused Jest cases for the data and negative cases above. Reproduce the main scenario in the local Web editor and inspect the document or output before and after the action.
