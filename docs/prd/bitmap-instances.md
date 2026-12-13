# Shared bitmap copies in production layouts

| Field | Value |
| --- | --- |
| Status | Implemented locally on simon. Editor and FLUXGhost conversion verified on macOS. Physical production validation is outstanding. |
| Author | Codex for FLUX Product |
| Created | 2026-12-12 |
| Target product | Beam Studio desktop and web, 2D editor |
| Owner area | SVG editing, clipboard, project files and job preparation |
| Related code | `packages/core/src/web/app/svgedit/operations/clipboard/`, `packages/core/src/web/app/svgedit/svgcanvas.ts`, `packages/core/src/web/helpers/layer/layer-helper.ts`, `packages/core/src/web/helpers/image-edit.ts`, `packages/core/src/web/helpers/beam-file-helper.ts`, `packages/core/public/js/lib/svgeditor/sanitize.js` |
| External repos | No changes to FLUXGhost, Swiftray, fluxclient or firmware |

## 1. Summary

A production operator may place the same photograph hundreds of times in a jig. A copy should cost the space for one placement. Store the pixels once inside a document-owned SVG symbol and put a lightweight SVG use at each position. Let each placement keep its identity, transform, layer and machining settings. When an image operation commits new pixels, replace only the edited use with an independent image. No new controls or language strings are needed.

## 2. Background and source audit

Paths below are relative to `packages/core/src/web/` unless prefixed with `packages/` or `apps/`. The pre-implementation audit covered image and use construction, selectors, original/display URL reads and writes, DOM cloning, reference ownership, history, sanitization, and every job and project serialization entry point in the shared core and application shells. The following are the decision points.

| Area | Existing code and implication |
| --- | --- |
| Import | `app/svgedit/operations/import/readBitmapFile.ts` creates an image with a blob URL in `origImage`, plus a processed PNG in the XLink href. The display can arrive asynchronously. `app/actions/beambox/svg-editor.ts` handles pasted image files and replacement. `helpers/convertToImage/createAndFinalizeImage.ts` and puzzle generation also create images. Single-image input should continue to work without a definition. |
| Entry points | `app/actions/beambox/menuActions.ts`, `app/components/beambox/RightPanel/ObjectPanel.tsx` and `app/svgedit/interaction/mouse/index.ts` (Alt-drag) call `cloneSelectedElements`. Duplicate uses `app/svgedit/operations/clipboard/actions/{copy,paste}.ts`. `app/components/dialogs/autoFit/apply.ts` takes one local `snapshotElements` and calls `pasteElements` for each additional contour without replacing the system clipboard. Grid and circular arrays there paste cached clipboard data and have preview commands. `helpers/hooks/usePreviewModal.ts` retains the original nodes and selects inserted artwork on confirmation. |
| Clipboard | `app/svgedit/operations/clipboard/class/Clipboard.ts` collects symbol references and layer names. `MemoryClipboard.ts` retains object references. `NativeClipboard.ts` serializes child nodes and refs, fetches originals of top-level images and remaps IDs through `packages/core/public/js/lib/svgeditor/svgutils.js` (`copyElemData`). A blob URL can expire after the source tab closes. `helpers/paste.ts` in the clipboard folder deep-copies each vector symbol and asks `helpers/symbol-helper/symbolMaker.ts` for an image preview. Applying that path to these bitmaps would defeat sharing. |
| Layers and groups | `helpers/layer/layer-helper.ts` clones children directly using `drawing.copyElem`. `app/svgedit/canvases/canvasManager.ts` invokes that path with an explicit source from another canvas. `app/svgedit/group/crossLayerGroup.ts` remaps group membership after paste. `app/svgedit/selection/{SelectionManager,originalLayer,tempGroupFreeScene}.ts` moves members out of layers during multi-selection and reconstructs their order for saving. |
| Geometry | `app/svgedit/transform/{coords,recalculate}.ts`, `app/svgedit/utils/getBBox.ts`, `app/svgedit/operations/{makeSameSize,flip}.ts` and `app/components/beambox/RightPanel/DimensionPanel/DimensionPanel.tsx` distinguish image rectangles from vector symbols. Ordinary uses can retain scales in a transform matrix. Bitmap dimensions must remain usable by crop and raster tools. |
| Editing | `app/stores/selectedElementStore.ts` supplies ObjectList and menu categories. `app/actions/dialog-caller.tsx`, `app/components/dialogs/image/index.tsx`, `helpers/image-edit.ts`, `helpers/image-edit-panel/handle-finish.ts`, the image option blocks and file replacement check tags or use image attributes. `app/svgedit/warp/scene.ts` rejects general symbols containing images. `app/svgedit/history/{history,CustomCommand,undoManager}.ts` supports reversible changes in a single batch. |
| Appearance | `helpers/color/setElementsColor.ts` traverses vector definitions, and `helpers/image/updateImageDisplay.ts` renders mono or full-color display pixels. Per-layer filters must stay local. `app/svgedit/layer/layerManager.ts` detects gradient content by querying images. `helpers/layer/{check-vector,check-cut-layer-fill}.ts` and the export speed warning already inspect referenced content. |
| Lifetime and persistence | `app/svgedit/operations/delete.ts` collects top-level use refs after removal. `app/svgedit/utils/findDef.ts` keeps definitions in a separate `#svg_defs` SVG. `app/svgedit/svgcanvas.ts` temporarily reunites them for normal serialization, copies them for background save and enumerates originals only in `#svgcontent`. `helpers/file/export/utils/beam.ts` joins that SVG and originals. `helpers/beam-file-helper.ts` block 2 restores originals by image ID after `app/svgedit/operations/import/{importBvg,setSvgContent}.ts` has loaded the scene and moved definitions. `packages/core/public/js/lib/svgeditor/sanitize.js` has per-tag whitelists and requires a local XLink reference on uses. |
| Rendering | `app/components/beambox/CanvasesPanel/thumbnails/renderCanvasThumbnail.ts`, `app/actions/beambox/export/generate-thumbnail.ts`, `app/components/beambox/PathPreview/ObjectPreview/snapshot.ts` and AutoFit previews include referenced defs. `helpers/image/originalColors.ts` serves Print and Cut. `helpers/device/framing.ts` and `helpers/layer/convertBitmapToInfilledRect.ts` simplify bitmap extents for contours. `helpers/myAssets/fragment.ts` excludes both image and use. |
| Jobs | `app/actions/beambox/export-funcs.ts` and `export-funcs-swiftray.ts` update resolution, prepare printing and request an active-canvas job scene. `helpers/layer/{convertShapeToBitmap,annotatePrintingColor,layerToImage,convertClipPath}.ts` expect image nodes. Clip conversion can replace a referenced symbol. `app/svgedit/dashes/jobScene.ts` already works with detached job geometry. `helpers/api/svg-laser-parser.ts` consumes serialized images. No changes to binary FCode readers, task formats or machine commands are needed. |

## 3. Goals and non-goals

- Scale editor pixel payload and saved image data with the number of distinct image versions. Placement metadata scales with placement count.
- Keep the copy workflow, artwork positions and visible image tools unchanged. Preserve editability through save, autosave, load, undo and redo.
- Keep imported vectors, vector preview symbols, variable text, barcodes, background images and 3D photo projections on their existing paths.
- Do not deduplicate arbitrary separate imports by visual similarity. Do not resample originals to achieve savings. Backends may still need a full raster per placement during job conversion.

## 4. Scenarios and acceptance criteria

Use an asymmetric color PNG with transparency and recognizable corners, plus a second visibly different photograph. Use a checkerboard or a letter in one corner to make rotation and mirroring observable. Inspect the saved SVG and image blocks in addition to the canvas.

| ID | Operation | Observable result and edge case |
| --- | --- | --- |
| A1 | Import a PNG, copy without pasting, then Duplicate. Duplicate the copy and Alt-drag either placement. | Copy alone leaves one editable image and no new history. Each successful copy adds one independently selectable placement. All placements reference one bitmap symbol containing one image. Undo to before the first duplication restores the standalone image. Redo restores the shared placements. |
| A2 | Copy, move or edit the source, then paste twice and paste in place. Cut the last instance and paste it back. Copy a group into another tab and close the source tab before pasting. | Clipboard positions and pixels are snapshots. Pasted IDs are unique. Repeated pastes share one destination definition. A missing source tab or a colliding local ID cannot substitute another photo. Inner engraving receives the normal image conversion input. If a group’s image cannot be packaged, Cut keeps the objects and the previous clipboard. A paste event uses the project data captured by that event, including legacy records with no copy ID. |
| A3 | Preview a 10 × 10 grid, change spacing, cancel, then confirm. Repeat with a rotated circular array. | Cancel restores the original artwork, definition count and selection. Confirm selects 100 placements for the grid, never the definition. Undo and redo each take one step. Rotation, spacing, variable offsets and preview limits stay intact. |
| A4 | Duplicate a group containing a path and two different photos, duplicate a layer, duplicate a canvas, move a copy to another layer and delete the original canvas. | Each source keeps its own pixels. Cross-layer groups retain new group IDs, names and stack order. Surviving copies remain visible and editable. Hidden or inactive canvases participate in reference ownership. |
| A5 | Select a copy, translate, resize non-proportionally, rotate, mirror, group, ungroup, change layer color and change machining-only settings. | The object still uses the shared source. Its dimensions and position match a plain image under the same operations. Other placements and their colors stay fixed. A change between mono and full color can require a separate display version. |
| A6 | Open Crop or Edit, cancel, then commit a crop. Repeat from a shared copy for threshold, shading, invert, replace, sharpen, curve, stamp, warp and successful AI edits. | Cancel, validation failure and read-only inspection leave the use intact. A committed pixel change affects only its target, producing an independent image in the same stack position with its object identity and layer settings. Undo restores the shared object in one action. Redo restores the edit. Changing the former original follows the same rule. |
| A7 | Delete placements one by one, then remove a whole group, layer or canvas. Save with no remaining placements, undo and save again. | Every referenced source remains present. The first file omits unused bitmap definitions and originals. Undo restores usable pixels and their position among the definitions even after saving. Keep the preview and vector pair when the other canvas still uses either one, including through a nested symbol. |
| A8 | Save a 100-placement document to .beam, capture a background draft with multiple selected objects, reopen each and edit one copy. Also load an older project with ordinary images and an imported SVG. | One displayed PNG per shared version and one binary original per shared definition. The draft leaves live selection and transforms intact. Reopened crops use original pixels. The older project keeps vector disassembly and accepts new bitmap duplication. |
| A9 | Compare thumbnails, external SVG, raster export, Print and Cut, framing bounds and the active-canvas job scene with individually placed images. Include different layer colors, a clip, a dashed path, and a hidden second canvas. | Correct visible geometry and filters. Backend input uses ordinary image elements with the expected transforms, shading and resolution. Unused bitmap definitions and other canvases do not contribute pixels. Returning from preview or a failed conversion leaves the document shared. No physical job is required. |
| A10 | Copy a standalone SVG or DXF, vector preview, code, STL/photo plane and a mixed selection. Inspect a malformed use that lacks its target. | Existing vector and 3D handling is retained. The bitmap path accepts only explicitly owned, valid local targets. Missing or conflicting targets cannot edit or overwrite unrelated content. |
| A11 | Duplicate the only PWM image and inspect Power settings. Start with fbm1 4.3.3 or Ador 5.3.3, then repeat at 4.3.4 or 5.3.4 respectively. | Advanced power stays available. The firmware alert blocks only below the threshold for a visible active-canvas layer. |
| A12 | Mirror a rotated asymmetric copy horizontally or vertically, then Vectorize or Outline. Try Warp and Deform on a tinted copy and a printing group. | Paths follow the displayed orientation once. Vectorize removes only its target, Outline keeps it. Editor color filters work, arbitrary filters remain unsupported. |
| A13 | Paste a group missing a bitmap reference into a document with a matching ID. Prepare a job missing its bitmap symbol. | Paste warns and makes no changes. Job preparation fails for an unresolved active placement even if no symbols remain. Same-document layer clones can reuse live definitions. |
| A14 | Duplicate a mirrored photo in a full-color printing layer, leave a mono copy on a hidden layer and preview twice. Cancel or fail the second layer during color separation. Repeat with the layer menu's permanent split, then undo and redo. | A temporary split restores original layers, order, selection and all referenced definitions on completion or failure. Repeated previews resolve the same pixels and placement transforms. Temporary splits add no undo steps. A permanent split still uses one undo step. |
| A15 | Prepare a single-color print layer with paths and a shared photo. Repeat with an unresolved placement or failed raster decode while a second layer renders. | The job keeps the shared photo separate from the converted paths. Failure rejects preparation, restores all original elements in order and releases temporary image URLs. |
| A16 | Prepare a preview with two text objects, a clipped group and bitmaps. Cancel font substitution on the second text. Repeat with a failed thumbnail or clip conversion, including contour framing with a photo projection. | Stop before upload or writing a partial SVG. Restore editable text, variable fields, photos, bitmaps, symbols and clips in reverse order, then allow a retry. If cleanup itself fails, attempt every remaining restoration and preserve the preparation error. |
| A17 | Simulate an SVG image decode, missing 2D context or canvas drawing failure during print rasterization. | The render rejects so the caller can unwind its live changes. A valid image still draws once at the requested size. |
| A18 | Request framing and fail contour preparation, extent measurement or layer cloning. Try again with the same dialog. | Close the calculation message, release the canvas and restore variable text and symbols. A retry can prepare a fresh frame. No frame starts from the failed preparation. |
| A19 | Cancel task preparation from the export menu or the time estimate, then retry. Fail SVG, raster, UV or task export and separately cancel the save dialog. | Cancellation is quiet and writes nothing. A failed export reports one error. A successful task export waits for the dialog and keeps the generated bytes. |
| A20 | Split a single-canvas passthrough project with two sections, local clips, groups, a shared bitmap and a reference strip. Fail a source read, change the project during reference rendering, and retry. | Each section refers to its own clips and groups. Image placements still share one source. A failure closes progress without removing the original layers or splitting the replacement. A successful split is one undo step. |
| A21 | Put a referenced image on Back, leave an unrelated image on Front, and request the artwork overlay in Curve Engraving. Turn it off before the image resolves and retry with a failed read. | Only Back is rasterized. A late result cannot replace the current texture. Read errors leave the measured geometry available. |
| A22 | Open Auto Fit on a rotated group with a nested symbol and punctuation in its ID. Delay rendering, change the target and simulate camera and artwork decode failures. | Only the selected branch and its referenced artwork are shown. Apply is available only with both images ready. Failure keeps Back available. |
| A23 | Save a file with source ID `0007`, pixel ID `00101` and label `003`. Edit a label while fetching the source, then reopen the file. | The downloaded scene keeps the original identifiers and label. The later edit stays in the editor. Reopened placements resolve to the saved pixels. |

## 5. Must not change

These are shared integration points. Each line identifies the callers and their existing regression contract. Paths use the same root as the audit. New code belongs under `app/svgedit/bitmapInstances/`.

| Shared integration | Caller and behavior to preserve |
| --- | --- |
| `app/svgedit/operations/clipboard/actions/copy.ts` | `app/actions/beambox/svg-editor.ts` — keep Copy read-only for live artwork and preserve layer routing. |
| Same | `actions/clone.ts` — honor the same placement after reversible representation changes. |
| Same | `actions/array.ts` — copy once per preview and preserve the clipboard cache across grid cells. |
| Same | `actions/circularArray.ts` — keep the source and independently positioned copies. |
| `app/svgedit/operations/clipboard/class/Clipboard.ts` copy | `actions/copy.ts` — layer routing and the clipboard write signal. |
| Same | `actions/cut.ts` — removal occurs only after capturing the selection. |
| `app/components/pass-through/PassThrough.tsx` | `app/components/pass-through/index.tsx` — keep the dialog available on failure and close it after one completed split. |
| `app/components/pass-through/sliceWorkarea.ts` | `PassThroughContext.tsx` — attach all created sections and their symbol definitions to the same history entry. |
| `app/components/pass-through/canvasManager.ts` | `Canvas.tsx` — the preview reflects height and guide controls. |
| Same | `sliceWorkarea.ts` — render local references on a clone, once per source. Zero top padding needs no strip. |
| `helpers/image/originalColors.ts` | `getOriginalImageHrefs` — continue to skip failed originals. The reference strip generator instead rejects incomplete strips. |
| `class/NativeClipboard.ts` support check | `operations/clipboard/singleton.ts` — detect access without writing a probe. An image, file or formatted text copied in another app must survive launch, tab preload and focus. |
| `class/NativeClipboard.ts` write and read | `Clipboard.copyElements` — keep the BX clip payload, reset the signature and include portable original data. |
| Same | `actions/paste.ts` — fresh IDs and same-tab-only STL mesh association. |
| `actions/paste.ts` | `actions/clone.ts` — duplicate offset, Alt-drag command nesting and selected results. |
| Same | `actions/array.ts` — cached grid placement, preview cancellation and variable offsets. |
| Same | `actions/circularArray.ts` — center, rotation, progress and preview history. |
| Same | `app/actions/beambox/menuActions.ts` — in-place and consecutive paste position. |
| `clipboard/helpers/paste.ts` | `actions/paste.ts` — imported vector refs, text paths and pass-through clipping. |
| Same | `helpers/layer/layer-helper.ts` — vector refs recreated once per cloned layer as before. |
| `helpers/layer/layer-helper.ts` cloneLayer | `cloneLayers` — copy layer configuration, object order, group membership and meshes. |
| Same | `app/svgedit/canvases/canvasManager.ts` — use the explicit source even off the active canvas. |
| Same | `helpers/layer/full-color/splitFullColorLayer.ts` — config-only copies contain no original artwork. |
| `helpers/layer/deleteLayer.ts` | `deleteLayers` — group nested deletions, preserve mesh synchronization and keep at least one layer. |
| Same | `removeDefaultLayerIfEmpty` — empty-layer cleanup still respects the parent command. |
| Same | `helpers/layer/layer-helper.ts` — merge must keep the sources of objects moved out first. |
| Same | `helpers/layer/full-color/splitFullColorLayer.ts` — preserve the split layers and undo the split in one action. |
| Same | `app/components/dialogs/PrintAndCut/utils/generateCutLayer.ts` — keep cut-layer regeneration reversible. |
| Same | `app/components/beambox/LayerColorBar/utils/applySwatch.ts` — retain reassigned artwork after empty layers are removed. |
| `app/svgedit/canvases/canvasManager.ts` deleteCanvas | `app/components/beambox/CanvasesPanel/utils.ts` — delete all layers of the requested canvas, retain sources used elsewhere and restore navigation on undo. |
| `helpers/hooks/usePreviewModal.ts` | `app/components/dialogs/ArrayModal.tsx` — snapshot original selection once, leave all original and inserted placements selected after confirmation and rerender. |
| Same | `app/components/dialogs/OffsetModal.tsx` — confirmation selects inserted geometry only, cancellation reinstates the starting selection. |
| `app/svgedit/selection/SelectionManager.ts` | `helpers/hooks/usePreviewModal.ts` — restore valid original selection on cancel, select artwork only on commit. |
| Same | `app/components/dialogs/autoFit/apply.ts` — repeated contours keep the main original and all new copies selectable. A failed paste rolls back the entire operation. Undo restores the original position and group angle. |
| Same | `helpers/image-edit-panel/handle-finish.ts` — reselect the committed image, including after a node replacement. |
| `app/svgedit/transform/coords.ts` and `recalculate.ts` | `operations/move.ts`, resize and rotation — preserve vector symbol matrices, text baselines, group transforms and undo. |
| `app/components/beambox/RightPanel/DimensionPanel/DimensionPanel.tsx` | `ObjectPanel.tsx` — keep local dimensions, aspect-ratio lock, rotation and position behavior on both layouts. |
| `app/svgedit/operations/makeSameSize.ts` | `app/actions/beambox/menuActions.ts` — match the largest selected dimension without changing the other axis when unlocked. |
| Same | `app/components/beambox/TopBar/StandardToolbar/commands.ts` — preserve grouped history and vector/text measurement. |
| Same | `app/components/beambox/RightPanel/ObjectPanel.tsx` — preserve the selected artwork while resizing. |
| `app/svgedit/operations/delete.ts` | Cut, Delete, trace and group removal — undo restores deleted objects and their sources in order. |
| Same | `app/components/pass-through/sliceWorkarea.ts` — remove only genuinely unreferenced use targets in the parent split command. |
| Same | `helpers/convertToImage/index.ts` — converting a selection includes source removal in its conversion command. |
| `app/svgedit/operations/releaseUseReferences.ts` | `app/svgedit/operations/delete.ts` — check all surviving placements and nested sources before releasing definitions. |
| Same | `app/svgedit/bitmapInstances/changes.ts` — pixel edits only release unused bitmap sources. |
| Same | `app/svgedit/canvases/canvasManager.ts` — check references after every layer on the deleted canvas is detached. |
| Same | `helpers/layer/deleteLayer.ts` — restore the original definitions before their artwork on undo. |
| `app/svgedit/operations/clipboard/helpers/pasteEvent.ts` | `app/actions/beambox/svg-editor.ts` — leave text inputs alone, cancel stale image decodes and stop importing a file list when its canvas changes. |
| `interfaces/Clipboard.ts` getRawData | `operations/clipboard/actions/paste.ts` — use captured BX event text when available and keep the native read fallback for menu actions. |
| `app/svgedit/operations/clipboard/class/Clipboard.ts` snapshotElements | `app/components/dialogs/autoFit/apply.ts` — keep original layers, references and grouping across repeated contours. |
| `app/svgedit/operations/disassembleUse.ts` | `app/svgedit/group/group.ts` and selection actions — imported vectors still disassemble in mixed selections. |
| `app/stores/selectedElementStore.ts` | `app/components/ObjectList/projection.ts` — retain names, badges and correct artwork type. |
| Same | `app/components/beambox/RightPanel/ObjectPanel.tsx` — multi-selection, cross-layer group and STL categories are unchanged. |
| `app/actions/beambox/beambox-global-interaction.ts`, `helpers/menubar/arrayNestAvailability.ts` | Menu and toolbar selection updates — existing SVG tools and smart nesting eligibility for ordinary uses. |
| `app/components/beambox/RightPanel/{ActionsPanel,OptionsPanel}.tsx` | Object panel desktop and mobile — vector actions, mixed selection and 3D photo controls. |
| `app/components/beambox/RightPanel/OptionsBlocks/ImageOptions/index.tsx` | Gradient and threshold blocks — use the current source for the display and preserve one undo step. |
| Same | Depth and PWM blocks — preserve texture notifications and setting-only changes. |
| `app/actions/dialog-caller.tsx` | Crop, ImageEditPanel and StampMakerPanel — retain multi-selection guards and close callbacks. |
| `app/components/dialogs/image/index.tsx` | Curve, sharpen and upscale panels — size checks, login gate and cancellation. |
| `helpers/image-edit.ts` | Image panel, crop and stamp finish — apply source, display, geometry and additional attributes together. |
| Same | Invert, background removal, upscale, curve, sharpen and rotary warp — success-only mutation and existing progress behavior. |
| Same | ActionsPanel Trace and Potrace — use original pixels and apply the placement transform once after local path sizing and translation. Preserve selection and remove only the vectorized placement. |
| `app/svgedit/operations/flip.ts` (unchanged) | Image flip — plain images may bake reflection into pixels, while shared placements retain it in geometry. |
| `app/actions/beambox/export/GoButton/checkExportBlockers.ts` | handleExportClick — count PWM images and bitmap placements with the same firmware and visibility rules. |
| `helpers/layer/check-pwm-images.ts` | ConfigPanel/PowerBlock — inspect only requested layers and exclude ordinary symbols. |
| `app/actions/beambox/svg-editor.ts` | Replace bitmap — EXIF handling, threshold and history remain local to the target. |
| `app/components/AiGenerate/utils/addCanvasImageAsReference.ts` | AI Create — obtain original pixels without changing the artwork. |
| `app/svgedit/warp/commit.ts` | Shape transform confirmation — replace only the requested roots and keep the original selection, paint, order and undo behavior. |
| `app/svgedit/warp/scene.spec.ts` | Core Jest — exercise an instance with a sibling and verify source/display parity through undo and redo. |
| `app/svgedit/warp/scene.ts` | Warp and Deform — preserve unsupported style checks and keep preview reversible. |
| `helpers/convertToImage/index.ts` | Composite selection conversion — rasterize vectors normally and include each image at its own bounds. |
| `helpers/clipper/offset/validateAndPrepareOffsetData.ts` | Offset — retain bitmap rectangle behavior and existing text and vector conversion. |
| `helpers/color/setElementsColor.ts` | `updateLayerColor.ts` and `updateElementColor.ts` — keep layer filters independent and SVG symbol recoloring intact. |
| `helpers/symbol-helper/symbolMaker.ts` | Import, zoom, thumbnail, preview and export callers — vector preview switching remains reversible. |
| `app/svgedit/layer/layerManager.ts` | Layer selection, gradient toggle, delete — preserve gradient and 3D photo indicators. |
| `app/svgedit/svgcanvas.ts` getImageSource | `helpers/file/export/utils/beam.ts` — all live plain images and 3D sources still persist, including inactive canvases. |
| Same, SVG serialization | Save, cloud and background drafts — include file notes, preserve literal IDs and labels even when numeric, and retain temporary selection and editor state for background captures. |
| Same | External SVG, PNG and JPEG exports — keep active-canvas scope, units and top expansion. |
| Same | Both job exporters — retain dash expansion, optional detached clipping and position metadata. |
| `packages/core/public/js/lib/svgeditor/sanitize.js` | `setSvgContent.ts` / `prepareSvg` — retain restrictions on links and all existing tag allowlists. |
| `helpers/image-data.ts` | Existing import, editing and display callers — retain completion callbacks, EXIF handling, CMYK and existing grayscale math. |
| Same | `helpers/image/updateImagesResolution.ts` — image read and decode failures must reject preparation without hanging or retaining temporary data. |
| `app/actions/beambox/export-funcs.ts` | Legacy job, preview and file wrapping — restore text, symbols, resolution and temporary layers after a failed preparation. |
| Same | Beam Easy — keep the wrapped file shape on success and return no scene on cancellation. |
| Same | `app/components/beambox/SvgEditor/TimeEstimationButton.tsx` — no estimate from a cancelled engine response. |
| Same | `app/actions/beambox/menuActions.ts` — await task export and preserve the default file name and filters. |
| `app/actions/beambox/menuActions.ts` | `helpers/menubar/AbstractMenu.ts` — keep empty-canvas checks, suppress cancellation and handle rejected export promises. |
| `app/actions/beambox/export/generate-thumbnail.ts` | `app/actions/beambox/export-funcs.ts` — keep the crop preference and both thumbnail URLs. Reject decode and encoding failures. |
| Same | `app/actions/beambox/export-funcs-swiftray.ts` — preserve 3D preview and the existing 2D fallback. |
| `helpers/file/export/utils/getBBox.ts` | `app/actions/beambox/export/generate-thumbnail.ts` — restore original passthrough visibility even when measurement fails. |
| Same | `helpers/file/export/utils/beam.ts` — measure the first canvas without changing which one is active. Retain the full last pixel in the extended area. |
| `helpers/beam-file-helper.ts` captureProjectExtras | `helpers/file/export/utils/beam.ts` — capture curve, variable text, paper settings and photo mode with the same SVG and binary sources, before awaiting any image bytes. |
| Same | `helpers/job-origin.ts` — retain active canvas bounds and leave existing temporary symbol state intact. |
| `helpers/image/svgStringToCanvas.ts` | `helpers/file/export/handlers/export.ts` — preserve PNG and JPEG dimensions and dismiss progress on failure. |
| Same | `helpers/file/export/utils/getBBox.ts` — measure the passthrough raster at workarea resolution. |
| Same | `helpers/file/export/utils/beam.ts` — keep file-cover scaling and return the PNG canvas. |
| Same | `helpers/layer/layerToImage.ts` — render RGB and CMYK layers separately and propagate failed renders to the cleanup logic. |
| Same | `helpers/layer/layersToA4Base64.ts` — keep the UV page dimensions. |
| Same | `helpers/device/framing.ts` — keep framing image bounds and compositing. |
| Same | `app/svgedit/canvasBackground.ts` — retain the mask size and alpha. Reject unavailable photo reads and invalidate the old mask after clearing the background. |
| Same | `app/components/dialogs/CurveEngraving/getCanvasImage.ts` — retain crop dimensions for ImageBitmap creation. |
| Same | `app/components/dialogs/autoFit/AlignModal/getArtworkCanvas.ts` — preserve one pixel of padding on each side. |
| Same | `app/components/pass-through/canvasManager.ts` — keep the downscaled reference image. |
| Same | `app/components/dialogs/PrintAndCut/utils/exportPdf.ts` — preserve PDF dimensions and variable-text cleanup. |
| Same | `app/components/dialogs/PrintAndCut/utils/computeContourPathD.ts` — preserve contour input size and cleanup on rejected renders. |
| `helpers/image/embedImageBlobs.ts` | `app/components/pass-through/canvasManager.ts` — embed a shared local URL once without changing the live artwork. |
| Same | `helpers/image/prepareArtworkPreview.ts` — resolve the visible artwork in a detached copy and report failed reads. |
| `helpers/image/prepareArtworkPreview.ts` | `app/components/dialogs/CurveEngraving/getCanvasImage.ts` — rasterize the active canvas using original vector symbols and the requested crop. |
| Same | `app/components/dialogs/autoFit/AlignModal/getArtworkCanvas.ts` — keep group transforms and include the selected placement's definitions once. |
| `app/components/dialogs/autoFit/AlignModal/AlignModal.tsx` | `showAlignModal.tsx` — send the initial and final dimensions for the same artwork, or allow cancellation without applying. |
| `app/components/dialogs/autoFit/AlignModal/KonvaImage.tsx` | `AlignModal.tsx` — dragging and rotation act on the current raster and update the controls. |
| `helpers/path/convertToPath.ts` | `app/actions/beambox/export-funcs.ts` — keep the reversible batch and the unsupported-font warning. |
| Same | `app/actions/beambox/export/withTaskScene.ts` — restore partial outlines for both job engines and retain per-character outlines for hull framing. |
| Same | `helpers/file/export/handlers/export.ts` — restore text before variable fields, including on cancellation. |
| `helpers/file/export/handlers/export.ts` | `app/actions/beambox/menuActions.ts` — preserve active-canvas SVG units, file dialog cancellation and protected artwork filtering. |
| `helpers/layer/convertClipPath.ts` | Swiftray export — restore live originals on failure and keep detached job clipping isolated. |
| Same | Promark framing — restore clipped elements before reverting bitmap and photo placeholders. |
| `helpers/image/updateImagesResolution.ts` | `app/actions/beambox/export-funcs.ts` — preserve temporary resolution and restoration for job and wrapped thumbnail exports. |
| Same | `app/actions/beambox/export-funcs-swiftray.ts` — printing, clipping, point clouds and cleanup still run in order. |
| `helpers/layer/annotatePrintingColor.ts` | `app/actions/beambox/export-funcs.ts` — annotate only single-color 4C layers for export, then revert. |
| Same | `app/actions/beambox/export-funcs-swiftray.ts` — preserve color keys and output order. |
| `helpers/layer/convertShapeToBitmap.ts` | `app/actions/beambox/export-funcs.ts` — rasterize only the vector content of the designated printing layers. |
| Same | `app/actions/beambox/export-funcs-swiftray.ts` — each existing bitmap stays separate and is processed once. |
| `app/actions/beambox/export-funcs-swiftray.ts` | `app/actions/beambox/export-funcs.ts` — keep ordinary clip handling, phase-correct dashed clipping and rendering of each clipped bitmap. |
| Same | `helpers/device/framing.ts` — return no contour on cancellation and preserve the existing hull/contour routing. |
| Same | `app/components/beambox/PathPreview/PathPreview.tsx` — retain the DPI mapping. |
| `helpers/device/framing.ts` | `app/components/dialogs/FramingModal/index.tsx` — retain working-status events for started frames, release the lock on a failed calculation. |
| Same | `app/components/dialogs/FramingModal/FramingModal.promark.tsx` — report an unsuccessful start as false so the modal can restore its selected type. |
| Same | `app/components/monitor/MonitorTask.tsx` — keep the running frame locked until stopped and return false on preparation failure. |
| `helpers/layer/layerToImage.ts` | Full-color split and shape conversion — preserve CMYK and shapes-only behavior. |
| `helpers/layer/full-color/splitFullColorLayer.ts` | `app/actions/beambox/export-funcs.ts` — temporary color separation restores each layer and its bitmap sources before the next preview. |
| Same | `app/actions/beambox/export-funcs-swiftray.ts` — preserve the order of separation, clip conversion and export cleanup on success or failure. |
| Same | `app/components/beambox/RightPanel/LayerPanel/useLayerMenuItems.ts` — permanent separation returns the new layers and commits one reversible operation. |
| `helpers/image/originalColors.ts` | Print and Cut preview and PDF — remove tint on the copy only and preserve vector origin links. |
| `helpers/device/framing.ts` and `helpers/layer/convertBitmapToInfilledRect.ts` | Contour generation and Swiftray framing — simplify to the same active-canvas bounds as images. |
| `app/components/beambox/RightPanel/OptionsBlocks/ImageOptions/index.spec.tsx` | Core Jest — keep the 3D texture and depth-control assertions while exercising bitmap history. |
| `helpers/layer/deleteLayer.spec.ts` | Core Jest — continue checking 3D state synchronization and default-layer recreation. |
| `app/svgedit/operations/clipboard/class/NativeClipboard.spec.ts` | Core Jest — keep cross-tab mesh isolation and cover nested bitmap refs. |
| `apps/web/cypress/e2e/modify/array-tools.spec.ts` | Web Cypress — retain grid dimensions, placement counts, path, text and group selection checks with shared bitmap copies. |
| `apps/web/cypress/e2e/top-bar/copy-paste.spec.ts` | Web Cypress — preserve paste offsets and all geometry, path and text checks. |

## 6. Design

### Ownership and clipboard

Build a detached clipboard snapshot when copying eligible image leaves, including descendants of real groups. Give each new symbol a document-independent ID. Record its association with the original DOM node outside the serialized scene. Use the same conversion for layer cloning. The first successful insertion installs the definition and replaces an unchanged live original with a use in the same history batch. A changed or removed original stays as it is. Copying an existing instance points directly at its source, so no chain of uses is created. Do not persist new IDs on the source just for Copy.

Preflight every clipboard bitmap against its own reference table before any installation. Whole job scenes resolve their own definitions after canvas pruning. Layer-only preview fragments may still resolve live definitions.

Keep a portable original per referenced image in native clipboard data, including nested images. Reuse local references only where identity agrees. Resolve collisions before attaching a new source. Keep non-bitmap references on the vector clipboard path. Exclude 3D projections and convert a bitmap back to an ordinary detached image before pasting it into inner engraving.

### Geometry and copy-on-write

A symbol contains a single untransformed image filling its viewBox. Set preserveAspectRatio to none for the symbol and image. The use owns x, y, width, height, transform, opacity, clip, filter, editable settings, group attributes and object name. Recalculate the rectangle like a normal image. A read resolves the referenced image without changing the live document. Canceling an editor has no effect on sharing.

A write reconstructs an image from the source pixels and the current use attributes, retaining the placement ID. Record the swap in the same command as the pixel operation. Replace nodes reversibly so earlier history still acts on the correct DOM objects. Keep symbol installation and representation swaps out of the list of newly inserted artwork used by array selection. Preview, AutoFit and image editors may hold old object references and must resolve them when selecting after a swap.

### Lifecycle, file and job boundaries

Use the whole document for ownership. Removing the last use can remove its definition with history. Independently omit any unreferenced bitmap definition and its binary original on save, including background snapshots, without destroying anything needed by undo. Keep display color and filters local to the layer. If the pixel rendering mode changes, isolate the display from other placements.

Legacy placement sampling matters to the resulting raster path. In `app/svgedit/selection/SelectionManager.ts`, returning temporary-group members to their layers calls `updateElementColor`. Pasting also calls that helper. `helpers/image/updateImageDisplay.ts` uses the dimensions at the time of this repaint for ordinary images. Retain those dimensions per instance in memory, and render each distinct source, size and grayscale configuration once for low and medium DPI jobs. The untouched original keeps its import display until that same repaint would occur. Detailed, high and ultra requests use the full original. Preference changes and a fresh file load restore native-size display behavior. A failed operation must release temporary output and leave shared placements intact.

The existing .beam container stores the definition image by ID in block 2. A detached job or temporary export scene expands references into conventional images before image-specific preprocessing, preserves instance geometry and drops redundant bitmap definitions from the serialized job. Restore temporary changes on completion or error. Active-canvas exports must omit unrelated definitions. Vector references keep their existing rendering pipeline.

## 7. Data contracts

- Marker `data-bitmap="1"` on both owned use and symbol, with a local `xlink:href="#…"`. Resolve the target by ID and validate its shape before using its pixels. Do not infer ownership from the presence of an image inside a vector preview symbol.
- The definition's child image has a unique ID suitable for the existing length-prefixed .beam source record, a display data URL and a live original URL when available. The placement carries no original bytes. The current display is the fallback for a legacy file lacking a binary original.
- Maintain the existing clipboard envelope, document version, active-canvas job contract and image block format. The sanitizer must whitelist the marker and image-specific settings on their respective tags. An older editor can render standard SVG content but may discard metadata on resave.

## 8. Performance and packaging

With N placements of one P-byte image, target O(P + N) stored image and placement data and one display image in the live document. The image-source collector should perform one blob fetch per live shared source. Array creation must avoid per-placement rendering and clipboard reads. Measure the serialized SVG, binary source count, .beam size and placement count for one and 100 copies. Inspect browser heap separately where available. File bytes alone are not heap measurements. Backend input may temporarily grow with the number of placements. No additional package, worker, service or preference is planned.

### Measurements on 2026-12-12

In a fresh Chrome profile on macOS, import `apps/web/cypress/fixtures/flux.png` (339,969 bytes), set its width to 22 mm, and set X and Y to 8 mm. In Array, choose 10 columns and 10 rows with X and Y intervals of 28 mm and 19 mm. Confirm, clear selection and download the project. Both runs used the same checkout, browser, default image downsampling and document settings, with the earlier bundle captured before implementation.

| 100 placements | Earlier bundle | Shared bitmap |
| --- | ---: | ---: |
| Downloaded .beam, including cover | 34,893,789 B | 647,247 B |
| Serialized SVG block | 863,870 B | 278,852 B |
| Original records matching the fixture byte for byte | 100 | 1 |
| Sum of original ArrayBuffer byte lengths during save | 33,996,900 B | 339,969 B |
| Change in Chrome backing storage holding those buffers after GC, single observation | 33,996,923 B | 340,028 B |

The file shrank by 98.1% and the original buffers by 99%. Neither ratio describes total heap, peak process memory, GPU memory or the generated task. Other images and layouts will differ. One displayed image and one binary original are retained for this layout. Rendering variants for different color modes can add sources.

## 9. Rollout

1. Land the data model, sanitization, clipboard and reversible ownership together with tests.
2. Enable bitmap tools, geometry parity, project persistence and job compatibility before exposing the change in a release.
3. Validate both clipboard implementations, drafts and representative export scenes. Release in the shared core for desktop and web. If rollout is paused, preserve reading and expansion of existing shared documents.

## 10. Open decisions

1. ~~Which placement owns the original?~~ 2026-12-12 — the document owns it after the first copy. All placements are peers.
2. ~~When should an object detach?~~ 2026-12-12 — at a committed pixel mutation. Selection, opening dialogs and geometry edits keep sharing.
3. ~~Should backends learn a new format?~~ 2026-12-12 — continue to send ordinary raster geometry.
4. Determine whether a later release should migrate independent duplicate pixels already present in older projects. This release only optimizes new copies.

## 11. Risks and follow-ups

The source and an array preview can be referenced by earlier undo commands. Replacing a node without reversible identity handling would leave a dead selection. A stale clipboard blob, a second tab with the same drawing IDs, or a backdrop definition from another canvas can produce a wrong image silently. Test each independently. Older editors may lose editability when resaving. High-resolution job conversion and browser shadow-tree allocations still require memory. Investigate downstream deduplication separately if measured job peaks warrant backend work.

## 12. Test plan

| Criteria | Automated or manual check |
| --- | --- |
| A1–A4 | Jest snapshot and installation tests plus Cypress Duplicate, paste, group, layer, array preview and multi-canvas exercises. Check counts and ID resolution after every undo/redo cycle. |
| A2 | With inconclusive clipboard permissions, start the editor with an image and HTML on the clipboard. No test write may occur. Change the external clipboard during the permission check and verify that the newer copy survives. A deliberate Copy may now write once. Simulate a failed original read during Cut, paste from two tabs in turn, paste a legacy record, and switch files while an HTML image is decoding. |
| A7 | Keep a nested reference and a preview on a hidden canvas. Delete an object, its layer or its canvas, then undo and redo. Test a literal numeric ID, a malformed partner link and a late deletion callback from an older document. |
| A2, A10 | Native clipboard Jest tests with a reconstructed destination and an expired source. Exercise colliding local IDs, repeated paste and the STL tests. |
| A5–A6 | Jest geometry and materialization tests, image options, image editor and warp tests. Browser checks for resizing, edit cancellation and a committed edit followed by undo and redo. |
| A7–A8 | Round-trip normal and background saves, count visible placements and original blocks. Delete the last use, serialize and undo. Inspect the sanitized SVG after reopening. |
| A9 | `app/svgedit/bitmapInstances/resolution.spec.ts` covers default and low DPI, an unchanged original, 100 placements with one resampling operation, independent sizes and grayscale settings, full-resolution layers and failed decodes. Compare the expanded scene with ordinary images, including clipping, active canvas and cleanup after failure. Exercise thumbnail and Print and Cut helpers. No commands sent to physical devices. |
| A11–A13 | Run checkExportBlockers, check-pwm-images, image-edit, warp/scene, clipboard paste and bitmapInstances specs. Check mirrored asymmetric output and undo/redo visually. |
| A14 | Run `helpers/layer/full-color/splitFullColorLayer.spec.ts` with real layer removal and history commands. Check repeated temporary separation, failure during a later layer and manual undo and redo. |
| A15 | Run `helpers/layer/convertShapeToBitmap.spec.ts` for mixed paths, concurrent layer failures, repeated cleanup and intact bitmap references. |
| A10 | Re-run selection, symbol-related, layer, clipboard and image regression suites in band. Inspect type checking and lint results separately from existing worktree changes. |
| A16 | Run the export-funcs, export-funcs-swiftray, generate-thumbnail, convertToPath, convertClipPath and SVG export handler specs. Check object identity, cleanup order, progress dismissal, original error propagation and that cancellation produces no file. |
| A17 | Run svgStringToCanvas, convertShapeToBitmap and splitFullColorLayer specs with failed and successful image events. |
| A18 | Run framing.spec.ts with rejected contours, failed measurements and failed layer clones. Check lock counts, cleanup and retry with mocked device calls. |
| A19 | Run menuActions, export-funcs and TimeEstimationButton specs. Exercise cancellation, dialog rejection and repeated error reporting. |
| A20 | Exercise the pass-through panel, canvas manager and section history specs, including a failing raster, expired bitmap, numeric symbol ID, broken bounds, retry, undo and redo. |
| A21 | Run `CurveEngraving.spec.tsx` and `getCanvasImage.spec.ts` with an inactive canvas, an unavailable definition, a shared blob, an overlay disabled before resolution, a late rejection and a retry. |
| A22 | Run `AlignModal.spec.tsx` for a delayed first selection, a replacement project with the same ID, a nested use with numeric ID, and independently failing camera and artwork loads. |
| A23 | Run `modify/bitmap-instances.spec.ts`, `file/export/utils/beam.spec.ts` and `beam-file-helper.spec.ts` for source identity and frozen project blocks. Verify the original bytes after a download and reopen, then delete one copy, undo and redo. |

On 2026-12-12, the targeted core Jest run with `--runInBand` passed all 515 tests in 42 suites, including 66 snapshots. Coverage included the bitmap model and job preparation, clipboard and history commands, layer and canvas operations, selection and array previews, image tools, warp, thumbnails and the legacy exporter.

The repository lint run still reports the same 15 errors and 35 warnings as the pre-feature workspace. TypeScript diagnostics for core, web, desktop and Cypress matched that baseline after normalizing source positions. No new diagnostic was identified.

The Cypress specs `modify/bitmap-instances`, `modify/array-tools` and `top-bar/copy-paste` passed all 12 tests without retries. A separate Chrome run reopened the 100-placement download in a fresh page. Inverting the first placement produced 99 uses and one independent image. Undo restored 100 uses and one original. Redo restored the edit. A second run cancelled a preview, committed a 3 × 3 array, undid and redid it, deleted the first placement and then the remaining eight. Saving the empty file kept no bitmap data and undo restored eight placements with the full original.

For A9, repeat the measurement procedure with a 3 × 3 grid and compare the script section of the FCx0001 files returned to Paths by the local FLUXGhost service. The 250 DPI scripts were identical over 41,480 bytes, and the 500 DPI scripts were identical over 97,694 bytes. The check excludes thumbnails and metadata such as creation time. Discovery was simulated and no job was sent to a device. Native clipboard tests used mocked clipboard transport. A hardware run and a native cross-tab test with real OS clipboard ownership remain release checks.
