# Smart Nest on one work area

| Field | Value |
|---|---|
| Status | Implemented and verified in Chrome for custom dimensions, drawing outlines and physical parts |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Desktop, existing Smart Nest entry points |
| Owner area | SVG editor |
| Related code | `packages/core/public/js/lib/svg-nest/svgnest.js`, `packages/core/src/web/app/components/dialogs/{SvgNestButtons.tsx,smartNest/}`, `packages/core/src/web/assets/assets/swiftray-nesting/`, `tools/swiftray-nesting/sync.mjs` |
| External repos | Swiftray `src/nesting_wasm/` |

## Summary

Keep the drawing and undo stack intact until Smart Nest has a complete, verified layout for the current work area.

## Background and current state

The placement worker in `svgnest.js` returns an array of sheets and a list of remaining paths. Previously `launchNestWorkers` passed all sheets to `applyPlacement` during search. Each sheet used the same coordinates. Two parts on separate sheets could end up superimposed. `SvgNestButtons.tsx` then recorded the changes on Stop.

## Goals and non-goals

Reject incomplete, overlapping or stale results. Explain the outcome in the existing panel. Use Swiftray WASM for polygon jobs and keep SvgNest available as a fallback. Preserve selection rules, units and keyboard workflow. No extra confirmation, additional canvases, partial placement, machine checks or multipage export.

## Scenarios and acceptance criteria

1. On Beambox (400 × 375 mm), select two 300 × 230 mm rectangles at (10, 10) and (90, 90) mm. Open Edit → Smart Nest, use 2 mm, disable rotation and start. Repeat with rotation. Expect one of two parts on the first sheet and one on another sheet. Click the object in the other-sheet list to locate and briefly outline it on the original. Stop leaves both originals in place. Undo does not contain a nesting step.
2. Repeat with 150 × 115 mm parts. While searching the panel reports two of two, with no changes to the drawing. Stop applies once. At fixed orientation the two parts can stack to a combined 150 × 232 mm. Undo and redo restore the corresponding locations. Done during a successful search applies and closes. Escape stops a search and closes when idle.
3. Try a 410 × 410 mm part on this work area. Distinguish an oversized part from a part with no position found. Stop immediately before a result, or finish with no valid solution. Keep the panel available for a retry and leave geometry and history untouched.
4. Reject duplicated, missing or foreign IDs, leftover paths, non-finite coordinates, disallowed rotations, out-of-bounds parts, containment, partial overlap and a gap of 1.99 mm when 2 mm was requested. Accept touching outlines at zero spacing and disjoint concave parts with overlapping bounding boxes.
5. Select a cross-layer group and another object. Count the group once, keep its members together. Stop and restart, edit a source, change canvas or close during a run. Late callbacks cannot change the document. A placement failure leaves no partial moves.
6. On the same work area, import a 100 × 100 mm path with its horizontal scale set to 5. Start Smart Nest with rotation off. An object 500 mm wide cannot fit. Stop leaves it unchanged. Repeat with a smaller, reflected L-shaped path whose commands include relative moves and horizontal and vertical lines. The preview and applied outline must match, and Undo restores the original. An unsupported coordinate system, a path containing only one distinct point or a discrepancy after applying the move must leave the drawing and history intact. Retain support for a line with two distinct endpoints.
7. On Beambox, select two 100 × 390 mm paths with rotation enabled and 2 mm spacing. Use a half-scale matrix on each path and reflect one horizontally. The parts fit only after quarter turns. Stop places them on one sheet. Undo restores the original path data, matrices and positions. Redo restores the placed geometry.
8. Repeat scenarios 1–3 with developer tools open. On Start the editor loads the versioned Swiftray worker, module and WASM file. Block the WASM file or disable WebAssembly and repeat. SvgNest must still report a layout. Stop a pending request, then restart. A delayed response or timeout from the first request must neither modify the drawing nor start a second search.
9. Start a fixed-orientation job on an offset work area. Check the preview against the actual margins. A failed refinement keeps the earlier verified preview. If neither Swiftray pass solves a job with individually fitting parts, allow SvgNest to keep looking.
10. Nest circles and ellipses near a slanted point of contact. Check that no arc enters the gap between objects. At zero spacing, two triangles sharing part of a diagonal may touch. Moving one triangle across that edge must invalidate the layout.
11. Put a closed L outline on a visible reference layer and choose it under **Stock shape**. Select parts, then repeat with no selection. Every part must fit the chosen contour with spacing on all sides. The outline stays fixed, including when the reference layer is locked. Choose a compound path with a cutout and verify that no part spans that hole. An empty, open, self-crossing, clipped, disconnected or out-of-area outline must leave the drawing unchanged. An ellipse uses an inscribed polygon. For Bézier and arc segments, check that the approximation stays on the material side, including around holes.
12. Enable **Merge shared edges** on one laser layer with zero kerf and two unfilled rectangular cuts. Set Smart Nest spacing to zero. Check the highlighted shared edge and its length in the preview. Stop and inspect the prepared job. Two adjacent 10 mm squares should retain 70 mm of cut travel and remain individually editable. Repeat with kerf, dashes, mixed layers or positive spacing. No shared-cut preference should be requested. Layer settings must stay intact.
13. Change the material shape or layer settings during search, or interrupt the worker. Stale results cannot apply. A job with custom stock or common cutting must never fall back to rectangular SvgNest. A successful result on the original reference outline still applies in a single undo step.

14. With a completed bed photo, choose **Find camera outlines** in Smart Nest. Detect only after an explicit request. Ignore partial edges, invalid and out-of-bed polygons, near duplicates and regions whose bounding boxes cannot fit even the smallest part at the chosen spacing and rotation. Show real candidate outlines over the photo, choose the largest usable region by default and offer an explicit alternate. Use one closed sheet at a time. Interior contours represent exclusions.
15. Change the selection, spacing or rotation, or replace the photo. Never apply a stale proposal or fall back to the whole bed. There must be no new SVG image, guide or layer. Undo moves the same parts back together. With no camera photo, preserve work area and reference stock flows. Show a retryable explanation for an empty or failed scan.

16. A compound letter such as A, B or D has a single outside ring. Pack that silhouette regardless of the order of the counters. The holes remain part of the letter and cannot receive other parts. Keep a conservative box for disconnected strokes, open paths or ambiguous contours.

17. In Edit → Smart Nest → Stock shape enter a custom 200 × 120 mm rectangle. Place it at the usable upper-left corner, preview and apply within it. Repeat in inches. Reject empty, zero, non-finite and over-bed dimensions. The canvas dimensions and stock drawing stay unchanged.
18. Choose a visible closed shape on this canvas via a thumbnail as in the shape mask picker. Exclude the chosen shape and all reference objects from moving, even with a mixed selection. If only the chosen shape is selected, use the other eligible artwork. Changing or deleting the boundary invalidates a proposal.
19. On each canvas of Acrylic Monstera Plant and on Winter Wonderland Village, run Smart Nest without selecting individual details. Identify physical pieces using closed cut outlines. Enclosed slots, interior cuts, scores, engravings and overlapping bitmap or filled detail travel with the owning piece, including across layers. The preview and solver count pieces. Never turn the scores into separate cut perimeters or fuse the original objects. Undo and redo preserve registration and layers.
20. Nest a lone open engraving beside a concave part. Allow a minimum of 1 mm total width around the open stroke, even if it is horizontal or vertical. A fill or image outside a cut remains a separate part. A line crossing an edge belongs to that piece. A detail in a notch with no real contact stays separate. Test ambiguous overlaps, reversed and fragmented perimeters, nested slots and a quarter turn.

## Must not change

- `helpers/path/stitchContours.ts` via `app/components/beambox/PathPreview/ObjectPreview/geometry.ts` — keep the 3D perimeter stitcher's existing tolerance, unique pairing, orientation and fragment count limit for the object preview, assembly kits and model worker.
- `smartNest/curvedStock.ts` via `smartNest/stock.ts` — retain conservative stock erosion and hole expansion, native arc rotation and the current numeric limits.

- Camera preview consumers in Auto Fit and object snapping keep their capture, cache and detector settings. Smart Nest reads the preview on demand without changing it or persisting camera data.
- `ILang.ts` and all locale dictionaries — preserve existing panel keys and units for other dialogs.

- `SvgNestButtons.tsx` via `app/actions/dialog-caller.tsx` — `app/actions/beambox/menuActions.ts` keeps menu availability and existing shortcuts.
- `SvgNestButtons.tsx` via `app/actions/dialog-caller.tsx` — `app/components/beambox/RightPanel/ActionsPanel.tsx` opens the same settings and honors existing availability.
- `svgnest.js` via `SvgNestButtons.tsx` — retain spacing in canvas units, one or four orientations and the genetic search on fallback.
- `smartNest/session.ts` via `SvgNestButtons.tsx` — preserve source validation, group membership, preview-only search, stop, single-sheet checks, atomic apply and undo.
- `smartNest/placement.ts` via `smartNest/session.ts` — retain the 1e-6 spacing tolerance, reject actual overlaps and allow touching at zero gap.
- `app/svgedit/commonLine/jobScene.ts` via `prepareCutScene` — keep the exact same eligibility, work limits and layer-level deduplication on detached export and simulation copies. `PathPreview/coincidentOutlines.ts` retains its paint exclusions.
- `apps/app/webpack.config.js` — Electron packaging keeps the existing worker entries and copied assets.
- `apps/web/webpack.config.js` and `apps/web/webpack.prod.js` — Web builds preserve existing asset bytes and service worker cache policies outside the nesting asset directory.
- `.gitattributes` — Git checkout behavior outside the nesting asset directory stays unchanged.
- `app/lang/*.ts` and `interfaces/ILang.ts` via `useI18n` — all consumers keep existing keys and placeholders. Only add messages in `beambox.tool_panels._nest`.

## Design

Use temporary physical parts over the existing group units. Use geometry and actual intersections to distinguish closed perimeters, nested holes and artwork. Only the outer cut determines the packing envelope of each physical piece. Transform all its source units using the same rigid move. Unattached open marks use a buffered envelope. Keep the selected stock fixed. Validate every proposal against the same contours shown in the preview. Never write a permanent union, move a source to a different layer or add stock geometry to the document. Preserve the established temporary group, selection, rollback and history contracts. Use the bundled templates and the 3D preview's treatment of split boundaries to check geometry.

For a custom rectangle, position its corner at the usable work area's minimum x and y. Reject an empty, nonpositive or oversized entry. Dimensions follow the current mm or inch preference. For a closed drawing shape, show a cached thumbnail, the object name and the layer in a searchable list. Display the size of the selected board. The chosen shape stays in its original layer with its original output settings.

Within the eligible set, order cuts by area. Attach interior cuts only after testing containment of the entire polygon, including edges spanning a concavity. Reuse the 3D stitcher for unambiguous fragments of one path. Use the longest clipped stroke to assign a score or open line and the greatest intersection area for artwork. Ties use the first matching perimeter in descending area order. Attached marks may extend beyond the cut and do not consume extra packing space. A separate image uses the transformed image frame including transparency. An independent open line reserves at least 1 mm total width without changing its actual stroke. Use a conservative box for disconnected shapes that must travel as one object.

For more than 8,192 sampled vertices, or at least 20 pieces and more than 2,048 vertices, first search with convex hulls for parts above 64 vertices. Retry with full contours when this gives no verified sheet and the job fits worker limits. An envelope can leave a usable recess empty. Repair tiny reversed seams for the search using a 0.01 mm outward offset that contains the original or use the hull. Keep shared-edge searches exact. Recheck the original part perimeters and verify every member's transform after moving. Keep the rotation pivot at full precision when serializing to SVG. Ignore a bitmap display filter refresh from clearing selection while still invalidating a changed frame or drawing.

The stock control shows its source and physical size. An opt-in scan reads the existing local preview and invokes the same detector used by Auto Fit. Remap camera pixels to the original bed, keep the original concavities and validate the resulting rings. A highlighted photo overview and the stock picker describe the same choice. The panel is draggable, supports a keyboard select, keeps spacing and rotation editable while idle and retains Start, Stop, Done and Escape behavior. Changing camera, canvas or dimensions invalidates the captured geometry before applying. Only geometric coordinates go to the Swiftray worker.

Draw tentative outlines on the selector overlay for the work area, reference material and camera material. Clear them after applying or closing. Keep proposals separate from the saved SVG. Show original perimeters and internal cutouts within the selected stock. Check membership before geometry. Use bounding boxes for quick rejection of distant pairs and compare polygons for close pairs. The dialog shows a miniature of the verified sheet or a breakdown of unplaced parts while searching and applies the best valid placement once on Apply layout, Done or Escape. Until a verified result arrives, Stop ends the search without moving parts. Apply layout keeps the panel open. Done applies and closes. Verify the sources and current canvas before writing. Use one undo batch.

In `smartNest/partGeometry.ts`, normalize relative and shorthand commands before sampling. Apply the full SVG matrix from `matrixToCanvas` once to each local outline or fallback box. The editor writes translations in parent coordinates, so reject transformed parents and inline CSS transforms before search. After applying a proposal and returning cross-layer members to their layers, compare the resulting vertices with the preview before recording history. Allow 0.01 canvas units (0.001 mm) for SVG float precision. Roll back all moves if any vertex exceeds that tolerance.

For native circles and ellipses use a circumscribed 64-sided polygon in local coordinates. Every side is tangent, and the four axial extrema align with the element bounds. This avoids losing clearance at diagonal contacts. Quantize the Clipper overlap check on the same 1e-7 canvas grid as both solvers. A coarser grid can turn a shared slanted edge into an apparent overlap.

Read each source and descendant's original `transform` before moving. Chromium can change the live SVG transform list without recording an attribute mutation. Use these snapshots for history and rollback alongside observed changes to geometry and group attributes.

The dialog still prepares SvgNest for fallback. A fresh module worker per request runs the same seeded search twice for jobs with multiple parts. One iteration gives the first proposal and eight iterations include that proposal in a larger search. The session checks both against the original contours. Stopping terminates the worker, including an in-flight synchronous solve. For a plain work area use SvgNest directly for jobs over the input limits or a runtime without workers or WebAssembly. If the final worker fails, takes over 15 seconds or finishes without a verified solution, use SvgNest for ordinary rectangular jobs unless the session is stale, stopped or a part is oversized.

Choose a stock contour explicitly from visible reference layers or editable drawings on the current canvas. Keep all references and the stock object fixed. When only the stock is selected, lay out the remaining eligible drawing. Otherwise respect the current selection. With no selection use the visible, unlocked drawing on this canvas. Require a single closed contour with disjoint interior holes. Approximate native ellipses with 96 inscribed sides. For curved paths, subdivide Béziers and sample elliptical arcs to within 0.05 local units. Inset the material by 0.051 local units to cover the approximation and rounding. Reject a collapsed or disconnected result. Test the entire part with Clipper difference against the even-odd sheet, then check edge distances in both directions. Verify layer and stock identity and changes before applying.

At zero spacing request common cuts only for individually editable straight closed strokes that qualify for the existing merge operation on one laser layer. Use that operation’s line index on the placed geometry to display shared segments. The document stores original shapes. Export and simulation still process detached job copies. Neither special job can use the rectangular fallback.

## Data contracts

Each placement refers to a zero-based physical part index, a rotation in degrees about the origin and an x/y translation in canvas units. The worker returns `placements` grouped by sheet and unplaced `paths`. Retain each explicit cross-layer group as one unit. Each physical part maps to one or more intact units. The existing fallback for objects without a single usable contour is a box. Nothing new is persisted. Send part coordinates, work area bounds, spacing, rotation count, optional fixed `stock` with `outline` and `holes`, and an optional `mergeLines` flag to the worker. With the flag set, the solver reports `mergedLength` and unique segments in `cuts` for each sheet. Preview and output use the editor’s own line index on the placed geometry. The Swiftray limit is 256 parts, 2,048 points per contour and 32,768 points per job.

## Performance and packaging

Use the bundled Clipper library. Keep expensive geometry checks out of React rendering and discard stale worker replies before they update the search. Ship the shared public script and the Swiftray source archive with both clients. Copy the worker, bridge and WASM unchanged. Key their on-demand Web cache by one content revision.

In Chrome 159 on an Apple M4 Pro, the median time from worker creation through the first checked response was 7.30 ms. The median through both responses was 7.85 ms. These figures summarize 52 per-job medians with five fresh workers per job. Playwright fulfilled asset requests from disk. SVG extraction, the optional fallback and rendering were outside the timer. From the Beam root, pass the generated Swiftray `layouts.json` and an output CSV path to `node tools/swiftray-nesting/verify-worker.mjs` to repeat the measurement.

## Rollout

Sync with `node tools/swiftray-nesting/sync.mjs <Swiftray build output>`. Land the adapter, assets and regression tests together.

## Open decisions

1. ~~Separate confirmation before placement~~ Resolved 2026-12-16. Retain Stop, Done and Escape for a verified single sheet.

## Risks and follow-ups

The report describes a verified single sheet without guaranteeing the tightest fit. Curves in a part use adaptive sampling with a 0.02 mm tolerance. Native ellipse contours may reserve up to about 0.12% extra radius between tangent contacts. Per-sheet thumbnails and multipage output are separate work.

## Test plan

- Scenarios 17–18. Validate stock dimensions in both units, the stock dropdown, selection and stale input, unchanged material and undo.
- Scenarios 19–20. Check containment, true intersection, isolated art, the 1 mm envelope, transformed cross-layer details, and undo/redo. Inspect the real template assets and run the placement worker in Chrome.

Run the Smart Nest Jest suites in band. Exercise the real placement algorithm for scenarios 1–3, inject malformed results and boundary cases for 4 and test dialog sessions, group handling, failure and history for 5. For 6, test scaling, reflected shorthand, a transformed fallback box, a transformed parent, point-only paths, line segments and rollback of an incorrect move in `SvgNestButtons.spec.tsx`. For 7, suppress transform mutation records in the dialog tests and verify undo and redo both with and without an existing matrix. Repeat the rectangle cases via both entry points in the editor. The 2026-12-16 local Web check of the smaller rectangles preserved (10, 10) and (90, 90) mm during preview. Stop moved them to (2, 2) and (2, 119) mm, and one undo and redo restored the corresponding positions.

Local Chrome on 2026-12-16 rejected the 500 mm wide scaled path. Two paths using relative and horizontal and vertical commands with scale factors of 0.5 and −0.5 on the horizontal axis produced the same 150 × 115 mm placement as the rectangles. The two 100 × 390 mm paths rotated to 390 × 100 mm at (2, 2) and (2, 104) mm. Undo restored both original matrices and path data. Redo restored the one-sheet layout.

For 8–10 run the worker and dialog tests in band. Run `node tools/swiftray-nesting/verify-worker.mjs` to verify a real Chrome worker with rectangular, oversized and concave parts. Run `node tools/swiftray-nesting/sync.mjs --check` to check the revision and solve using the shipped bridge and binary. Pass the emitted nesting asset directory as the next argument to verify copied bytes.

On 2026-12-16 the focused Jest suites passed all 59 tests. Chrome 159 exercised the shipped worker, including a failed binary download. Electron 43.8.1 loaded the worker from copied local assets and returned both rotated rectangles on one sheet. Using Swiftray’s 52 generated jobs with their corpus seeds, the editor accepted 39 complete and 13 partial proposals at one iteration, and 43 complete and 9 partial at eight. No proposal was invalid. The worker uses a fixed seed of 42, which produced 42 complete and 10 partial proposals at eight iterations. Partial proposals describe remaining work but cannot modify the drawing.

For 11–13 run the stock, common-line export and dialog suites. The Chrome worker test also passes a concave remnant with a hole to the shipped WASM and checks both search budgets. A pair of 4 × 10 mm bars shared a 10 mm edge. Chrome measured 56 mm of strokes on the editable shapes and 46 mm on the detached export copy. A larger part bridging the hole was left out. These checks cover SVG geometry before machine-specific processing.

### Camera stock verification

- In Chrome at 1280 px (Traditional Chinese, light) and 1024 px (English, dark), feed a synthetic 1800 × 1200 bed photo to the production FLUXGhost OpenCV detector and run the bundled Swiftray nesting worker. Connect the detector directly for this check. No physical camera or machine is required.
- The two usable islands are separate choices. Choose the smaller outline from the photo and switch back to the large L-shaped offcut. The solver receives one 98-vertex boundary, one circular exclusion and six parts. Six verified placements appear on the overlay. Apply once, undo once and confirm that the first part returns to its original position. A retake must remove the overlay and block the old choice.
- The camera preview is a suggestion. Check the highlighted material edges and holes before applying. Low contrast and reflections can hide real openings. Do not combine separate islands into one enclosing polygon.

### Verification of selectable stock and physical parts

On 2026-12-16 the local web editor in Chrome used the bundled Swiftray worker. Custom 200 × 120 mm and 8 × 4.5 in boards reached the worker as 2,000 × 1,200 and 2,032 × 1,143 canvas units. A concave 195 × 110 mm outline with a hole remained fixed with two selected parts and with all six eligible parts.

| Built-in HEXA drawing | Input paths | Physical parts | Rotated parts | Maximum registration error |
|---|---:|---:|---:|---:|
| Acrylic Monstera Plant, planter | 32 | 7 | 2 | 0.000027 mm |
| Acrylic Monstera Plant, leaves and stems | 543 | 11 | 10 | 0.000028 mm |
| Winter Wonderland Village | 375 | 47 | 41 | 0.000048 mm |

Compared 18,166 anchors and control points with each part's proposed rigid transform after application, SVG serialization and redo. The table rounds the maximum errors up. All 950 paths stayed on their original layers and undo restored the drawing. Assembly recipes provided independent expected cut memberships only in tests.

In a separate drawing with seven source objects, the outer path, slot, open curved score, filled triangle and bitmap moved as one. An isolated horizontal stroke reserved 10 canvas units of width and a second bitmap kept its own frame. A 76 × 238 mm board forced the first piece to rotate 90°. Both the full work area and the narrow board passed apply, undo and redo checks. These checks measure the editor's geometry and exclude hardware accuracy.
