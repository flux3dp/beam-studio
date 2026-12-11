# Object shear, warp and deform

| Field | Value |
| --- | --- |
| Status | Design approved for implementation on simon-warp. Benchmarks and delivery status below. |
| Author | Codex |
| Created | 2026-12-12 |
| Target product | Beam Studio web and Electron, 2D object panel |
| Owner area | Canvas geometry and RightPanel/DimensionPanel |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/DimensionPanel/DimensionPanel.tsx`, `packages/core/src/web/app/svgedit/svgcanvas.ts`, `packages/core/src/web/helpers/image-data.ts` |
| External repos | FLUXGhost protocol inspected read-only. No companion release. |

## Summary

A control immediately before Flip opens a selection editor. Shear takes angles, Warp takes four corners, and Deform takes sixteen Bézier control points. Apply replaces the selected artwork in a single history transaction.

## Background and feasibility

Paths below are relative to `packages/core/src/web/` unless indicated otherwise.

* **Job contract.** `app/svgedit/svgcanvas.ts` serializes an SVG scene, including layer groups. `helpers/api/svg-laser-parser.ts` sends it with the thumbnail. `../fluxghost/docs/api/svgeditor-laser-parser.md` and `../fluxghost/fluxghost/api/svgeditor_toolpath.py:144-237` describe the handoff to SvgeditorImage. The divide endpoint is an import/conversion service. Its success cannot establish task geometry. No fluxclient parser implementation was found in either permitted tree. The editor has ordinary path, shape, text, group, symbol instance and bitmap representations. Text has its own outline stage in `helpers/path/convertToPath.ts`; `operations/disassembleUse.ts` under svgedit resolves a symbol, instance translation and wireframe state; `app/svgedit/dashes/jobScene.ts` expands physical cuts in the job copy. These establish editor behavior, not a guarantee of arbitrary matrix handling in both task engines. The common output contract here is plain path coordinates and axis-aligned PNG images in their original layers. Bake all three modes, including shear, on every supported element. No new parser flags, SVG extensions or firmware behavior.
* **Geometry.** `app/svgedit/transform/recalculate.ts` and `transform/coords.ts` absorb some affine transforms into attributes. Skewing a box or an image cannot in general be represented by changing its size and rotation. Use a homography for Warp so a straight cut stays straight. A tensor-product bicubic Bézier patch gives Deform smooth curvature and independent interior controls. Folded or near-singular fields must fail as a whole. A control point generally attracts the patch without lying on it.
* **Vectors.** Reuse the non-mutating basic shape outlines from `app/svgedit/dashes/geometry.ts` (including rounded rectangles) in preference to the live DOM replacement in `svgCanvas.convertToPath`. Outline ordinary text using positioned glyphs from `app/actions/beambox/font-funcs.ts`. Bake the visible d of a rounded/chamfered path, dropping `data-vertex-corners` (`app/svgedit/vertexCorners/model.ts`). Expand unfilled dash intervals before mapping. Protect text-on-path wrappers, variable text and regenerated parameter labels in the first version; an explicit Convert to Path operation is available for static outlines. Recurse through ordinary groups and basic vector symbol instances. Unsupported symbol viewport/style/clip semantics require disassembly before editing.
* **Raster.** `helpers/image/updateImageDisplay.ts` and `helpers/image-data.ts` render shading, threshold and layer full colour from origImage. Use original pixels, including alpha, regardless of displayed threshold. Bake the object's rotation into its new axis-aligned bounds. Sample pixel centers bilinearly with premultiplied alpha and transparent exterior. Use an inverse affine lookup within tessellated destination triangles, with sub-pixel geometric accuracy. Retain source sampling density where feasible. Limit each source and output to 16,777,216 pixels and 8192 pixels per side; reduce output density uniformly or decline an oversized input. Two 16 MP RGBA buffers alone cost 128 MiB. Decode, resample and encode sequentially per image; cancel stale work. Multi-image batches also need a total budget. Keep the rendered href and origImage together in history, following `helpers/image-edit-panel/handle-finish.ts`.
* **Protected artwork.** Reject the whole selection on any licensed `data-np="1"`, STL projection, locked content, unsupported paint server, clipping/masking, filter or unsupported leaf. The entry or dialog explains that such content must first be converted or selected separately. Never strip licensing, change layer process settings, or warp a generated 3D projection.

## Goals and non-goals

Preserve cut/fill semantics, placement, layer membership, stack order and undo. The mesh is temporary. Re-editing a committed mesh, editable warped fonts and arbitrary SVG filters are outside this release.

## Scenarios and acceptance criteria

1. Select a rectangular outline. Open the shape icon beside Flip and enter 20° horizontal shear. Apply produces a parallelogram about the selection center. Vertical shear operates on the other axis. Zero displacement creates no history entry. Undo restores the original rectangle and Redo restores the path.
2. Choose Warp on a compound path with holes. Drag a corner on a tablet or desktop. Straight segments remain straight, holes stay closed and the preview follows the pointer. Tab to a control, move it with an arrow, then press Enter. Esc or Cancel instead leaves the original geometry and undo depth intact. A crossed quadrilateral disables Apply.
3. Select a group or objects from two layers and choose Deform. Pull an interior handle. Interior strokes bend while unmoved boundaries keep their positions. Every member uses the same field. Undo once restores fonts, corner metadata and members to their own layers. Saving/reopening and job serialization produce normal path leaves without an envelope transform.
4. Select a rotated shaded photograph, drag a handle, then release. Only the control mesh and outline represent the photo during the drag. The preview returns after background computation. Rapid re-drags and Cancel discard outdated pixels. Apply, then edit threshold and shading or switch to a full-colour layer. These operations must use the resampled colour source. Undo restores source, display, transform and bounds together.
5. Try each protected case, a font that cannot be outlined, a zero-area selection and a mesh outside the supported invertibility range. Show a reason and preserve the document. Open on mobile from the same position in the horizontal object strip.

## Must not change

Planned shared integration points (feature code lives in its own modules).

| Existing file | Caller and regression contract |
| --- | --- |
| RightPanel/DimensionPanel/DimensionPanel.tsx | `RightPanel/ObjectPanel.tsx` — keep position, size, ratio, rotation and both flips for each existing panel map, including mobile. |
| RightPanel/DimensionPanel/DimensionPanel.module.scss | `DimensionPanel.tsx` — keep the position/size input grid and narrow-panel controls accessible. |
| Same stylesheet | `FlipButtons.tsx`, `Rotation.tsx`, `SizeInput.tsx`, `PositionInput.tsx` — retain dimensions, icon hit targets and focus treatment. |
| `app/lang/en.ts`, `app/lang/zh-tw.ts` and `interfaces/ILang.ts` | Language loader and typed consumers — additive object-panel strings, English fallback for the other 21 locales during branch development. |

Use selection, history, font, image and shape helper APIs without changing their existing callers. Save/load, job serialization, mouse dispatch and recalculate have no feature-specific branches.

## Design

Use an isolated SVG editing surface in a modal over the canvas. The selection takes up the available space including a margin for handles. Modal focus owns arrows (Shift for larger steps), Enter and Escape. Pointer capture supports touch. Editor zoom/pan and resize/rotate grips stay behind the modal. The preview frame is independent of bed zoom; zoom/pan in the underlying document resumes on exit. This avoids a new persistent mouse mode in `app/stores/canvas/utils/mouseMode.ts`, `app/svgedit/interaction/mouse/` and `selector.ts`. Keep local editing state in React. Use the existing selection manager for the committed selection.

Build a read-only snapshot, cache parsed vector segments and map them for preview. Use a selection-wide, axis-aligned source rectangle in scene units. Paths are subdivided using a destination-space error budget (0.02 mm for commit, 0.15 mm for preview, 10 units/mm). Bound the interpolation error for a parameter interval of length h by max ‖(F∘C)″‖ h²/8. Use curve derivative bounds and field derivatives, including for original elliptical arcs. Cap output complexity and reject over-budget edits. Avoid approximating by a midpoint-only flatness test. Multiselection uses the original members of `data-tempgroup`; ignore selection-only image borders and restore layer parents before constructing history commands. Prepare every replacement before mutating anything. Preserve ordinary groups while baking their transforms into leaves.

## Data contracts

Four corners are row-major TL, TR, BL, BR. Patch points are row-major from the top left. Source positions are normalized into [0,1]², destinations are scene units. Numeric shear is relative to the current shape and centered. A second Apply acts on the baked result. PNG source, displayed href and x/y/width/height use existing attributes. No persisted mesh metadata and no additions to the sanitizer whitelist.

## Performance and packaging

Target 16.7 ms per vector preview update at 10k nodes and under 1 s for vector Apply. Bitmap drags should issue zero raster operations. Target under 3 s for a 4000 × 4000 resample, with progress and cancellation. Measure Apple silicon JS kernels independently of browser paint, decode, encoding and job generation. A worker loaded through webpack's new Worker(new URL(..., import.meta.url)) keeps raster work off the UI thread, as in `helpers/image-edit-workers.ts`. Start with JS. Introducing WASM would require measured benefit, checked-in source, build script, generated glue and binary, plus loading tests in both products; emcc would be optional for developers and CI.

## Rollout

Commit this design, then test and land geometry, shear, vector interaction, bitmap release previews and the finished desktop/mobile entry in order. Complete the other locales before a PR.

## Open decisions

1. Owner: keep both angles in the always-available shape control (default), or dedicate more panel space to permanent fields beside Rotation? The default preserves resize/rotate handles.
2. ~~Field model~~ 2026-12-12: homography and bicubic Bézier control patch. Refuse ambiguous inverse maps.
3. ~~Commit representation~~ 2026-12-12: bake plain job-supported leaves; no backend-dependent shear.
4. Owner: confirm quality limits, modal editing versus grips on the bed, and whether a subsequent version needs automatic conversion of dynamic content or more complex symbols.

## Risks and follow-ups

A high-frequency image can alias under strong minification with bilinear sampling. Large decoded images plus PNG/undo storage can pressure memory, particularly on tablets. Conservative invertibility checks can refuse a mathematically valid drag. Installed font availability affects outlining. Machine output needs cross-engine path-preview comparison before release.

## Test plan

Scenarios 1–3: numeric field, exact corner, inverse, curvature-bound and subpath tests; DOM replacement/undo tests and dimension panel regression suites. Scenario 4: synthetic alpha and colour fixtures, output limits, stale requests, cancellation and worker progress. Scenario 5: eligibility, degeneracy and atomic failure cases. Manual release checks: Electron and web previews, mobile pointer and keyboard, save/reopen, actual layer settings and task preview in each engine. Record measured scope and remaining checks in the worktree report.
