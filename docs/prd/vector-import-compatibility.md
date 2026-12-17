# Vector file import compatibility

| Field | Value |
| --- | --- |
| Status | Implemented locally. Large SVG imports checked in production web on 2026-12-13. Desktop runtime measurements remain open. |
| Author | Codex |
| Created | 2026-12-12 |
| Target product | Beam Studio desktop and web |
| Owner area | Editor file import |
| Related code | `packages/core/src/web/app/svgedit/operations/import/`, `packages/core/src/web/app/svgedit/operations/parseSvg.ts`, `packages/core/public/js/lib/dxf2svg.js` |
| External repos | FLUXGhost provides SVG division. Its API is unchanged. |

## Summary

Preserve vector geometry, units, layer identity and internal references when importing files from different drawing and CAD applications. Fail visibly when an input cannot supply artwork.

## Background and current state

Paths below are relative to `packages/core/src/web/app/svgedit/operations/` unless otherwise specified.

- `import/getImportFileType.ts` relies on the SVG MIME type. The file picker can supply a filename with an empty type.
- `import/importSvg/index.tsx` checks XML and complexity, then sends the original bytes to `import/importSvg/utils/uploadAndDivideSvg.ts`. The web and desktop client in `packages/core/src/web/helpers/api/svg-laser-parser.ts` checks linked images before upload. FLUXGhost divides by layer or by strokes and fills. `import/importSvg/utils/processOutputData.ts` prepares parts before `import/importSvgString.ts` calls the editor sanitizer and `parseSvg.ts`. The latter splits viewBox on single spaces and copies referenced shapes without their instance transforms in color mode.
- Real examples include [Illustrator namespace entities and a switch](https://sources.debian.org/src/openclipart2/2.0%2Bdfsg-1/clipart/fattymattybrewing/fattymattybrewing_Hop_Cone_Color_Illustration_by_Fatty_Matty_Brewing.svg) and [Affinity percentage viewports and Serif attributes](https://github.com/perpetual-education/affinity-svg-export-notes). The [SVG viewport transform](https://www.w3.org/TR/SVG2/coords.html#ComputingAViewportsTransform) and [local use references](https://www.w3.org/TR/SVG2/struct.html#UseElement) define the geometry.
- `import/appendUseElement.ts` previously replaced any power parsed from a source layer name with 100, including an explicit zero.
- `import/importDxf.ts` calls `import/vectorImport/readDxf.ts` to read the header and normalize the drawing. [Older DXF versions use code pages](https://ezdxf.readthedocs.io/en/stable/dxfinternals/fileencoding.html). A successful UTF-8 decode alone cannot distinguish a Big5 layer name from a UTF-8 one. The shared converter in `packages/core/public/js/lib/dxf2svg.js` expands [DXF INSERT](https://ezdxf.readthedocs.io/en/stable/blocks/insert.html) using the block base, insertion point and optional grid.

## Goals and non-goals

- Normalize recoverable SVG syntax before division, preserve existing layer choices and avoid altering already valid physical scales.
- Make 2D DXF import predictable across padded ASCII exports, legacy encodings, nested blocks and arrays. Report skipped entity types and prevent empty imports.
- Keep the existing raster, PDF conversion, native scene, task generation and undo contracts. Binary DXF, general 3D CAD projection, new CAD text outlines and a complete CSS implementation are outside this change.

## Scenarios

1. Drag an SVG saved by Illustrator, Affinity, CorelDRAW or Inkscape into the editor.
2. Import a file with multiple local references in different positions and a shared style or clipping definition.
3. Import or paste DXF drawing text with non-ASCII layers or an atypical header.
4. Open CAD drawings that use repeated blocks, unusual dimensions or unsupported objects.
5. Cancel an import, replace the document while conversion is pending, or undo a completed import.

## Acceptance criteria

1. Drop a file named `art.SVG` with an empty MIME type. Accept a leading BOM or whitespace before the XML declaration, a missing default SVG namespace, an undeclared common link prefix, and a comma or whitespace separated viewBox. Preserve a physical width and derive an omitted proportional height from the viewBox. Keep the source guide and the large-input prompt. Reject incomplete XML, non-SVG roots and invalid viewBox dimensions before upload.
2. Select each layering mode on artwork containing CSS in CDATA, a shared definition and SVG 2 href instances. Both instances retain their coordinates, presentation and transforms. Drawing definitions must never become extra visible paths. Preserve local gradient, clip and mask references. An unsupported external use must never become a local link. A classic Illustrator switch must retain the SVG fallback. Import a full-page 20 × 10 mm gradient rectangle and verify 20 × 10 mm, even when the divider represents it with a 24 × 12 mm overscan rectangle. A user-defined oversize rectangle, transformed shape or path remains unchanged. With a 72 × 36 viewport, import a path starting at x=1 in named group A inside an anonymous translate(5 0) group and a sibling reference path starting at x=40. The separation must be 34 drawing units in By source layer and By color, including after the editor moves the selection to the origin. Keep relative image resolution and cancellation working.
3. Select Import on an R12 or R2004 code-page drawing or a modern UTF-8 drawing. Verify the original layer name and the preview in selected units. For [INSUNITS codes 8 through 14](https://help.autodesk.com/cloudhelp/2026/ENU/AutoCAD-DXF/files/GUID-A85E8E67-27CD-4C59-BE61-4DC9FADBE74A.htm), verify that Custom is prefilled in millimetres per unit and can be overridden. For instance, 1000 mils must preview at 25.4 mm. Whitespace or case differences in section markers and header keys must leave the preview intact. An AC number in an ordinary name must not trigger a version warning. Cancel leaves history untouched. Repeat with DXF clipboard text.
4. Import a block with a nonzero base, rotation, scales and a repeated row or column. Measure both the size and the distance between copies. Confirm that layers with valid paths still load alongside a reported unsupported entity. A binary, unreadable, circular or wholly unsupported drawing should report failure and add no history or layer. Measuring an ordinary drawing still allows the user to override scale.
5. Select an object, start a 2D SVG, PDF, AI or DXF import and cancel the module, layering, size or unit dialog. The selection, name, dirty flag and history stay unchanged. While an import is waiting for conversion, a preview or image decode, open another project with the same canvas and layer names. The new project keeps its own artwork and settings. Undoing Open must not recover partially inserted artwork. A failed bitmap in a mixed SVG leaves no staged vectors. Undo and redo a successful DXF or SVG with several previews and verify its source and preview symbols follow the artwork.

### Source layer parameters and encoding

- Scenario 2. On a Beambox canvas, import an SVG by source layer with `Draw#P15S30`. The new layer must show 15% power and 30 mm/s. Round to one decimal place and clamp power to 0–100% and speed to the work area limits. Preserve explicit zero power. Change the values manually and repeat the import. All parts must reuse the layer without overwriting the edits.
- Scenario 2. On the second canvas, set a speed on the empty default layer. Import an SVG whose first part names another layer and whose last part names that default layer. Keep the original layer and speed. A layer with the same display name on the first canvas stays untouched.
- Scenario 3. Import an AC1018 file declaring ANSI_950 with bytes `C3 B8` in a layer name. Select the layer named 繪. The same bytes in AC1021 or later, or with a UTF-8 BOM, mean ø. Pasting the Unicode text ø with the AC1018 header must preserve ø. Accept a valid UTF-8 layer name containing U+FFFD. Reject invalid UTF-8 in a modern file before the unit dialog or any canvas mutation.

### Recoverable drawing imports

- With a valid DXF drawing extent, import a sheet crossed by a long CENTER, CENTER2 or CENTERX2 line. The unit dialog starts with all geometry included. Offer a checkbox to omit just the centerlines that cross opposite boundaries. Switching the checkbox updates the measured size in the chosen units. OK imports the previewed geometry. Cancel leaves the canvas unchanged. Keep normal geometry, in-bounds centerlines, skipped-entity warnings and insert references intact. Hide the option for missing extents or when exclusion leaves no measurable art.
- Import by color with a saved list of layer settings. Use the matching row even when an old configuration lacks a lookup table or the table points to another color. Reusing an existing layer preserves its settings.
- Import a PDF-compatible drawing where the converter wraps a single path in a rectangular clip. Allow disassembly when the clip provably encloses the painted path. Keep effective clips, masks and unrecognized transform combinations intact.
- Import a translucent, stroke-only text run as paths in a simple SVG. Keep its stroke opacity when outlining and avoid adding a page clip. Preserve composite opacity for filled text, multiple text runs and independently styled paints. With stroke opacity 0.8 on the root attribute or inline style and text opacity 0.5, preserve both factors.

## Must not change

- `@core/helpers/symbol-helper/updateImageSymbol.ts` — `symbolMaker.ts` receives a PNG object URL for the latest preview, with the same bounds, color treatment and stroke margin. Keep the Safari path and discard stale results.
- `apps/app/src/shadow-window.ts` — `apps/app/src/node/electron-main.ts` receives the same sender ID, request ID and image URL for desktop preview completion.
- `../svgcanvas.ts` and `@core/interfaces/ISVGCanvas.ts` — `import/setSvgContent.ts` keeps synchronous project preparation and editable corner metadata.
- Same canvas methods — `import/importStl/importSvgFile.ts` keeps synchronous preparation for 3D conversion.
- Same canvas methods — `import/importSvgString.ts` sanitizes all documents before processing paths. Generated strings retain their synchronous preparation. A divided document can yield while detached and must still belong to the original destination before adoption.
- `@core/helpers/svg-preprocessing/preprocess.ts` — `import/importSvg/utils/uploadAndDivideSvg.ts` keeps the PNG bytes, offsets and whole-file compatibility fallback for an invalid worker response.
- `@core/helpers/image-data.ts` — `import/readBitmapFile.ts` keeps EXIF orientation, grayscale, alpha and preview size.
- Same image helper — `@core/helpers/image-edit.ts` keeps full resolution and independent pixel data for image edits.
- Same image helper — `@core/helpers/image-edit-panel/calculate-base64.ts` keeps the encoded preview and callbacks.
- Same image helper — `@core/helpers/image/updateImageDisplay.ts` retains success and failure callbacks.
- Same image helper — `@core/helpers/image/updateImagesResolution.ts` keeps the requested display resolution.
- Same image helper — `clipboard/helpers/pasteEvent.ts` keeps pasted bitmap dimensions.
- Same image helper — `@core/app/components/dialogs/PuzzleGenerator/geometry/svgExport.ts` retains the puzzle bitmap and full-color handling.
- `import/handleImportFile.ts` — `packages/core/src/web/app/actions/beambox/svg-editor.ts` retains file dispatch, accepted mode changes, local and connected conversion, and one completed artwork notification per successful import.
- `import/importSvgString.ts` — `import/importSvg/utils/processOutputData.ts` shares layer identities across parts. Only the complete import removes the empty default layer.
- `import/importSvgString.ts` — `packages/core/src/web/app/components/boxgen/ExportButton.tsx` keeps the generator's layer names and parent history commands.
- `import/importSvgString.ts` — `packages/core/src/web/app/components/dialogs/CodeGenerator/svgOperation.ts` keeps hidden placement and grouped history.
- `import/importSvgString.ts` — `packages/core/src/web/app/components/dialogs/PuzzleGenerator/geometry/svgExport.ts` keeps named-layer placement.
- `import/readBitmapFile.ts` — `import/importBitmap.ts` retains grayscale and full-color choices, image scale and selection.
- `import/readBitmapFile.ts` — `import/importSvg/utils/handleBitmapImport.ts` keeps bitmap offsets and printing layers.
- `import/readBitmapFile.ts` — `import/importPhotoPlane.ts` waits for processed texture data before creating a photo plane.
- `import/readBitmapFile.ts` — `import/importStl/importSvgFile.ts` preserves the placement of the bitmap relative to the extrusion.
- `packages/core/src/web/helpers/symbol-helper/symbolMaker.ts` — `import/importDxf.ts` retains the source path data when a preview worker fails.
- `packages/core/src/web/helpers/symbol-helper/symbolMaker.ts` — `import/importSvgString.ts` retains vector dashes and full-color display choices.
- `packages/core/src/web/helpers/symbol-helper/symbolMaker.ts` — `clipboard/helpers/paste.ts` still owns the pasted preview's history.
- `packages/core/src/web/helpers/symbol-helper/symbolMaker.ts` — `reRenderImageSymbol` refreshes existing previews without adding history.
- `packages/core/src/web/helpers/api/ai-extension.ts` — `packages/core/src/web/app/actions/beambox/beambox-init.ts` keeps the push-studio connection and focus handler. Apply settings only after a successful import on its original canvas.
- `import/getImportFileType.ts` — `import/handleImportFile.ts` retains file type dispatch and developer-only script restrictions.
- `import/importSvg/index.tsx` — `import/handleImportFile.ts` keeps SVG selection, cancellation and PDF/AI single or color import. The same source guides, warning thresholds and existing error dialogs remain available.
- `import/importSvg/index.tsx` — `packages/core/src/web/helpers/api/ai-extension.ts` can still choose by-layer without a new dialog.
- `import/importSvg/index.tsx` — `import/importStl/importSvgFile.ts` retains the preflight result and uses the same source normalization as 2D.
- `import/importStl/importSvgFile.ts` — `import/handleImportFile.ts` keeps 3D eligibility, centering, mesh thickness and photo handling.
- `parseSvg.ts` — `import/importSvgString.ts` keeps prepared document ownership, symbol factories, undo batches, the divider's canvas units, and image tracing.
- `parseSvg.ts` — `import/importStl/importSvgFile.ts` retains the scale of divided parts used to generate a 3D extrusion.
- `import/appendUseElement.ts` — `import/importSvgString.ts` retains active-canvas layer reuse, module compatibility, color presets and one undo batch across all parts.
- `import/vectorImport/readDxf.ts` — `import/importDxf.ts` receives normalized groups, the header version and the original layer names for both files and pasted text.
- `import/importDxfFromClipboard.ts` — `packages/core/src/web/app/actions/beambox/svg-editor.ts` retains duplicate paste suppression, cancellation, progress cleanup and fallback for unhandled text.
- `import/importDxf.ts` — `import/handleImportFile.ts` receives the existing imported, failed or cancelled result and owns final progress dismissal.
- `import/importDxf.ts` — `import/importDxfFromClipboard.ts` retains single-paste handling, cancellation and the existing quiet failure contract.
- `packages/core/public/js/lib/dxf2svg.js` — `import/importDxf.ts` receives the same parsed object, dimensions, layer colors and path arrays at the chosen scale in both runtimes.
- `import/importSvg/utils/uploadAndDivideSvg.ts` — `import/importSvg/index.tsx` sends the original file for consent-based reporting and receives the existing record of blobs.
- `import/importSvg/utils/uploadAndDivideSvg.ts` — `import/importStl/importSvgFile.ts` keeps single-layer division.
- `packages/core/src/web/helpers/api/svg-laser-parser.ts` uploadPlainSVG — `import/importSvg/utils/uploadAndDivideSvg.ts` keeps linked-file checks relative to the original desktop file, warning preferences, command names and byte lengths. A rejected upload must resolve as a failure.
- `packages/core/src/web/helpers/api/svg-laser-parser.ts` divideSVG — `import/importSvg/utils/uploadAndDivideSvg.ts` keeps layer division and bitmap offsets. A dropped connection must dismiss progress.
- `packages/core/src/web/helpers/api/svg-laser-parser.ts` divideSVG — `packages/core/src/web/app/actions/beambox/font-funcs.ts` keeps the text outline scale, timeout and error result.
- `import/importSvg/utils/processOutputData.ts` — `import/importSvg/index.tsx` retains dash normalization, layer names and a single history batch. Validate all XML parts before insertion.
- `import/importSvg/utils/processOutputData.ts` — `import/importStl/importSvgFile.ts` keeps the existing bitmap separation and drawing scale.
- `packages/core/src/web/app/components/dialogs/DxfUnitDialog/index.tsx` — `packages/core/src/web/app/actions/dialog-caller.tsx` retains the named unit choices, preview, custom input validation and single confirmation or cancellation.
- `packages/core/src/web/app/components/dialogs/DxfUnitDialog/utils.ts` — `DxfUnitDialog/index.tsx` keeps the named scale map and locale decimal handling. Ambiguous drawings still show the unit check hint.
- `apps/web/cypress/e2e/right-panel/svg-pdf-ai.spec.ts` — the Cypress right-panel suite keeps the three existing scenarios for printing layer color changes, laser color grouping and full-color module selection.

- `apps/web/cypress/e2e/canvas/upload.spec.ts` — retain the exact expected physical sizes regardless of trailing zeroes. Use the current DXF unit dialog and retain the three project-opening checks.
- `apps/web/cypress/support/commands.ts` changeWorkarea opens the current accessible Document Settings button. The following specs under `apps/web/cypress/e2e/` retain the same picker and optional save contract.
  - `canvas/example-ador.spec.ts` — select the requested work area and honor the save flag.
  - `canvas/upload-with-machine.spec.ts` — select the requested work area and honor the save flag.
  - `canvas/upload.spec.ts` — select the requested work area and honor the save flag.
  - `right-panel/ador-layer.spec.ts` — select the requested work area and honor the save flag.
  - `right-panel/config-panel-warnings.spec.ts` — select the requested work area and honor the save flag.
  - `right-panel/laser-panel.spec.ts` — select the requested work area and honor the save flag.
  - `right-panel/printing-layer-color.spec.ts` — select the requested work area and honor the save flag.
  - `right-panel/printing-toggles.spec.ts` — select the requested work area and honor the save flag.
  - `right-panel/speed-limit-warning.spec.ts` — select the requested work area and honor the save flag.
  - `right-panel/svg-laser-layering.spec.ts` — select the requested work area and honor the save flag.
  - `right-panel/svg-pdf-ai.spec.ts` — select the requested work area and honor the save flag.
  - `top-bar/boxgen.spec.ts` — select the requested work area and honor the save flag.
  - `top-bar/document-modules.spec.ts` — select the requested work area and honor the save flag.
  - `top-bar/document-workarea.spec.ts` — select the requested work area and honor the save flag.
  - `top-bar/material-test-generator.spec.ts` — select the requested work area and honor the save flag.
  - `top-bar/workarea-modules.spec.ts` — select the requested work area and honor the save flag.

## Design

In `import/importDxf.ts` consider top-level lines with explicit center linetypes against finite `$EXTMIN` and `$EXTMAX` coordinates. Measure the alternative drawing only when such lines cross the sheet. Pass the alternative size to `DxfUnitDialog` and use its choice only for that import. Do not change the unit factor to fit a sheet or apply a previous drawing's choice. Color selection in `import/appendUseElement.ts` uses the saved list shown by `LayerColorConfig.tsx`. Redundant clip removal belongs to the detached drawing and must never relax the disassembly checks on genuine clips.

**Large divided drawings.** `../svgcanvas.ts` sanitizes the detached document before either path conversion. `import/vectorImport/preparePaths.ts` handles absolute move, line, cubic and close commands with a single positive axis-aligned scaling matrix and coordinates below the editor rounding precision. It retains explicit closing segments and uses the editor's point transform. Relative commands, high precision coordinates, editable corners, rotation and unsupported syntax continue through the standard conversion. Yield between paths after about 16 ms and verify the active destination before adoption. Individual long paths and browser layout can still exceed that interval.

For a flat set of shapes, `parseSvg.ts` moves geometry into first-seen color groups in one pass. Nested content retains the existing clone and filter logic. `import/importSvg/utils/processOutputData.ts` cleans only newly placed references. The previous whole-canvas serialization discarded the output and could mutate unrelated artwork. PNG previews now use a blob directly. Grayscale import reuses the EXIF orientation and canvas pixel buffer. No new compression or resolution setting is applied to the user's source.

Compare the document generation, SVG root and active canvas ID before publishing asynchronous results. File > New reuses the root. File > Open can replace it before the file identity changes. Keep the SVG command batch private until all parts are ready. A replaced drawing can remain in Open's undo history, so discard staged insertions from that detached drawing. Register each preview in its owner's batch when appended, before another worker can introduce a sibling.

A measurement with the local divider and a [CorelDRAW X8 export](https://gist.github.com/gagadagatika/ca8f64c9d2da30c373a36aaf53d17372) showed a 500 × 100 mm page becoming a 600 × 120 mm background. Correct only direct untransformed rectangles with the divider's fill syntax and exact four-sided 10% margin. Use the paired stroke viewport for precision if the fill surface was truncated to integer dimensions.

The [Illustrator gradient fixture](https://gist.github.com/dirkschulze/cf6be96f3ef54f3cffbef8efca789f3c) produced zero fill paths on the local divider. Changing only the case of the referenced paint IDs brought back all three. Use lowercase paint aliases linked to the original gradients so CSS selectors and ID case remain intact.

On the local FLUXGhost divider, extracting A from the example above discarded its ancestor transform. Its x coordinate changed from 21.167969 to 3.527344 canvas units. When dividing by layer, push transforms through otherwise empty anonymous wrappers onto their named children in outermost-first order. Leave the other modes, mixed-content wrappers, named ancestors, styles affecting transforms and independently reused layer groups untouched.

Run compatibility checks at the native import boundary. Use the parsed document for source detection and complexity checks. Keep ordinary files unchanged and make a UTF-8 upload copy only when normalization is required. Prefer local href values, preserve referenced definitions and leave the editor sanitizer in place. Compute finite scale factors for divider output without changing the editor's canvas-unit convention.

Apply the existing `#P…S…` name syntax only when creating a source layer. Keep the original name, including the parameters, for subsequent lookups.

Pasted DXF text is already Unicode. For files, use strict UTF-8 for R2007 onward or a UTF-8 BOM. For earlier drawings, prefer a declared code page even when its bytes also form valid UTF-8. If the page is unsupported or decoding fails, accept valid UTF-8. With no declared page, retain UTF-8 followed by Windows-1252 as the fallback. Normalize structural group pairs and decode escaped names before calling the bundled converter. Handle repeated insert transforms at the common geometry expansion point used for preview and import. Bound recursion and repeated expansion. Validate the final conversion before committing any layer or history.

## Data contracts

SVG preflight retains proceed, source and complexity counts and may provide a normalized upload file. No new saved attributes. DXF preserves the layer name, millimetres per drawing unit and conversion to 10 canvas units per millimetre. WebSocket commands and responses are unchanged.

## Performance and packaging

**Dense drawing acceptance.** Generate the stress files with `node tools/svg-preprocessing/generate-stress.mjs <empty-directory>`. Use the SVG picker in the production web build with local preprocessing enabled. Choose color separation for the 12,000-path map, source layers for the 24 contour bands, and single layer otherwise. Compare final geometry, layer order, bitmap bounds and preview bytes to a baseline. Time import after confirming the mode through the first frames with artwork and decoded previews. Record long tasks and compatibility results separately. Validate that the list opens, Undo removes the complete import, and Redo restores it. Retain warning thresholds, original files and converter limits. No simplification of paths or additional downsampling.

Reuse browser XML and decoding APIs. Keep local DXF conversion and the shared web and Electron library. Do not load external SVG resources for preflight. Use small, authored regression cases so automated tests run offline.

**Production web measurements, 2026-12-13.** Apple M2, Chrome 159 headless, 1280 × 800, fresh context per file. Durations in ms from accepting the import mode to canvas content, cleared loading overlay and bitmap href if present, plus two animation frames. The last column measures the longest main-thread task reported by the browser. For repeated measurements both columns use medians. The runs include worker startup and normal browser scheduling variability. The large-file confirmation and Trace itself are excluded.

| Generated SVG | Runs per build | Import before → after | Longest task before → after |
|---|---:|---:|---:|
| 01-coast-3000.svg | 3 | 4211 → 2141 | 2637 → 112 |
| 02-map-12000.svg | 3 | 4326 → 2321 | 2811 → 417 |
| 03-spiral-200000.svg | 1 | 115744 → 121529 | 749 → 683 |
| 04-topography-24-layers.svg | 1 | 2559 → 1985 | 93 → 103 |
| 05-tiles-4096.svg | 1 | 1932 → 2026 | 1182 → 212 |
| 06-terrain-8190-jpeg.svg | 1 | 12507 → 12457 | 137 → 136 |
| 07-alpha-4095-png.svg | 3 | 2542 → 2028 | 216 → 116 |
| 08-mixed-atlas.svg | 1 | 13138 → 13600 | 617 → 121 |
| 09-spiral-120000.svg | 1 | 938 → 524 | 445 → 75 |
| 10-mixed-local.svg | 3 | 3004 → 2068 | 588 → 113 |
| 11-wall-map-1200mm.svg | 1 | 2393 → 946 | 1331 → 95 |

The local Swiftray 2.3.0 worker handled eight files. Files 03, 06 and 08 went to the installed FLUXGhost 2.5.8 service on loopback. Files 06 and 08 were retested separately from parallel work. The single 200,000-vertex path still spends about two minutes in compatibility conversion. The repeated tiles test reduced the longest task while total time increased slightly. Single runs indicate the scale of the cost, not a reliable timing delta.

All 11 files matched baseline hashes of ordered path data, transforms, stroke and fill, placement bounds, bitmap preview data and layer titles. The list opened for every file. The six-color map, 24-layer contours and mixed local atlas each undid in one step and restored the same item IDs and dimensions. The web SVG layering Cypress suite passed all six cases. The Electron shadow renderer compiled, with desktop timing still pending.

## Rollout

1. Land input handling, guarded geometry conversion and regression tests together.
2. Verify representative real exports on web and desktop before release.

## Open decisions

1. ~~Replace the DXF library?~~ Keep its shared interface and make bounded fixes in place (2026-12-12).
2. ~~Choose an SVG DPI based on the exporter?~~ Preserve the existing 72 dpi divider behavior for ambiguous files and use explicit physical units where available (2026-12-12).

## Risks and follow-ups

FLUXGhost owns rendering of styles, fonts and raster effects. Unimplemented CAD object classes still need conversion to outlines for full fidelity. Recheck any future replacement of the bundled converter against block transforms, Unicode names and the layer size preview.

## Test plan

1. Jest classification, preflight and XML normalization tests plus ordinary SVG and source-guide tests.
2. Jest local reuse, geometry and style cases. Check the stored power and speed on new and reused groups in `import/appendUseElement.spec.ts`. Exercise layering and relative placement through the running app. Run `apps/web/cypress/e2e/right-panel/svg-pdf-ai.spec.ts` with a live divider for uppercase gradient IDs, physical dimensions and grouped styles and layers alongside the three existing scenarios.
3. Jest real converter and dialog integration using old code pages, Unicode, padded groups, unit overrides and cancellation, plus clipboard regressions. In `import/importDxf.spec.ts`, compare the same byte pair across versions and check that a literal U+FFFD survives while malformed input adds no history.
4. Jest real block, array and invalid-geometry cases. Recheck existing SVG/3D and file routing tests in band.
5. Exercise cancellation, document replacement and private rollback in the import specs. Check the Illustrator push handler with a mocked socket and exercise successful, stale and failed preview workers in `helpers/symbol-helper/symbolMaker.spec.ts`.
6. Run `import/vectorImport/preparePaths.spec.ts`, `parseSvg.spec.ts`, `import/importSvg/utils/processOutputData.spec.ts` and `@core/helpers/svg-preprocessing/preprocess.spec.ts` with the import suites. For the dense fixtures compare path data and transforms, paint, use and image bounds, image href data and layer titles. In the editor, open the object list, then undo and redo the color map, contour bands and mixed drawing.

### Local verification on 2026-12-13

- All 536 tests in 43 Jest suites passed with `--runInBand` across the import folder, `parseSvg`, `DxfUnitDialog`, layer helpers, related generators, clipboard, SVG preprocessing, extension and preview handling. The tests used the bundled DXF converter and simulated worker and socket responses. No machine job was sent.

### Local verification on 2026-12-12

- The 14 targeted Jest suites passed all 252 tests with `--runInBand`.
- With the installed FLUXGhost divider, the Illustrator fixture returned all three gradients in both layering modes. The anonymous group and reference path had a separation of 119.941406 canvas units in both modes, from x=21.167969 to x=141.109375.
- The [ezdxf array fixture](https://github.com/mozman/ezdxf/blob/0889ff120cc1dabb0a5d9ad2e2eec08d64da8854/examples_dxf/multi_insert_with_attribs.dxf) produced 50 paths on FLAGS, up from two. The existing `apps/web/cypress/fixtures/basket.dxf` retained its 522.17 × 465.52 drawing-unit bounds.
