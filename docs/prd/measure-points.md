# Measure two points

| Field | Value |
| --- | --- |
| Status | Implemented and verified on local Web. Native desktop verification pending |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Electron, desktop 2D editor |
| Owner area | Design canvas and View menu |
| Related code | `packages/core/src/web/app/components/beambox/MeasurePoints/`, `app/svgedit/canvases/scope.ts`, `app/svgedit/workarea.ts` (paths below relative to `packages/core/src/web/` unless stated) |

## Summary

View → Measure Two Points checks a distance across objects without drawing a construction line. The editor shows one measurement at a time, including signed horizontal and vertical displacement.

## Background and current state

`app/components/beambox/RightPanel/DimensionPanel/DimensionPanel.tsx` shows line coordinates. `app/components/beambox/RightPanel/PathEditPanel.tsx` uses `app/svgedit/path/selectedPair.ts` for two nodes on one path. Neither workflow provides an arbitrary pair across objects.

## Goals and non-goals

Read a design distance, distinguish exact anchor coordinates from free clicks, and resume editing with the same selection. Defer history, angle, path length, permanent dimensions, physical measurements and mobile entry.

## Scenarios and acceptance criteria

1. Enter from View → Measure Two Points with a selection or an empty canvas and the Select tool. See a crosshair and a prompt for A. Text, node and symbol editing, camera and path preview, and inner engraving cannot start a measurement.
2. Hover near two opposite corners of a square-cornered 30 × 40 mm rectangle. Click the top left corner, move to the bottom right and click again. See A, B, a connecting line, 50.00 mm, ΔX +30.00 mm, ΔY +40.00 mm. Measure again and reverse the points. Expect 50.00 mm and negative offsets. A repeated point prompts for another point.
3. Click endpoints of separate lines 20 mm right and 0.50 mm down from each other. Expect 20.01 mm and both endpoints marked snapped. Repeat with a free point. Expect its source and an approximation sign. A hidden layer, another canvas, group contents, rotated or rounded rectangles and image selection borders offer no anchors. Visible locked layers and multi-selected shapes participate.
4. Pan or wheel zoom after picking A. B at the same corner still yields the same result. Inch display reads 1.9685 in for 50 mm. Invalid coordinates hide the reading and block picking. Two distinct anchors tied for nearest request a closer view.
5. Press Escape or Cancel before or after B. Reopening starts empty. Picking, repeated clicks, dragging, Delete and editor shortcuts during measurement must leave the selection, document contents, dirty state and undo stack intact. Editing elsewhere, switching canvas, changing geometry, switching tool or entering preview ends the session. Undo after measuring a newly drawn rectangle removes that rectangle.

## Must not change

The measurement component adds files only. The shared integration points for the command are covered here as well.

- `app/components/beambox/TopBar/useMenuData.ts` → `Menu.tsx` — preserve ruler, grid, alignment and zoom checks and shortcuts.
- `app/components/beambox/TopBar/useMenuData.ts` → `DrawerMenu.tsx` — keep mobile navigation unchanged.
- `app/actions/beambox/menuActions.ts` → `helpers/menubar/AbstractMenu.ts` — preserve existing actions and shortcuts outside measurement.
- `helpers/menubar/menuItemStatus.ts` → `app/stores/menuItemStatusStore.ts` and `helpers/menubar/AbstractMenu.ts` — preserve other enabled states.
- `app/actions/beambox/beambox-global-interaction.ts` → editor attach and canvas mode changes — preserve editor-specific menu availability.
- `apps/app/src/node/menu-manager.ts` (repository root) → Electron menu — keep View labels and existing accelerators.
- `interfaces/ILang.ts` and `app/lang/*.ts` → View and the measurement UI — use independent labels, preserving existing translations.

## Design and data contracts

- The view lives outside `#svgcontent`. It captures editing gestures during the session and keeps wheel zoom and pan. Only the current pair and cursor are held in memory. The canvas and selection APIs perform no writes.
- Read coordinates through the current inverse screen matrix. Project the visible active canvas's direct layer children and the temporary selection using their transforms. Accept the nearest line endpoint or eligible rectangle corner within six CSS pixels. Coincident anchors count once. Do not change auto-align preferences.
- Use unrounded document coordinates and `dpmm` from `app/actions/beambox/constant.ts`. Positive axes point right and down. Distance is hypot(ΔX, ΔY). Display two decimals in mm or four in inches (25.4 mm/in). Suppress negative zero and show a less-than threshold for nonzero distances below display precision.

## Performance and packaging

Build the anchor list once on entry. Reproject on zoom, resize and scroll. The menu loads the UI on demand. No new dependencies, file metadata, backend calls or export paths.

## Rollout

Ship the desktop View command and local component together. Removing the command disables entry without a file migration.

## Open decisions

1. Consider a session history only if repeated manual checks justify it.

## Risks and follow-ups

At low zoom, nearby targets can be hard to distinguish. The source labels, snap rings and tie prompt expose this. Imported paths and grouped designs have free points only.

## Test plan

Jest covers scenarios 1–5, including transform math, source filtering, tiny and reverse offsets and lifecycle guards. The Web Cypress spec covers the View menu, diagonal and cross-object readings, free picks, retry, exit and undo. Verify native menu routing and viewport interaction manually in Electron.
