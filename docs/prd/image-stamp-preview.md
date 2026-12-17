# Image stamp preview

| Field | Value |
| --- | --- |
| Status | Implemented, in review |
| Author | Codex |
| Created | 2026-12-14 |
| Target product | Beam Studio web and Electron, desktop layout |
| Owner area | Image object actions · Stamp Maker |
| Related code | `packages/core/src/web/app/components/StampMakerPanel/index.tsx`, `packages/core/src/web/app/components/StampMakerPanel/components/KonvaImage.tsx`, `packages/core/src/web/app/components/dialogs/StampGenerator/components/Preview.tsx` |
| Companion PRD | [Stamp Generator preview modes](stamp-preview-modes.md) |

## Summary

Let someone working on a selected bitmap inspect the actual filtered image as a 3D rubber die, compare the original image with a local test photo and simulate the mark on paper. Keep the current editing view as the default.

## Background and current state

Paths below are relative to `packages/core/src/web/app/`. In `components/beambox/RightPanel/ActionsPanel.tsx`, the desktop bitmap optimization action is `stampMakerPanel`. Its mobile action list omits this entry. It and `actions/beambox/menuActions.ts` (IMAGE_STAMP) use `actions/dialog-caller.tsx#showStampMakerPanel`, which checks for one bitmap, obtains its original source and opens `components/StampMakerPanel/index.tsx`. The separate template generator remains available.

The panel preprocesses the full image, applies the object's gradient and threshold settings and draws it in Konva. `components/StampMakerPanel/components/KonvaImage.tsx` caches the node at pixel ratio 1 on a white backing and mirrors it about its own width. `components/StampMakerPanel/store/index.ts` orders inversion and bevel filters and maintains undo/redo. Completion exports the stage at the original pixel dimensions and preserves the existing bevel flags. `components/dialogs/image/CropPanel.tsx` commits a new source and updates the object's width and height after cropping.

## Goals and non-goals

Show physical face dimensions, the correct orientation and filtered coverage without changing any edit or command. Keep the template generator's existing preview modes. No new mobile entry, photo editing, job preparation, machine communication or calibration of depth and ink transfer.

## Scenarios and acceptance criteria

1. **Inspect an image.** Select one asymmetric bitmap in a regular 2D document and choose Stamp Maker from its actions or Image menu. The checkerboard editor, pan, zoom, switches and bevel radius are available. The floating selector offers Edit, 3D, Photo and Impression. No image or multiple selection keeps the existing guard.
2. **Check size and edges.** Resize or crop the image, pan and zoom in the editor, then enter 3D. The block has the width and height of the current image in the document's units, independent of editor zoom, raster resolution and placement. Keep white margins and the full rectangular image boundary. Drag or use arrow keys, then reset the view. Change inversion, flip or bevel. The face follows the committed filtered pixels without resetting the view. If the source is still loading or has no valid physical size, keep unavailable previews disabled.
3. **Check orientation.** With normal asymmetric lettering and the horizontal flip off, the die follows the editor and its impression is reversed. Turn on the flip. The impression now reads forward. Invert exchanges raised and recessed areas. Undo and redo update the active preview. The bevel follows the same filter order as the editor.
4. **Compare photos.** Choose Photo. Immediately see the selected object's original image, identified separately from an optional local test photo. Choose a JPEG, PNG or WebP up to 16 MiB. Switching views keeps both references until this panel closes. Invalid files report an error. Removing a reference leaves the original intact.
5. **Complete from any view.** Returning to Edit preserves the previous zoom and position. OK commits the same source pixels, dimensions and flags as the original editor. The floating selector, model, reference and ink simulation never enter the stage, project or history. Closing or pressing Escape discards the previews. Dark or light appearance keeps controls legible and the selector inside the panel.

## Must not change

- `actions/dialog-caller.tsx#showStampMakerPanel` — both menu and object actions keep the single-image and duplicate-dialog guards.
- `components/StampMakerPanel/index.tsx#handleComplete` — keep existing full-resolution capture, cancellation, PWM and shading behavior.
- `components/dialogs/StampGenerator/components/Preview.tsx` — template selection, dimensions, legend, edit, photo comparison and view switching still work.
- `components/dialogs/StampGenerator/components/stampPreview/{Die,Impression,Photo}.tsx` and `components/dialogs/StampGenerator/components/Preview.module.scss` — move to `components/common/StampPreview/` with the stylesheet renamed `StampPreview.module.scss`. The generator keeps its vector geometry and mirrored import semantics.
- `components/dialogs/StampGenerator/components/stampPreview/{model,surface}.ts` — existing model and mask tests keep validating vector sizing, winding, contact area and view projection.
- `components/dialogs/StampGenerator/components/Preview.spec.tsx` and `components/dialogs/StampGenerator/components/stampPreview/model.spec.ts` — exercise the shared renderer through the same generator fixtures and assertions.
- `components/common/StampPreview/{Die,Impression,Photo,Modes}.tsx` and `components/common/StampPreview/{model,surface}.ts` — both panels can rebuild their own face, preserve rotation during edits and keep local references out of the exported artwork.
- `lang/{ca,cs,da,de,el,en,es,fi,fr,id,it,ja,kr,ms,nl,no,pl,pt,se,th,vi,zh-cn,zh-tw}.ts` and `../interfaces/ILang.ts` — only add `support.image_stamp`. `lang/index.ts` and `lang/createI18n.ts` keep the same locale map and fallback. `../helpers/useI18n.ts` keeps reactive language selection.
- `../helpers/designTokens/colourLiteralAllowances.json` — `../helpers/designTokens/colourLiterals.spec.ts` continues to enforce the existing artwork allowances at the new shared paths.

## Design

Keep the Konva stage mounted and measured under the previews. Reuse the 3D viewer, physical projection, textured paper, local photo picker and mode buttons under `components/common/StampPreview/`. A generator adapter prepares vector geometry. Stamp Maker reads the image node's filtered cache at native scale after Konva applies updates, independent of pan and zoom. A local photo is a separate reference. It never replaces the original.

## Data contracts

Derive physical width and height from the SVG object's dimensions in tenths of a millimeter and its scale relative to the document. Preserve the object's local axes. Raster sampling is limited to the same original image rectangle that completion captures. The cache already includes inversion and bevel. Reapply the image node's horizontal transform once for the die and once more for the impression. Darker pixels represent greater removal. Preserve grayscale coverage and white backing. The mounted block and relief depths are illustrative.

## Performance and packaging

Read the existing filtered buffer only when needed. Bound raster previews to 1024 pixels per edge and 3D display to 1440 pixels and 2× scale. Draw on demand, release preview buffers, observers and animation frames on teardown, and close decoded reference bitmaps. No additional image service, remote textures or dependencies.

## Rollout

Ship Stamp Maker, the shared viewer, translations and tests together. Keep preview state local to each panel.

## Open decisions

1. ~~What does Photo show before a test print exists?~~ Resolved 2026-12-14. Show the original selected image beside the optional local photo.

## Risks and follow-ups

The model approximates rubber and ink. Real transfer depends on pressure and material. The preview represents the local rectangular image surface. It does not calculate laser toolpaths or predict a physical engraving depth.

## Test plan

- Scenarios 1 and 5 — `StampMakerPanel/index.spec.tsx` covers disabled states, switching, stage identity, full pixel dimensions and PWM/shading when confirming from each preview.
- Scenarios 2 and 3 — `StampMakerPanel/components/bitmap.spec.ts` and `KonvaImage.spec.tsx` cover local axes, invalid dimensions, grayscale and alpha, flip parity, the export rectangle and lazy cache reads on filter changes. `TopBar/index.spec.tsx` checks undo and redo in a preview.
- Scenarios 2 and 4 — `StampGenerator/components/Preview.spec.tsx` exercises shared drag, keyboard, redraw, photo validation, removal and cleanup. Stamp Maker also checks the selected object's original URL.
- In Chrome check scenarios 1–5 with a nonsquare image and asymmetric text in both color schemes. No machine required.

On 2026-12-14 the two stamp directories passed 157 tests across 19 suites, including four snapshots, with Jest in band. In Chrome a 960 × 600 PNG imported at 96 × 60 mm. The same pixel content at 48 × 30 mm showed that size, then 72 × 45 mm with a 1.5× scale and 33° rotation. Both light and dark views used the selected object's Stamp Maker button. With invert and horizontal flip on, the die read backwards and the impression read forwards. An attached local photo survived a tab change. Confirming from 3D, photo or the editor retained the 960 × 600 output, with the same pixel file and PWM flag. Undo restored the source image and cancelling the rotated example left the object unchanged.
