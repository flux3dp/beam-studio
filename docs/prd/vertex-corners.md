# Editable vertex corners

| Field | Value |
| --- | --- |
| Status | Implemented on `simon-vertex-corners`. Browser and device acceptance pending. |
| Author | Codex |
| Created | 2026-12-12 |
| Target product | Beam Studio desktop and web, including the mobile web layout |
| Owner area | SVG editor and right panel |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/{OptionsPanel,PathEditPanel}.tsx`, `packages/core/src/web/app/svgedit/{path/Path,operations/pathActions,transform/coords,transform/recalculate,svgcanvas}.ts`, `packages/core/public/js/lib/svgeditor/sanitize.js` |

## Summary

Apply a circular fillet or straight chamfer to all eligible vertices of one shape, or to selected vertices in Edit Nodes. The user can edit the original vertices, change the size or style, and remove the treatment.

## Background and current state

`RightPanel/OptionsBlocks/RectOptions.tsx` writes a rectangle's SVG `rx`. `RightPanel/PathEditPanel.tsx` offers sharp/smooth Bézier controls. Neither records a physical radius on an arbitrary path. `svgedit/path/Path.ts` builds grips from path segments. Its representation of a closed contour includes an explicit return to its start before Z. `svgedit/svgcanvas.ts` normalizes incoming paths in `prepareSvg` and ordinarily converts outgoing paths to relative commands in `svgToString`.

## Goals and non-goals

Support paths, polygons and open polylines. Convert a polygon or polyline to a path on its first effective edit, in the same undo step. Removing the last corner returns the sharp outline as a path. Undoing the conversion restores the original element and its polygon controls. Other primitives retain their current tools. Exclude 3D projections, licensed Noun Project artwork and text-path groups. Scope each object-level edit to a single object. Multi-object selection hides the control.

## Scenarios

1. Round all four vertices of a square, then change them to bevels.
2. Select specific vertices of a concave outline or of different subpaths, and move a treated vertex later.
3. Duplicate, transform, save, reopen and manufacture the visible outline.
4. Use other geometry tools on the finished outline.

## Acceptance criteria

1. Draw a polygon with 20 mm sides. In Object → Options, choose Round and enter 2 mm. Each eligible join has a tangent 2 mm arc. Choose Chamfer and the same value cuts 2 mm along both edges. Enter 0 to recover the sharp vertices. One Undo or Redo reverses each commit, including the first conversion. In inch mode, entering 0.1 in sets 2.54 mm.
2. In Edit Nodes, Shift-select two original vertices, including a concave join. Set their size. Only those two joins change. Select a different set with unequal values and inspect the mixed field. Move a treated grip, leave editing, then remove that treatment. The sharp join is at its new position. Repeat on the second contour of a compound path.
3. Try an open polyline, a path with a cubic between straight edges, a short shared edge and a mixed object selection. Open ends and joins touching curves have no treatment. Straight joins elsewhere remain eligible. Competing trims meet at or before the shared edge budget. A mixed object selection offers no corner edit. Keyboard users can reach the style and labeled size input, commit with Enter or blur, and enter zero. Repeat in the mobile object and node panels.
4. Move, stretch asymmetrically, rotate and duplicate a treated path. Adjust the copy independently, undo/redo and save/reopen a .beam. Verify vertices and requested size on both copies. Compare exported SVG and Path Preview with the canvas, including a dashed copy. Chamfer a rotated V, rename it and enable dashes. Undo and redo both operations. The path and rotation center stay fixed. A device job must follow the visible outline with no extra sharp contour.
5. Boolean-union, offset and simplify a decorated outline. Inspect the new outline and undo. Derived geometry follows the displayed contour. Undo restores the original editable path.

6. In the existing radius field enter 4 mm on all four corners of a 20 × 6 mm path. Keep the requested 4 and show an effective radius of 3 mm for four constrained corners. Edit one node to see its own result. Include neighboring chamfers in the edge budget, exclude them from the radius count. When the constraint disappears or the edit is undone the hint clears. Switching units must never write to the shape.

## Must not change

Paths below are relative to `packages/core/src/web` unless stated otherwise.

| Shared file / entry point | Caller and regression contract |
| --- | --- |
| `app/components/beambox/RightPanel/OptionsPanel.tsx` | ObjectPanel — rectangle radius, polygon sides, dash, infill, color and 3D source controls retain their current targets. |
| `app/components/beambox/RightPanel/PathEditPanel.tsx` (its `focusCanvas` moved to `RightPanel/utils/focusCanvas.ts`) | Dock and mobile floating panel — existing node type, connect, delete and Done actions retain their selection and keyboard behavior; Done and a disabled button still hand focus back to the canvas. |
| `app/svgedit/path/Path.ts` | pathActions, svg-editor delete and node-type controls — ordinary paths continue editing their own segments. Selection, highlighting and history still reference the live element. |
| `app/svgedit/operations/pathActions.ts` | Mouse, zoom, Edit Nodes and undo manager — grips follow source nodes, ordinary paths retain the editor's existing behavior. |
| `app/svgedit/history/history.ts` | Undo and redo — changes to corner parameters keep the rotation pivot. Object List rename and dash edits preserve that pivot. Geometry and text size changes retain their existing pivot handling. |
| `app/svgedit/transform/coords.ts` | recalculateDimensions and pathActions — ordinary shape and gradient remapping retain their current geometry. |
| `app/svgedit/transform/recalculate.ts` | Drag, resize, group transforms and paste — existing transforms keep their history and selection. |
| `app/svgedit/svgcanvas.ts` prepareSvg | setSvgContent and importSvgString — ordinary paths still normalize and close as before. |
| `app/svgedit/svgcanvas.ts` svgToString | File save, export and job scenes — existing shape precision rules and segmented-dash handling continue to apply. |
| `app/svgedit/svgcanvas.ts` simplifyPath | Actions panel — simplifying an ordinary path creates the existing undo step. |
| `app/svgedit/dashes/jobScene.ts` | dashedJobScene / expandGeneratedScene — segmentation uses displayed geometry, a detached cut path has no source-corner metadata. |
| `helpers/clipper/clipper_unminified.js` | processElementForOffset — sample the visible contour, including arcs, for offset. |
| Same Clipper parser | SvgNestButtons — preserve the shape of the container and piece outlines used for nesting. |
| Same Clipper parser | helpers/path/simplifyPath — feed cubic control points to the fitter for SVG arcs and retain existing line commands. |
| `interfaces/ISVGPath.d.ts` | Path and editing controls — live SVG element retains its identity. |
| `interfaces/ILang.ts`, `app/lang/{en,zh-tw}.ts` | useI18n — existing option and node labels continue to resolve in every locale. |
| `packages/core/public/js/lib/svgeditor/sanitize.js` | prepareSvg — allow corner metadata on path only, retain all existing filters. |
| `packages/core/public/js/lib/svgeditor/svgutils.js` | WebKit copyElem — duplicate the rendered path and its corner parameters together. Ordinary paths keep their existing precision conversion. |
| `packages/core/package.json`, `pnpm-lock.yaml`, `declarations/svg-pathdata.d.ts` | Desktop, web and TypeScript builds — declare the SVG path parser version already present in the lockfile and expose its bundled types. |
| `app/components/beambox/RightPanel/PathEditPanel.spec.tsx` | Panel regression suite — retain the desktop and mobile action tests and exercise source-node selection with a real SVG path. |

The read-only hint in `RightPanel/OptionsBlocks/VertexCornerOptions.tsx` serves OptionsPanel and PathEditPanel. Both keep the same controls and keyboard behavior. The shared `svgedit/vertexCorners/utils/geometry.ts` calculation still produces the same outline for attributesFor, transforms and export. Geometry and panel tests for scenario 6 verify this against actual arc radii. No new persisted state or confirmation step.

## Design

A one-time baked arc loses its sharp anchor and requested radius when the user adjusts it later. Keep the original path string and per-node settings. Every regeneration starts from the sharp source. The live SVG contains one path whose `d` always describes the result. Use a detached sharp segment list for node editing. Grips address the source nodes in contour order, excluding duplicate closing endpoints. Dragging changes the underlying node. Insertion/deletion retains settings on surviving identifiable vertices. A join that becomes curved loses its treatment.

For two adjacent lines, let θ be the angle between the rays pointing away from the vertex. A fillet consumes r / tan(θ/2) on each line. A chamfer consumes d. For each edge compare the sum of requested trims to its length and proportionally reduce both endpoints if necessary. Use each corner's smaller incident scale on both sides. Use the turn direction to choose the SVG arc sweep for reflex vertices. Zero-length edges, straight-through points, reversals, open ends and joins touching any curve are ineligible. Preserve untouched curve segments. Closed contours include the edge across Z. Compute each subpath independently.

`transform/coords.ts` remaps the source with the same affine matrix used to bake geometry. Retain the specified physical radius/distance on resize and regenerate circular fillets after nonuniform scaling. The new edge budget controls the effective size. Rotation transforms on the element apply equally to the grips and visible outline.

Store geometry in the SVG DOM alongside existing node metadata. The panel reads the selected element and listens for attribute changes, including history. Use the same labeled controls in desktop and mobile layouts, with the panel's unit preference. Distinguish mixed sizes and styles across selected nodes. An explicit size replaces the size on the targets. Switching style preserves each existing size and gives previously sharp targets an initial 1 mm. Choosing Sharp or entering zero clears the targeted settings.

`operations/booleanOperation.ts` builds a fresh path from displayed input. `helpers/clipper/offset/createAndApplyOffsetElement.ts` creates a separate outline. Simplify bakes the displayed path and clears source metadata in its existing history step. Other tools that replace geometry must never reactivate stale source vertices. Dashes measure the displayed path in `svgedit/dashes/{geometry,jobScene}.ts`. Clipboard serialization carries the attributes with each element. File save keeps source precision and visible path data together. Job serialization uses the displayed contour only.

## Data contracts

`data-vertex-corners` on a path contains JSON with `version: 1`, the sharp SVG path string in `source`, sparse `corners` keyed by zero-based vertex ordinal across subpaths, and `outlineCrc`, the CRC32 of the UTF-8 rendered path string. Each corner stores `style` and requested `size` in SVG user units (10 per millimetre), including values limited by short edges. With no settings, remove the attribute and use the exact source as `d`. A reader rejects invalid settings, unknown versions or a checksum mismatch, and uses the visible geometry. SVG consumers need only standard path data.

## Performance and packaging

Linear passes over vertices and edges for each regeneration. Use the existing locked svg-pathdata parser to normalize relative and shorthand commands. No additional backend, network calls or worker. English and Traditional Chinese ship in this worktree. The other 21 locales can follow with English fallback.

## Rollout (PR plan)

Land the design, then geometry, editor integration and regression coverage on the feature branch. Complete the manual acceptance checks before release.

## Open decisions

1. ~~Bake corners on application?~~ 2026-12-12 — persist sharp vertices so editing the size is reversible.
2. ~~Support curves meeting a corner in v1?~~ 2026-12-12 — limit v1 to line-line joins. A tangent circle on two arbitrary curves requires root selection, segment trimming and a shared curve-length budget. Owner to prioritize this extension.
3. ~~Scale the requested radius when resizing?~~ 2026-12-12 — keep its physical dimension, as users can adjust it separately.
4. Should a subsequent version support batch application across multiple selected objects or restoring native polygon side controls on removal?

## Risks and follow-ups

When an edit inserts, removes or reconnects nodes, settings follow surviving vertices with unique coordinates. Coincident anchors can be ambiguous after a topology change and lose their settings. Undo restores the original assignments. Moving vertices without changing topology retains settings by index.

Older editors or external SVG optimizers may strip custom attributes or rewrite path data. Their rendered outline remains usable, but resuming parametric edits requires a copy from a metadata-preserving save. Verify WebKit clipboard behavior, real file persistence and the final job contour during release acceptance.

## Test plan

Geometry Jest cases map to criteria 1–3, including winding, explicit/implicit closure, curves, open endpoints, edge budgets and exact removal. Integration checks cover persistence, undo, transforms and derived geometry for criteria 4–5. Run focused Jest suites in band and lint touched sources. Browser checks for both layouts, grip interaction, real .beam round-trip, preview and device output remain release acceptance steps.
