# Temporary canvas ruler

| Field | Value |
| --- | --- |
| Status | Implemented locally. 87 tests across 9 targeted suites passed on 2026-12-16 |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio web and desktop, 2D desktop layout |
| Owner area | Canvas controls and interaction |
| Related code | `packages/core/src/web/app/components/beambox/SvgEditor/CanvasControl.tsx`, `app/svgedit/path/selectedPair.ts`, `app/svgedit/dashes/geometry.ts`, `app/stores/canvas/canvasStore.ts` |

Paths below are relative to `packages/core/src/web/`.

## Summary

From Select, the ruler button alongside Zoom and the R key start a temporary measuring tool. Drag across the canvas to check a distance and direction. Release to remove the measurement. Esc returns to Select.

## Background and current state

`app/svgedit/path/selectedPair.ts` measures two selected nodes on one path. `app/components/beambox/SvgEditor/Ruler.tsx` draws coordinate ticks and units. Checking the spacing of holes on separate objects would benefit from direct measurement. `app/components/beambox/LeftPanel/components/DrawingToolButtonGroup.tsx` already has a full drawing rail. `app/constants/menuItems.ts` reserves Alt+M for adding a machine.

## Goals and non-goals

Support point-to-point checks across shapes, including visible locked artwork. Keep the drawing rail, zoom buttons, drawing shortcuts and selection intact. No permanent dimensions, image calibration, edits, job estimates, clipboard workflow, or 3D measurements.

## Scenarios and acceptance criteria

1. **Hole spacing.** Draw two circles with centres 30 mm apart. Select one, press R or click the ruler beside Zoom, then drag between their centres. Each snaps with a visible marker and centre label. Distance is 30.00 mm. Hold Alt/Option for a free point. Release, including outside the work area, to clear the line and values. Repeat without rearming. Esc or R exits with the original selection.
2. **Diagonal.** Drag from the top-left node to the bottom-right node of a 40 × 30 mm rectangle. Expect 50.00 mm, ΔX +40.00 mm, ΔY +30.00 mm and 36.87°. Reverse the drag for negative components. Zero distance shows no direction. Repeat in inches and after zoom, pan, scroll and a group rotation. Endpoints track the displayed geometry. Hidden layers and other canvases have no targets. Crossing two straight lines offers an intersection target.
3. **Inspect a contour.** Hover a straight edge of the rectangle to read a perimeter of 140.00 mm. Hover an open polyline and read its open length. Compound artwork reports only the nearby contour. Dragging always measures the straight distance.
4. **Leave safely.** Esc during a drag, pointer cancellation, focus loss, or choosing another tool removes the measurement. No drawing, moving, resizing, selection changes or undo steps result from measuring. A subsequent undo reverses the last real edit. If import or undo replaces the document during measurement, the tool releases the pointer and returns to Select. Reopening it uses the replacement document’s scale. Text input, node editing, warp drafts, gestures under way, preview and inner engraving keep their original controls. Narrow views keep Zoom accessible.

## Must not change

- `app/components/beambox/SvgEditor/CanvasControl.tsx`, its spec and snapshots — `SvgEditor.tsx` keeps Zoom, photo time, Opacity, Exposure, mode picker and inner engraving controls and the right-aligned zoom buttons.
- `app/stores/canvas/canvasStore.ts` — existing canvas tools retain their mode names, default Select, space-pan and drawer state.
- `app/stores/canvas/utils/mouseMode.ts` — tool changes keep pen, text and warp cleanup, and the existing cursor on return to Select.
- `app/actions/canvas/clickSelect.ts` and its spec — Escape clears an ordinary selection and returns a node-edited path selected. Right-click and V preserve selection.
- `app/components/beambox/LeftPanel/components/DrawingToolButtonGroup.tsx` — the left buttons keep their positions, shortcuts and click behaviour, including Select.
- `app/components/dialogs/KeyboardShortcuts/shortcutList.ts` — the keyboard help dialog keeps the existing tool labels and bindings.
- `interfaces/ILang.ts` and `app/lang/*.ts` — existing translations retain all previous keys and values.

## Design

The ruler is an independent toggle at the leading edge of the bottom-right zoom control. From an active editing tool, switch to Select before measuring. The toolbar highlights the ruler in place of the Select button while active. It uses the canvas mouse mode so changing tools ends measurement automatically. A pointer gesture over the work area takes precedence over drawing and selection. Space-pan, middle-button pan and wheel zoom remain with the canvas. A separate React overlay in the viewport draws the line, endpoint markers and reading outside the SVG document.

## Data contracts

Convert viewport coordinates through the inverse screen matrix of `#svgcontent`. Compose each vector's screen matrix with that inverse for artwork in translated, rotated or scaled groups. Store points in canvas coordinates, convert with `constant.dpmm` and `useStorageStore.isInch` for display. X increases rightwards and Y downwards. Display the signed angle clockwise from the positive X axis. No persistent state or attributes.

## Performance and packaging

Reuse the vector shape reader and Paper.js from `app/svgedit/dashes/geometry.ts`. Cache visible bounds for the duration of the tool and read vector paths only when the pointer approaches. Snap within eight screen pixels. Test crossings among at most 16 nearby straight segments to bound pairwise work. Discard temporary geometry on edits and exit. Add no dependency.

## Rollout

Ship the desktop toggle, keyboard help, readout, snapping and tests together in the 2D editor.

## Open decisions

1. ~~Add a new button to the drawing rail?~~ 2026-12-16. Place it next to Zoom to avoid growing the rail or replacing Line's normal click.

## Risks and follow-ups

Dense and highly detailed artwork can increase hit-test cost. Circle and ellipse elements expose their centres. Curves encoded as paths expose their nodes. Crossing snaps apply to straight segments only. Unsupported geometry such as text, images and symbol references remains available for manual point-to-point checks. Paper.js approximates elliptical arcs with cubic curves.

## Test plan

- Geometry tests cover transformed geometry, hidden layers, snap distance, contour choice and units (1–3).
- Interaction tests cover pointer ownership, release, cancellation, SVG document replacement, shortcut guards, selection and the unchanged scene (1, 4).
- Run the canvas-control and keyboard-help suites in band. Manually check the zoom row on wide and narrow windows, drag across two real objects, then undo a preceding edit (1–4). The local web smoke test covered snapped dragging, R, Esc and undo.
