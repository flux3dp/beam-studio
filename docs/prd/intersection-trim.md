# Trim between intersections

| Field | Value |
| --- | --- |
| Status | Implemented, under review |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Electron, desktop 2D editor |
| Owner area | Vector editing and Object panel |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/ActionsPanel.tsx`, `packages/core/src/web/app/components/dialogs/IntersectionTrim/`, `packages/core/src/web/app/svgedit/selection/SelectionManager.ts`, `packages/core/src/web/app/svgedit/history/history.ts` |

## Summary

Offer a preview and one-step trim when two separate straight lines cross a third line at distinct interior points. Keep both outside pieces as independent objects.

## Background and current state

Paths below are relative to `packages/core/src/web/`. The multi-selection in `app/components/beambox/RightPanel/ActionsPanel.tsx` currently offers Offset and Array. `app/svgedit/selection/SelectionManager.ts` gathers the selected objects into a temporary group. Its original layer and sibling references come from `app/svgedit/selection/originalLayer.ts`.

## Goals and non-goals

Make a single unambiguous gap with a known length. Leave pointer gestures, node editing, arbitrary path trimming, groups, mobile and 3D workflows alone.

## Scenarios

1. Check the width and location of a gap, then cancel.
2. Trim the line between the two crossings and reverse the edit.
3. Avoid trimming ambiguous, protected or changed artwork.

## Acceptance criteria

1. Select an unfilled 40 mm horizontal line and two 20 mm verticals across its interior at 10 and 30 mm on one layer. Choose **Object → Actions → Trim between intersections**. See two marked points, a dashed 20.00 mm section, and solid retained lines in their canvas orientation. Cancel or press Escape. The three objects, selection and history remain intact.
2. Open again and confirm. Four objects remain in the same layer. The two 10 mm pieces occupy the original line's position in the stack, in path order. Their paint and transforms match the original. The verticals stay unchanged. Undo once to restore the three objects and redo once for four. Repeat with a rotated or reversed target, a mix of line and single-segment path objects and inches as the display unit.
3. Select another count, mixed layers, a group, curves, a filled or dashed shape, locked or hidden artwork, a triangle, parallel lines without two crossings, an overlap, an endpoint contact or a shared crossing. The action is absent. If the selection, source, layer, canvas or history changes during preview, applying must leave the current scene untouched and explain how to retry.

## Rotation on replay

After trimming an SVG line with a single rotation, undoing or redoing a rename or style change must leave both endpoints in place. In `app/svgedit/history/history.ts`, line pivot updates apply to endpoint changes only. Keep text and shape behaviour unchanged.

## Must not change

- `app/components/beambox/RightPanel/ActionsPanel.tsx` → `ObjectPanel.tsx` desktop 2D — retain all existing actions, order and enabled states for each object type and multi-selection.
- `ActionsPanel.tsx` → `ObjectPanel.tsx` mobile and retained 3D branches — keep the current actions and layout.
- `app/components/beambox/RightPanel/ActionsPanel.spec.tsx` → panel test suite — preserve direct commands, unrelated action assertions and snapshots.
- `interfaces/ILang.ts` and `app/lang/*.ts` → `helpers/i18n.ts` — preserve all existing keys, substitutions and language registration.
- `interfaces/ILang.ts` and `app/lang/*.ts` → `helpers/useI18n.ts` — keep all existing panel and dialog text.

## Design

Check all three finite segment pairs in canvas coordinates. Require exactly two proper crossings and a disjoint third pair. Interpolate along the original target in its own coordinates so its transform and direction survive. A private SVG renders the proposed removal, centering on very small gaps so the markers stay distinct. Show the gap as smaller than one displayed increment when rounding would give zero. On confirmation recheck the live selection, return members to their layer in reverse selection order, shorten the target, and insert the other piece beside it. Combine the attribute change and insertion in a single history batch, recording the transform explicitly to prevent rotation recentering during replay.

## Data contracts

The preview holds references to the group, its members, document and layer, a snapshot of the selected markup, history revision and computed geometry. The saved result uses ordinary SVG line or path attributes. No new persistent fields or service calls.

## Performance and packaging

Inspect only three members and use the bundled SVG path parser. Limit single-segment path data to 512 characters. No new dependency.

## Rollout

Ship the additive action, localized dialog and tests together. Removing the entry leaves existing files editable.

## Open decisions

1. Should a later version support a user-selected target among more than three objects?

## Risks and follow-ups

Near-endpoint and near-coincident crossings can leave negligible fragments. Reject separations within 0.0001 canvas unit (0.00001 mm) and invalid transforms. Keep temporary group transformations out of this workflow until the normal editor has committed them to the children.

## Test plan

On 2026-12-16, the IntersectionTrim, ActionsPanel and locale registration Jest suites passed in band with 103 tests and 27 snapshots. In headless Chrome the desktop editor previewed a 20.00 mm gap and preserved 10, 10, 20 and 20 mm pieces across apply, undo and redo for both an SVG path and a reversed, rotated line. Triangle and dashed fixtures did not expose the action. The subsequent small-gap magnification and punctuation in sibling IDs have Jest coverage.

1. Verify the reference dimensions, private overlay, both units, cancel and Escape.
2. Exercise native lines, shorthand paths, transforms, selection order, sibling placement, real batch undo and redo.
3. Cover unsupported input, ambiguous geometry and stale previews. Run the existing Actions panel and locale suites.
