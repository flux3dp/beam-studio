# Position a path node

| Field | Value |
| --- | --- |
| Status | Implemented and checked in Web on 2026-12-16. Native desktop verification pending |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Electron |
| Owner area | Path editing |
| Related code | `app/components/beambox/RightPanel/{PathEditPanel,NodeEditControls,PathNodePosition}.tsx`, `app/svgedit/operations/pathActions.ts`, `app/svgedit/path/{straightEdits,straightNodes}.ts` |

Paths are relative to `packages/core/src/web/`.

## Summary

Keep X and Y visible at the top of Edit Path. Position a single anchor on a straight, curved or compound path with the [two-axis draft](path-node-edits.md). Desktop multiple selection keeps the shared axes for alignment.

## Background and current state

Previously `PathEditPanel.tsx` showed no coordinates before selecting an eligible node, placed them below node types and corner controls, and omitted them entirely for anchors beside curves. Object panel X and Y move the whole object.

## Goals and non-goals

Make node coordinates discoverable before the first click and editable for Bézier anchors. Keep dragging, selection, live corner treatments and independent handle editing unchanged. No new metadata, machine commands or global shortcuts.

## Scenarios and acceptance criteria

1. Enter Edit Path on an unfilled outline. In the default floating panel, see the position heading, X and Y placeholders, document unit and instructions without scrolling. With a handle or unsupported selection the fields remain disabled with guidance. Check mobile, narrow docks, long translations and both appearances.
2. Select a notch at 140,96 mm. Change Y to 98 and press Enter. X retains full precision, other anchors stay fixed, and the closing edge follows its start point. Tab between fields to change both and choose Move to commit together. Desktop Done applies a valid draft before closing. An invalid draft keeps the editor open and focuses the invalid field. Escape cancels. Check inches, rotation and one-step undo/redo. Invalid input, a different selection or a stale or singular transform must not move anything.
3. Select a cubic or quadratic anchor on a mixed or compound path. Edit X and Y. Only that anchor and its attached handles move, as during dragging. Keep the curve type, other subpaths and handle ownership. Repeat at a closed start.
4. Select two nodes on desktop. Keep distance, eligible shared coordinates, alignment previews and segment actions. Enter applies the shared axis. Blur or Escape cancels its preview. Clear the selection and check the hint returns.

## Must not change

- `app/components/beambox/RightPanel/RightPanel.tsx` → PathEditPanel and its styles — preserve mobile close, desktop Done, node type, corner controls, delete, connect, disconnect and extend.
- `app/widgets/dockable/constants.tsx` → PathEditPanel — keep scrolling and sticky Done in small docks.
- PathEditPanel → `NodeEditControls.tsx`, `PathNodePosition.tsx` — retain the cut preview, pair commands, multi-node validation, keyboard commit and cancellation.
- `app/svgedit/operations/pathActions.ts` → `straightEdits.ts` — keep segment cut eligibility, history and pivot preservation. `straightNodes.ts` → same helpers — retain shared-axis eligibility.
- `app/lang/*.ts` and `interfaces/ILang.ts` → path panel — preserve all interpolation parameters.

## Design and data contracts

Use a shared position section above node types. Keep input units and accessible names in sync. Distinguish disabled, focused, invalid and selected states with Beam design tokens. Wrap translated button labels and retain keyboard focus visibility.

Transform the node through the canvas matrix and invert the desired displacement. Use the live grip graph built by `app/svgedit/path/Path.ts` for segment and handle ownership, including a quadratic control shared by two endpoints. Clone only changed segments. Update the explicit closing endpoint together with its initial M. Revalidate geometry, metadata and transform before committing one reversible attribute change.

## Performance and rollout

Scan only the active path at commit. Ship as an additive control in the existing editor, with no new services or dependencies.

## Open decisions

1. Native desktop validation remains separate from local Web verification.

## Risks and follow-ups

Preserve unrounded coordinates, curve handles, and command structure when editing a single axis. Keep active drafts scoped to the selected node and units.

## Test plan

- Scenarios 1, 2 and 4 — PathEditPanel specs for disabled fields, keyboard operation, invalid input, inches, multi-selection and cancellation. Check the actual Web layout with a small floating panel.
- Scenarios 2 and 3 — pathActions specs for transforms, closure, handle ownership, history, metadata and negative cases. Compare the Web path data before and after editing.

## Web verification on 2026-12-16

- Chromium at 1280 × 780, Traditional Chinese, light and dark. The initial 296 × 371 panel fit the instructions and the selected straight node with corner controls. A cubic anchor moved from 80,68 to 83,70 mm via Done. Its attached handle moved from 120,22 to 123,24 mm. An invalid expression kept focus in X.
- A two-node Y preview cancelled on blur. Enter aligned the pair at 65 mm. Done after typing 66 mm without pressing Enter preserved 65 mm.
- At 242 × 264 in German, tabbing to Extend and Delete scrolled them above Done. English inches showed four decimal places. At 390 × 844 in Traditional Chinese, both fields and the Move action were visible in the mobile panel.
