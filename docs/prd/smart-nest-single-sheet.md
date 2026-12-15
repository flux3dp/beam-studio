# Smart Nest on one work area

| Field | Value |
|---|---|
| Status | Implemented, Jest verified. Local Web checked for rectangles. Transformed SVGs pending Web QA |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Desktop, existing Smart Nest entry points |
| Owner area | SVG editor |
| Related code | `packages/core/public/js/lib/svg-nest/svgnest.js`, `packages/core/src/web/app/components/dialogs/{SvgNestButtons.tsx,smartNest/}` |

## Summary

Keep the drawing and undo stack intact until Smart Nest has a complete, verified layout for the current work area.

## Background and current state

The placement worker in `svgnest.js` returns an array of sheets and a list of remaining paths. Previously `launchNestWorkers` passed all sheets to `applyPlacement` during search. Each sheet used the same coordinates. Two parts on separate sheets could end up superimposed. `SvgNestButtons.tsx` then recorded the changes on Stop.

## Goals and non-goals

Reject incomplete, overlapping or stale results. Explain the outcome in the existing panel. Keep the current solver, selection rules, units and keyboard workflow. No extra confirmation, additional canvases, partial placement, machine checks or multipage export.

## Scenarios and acceptance criteria

1. On Beambox (400 × 375 mm), select two 300 × 230 mm rectangles at (10, 10) and (90, 90) mm. Open Edit → Smart Nest, use 2 mm, disable rotation and start. Repeat with rotation. Expect one of two parts on the first sheet and one on another sheet. Click the object in the other-sheet list to locate and briefly outline it on the original. Stop leaves both originals in place. Undo does not contain a nesting step.
2. Repeat with 150 × 115 mm parts. While searching the panel reports two of two, with no changes to the drawing. Stop applies once. At fixed orientation the two parts can stack to a combined 150 × 232 mm. Undo and redo restore the corresponding locations. Done during a successful search applies and closes. Escape stops a search and closes when idle.
3. Try a 410 × 410 mm part on this work area. Distinguish an oversized part from a part with no position found. Stop immediately before a result, or finish with no valid solution. Keep the panel available for a retry and leave geometry and history untouched.
4. Reject duplicated, missing or foreign IDs, leftover paths, non-finite coordinates, disallowed rotations, out-of-bounds parts, containment, partial overlap and a gap of 1.99 mm when 2 mm was requested. Accept touching outlines at zero spacing and disjoint concave parts with overlapping bounding boxes.
5. Select a cross-layer group and another object. Count the group once, keep its members together. Stop and restart, edit a source, change canvas or close during a run. Late callbacks cannot change the document. A placement failure leaves no partial moves.
6. On the same work area, import a 100 × 100 mm path with its horizontal scale set to 5. Start Smart Nest with rotation off. An object 500 mm wide cannot fit. Stop leaves it unchanged. Repeat with a smaller, reflected L-shaped path whose commands include relative moves and horizontal and vertical lines. The preview and applied outline must match, and Undo restores the original. An unsupported coordinate system or a discrepancy after applying the move must leave the drawing and history intact.

## Must not change

- `SvgNestButtons.tsx` via `app/actions/dialog-caller.tsx` — `app/actions/beambox/menuActions.ts` keeps menu availability and existing shortcuts.
- `SvgNestButtons.tsx` via `app/actions/dialog-caller.tsx` — `app/components/beambox/RightPanel/ActionsPanel.tsx` opens the same settings and honors existing availability.
- `svgnest.js` via `SvgNestButtons.tsx` — retain spacing in canvas units, one or four orientations and the genetic search. No new worker dependency.
- `app/lang/*.ts` and `interfaces/ILang.ts` via `useI18n` — all consumers keep existing keys and placeholders. Only add messages in `beambox.tool_panels._nest`.

## Design

Keep proposals separate from the SVG. Use the same part contours and the same work area as the solver. Check membership before geometry. Use bounding boxes for quick rejection of distant pairs and compare polygons for close pairs. The dialog shows a miniature of the verified sheet or a breakdown of unplaced parts while searching and applies the best valid placement once on Stop, Done or Escape. Verify the sources and current canvas before writing. Use one undo batch.

In `smartNest/session.ts`, normalize relative and shorthand commands before sampling. Apply the full SVG matrix from `matrixToCanvas` once to each local outline or fallback box. The editor writes translations in parent coordinates, so reject transformed parents and inline CSS transforms before search. After applying a proposal and returning cross-layer members to their layers, compare the resulting vertices with the preview before recording history. Allow 0.01 canvas units (0.001 mm) for SVG float precision. Roll back all moves if any vertex exceeds that tolerance.

## Data contracts

Each placement refers to a zero-based unit index, a rotation in degrees about the origin and an x/y translation in canvas units. The worker returns `placements` grouped by sheet and unplaced `paths`. A cross-layer group occupies one index. The existing fallback for objects without a single usable contour is a box. Nothing new is persisted.

## Performance and packaging

Use the bundled Clipper library. Keep expensive geometry checks out of React rendering and discard stale worker replies before they update the search. Ship the shared public script with both clients.

## Rollout

Land the worker, dialog, translations and regression tests together.

## Open decisions

1. ~~Separate confirmation before placement~~ Resolved 2026-12-16. Retain Stop, Done and Escape for a verified single sheet.

## Risks and follow-ups

The report describes the current solution. It does not claim a minimum sheet count. Curved paths use the editor's polygon approximation. Per-sheet thumbnails and multipage output are separate work.

## Test plan

Run the Smart Nest Jest suites in band. Exercise the real placement algorithm for scenarios 1–3, inject malformed results and boundary cases for 4 and test dialog sessions, group handling, failure and history for 5. For 6, test scaling, reflected shorthand, a transformed fallback box, a transformed parent and rollback of an incorrect move in `SvgNestButtons.spec.tsx`. Repeat the rectangle cases via both entry points in the editor. The 2026-12-16 local Web check of the smaller rectangles preserved (10, 10) and (90, 90) mm during preview. Stop moved them to (2, 2) and (2, 119) mm, and one undo and redo restored the corresponding positions.
