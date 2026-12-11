# Object shear, warp and deform

| Field | Value |
| --- | --- |
| Status | First version implemented on simon-warp. Web and Electron development bundles built. Web editor and worker exercised on Apple M2. Release checks below. |
| Author | Codex |
| Created | 2026-12-12 |
| Target product | Beam Studio web and Electron, 2D object panel |
| Owner area | Canvas geometry and RightPanel/DimensionPanel |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/DimensionPanel/DimensionPanel.tsx`, `packages/core/src/web/app/svgedit/svgcanvas.ts`, `packages/core/src/web/helpers/image-data.ts` |
| External repos | FLUXGhost protocol inspected read-only. No companion release. |

## Summary

A control immediately before Flip opens a selection editor. Shear takes angles, Warp takes four corners, and Deform takes sixteen Bézier control points. Apply replaces the selected artwork in a single history transaction.

## Background and current state

DimensionPanel renders Rotation and Flip on the desktop grid and appends Flip after the mobile dimension items. Both layouts now expose the same selection editor. The desktop STL panel edits projections through a separate component.

## Feasibility

Paths below are relative to `packages/core/src/web/` unless indicated otherwise.

* **Job contract.** `app/svgedit/svgcanvas.ts` serializes an SVG scene, including layer groups. `helpers/api/svg-laser-parser.ts` sends it with the thumbnail. `../fluxghost/docs/api/svgeditor-laser-parser.md` and `../fluxghost/fluxghost/api/svgeditor_toolpath.py:144-237` describe the handoff to SvgeditorImage. The divide endpoint is an import/conversion service. Its success cannot establish task geometry. No fluxclient parser implementation was found in either permitted tree. Both `app/actions/beambox/export-funcs.ts:130` and `export-funcs-swiftray.ts:99` request the layered SVG with dash expansion. Paths and basic shapes travel in this scene. Both exporters call `convertAllTextToPath` and switch image symbols before upload. `app/svgedit/operations/disassembleUse.ts` resolves a symbol, instance translation and wireframe state. `app/svgedit/dashes/jobScene.ts` expands physical cuts in the job copy. Layer groups carry process parameters, and images carry their displayed pixels and placement. These code paths leave the behavior of skew or a general image/shape matrix inside either task engine unverified. The common output contract here is plain path coordinates and axis-aligned PNG images in their original layers. Bake all three modes, including shear, on every supported element. No new parser flags, SVG extensions or firmware behavior.
* **Geometry.** `app/svgedit/transform/recalculate.ts` and `transform/coords.ts` absorb some affine transforms into attributes. Skewing a box or an image cannot in general be represented by changing its size and rotation. Use a homography for Warp so a straight cut stays straight. A tensor-product bicubic Bézier patch gives Deform smooth curvature and independent interior controls. Folded or near-singular fields must fail as a whole. A control point generally attracts the patch without lying on it.
* **Vectors.** Reuse the non-mutating basic shape outlines from `app/svgedit/dashes/geometry.ts` (including rounded rectangles) in preference to the live DOM replacement in `svgCanvas.convertToPath`. Outline ordinary text using positioned glyphs from `app/actions/beambox/font-funcs.ts`. Bake the visible d of a rounded/chamfered path, dropping `data-vertex-corners` (`app/svgedit/vertexCorners/model.ts`). Expand unfilled dash intervals before mapping. Protect text-on-path wrappers, variable text and regenerated parameter labels in the first version; an explicit Convert to Path operation is available for static outlines. Recurse through ordinary groups and basic vector symbol instances. Unsupported symbol viewport/style/clip semantics require disassembly before editing.
* **Raster.** `helpers/image/updateImageDisplay.ts` and `helpers/image-data.ts` render shading, threshold and layer full colour from origImage. Use original pixels, including alpha, regardless of displayed threshold. Bake the object's rotation into its new axis-aligned bounds. Sample pixel centers bilinearly with premultiplied alpha and transparent exterior. Use an inverse affine lookup within tessellated destination triangles, with sub-pixel geometric accuracy. Retain source sampling density where feasible. Limit each source and output to 16,777,216 pixels and 8192 pixels per side. Reduce output density uniformly or decline an oversized input. Two 16 MP RGBA buffers alone cost 128 MiB. Decode, resample and encode sequentially per image; cancel stale work. The selection output limit is 33,554,432 pixels. Browser decoders can temporarily allocate the source before its dimensions are checked. The document asynchronously decodes origImage, then transfers an ImageBitmap to the worker. The worker does pixel reads, resampling, grayscale processing and PNG encoding. This avoids re-fetching a large Blob under browser storage pressure. Keep the rendered href and origImage together in history, following `helpers/image-edit-panel/handle-finish.ts`.
* **Protected artwork.** Reject the whole selection on any licensed `data-np="1"`, STL projection, locked content, unsupported paint server, clipping/masking, filter or unsupported leaf. The entry or dialog explains that such content must first be converted or selected separately. Pass-through groups, registered Print and Cut content, rotary trapezoid sources and transformed parent coordinate systems also require separate handling. Never strip licensing, change layer process settings, or warp a generated 3D projection.

## Goals and non-goals

Preserve cut/fill semantics, placement, layer membership, stack order and undo. The mesh is temporary. Re-editing a committed mesh, editable warped fonts and arbitrary SVG filters are outside this release.

## Scenarios

The operator can skew a selected object numerically, taper a sign while preserving straight cuts, bend interior artwork on a grid, or reshape a photograph before tuning its threshold. A selection may span several layers.

## Acceptance criteria

1. Select a rectangular outline. Open the shape icon beside Flip and enter 20° horizontal shear. Apply produces a parallelogram about the selection center. Vertical shear operates on the other axis. Zero displacement creates no history entry. Undo restores the original rectangle and Redo restores the path.
2. Choose Warp on a compound path with holes. Drag a corner on a tablet or desktop. Straight segments remain straight, holes stay closed and the preview follows the pointer. Tab to a control, move it with an arrow, then press Enter. Esc or Cancel instead leaves the original geometry and undo depth intact. A crossed quadrilateral disables Apply.
3. Select a group or objects from two layers and choose Deform. Pull an interior handle. Interior strokes bend while unmoved boundaries keep their positions. Every member uses the same field. Undo once restores fonts, corner metadata and members to their own layers. Saving/reopening and job serialization produce normal path leaves without an envelope transform.
4. Select a rotated shaded photograph, drag a handle, then release. Only the control mesh and outline represent the photo during the drag. The preview returns after background computation. Rapid re-drags and Cancel discard outdated pixels. Apply, then edit threshold and shading or switch to a full-colour layer. These operations must use the resampled colour source. Undo restores source, display, transform and bounds together.
5. Try each protected case, a font that cannot be outlined, a zero-size point and a mesh outside the supported invertibility range. Show a reason and preserve the document. A horizontal or vertical line gets a symmetric virtual thickness of 20% of its length (minimum 1 mm) to separate coincident handles. Its center stays fixed. Open on mobile from the same position in the horizontal object strip.

## Must not change

Shared integration points, relative to `packages/core/src/web/`. The test and its snapshot follow the intentional addition of the new sibling on each layout.

| Existing file | Caller and expected behavior |
| --- | --- |
| `app/components/beambox/RightPanel/DimensionPanel/DimensionPanel.tsx` | `RightPanel/ObjectPanel.tsx` — keep position, size, ratio, rotation and both flips for each existing panel map, including mobile. |
| `DimensionPanel/DimensionPanel.module.scss` | `DimensionPanel.tsx` — keep the input grid and narrow-panel controls accessible. |
| Same stylesheet | `FlipButtons.tsx` — retain both hit targets and their focus treatment. |
| Same stylesheet | `Rotation.tsx` — keep the third-row rotation input. |
| Same stylesheet | `SizeInput.tsx` — retain the space for each size field. |
| Same stylesheet | `PositionInput.tsx` — retain the space for each coordinate. |
| `app/lang/en.ts` | `app/lang/index.ts` — retain English labels and language resolution. |
| `app/lang/zh-tw.ts` | `app/lang/index.ts` — retain Traditional Chinese labels and language resolution. |
| `interfaces/ILang.ts` | All language packs and typed consumers — optional additive object-panel key. The new control supplies the English fallback for the other 21 locales. |

Use selection, history, font, image and shape helper APIs without changing their existing callers. Save/load, job serialization, mouse dispatch and recalculate have no feature-specific branches.

## Design

Use an isolated SVG editing surface in a modal over the canvas. The selection takes up the available space including a margin for handles. Modal focus owns arrows (Shift for larger steps), Enter and Escape. Pointer capture supports touch. Editor zoom/pan and resize/rotate grips stay behind the modal. The preview has independent wheel zoom and background drag-to-pan. Tab focuses each control. An arrow moves it by 0.1 mm, Shift+arrow by 1 mm. Zoom and pan on the bed resume on exit. The opaque modal mask covers the original artwork while the draft is open. This avoids a new persistent mouse mode in `app/stores/canvas/utils/mouseMode.ts`, `app/svgedit/interaction/mouse/` and `selector.ts`. Keep local editing state in React. Use the existing selection manager for the committed selection.

Build a read-only snapshot, cache parsed vector segments and map them for preview. Use a selection-wide, axis-aligned source rectangle in scene units. Paths are subdivided using a destination-space error budget (0.02 mm for commit, 0.15 mm for preview, 10 units/mm). Bound the interpolation error for a parameter interval of length h by max ‖(F∘C)″‖ h²/8. Use curve derivative bounds and field derivatives, including for original elliptical arcs. The derivative bounds use Bézier control differences, analytic sine/cosine bounds for arcs, and the positive homography denominator over the selection. Each source segment gets enough equal parameter intervals for its own curvature bound. A projective line is exact as a geometric segment. Cap each path at 500,000 commands and refuse excessive subdivisions. This bound precedes existing save/job coordinate rounding. Remove stale node/segment editing metadata along with corner parameters. Avoid approximating by a midpoint-only flatness test. Multiselection uses the original members of `data-tempgroup`; ignore selection-only image borders and restore layer parents before constructing history commands. Prepare every replacement before mutating anything. Preserve ordinary groups while baking their transforms into leaves.

## Data contracts

Four corners are row-major TL, TR, BL, BR. Patch points are row-major from the top left. Source positions are normalized into [0,1]², destinations are scene units. Numeric shear is horizontal first, then vertical, both around the selection center and limited to ±80°. Sequential composition has determinant one for every allowed angle pair. A second Apply acts on the baked result. PNG source, displayed href and x/y/width/height use existing attributes. No persisted mesh metadata and no additions to the sanitizer whitelist.

## Performance and packaging

Target 16.7 ms per vector preview update at 10k nodes and under 1 s for vector Apply. Bitmap drags should issue zero raster operations. Target under 3 s for a 4000 × 4000 resample, with progress and cancellation. Measure Apple silicon JS kernels independently of browser paint, decode, encoding and job generation. A worker loaded through webpack's new Worker(new URL(..., import.meta.url)) keeps raster work off the UI thread, as in `helpers/image-edit-workers.ts`. Use JS. Introducing WASM would require measured benefit, checked-in source, build script, generated glue and binary, plus loading tests in both products; emcc would be optional for developers and CI.

### Measurements

Apple M2, Node 24.16.0. `packages/core/src/benchmarks/object-warp.ts` creates a 10,000-node path (three line endpoints to one quadratic) and a 4000 × 4000 RGBA source. Vector times are the median of 15 warm samples from cached normalized geometry through construction of the output d. Image times are the median of three warm samples including output allocation and bilinear sampling.

| Mode | Vector preview, ms | Vector commit geometry, ms | Raster kernel, ms |
| --- | ---: | ---: | ---: |
| Shear, 15° | 9.84 | 15.78 | 475.21 |
| Warp, one corner displaced 280 units | 2.66 | 4.73 | 721.98 |
| Deform, one interior control displaced 360 units | 5.26 | 9.22 | 692.16 |

In headless Chrome the built web editor updated a 10k-node Deform preview in 6.0 ms median including the SVG bounds read. Apply through DOM replacement took 65.5 ms. A synthetic 4000 × 4000 bitmap showed only guides during a simulated pointer drag at 16.7 ms median between frames. Release to preview was 1.62 s and cached Apply took 28.4 ms. Timing depends on image content and compression. On a 13.7 MB gradient PNG, the final decode/worker pipeline took 1.68 s for Warp and 2.00 s for Deform, including both source and threshold display PNGs. The samples met the targets without compiling a WASM alternative. These numbers do not establish parity with other hardware, nor a JS/WASM speed ratio.

## Rollout

The PRD, geometry, shear, vector editor, bitmap previews and desktop/mobile entry landed in separate branch commits. Complete the other locales before a PR.

## Open decisions

1. Owner: keep both angles in the always-available shape control (default), or dedicate more panel space to permanent fields beside Rotation? The default preserves resize/rotate handles.
2. ~~Field model~~ 2026-12-12: homography and bicubic Bézier control patch. Refuse ambiguous inverse maps.
3. ~~Commit representation~~ 2026-12-12: bake plain job-supported leaves; no backend-dependent shear.
4. Owner: confirm quality limits, modal editing versus grips on the bed, and priorities for supporting more symbol styles and dynamic content.
5. ~~WASM for v1~~ 2026-12-12 — JS met the measured targets. Both webpack targets emitted the worker without emcc.

## Risks and follow-ups

A high-frequency image can alias under strong minification with bilinear sampling. Large decoded images plus PNG/undo storage can pressure memory, particularly on tablets. Conservative invertibility checks can refuse a mathematically valid drag. Outlines describe centerlines and filled areas. A variable-width expansion of a painted stroke is outside this version. Stroke-only dash patterns become physical cut intervals. Filled, inherited and full-colour dash appearances require a separate conversion. Plain shapes use supported numeric SVG geometry. Static text needs its exact font and glyphs. Live text-on-path and mixed-style spans require explicit outlining. A simple vector symbol without a viewport mapping can expand into a group, including the standard wireframe case. Nested references, custom styles, filters and masks require disassembly or conversion. The raster selection accepts an editable origImage and stretch or centered-meet fitting. The mesh tessellator allows up to 512 cells per axis and bounds destination interpolation to a quarter pixel at the requested density. Machine output needs cross-engine path-preview comparison before release.

## Test plan

Scenarios 1–3: numeric field, exact corner, inverse, curvature-bound and subpath tests; DOM replacement/undo tests and dimension panel regression suites. Scenario 4: synthetic alpha and colour fixtures, output limits, stale requests, cancellation and worker progress. Scenario 5: eligibility, degeneracy and atomic failure cases. Web checks completed on Apple M2 include a two-layer selection through job serialization and undo/redo, Montserrat text to job path, a 10k-node path through SVG serialization/reopen and undo/redo, and a 4000 × 4000 bitmap through the binary `.beam` writer/reader. The reopened colour PNG matched byte for byte and regenerated threshold, shading and full-colour displays. Release checks remain for packaged Electron, physical tablet input, screen readers and task preview in each engine.
