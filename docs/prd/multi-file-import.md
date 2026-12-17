# Multi-file import

| Field | Value |
| --- | --- |
| Status | Implemented and tested locally |
| Author | Codex |
| Created | 2026-12-17 |
| Target product | Beam Studio desktop and web |
| Owner area | Editor / Import |
| Related code | packages/core/src/web/app/actions/beambox/svgeditor-function-wrapper.ts, packages/core/src/web/app/components/dialogs/MultiFileImport, packages/core/src/web/app/svgedit/operations/import/multiFile, packages/core/src/web/helpers/beam-file-helper.ts, packages/core/src/web/app/svgedit/canvases/canvasManager.ts |

## Summary

Import several designs into the open 2D project from File > Import or the editor Image tool. Preview each sheet before committing. Keep a design's layers registered while arranging it on material or give it a canvas of its own.

## Background and current state

Before this change both actions in app/actions/beambox/svgeditor-function-wrapper.ts requested one file. In operations/import/handleImportFile.ts, opening a BEAM replaces the scene and additive import rejects it. Canvas records and navigation history are maintained by canvases/canvasManager.ts. SVG and DXF have their own interactive importers.

## Goals and non-goals

Add batch import and layer consolidation without replacing the open project, changing its hardware or running a batch of scripts. Leave opening a project and 3D workflows alone.

## Scenarios

- Prepare a cutting sheet from several related files and keep the artwork registered across layers.
- Collect documents from several tools into one project while retaining individual canvases.
- Add artwork to a working project without discarding prior edits or changing machines.

## Acceptance criteria

1. Select several PNG, SVG or BEAM files with either command. See the same dialog. Cancel and verify the artwork, file identity and history stay unchanged.
2. Choose Auto arrange, set sheet width and height and independent horizontal and vertical gaps. Place bounding rectangles in descending area from the top. Check overflow appears on further canvases, keeping each design together. Try Nesting with rotatable pieces. A single oversized design must never be clipped or silently scaled to fit a sheet.
3. Choose Separate canvases. Each design gets its own canvas. Include AI, PDF or DXF in a multiple selection and verify that only separate canvases are available. Use the regular SVG and DXF choices once per applicable format and reuse those choices for subsequent files. Cancel during options and check for partial imports.
4. Combine BEAM designs by name or by machining settings. A shared name uses the first layer's settings. Equivalent settings use the most frequent name in the batch with a tie going to the first occurrence. Check saved and reopened results.
5. Import onto an occupied canvas without disturbing prior content. Undo the batch and redo it. Malformed files must not cause replacement of an open project.
6. Select a large batch and observe analysis progress. Check that changing material size, spacing, layer rule or Nesting refreshes the preview and disables Import while pending. Browse every sheet using the arrows or picker. Make the material too small and verify the offending file is identified without closing the dialog. Correct the size and import. Canvas counts, positions and rotations should match the preview. Cancel while recalculating and verify the original canvas remains unchanged.

## Must not change

Paths are relative to packages/core/src/web unless specified.

- app/actions/beambox/svgeditor-function-wrapper.ts
  - File > Import — a single artwork file remains additive.
  - File > Open and Welcome — retain single project open, unsaved changes handling, and tab routing.
  - Editor Image tool — single images, PCB sets and special file handlers continue to work.
- app/actions/beambox/svg-editor.ts
  - Drop and the editor file input — preserve single-file and PCB handling.
- app/svgedit/operations/import/importDxf.ts
  - Single DXF and clipboard — retain unit selection, warnings, error and cancellation handling.
- app/svgedit/operations/import/importSvg/index.tsx
  - SVG and converted PDF — retain single-file options, validation and cancellation.
- app/svgedit/operations/import/importSvg/utils/handleBitmapImport.ts
  - Single SVG and converted PDF — preserve normal display rendering. Wait for embedded pixels only when the batch requests it.
- helpers/beam-file-helper.ts
  - Project open and previews — preserve validation, installation, image restoration and document identity.
- app/svgedit/canvases/canvasManager.ts
  - Canvas pane, duplicate, delete and reorder — keep history navigation, metadata and lock guards.
- app/components/beambox/LeftPanel/components/DrawingToolButtonGroup.tsx
  - Image button — retain the single-file handlers and existing tool selection and disabled states.
- app/stores/canvas/utils/registerCanvasShortcuts.ts
  - Image shortcut — obey the existing editor and text editing guards.
- app/svgedit/operations/import/getImportFileType.ts
  - Single-file picker and drop — preserve extension and MIME detection, prioritizing PDF and AI extensions over generic image types. Keep the developer mode gate on scripts.
- interfaces/IDialog.d.ts, apps/app/src/implementations/dialog.ts and apps/web/src/implementations/dialog.ts (apps paths relative to repo root)
  - getFileFromDialog — retain single-file filters, cancellation, return type and desktop path.
  - showOpenDialog — keep caller-specified selection mode. Clear the web input between operations.
  - showSaveDialog — leave save targets and extensions unchanged.
- interfaces/ILang.ts and app/lang/*.ts
  - Existing UI — retain all translation keys and add an independent multi_file_import group in the 23 locales.

## Design

Share one editor entry point, a typed options dialog, per-batch vector choices and a deterministic placement plan. Use the existing canvas registry and history commands. Decode BEAM as artwork without installing a new project. Keep unrelated layers intact. Reuse editor importers for vector and bitmap processing.

- The editor image button, its shortcut and File > Import request an ordered array of files. A single BEAM through File > Import adds its 2D artwork to the project. File > Open and the single-file Image path retain project open.
- Stage SVG and DXF choices once per applicable format before processing the rest. Request SVG choices before converted PDFs. Use the selected printing module for compatible bitmaps. Temporary canvas layers are detached before placement. Keep the picker order for layer decisions and separate canvases.
- Treat each nonempty 2D canvas of a BEAM project as one design. Remap IDs and dependencies. Keep hidden, reference, disabled and print passes separate from active laser passes. Only combine layers created by this import on the same sheet. Keep source settings when the destination module supports them, adapting to machine limits.
- Resolve the regular format options and decode the selected files before opening the layout dialog. Report analysis by file count. In the dialog, build the current sheet from detached artwork and its dependencies. Use the same placement matrices for preview and installation. When a draft changes, invalidate the prior result immediately and cancel its worker. An obsolete document or an unpreviewed draft cannot receive the batch.
- Reuse a blank default canvas when available. Otherwise insert after the active canvas. Record all new canvases, definitions and layers as one undoable command. Restore the prior selection on cancellation.

## Data contracts

Size and spacing fields are in millimetres. Convert to SVG units at the layout boundary. Preserve selection order for ties. Merge only within a destination canvas. Do not introduce new persisted SVG attributes.

## Performance and packaging

Read files sequentially to bound working memory. Cache source measurements for the open dialog and serialize only the page on screen. Revoke preview URLs on replacement and close. Use a progress bar during file analysis and placement. Use the existing nesting engine where applicable. Nesting uses one clearance and quarter turns. Use rectangles for unsupported outlines. Fall back to a rotation-aware row layout if the engine times out after five seconds, fails validation or uses more sheets.

## Rollout

Ship shared core and both pickers together, including regressions and separate manual test fixtures.

## Open decisions

1. ~~Mixed selection with a restricted format~~ (2026-12-17) Restrict the whole batch to separate canvases if any selected file needs that mode.

## Risks and follow-ups

Watch for ID collisions in referenced artwork, partial edits on asynchronous failure and ambiguous or missing layer settings.

## Test plan

1. Exercise File > Import, Image and cancel in the editor. Cover picker routing and single-file guards in dialog.spec.ts, svgeditor-function-wrapper.spec.ts, DrawingToolButtonGroup.spec.tsx and registerCanvasShortcuts.spec.ts.
2. Check dimensions, gap, rotation and overflow with multiFile/layout.spec.ts and MultiFileImport/index.spec.tsx. In the web editor 50 two-layer BEAM files filled three 300 × 210 mm sheets at 2 mm spacing. Two 50 mm L shapes fit one 63 × 63 mm sheet at 3 mm clearance using Nesting.
3. Exercise the restricted selection and shared choices in multiFile/index.spec.ts and importDxf.spec.ts. In the web editor combine two SVGs, two DXFs, one PNG and one BEAM. Expect six canvases and one options dialog per vector format.
4. Use multiFile/beam.spec.ts for settings, name votes, dependencies and ID collisions. Save and reopen mixed artwork in both arrangement modes and compare canvas names, layers and object counts.
5. Verify one undo and redo in the web editor with an occupied canvas, and cancel or fail during import. The 65-file mixed sample produced 115 distinct objects, restored after redo.
6. Cover cancellation, layout reuse and oversize recovery with multiFile/index.spec.ts and multiFile/layout.spec.ts. Check page navigation and loading in MultiFileImport/index.spec.tsx and SVG rendering in multiFile/renderPreview.spec.ts. Compare preview and installed canvases with BEAM, PNG, SVG, PDF and DXF samples.
