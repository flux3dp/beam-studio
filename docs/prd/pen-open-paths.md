# Pen • Extend and join open paths

| Field | Value |
| --- | --- |
| Status | Implemented and verified in core and web, 2026-12-14 |
| Author | Astra |
| Created | 2026-12-14 |
| Target product | Beam Studio web and desktop, Draw canvas |
| Owner area | SVG editor / Pen and Edit Path |
| Related code | `packages/core/src/web/app/svgedit/operations/pathActions.ts`, `packages/core/src/web/app/svgedit/interaction/mouse/index.ts`, `packages/core/src/web/app/components/beambox/RightPanel/PathEditPanel.tsx` |

## Summary

Pick up a line where drawing stopped. With Pen, click either end of an open path, then draw additional straight or curved segments or click a second endpoint. A target ring and offset symbol show which node will be used and what the click will do. While editing a single endpoint, the existing Connect row offers the same gesture.

## Background and current state

A designer correcting a logo needs to keep the original Bézier handles and layer assignment. Two lines touching on screen can still be separate laser moves. Before this change, mouseDown in `svgedit/operations/pathActions.ts` always started a new element and only tested points in that draft. In `svgedit/path/Path.ts`, connectNodes operates on one element's segment list. The original two-point Connect button in `components/beambox/RightPanel/PathEditPanel.tsx` could only connect nodes in one element.

[Illustrator's Pen](https://helpx.adobe.com/illustrator/desktop/draw-shapes-and-paths/modify-paths/connect-and-join-paths.html) identifies an endpoint, then takes the next click as a new point or a join. [LightBurn's Edit Nodes](https://docs.lightburnsoftware.com/latest/Reference/EditNodes/) supports joining by bringing ends together and offers separate trim and intersection operations. Use an explicit Pen click for Beam Studio so moving nodes on top of one another remains reversible without altering topology.

## Goals and non-goals

- P0. Let users resume either end, bridge two independent paths, merge coincident ends without zero-length cuts, and undo the whole gesture.
- P0. Retain the path identity, appearance and layer of the first existing path. Use editable vector commands and preserve curve geometry.
- P1. Make the feature visible before the first click and reachable from node editing. Keep the top hint, the right panel and their keyboard/touch semantics.
- Outside this change are automatic joins on node drag, batch joining by distance, cross-layer transfers and extending a ray to its first intersection.

## Scenarios and acceptance criteria

1. **Resume a path.** Draw a two-point open line and finish. Choose Pen and hover at either end. A fixed-size ring with a plus appears. Click it, click once in blank space, then drag at the next point and press Esc. The same object has two extra segments, one curved. Starting at the head leaves the original geometry unchanged. Activating an end then immediately finishing creates no history and leaves no point behind.
2. **Connect parts of a drawing.** Draw two open paths on the same unlocked layer. With Pen click one end of each. Check for the chain symbol on the second end, repeating for all four start/end pairings. Each result has one continuous contour with one straight bridge across a gap. If endpoints coincide, the shared point occurs once. Intermediate clicks can shape the bridge. Drawing from blank space into an existing end also creates a single path.
3. **Close a contour.** Resume an endpoint and click its opposite end when the loop symbol appears. The resulting contour closes with Z. A new path still closes when clicking its starting point. Clicking the last point or pressing Esc still ends open drawing.
4. **Discover from Edit Path.** Select one free endpoint and activate Extend or Join. The next click adds a point or connects another end. Select two free endpoints within the same object and Connect remains available. Interior nodes and handles keep their original controls.
5. **Protect artwork.** At different zoom levels, aim at nearby ends and check the nearest wins. Closed contours, hidden or locked artwork, other layers, grouped guides and licensed artwork offer no target. The original element keeps its transform and styling. Undo restores both originals and stacking order, redo restores the join. Replacing the scene mid-gesture must never affect a same-id replacement.

6. **Correct a draft.** Finish A, draw three anchors on B, and press Cmd/Ctrl+Z, Backspace, or use the toolbar. B loses one anchor at a time and A stays put. Redo with Cmd/Ctrl+Shift+Z, Ctrl+Y on Windows or the toolbar restores exact Bézier controls. Undo stops at zero points, or at the existing start of a resumed path. A new point after undo replaces the abandoned branch. Enter and Esc finalize only the retained segments. Once finished, document history resumes.
7. **Resume at a bounding box corner.** Select a V-shaped open path, press P, and click its bottom-right endpoint. The resize handles disappear. Click elsewhere and finish. The new segment extends from the original endpoint and the other vertices stay put.

## Must not change

Paths below are relative to `packages/core/src/web/app/`.

- `svgedit/interaction/mouse/index.ts` — canvas pointer routing for Select, node dragging, shape tools, Shift and auto alignment must continue to use their own coordinates.
- `svgedit/operations/pathActions.ts` mouseDown/Move/Up — the canvas still draws new paths, closes on the first point, inserts nodes on an outline and moves existing handles.
- `svgedit/operations/pathActions.ts` finishPath / clear / hasDrawingPath — `stores/canvas/utils/mouseMode.ts` keeps tool-switch finalization. `svgedit/canvases/finishCanvasPath.ts` keeps the commit versus replay-discard distinction. `svgedit/svgcanvas.ts` keeps document cleanup. History replay must not insert drafts.
- `svgedit/operations/pathActions.ts` zoomChange — the canvas zoom event still scales existing drawing points, controls and the live segment.
- `components/beambox/RightPanel/PathEditPanel.tsx` — desktop dock and mobile sheet keep node type, corner treatment, Disconnect, Delete and finish actions. No panel height increase.
- `lang/*.ts` and the language interface — `components/beambox/TopBar/TopBarHints.tsx` keeps pen and touch instructions including finish and close. PathEditPanel keeps the two-node Connect label. Translation updates coordinated separately.
- `stores/canvas/utils/registerCanvasShortcuts.ts` — keyboard callers of P clear selection like the Pen toolbar button. Other shape shortcuts, selection, preview and 3D exclusions are unchanged.
- `svgedit/history/utils/index.ts` — keyboard and menu actions from `actions/beambox/menuActions.ts` keep scope, warp, text input and cross-canvas guards. All callers use normal document history outside Pen gestures.
- `components/beambox/TopBar/StandardToolbar/useToolbarState.ts` — Standard Toolbar follows draft history during drawing and retains warp, clipboard and selection availability rules.
- `components/beambox/TopBar/CommonTools.tsx` — desktop undo and redo still follow document history and the warp override outside Pen. Delete, shape and phone controls stay unchanged.
- `components/beambox/TopBar/useMenuData.ts` — Edit menu retains disabled-key restrictions for all tools.
- `components/mobile/CanvasTabBar.tsx` — phone controls use the same draft availability as desktop. Existing tab and drawing mode actions remain in place.
- Existing spec files are test-only callers. They keep drawing, two-node edit and touch regressions covered.

## Design

Use the existing live hint in the floating toolbar. Keep one row per existing action in Edit Path. Replacing a disabled Connect action with Extend or Join when exactly one endpoint is selected avoids moving controls as the selection changes. A transient ring in the selector overlay is pointer-transparent. The original ring alone was too similar to the active point in a designer trial. Use an offset dark badge with a white plus for resuming, chain for joining and loop for closing. These visual cues supplement the live guidance and stay the same size at every zoom. Hover and click resolve endpoints in canvas units within 8 screen pixels, or 12 on touch-capable devices. In-progress curve handles still take precedence while dragging.

Keep original nodes in place during the gesture. The draft starts at the exact anchor in canvas space. Finish by mapping its segments into the survivor's local space. Reverse segments as required, swapping cubic handles and reversing arc sweep. A gap receives a bridge, a coincident pair shares an anchor. Use the opposite endpoint of the same contour to close it. Drop the temporary element before recording the change and batch any removal with it.

Maintain a local redo stack of removed Pen segments. The document undo stack and revision stay unchanged until a finish. Dispatch history actions after the existing focus and shortcut scope checks and before resolving the next document command. Refresh the gesture grips from the restored SVG anchors. Clear local state on finish, tool switch and scene replacement. Enter and Backspace are scoped to drawing.

## Data contracts

Read and write standard SVG path data, transforms and existing vertex-corner and node metadata only. Keep the source object id and the layer order of unrelated objects. Reuse the existing ChangeElementCommand and RemoveElementCommand. Do not add persistent SVG attributes, preferences, file versions or backend calls.

## Performance and packaging

Reuse svg-pathdata, already used in `svgedit/vertexCorners/utils/geometry.ts`. Cache endpoint coordinates during pointer movement and invalidate at gesture/scene boundaries. One lightweight overlay suffices regardless of path count.

## Rollout

1. Add endpoint geometry, undo and input integration in core with focused tests.
2. Connect the contextual action and existing localized hints. Verify with a blind drawing exercise in the web build before release.

## Open decisions

1. ~~Move node editing to a new floating toolbar?~~ 2026-12-14. Keep the panel because one contextual action fits the current layout.
2. ~~Join across layers?~~ 2026-12-14. Limit to the active layer to preserve separate processing settings.

## Risks and follow-ups

Coincident points are ambiguous. Prefer the topmost path for an initial exact tie, then exclude the active end. Different styles cannot coexist within a single SVG path, so the existing source wins. A future precision pass can add selectable smooth joins, explicit trim/extend to an intersection, and a preview before batch gap repair.

## Test plan

- Scenarios 1–3. Exercise real drawing actions and path data for both directions, curve controls, closing, zero distance, and new-to-existing joins.
- Scenario 4. Render the panel with an endpoint, inner node and control handle. Trigger the contextual button and verify keyboard focus returns to the canvas.
- Scenario 5. Use real history commands in both directions, cover hidden/locked/closed and replaced elements, and inspect the preview at multiple zoom levels. Smoke-test the web build with Pen and Edit Path.
- Scenarios 6–7. Exercise local undo, redo, branching, clearing, finishing and the P shortcut over a selected V shape. Rerun desktop/mobile/menu and canvas history suites.

### Independent design review on 2026-12-14

A designer with no implementation context tried the web build, then repeated the tasks in a fresh browser session after the fixes.

| Observation | Change | Retest |
| --- | --- | --- |
| The endpoint ring resembled a selected anchor. The next click was hard to predict. | Add an offset plus, chain or loop while keeping the exact target visible. | The reviewer could distinguish extending, joining and closing before clicking. |
| Undo during a drawing could remove the draft and a preceding object. | Give the active drawing its own per-anchor history and use it for keyboard and toolbar commands. | Undo and redo preserved the preceding object and the draft's curve controls. |
| On a selected V, a resize grip intercepted the endpoint after pressing P. | Clear the selection on entry through the shortcut, matching the toolbar. | Resuming from the corner left the original vertices in place. |

### Verification on 2026-12-14

- 184 tests and four snapshots passed across 14 focused Jest suites, including path actions, canvas history, desktop and mobile controls, keyboard shortcuts and toolbar availability.
- Isolated Chrome sessions on the local web build verified endpoint hover cues, joining two existing paths, extending from the panel, the selected V corner, draft undo and redo, branch completion, and document undo and redo. The macOS session exercised Cmd bindings. A Windows platform override in Chrome exercised Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z.
- The browser checks covered desktop pointer input. Mobile coverage used the component tests. Native Electron and physical touch input were outside this run.
