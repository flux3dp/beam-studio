# Remove one interior line

| Field | Value |
| --- | --- |
| Status | Implemented and verified on localhost Web. Native desktop verification pending |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Electron, desktop layout |
| Owner area | Path editing |
| Related code | app/components/beambox/RightPanel/PathEditPanel.tsx, app/svgedit/operations/pathActions.ts, app/svgedit/path/straightNodes.ts |

Paths are relative to `packages/core/src/web/` except for `apps/`.

## Summary

Expose one removal control per selection. For a standalone outline use [Cut segment](path-node-edits.md) with its confirmation step. For a supported interior edge on an open subpath of a compound outline, use Remove segment. Both support a hover or keyboard focus preview. Keep Delete, Disconnect and Straighten unchanged.

## Background and current state

The inspector reports the chord. Disconnect splits the node but leaves the stroke.

## Goals and non-goals

Keep the existing workflow available. The new control is optional. No changes to saved file formats, machine commands or global shortcuts.

## Scenarios and acceptance criteria

Edit the open path M80 136 L80 68 L220 68 L220 136 in mm. Shift-select the upper two points in either order. Hover or focus Cut segment to highlight just the top edge. Click and confirm to retain one object and two open 68 mm sides. Undo and redo must restore geometry and stacking. For a compound outline, remove an interior segment and verify that every unrelated subpath is unchanged. The compound action rejects closed, curved, outer, zero-length, nonadjacent or stale selections. The standalone action retains its existing endpoint rules.

## Must not change

- PathEditPanel.tsx — RightPanel keeps all existing node actions and mobile gestures.
- pathActions.ts — svgCanvas.pathActions callers retain the existing straighten command, mode checks and history. Keyboard Delete and disconnect keep their original operations.
- PathEditPanel.module.scss — desktop controls fit the scrollable panel. Mobile action sizing stays unchanged.
- app/lang and interfaces/ILang.ts — all locale consumers retain existing wording and interpolation parameters.

## Design and data contracts

The compound action replaces only the selected L with M in the normalized path. Keep the transform and all nodes. The highlight lives outside saved artwork. Test visual selection, exact undo, reversed endpoint order and invalid contours.

## Rollout and risks

Ship as an additive control in the existing editor. Check small desktop panels, keyboard focus and localized text. No migration or new service required.

## Open decisions

1. Native desktop validation remains separate from local Web verification.

## Verification on 2026-12-16

Local Web showed the red preview only while focused and shortened 276 mm to 136 mm. Undo restored 276 mm. The engine tests cover reverse selection, stale segments, zero-length sides and redo.

## Test plan

Use focused Jest cases for the data and negative cases above. Reproduce the main scenario in the local Web editor and inspect the document or output before and after the action.
