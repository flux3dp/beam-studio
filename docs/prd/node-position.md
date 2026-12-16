# Position a single straight node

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

Show one coordinate editor for a selected node. Use the [two-axis draft](path-node-edits.md) for a supported standalone outline. On desktop, a straight node on an eligible mixed path may also be edited one axis at a time. Multiple selection uses shared X and Y fields for alignment. Leave curve handles and corner-model geometry alone.

## Background and current state

Single-node editing provides handles and node types. Whole-object coordinates affect all points.

## Goals and non-goals

Keep the existing workflow available. The new control is optional. No changes to saved file formats, machine commands or global shortcuts.

## Scenarios and acceptance criteria

Edit a notched path. Select the corner at 140,96 mm. Enter Y = 98, leaving X and all other nodes unchanged. Preserve closure, rotation pivot and layer. Escape cancels. Undo once restores the old value. Check inches and rotation. Multiple points show the original pair readout. Reject stale or singular geometry.

## Must not change

- PathEditPanel.tsx — RightPanel retains pair readouts and existing keyboard actions.
- pathActions.ts — svgCanvas callers keep moveNode, drag and transform behavior.
- PathEditPanel.module.scss — desktop controls fit the scrollable panel. Mobile action sizing stays unchanged.
- app/lang and interfaces/ILang.ts — all locale consumers retain existing wording and interpolation parameters.

## Design and data contracts

Transform the node through the canvas matrix, replace one axis and invert. Update the explicit closing endpoint together with its initial M. Commit one reversible attribute change. Test rotation, stale inputs, unchanged values and closure.

## Rollout and risks

Ship as an additive control in the existing editor. Check small desktop panels, keyboard focus and localized text. No migration or new service required.

## Open decisions

1. Native desktop validation remains separate from local Web verification.

## Verification on 2026-12-16

Local Web moved Y from 96 to 98 mm, cancelled a second draft and restored Y with Undo. A rotated matrix, a singular transform, a stale point and a closed start are covered by pathActions.spec.ts.

## Test plan

Use focused Jest cases for the data and negative cases above. Reproduce the main scenario in the local Web editor and inspect the document or output before and after the action.
