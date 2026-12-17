# Remove a straight segment and position a node

| | |
| --- | --- |
| Status | Implemented and checked locally |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Desktop |
| Owner area | Path editing |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/PathEditPanel.tsx`, `packages/core/src/web/app/svgedit/path/{Path,selectedPair}.ts`, `packages/core/src/web/app/svgedit/operations/pathActions.ts` |

## Summary

Add a reversible segment cut and precise canvas coordinates in the existing path editor.

## Background and current state

`PathEditPanel.tsx` shows distance and a Straighten command for a selected cubic.
`pathActions.ts` handles dragging, deleting nodes, and splitting at one node. Deleting the two
corners of an open arch joins its feet. Splitting the top in two leaves its full length.
`Path.ts` provides absolute grip geometry including the return edge of closed contours.

## Goals and non-goals

Remove exactly one straight edge or move exactly one anchor. Preserve direct manipulation.
Intersection trimming, freehand cutting, handle coordinates and editing live corner treatments are excluded.

## Scenarios

1. Keep both side rails of an open arch as one object with a gap.
2. Reposition a notch without disturbing the other corners, including after rotation.

## Acceptance criteria

1. In Edit Path, select the two ends of the 140 mm top edge of a 68 × 140 × 68 mm
   unfilled open arch. Choose Cut segment. The dashed edge and endpoint markers appear but
   the object still measures 276 mm. Cancel, Esc or a selection change discards the preview.
   Confirm to keep the two 68 mm rails as open subpaths in the original object. Undo once
   restores the arch, redo restores the gap. Save, reopen and drag an endpoint on either rail.
   Cutting an end instead leaves one chain without an isolated point. Hide Cut on single-edge,
   closed (including coincident ends), composite, curved, filled, dashed, decorated or
   nonadjacent selections. Reject cuts that would leave a chain made only of zero-length
   edges. A change to path or node metadata invalidates a preview.
2. Select one anchor on a straight contour or a [curve](node-position.md). Change Y from 96 to 98 mm. Enter commits both
   fields together and Esc discards both. On a 90° rotated path, +2 mm Y still moves down
   on the canvas. Only the chosen anchor moves. Moving the first point of a closed path
   keeps the return edge attached. Reject stale, invalid and unchanged input without history.
   Undo and redo each take one step. Done preserves canvas positions for rotations around
   an external pivot and rotations combined with translation. Disable coordinates for control handles. Desktop multiple selection keeps its shared-axis editor when eligible.

## Must not change

Paths below are relative to `packages/core/src/web/app`.

- `components/beambox/RightPanel/RightPanel.tsx` → PathEditPanel and its SCSS — preserve mobile close and desktop Done, corner controls, deletion, connection, disconnection, extension and dragging.
- `widgets/dockable/constants.tsx` → PathEditPanel — docked panel still scrolls and shows Done.
- PathEditPanel → `svgedit/path/selectedPair.ts` — keep distance in document units and Straighten exclusive to a unique cubic.
- `svgedit/operations/pathActions.ts` → selectedPair — reject stale cubic references and ambiguous closing edges.
- PathEditPanel → pathActions — keep Straighten history and selection, do not change existing action signatures.
- `svgedit/operations/pathActions.ts` → `public/js/lib/svgeditor/path.js` — keep legacy recentering for a single rotation around the original bounds centre. Other transform lists stay intact on Done.
- `svgedit/svgcanvas.ts` → pathActions — keep editor initialization and existing drawing, zoom and history callbacks.
- PathEditPanel → `lang/*.ts` and `../interfaces/ILang.ts` — add only nested labels, preserve all existing translations.

## Design

Derive the candidate from the live grip graph. Scope the preview to that selection and geometry.
See [node position](node-position.md) for the permanent X and Y section and curve ownership.
Render a pointer-transparent overlay in the selector group, separate from the saved scene.
Validate again at commit and replace the incoming line with a move, dropping singleton ends.
For positioning, map the selected point through `matrixToCanvas` in `svgedit/text/curve/model.ts`.
Apply the inverse to the desired canvas position, preserving untouched precision.
Record one attribute command including the rotation pivot, reload grips and refresh the panel.
`NodeEditControls.tsx` keeps pending fields and the cut preview local to the panel.
`svgedit/path/straightEdits.ts` checks the selected grip or segment, path data, node metadata
and canvas transform again before committing. Moving an anchor uses the inverse linear
transform of its displacement so the rounded display of the untouched axis cannot move it.

## Data contracts

Use SVG `d`, existing `data-nodeTypes` and `data-segInfo` conventions. No new file metadata.
A canvas millimetre is `constant.dpmm` units. Display inches when selected in preferences.
A cut writes indexed link types for surviving nodes and the empty control map used by Done.
Both coordinate fields accept length expressions. Enter or Move commits them together and stays in Edit Path. Desktop Done applies a valid draft and closes the editor.

## Performance and packaging

Scan the active contour only. No additional dependencies or backend changes.

## Rollout

Ship both panel actions together with translations and regression coverage.

## Open decisions

1. ~~How should a middle cut be represented?~~ 2026-12-16 — one path with two open subpaths.

## Risks and follow-ups

Preview and fields must never apply to a different selection. Test rotation pivots after history replay
and ensure preview graphics cannot be saved with the drawing.

## Test plan

- Scenario 1 — exercise real path segments, replay and re-editing in pathActions specs, plus
  preview, cancellation and accessible controls in PathEditPanel specs. Check file reopening in Web.
- Scenario 2 — verify canvas/local transforms, closure, unchanged precision, stale and invalid drafts
  and one-step replay. Check desktop keyboard and mobile controls in panel specs.

### Local verification on 2026-12-16

- Chrome 159.0.8154.59, 1280 × 780, Traditional Chinese. The arch measured 276 mm during
  preview, 136 mm after the middle cut and 208 mm in a separate end-cut case.
  Downloading and reopening the 136 mm .beam retained one path with two open subpaths.
  Dragging one rail endpoint independently worked after reopening.
- The notch moved from 96 to 98 mm in Y. A 90° rotated case moved from 95 to 97 mm
  in canvas Y. Both retained all other nodes, including after undo and redo.
  A subsequent edit to both axes of the first node preserved the closing edge through Done.
