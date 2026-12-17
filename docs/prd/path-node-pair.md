# Two selected path nodes

| Field | Value |
|---|---|
| Status | Implemented, verified with Jest and local Web |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Desktop |
| Owner area | 2D path editor |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/PathEditPanel.tsx`, `packages/core/src/web/app/svgedit/path/{Path,selectedPair}.ts`, `packages/core/src/web/app/svgedit/operations/pathActions.ts` |

## Summary

Show the straight-line distance between two selected nodes. When they bound one cubic Bézier segment, let the user replace just that segment with a straight line.

## Background and current state

`PathEditPanel.tsx` already resolves the selected point indices through `nodePoints`. `pathActions.ts` calls `Path.stripCurvesAtNode` on Sharp. It intentionally operates on both sides of each node. `Path.init` shares the first node with an explicit closing segment, so numerical proximity of indices alone cannot identify an edge.

## Goals and non-goals

Keep the selection gestures and panel. Measure the chord in document units and preserve the neighboring segment when straightening. No new mode, length along a curve, drawing annotation or per-segment keyboard shortcut.

## Scenarios and acceptance criteria

1. Edit a 40 × 30 mm rectangle. Select opposite corners. The panel shows 50.00 mm, or 1.9685 in with inch units. Panning, view zoom, translation and rotation leave the length unchanged. Scaling the parent group changes it. Clearing selection, selecting a control handle or leaving editing hides the measurement. Measurement creates no history.
2. Edit a path with two successive cubic curves and 20 mm between the first pair of nodes. Select those two in either order. Straighten segment changes M C C to M L C. Keep both endpoints selected, both handles on the second curve intact and all three node positions fixed. Undo restores the curve, handle linkage and geometry. Redo restores the straight edge.
3. On a closed path with a cubic returning to the start, select its two endpoints. Only the return edge changes and the contour stays closed. On a two-node closed path with two possible edges, a line, a quadratic, an arc, a non-adjacent pair or a parameterized corner path, omit the action. Reject a stale selection or replaced path without changing history.

## Must not change

- `PathEditPanel.tsx` and its SCSS via `RightPanel.tsx` — keep existing desktop and mobile controls, Done and keyboard focus handling.
- `pathActions.ts` via `PathEditPanel.tsx` — Sharp, Round, Connect, Extend and Disconnect keep their existing scope.
- `pathActions.ts` via `app/svgedit/svgcanvas.ts` — keep drawing, inserting points on the outline, undo and redo and all existing actions.
- `app/lang/*.ts` and `interfaces/ILang.ts` via `useI18n` — add labels under `path_edit_panel`, preserve existing keys and placeholders.

## Design

Resolve the two live nodes and inspect both directed outgoing edges. Offer the operation only for a unique cubic. Measure the node delta with the linear part of `matrixToCanvas` from `app/svgedit/text/curve/model.ts`. Convert canvas units to physical units only for display. Recheck the active segment on click. Save a single element change and refresh the grips through existing node editing.

## Data contracts

Use the existing absolute segment list and existing `d` and `data-nodeTypes` attributes. Preserve quadratic control metadata and other segments. No new saved attributes.

## Performance and packaging

Resolve adjacency in constant time. Traverse ancestors for the two-point measurement. Serialize the path only on an edit. No new dependencies.

## Rollout

Ship measurement and straightening with their localized labels and tests together.

## Open decisions

1. ~~Separate segment tool~~ Resolved 2026-12-16. Reuse ordinary two-node selection.

## Risks and follow-ups

A closed path can have two edges between a pair. Conservatively omit the action for any ambiguity. Defer operations on parameterized corners.

## Test plan

Use the panel suite for distance, units and action visibility. Use the path action suite with the editor's segment-list implementation for geometry, closing edges, stale state and history. Keep Sharp and editing gesture tests passing. Local Web verification on 2026-12-16 measured 20.00 mm on the first of two cubics and 50.00 mm on the rectangle diagonal. The first cubic changed to a line, the second retained both handles, and undo and redo reproduced the original and edited path data.
