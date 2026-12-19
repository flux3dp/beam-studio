# Image resolution and information

| Field | Value |
| --- | --- |
| Status | Implemented locally, checked in Chrome and an isolated Electron renderer |
| Author | Codex |
| Created | 2026-12-19 |
| Target product | Beam Studio desktop and web |
| Owner area | Element panel and bitmap import |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/OptionsBlocks/ImageOptions/`, `packages/core/src/web/app/svgedit/operations/import/readBitmapFile.ts`, `packages/core/src/web/helpers/image/selectedBitmap.ts` |

## Summary

Show how many pixels per inch an image supplies at its current physical size. Let the user inspect the source, layer target, EXIF and brightness histogram without changing the job.

## Background and current state

Paths below are relative to `packages/core/src/web/` except where specified. `app/components/beambox/RightPanel/OptionsPanel.tsx` hides image controls for full colour. `OptionsBlocks/ImageOptions/index.tsx` starts the other image controls with Gradient. `app/svgedit/operations/import/readBitmapFile.ts` fits the frame while retaining the source in origImage. Its processed preview can be smaller. `app/svgedit/bitmapInstances/model.ts` resolves the shared pixel source of a use placement.

## Goals and non-goals

Compare the current image against the layer and explain warnings. Do not resample the artwork, change the selected DPI, open a local file by its metadata, or block engraving.

## Scenarios and acceptance criteria

1. Import a 1000 × 500 px bitmap, set the frame to 101.6 × 50.8 mm and the laser layer to 250 DPI. See a green ring with 250 DPI above Gradient. Enlarge either dimension or change the layer to 500 DPI to see an orange triangle with a localized warning. Rotation and canvas zoom alone keep the result. Undo, redo, switching images and shared bitmap copies must use each current placement.
2. Open the information button by keyboard or click. Inspect the pixels, physical size, effective and layer DPI, available path or name, available EXIF and a brightness distribution. Close with Escape. A missing source must not produce a green result. A full-colour image still offers information without grayscale controls.
3. Import a desktop file with a non-ASCII name and save and reopen its project. The path survives, including on copied placements. Replace the image and undo to restore its prior source. Web files supply a name when no path is available. Anonymous blobs and legacy files may lack it. An exported SVG and job never need local paths.

## Must not change

- `app/components/beambox/RightPanel/OptionsPanel.tsx` — ObjectPanel retains non-image options, 3D/point cloud exclusions and mobile order.
- `app/components/beambox/RightPanel/OptionsBlocks/ImageOptions/index.tsx` — OptionsPanel retains Gradient, PWM, depth and threshold updates and history.
- `app/svgedit/operations/import/readBitmapFile.ts` — importBitmap preserves fit, full colour, selection and asynchronous conversion.
- `readBitmapFile` — importPhotoPlane and multiFile/artwork retain atomic insertion and parent history.
- `readBitmapFile` — importSvg/utils/handleBitmapImport and importStl/importSvgFile accept anonymous blobs without file lookup.
- `app/actions/beambox/svg-editor.ts` — ActionsPanel replace preserves geometry and single-step undo.
- `helpers/image/selectedBitmap.ts` — ActionsPanel replace-to-fit retains padding and pixel processing. Save processed PNG remains independent.
- `packages/core/public/js/lib/svgeditor/sanitize.js` — SVG file and clipboard readers preserve existing allowlists for other attributes and tags.
- `app/svgedit/svgcanvas.ts` — project save and draft capture preserve file metadata while job and SVG exports omit original paths, retaining existing geometry and processing.
- `app/lang/*.ts` and `interfaces/ILang.ts` — useI18n consumers retain existing keys.
- `app/components/dialogs/image/useCurveHistogram.ts` — Curve keeps its current pixel weighting and default preview dimensions.

## Design

Use the original bitmap's oriented dimensions, independently of the grayscale preview. Measure the transformed local axes in document coordinates (10 units/mm), excluding viewport zoom. Compare the lower unrounded DPI with the value shown by DpiBlock from `app/constants/resolutions.ts`. Printing modules use fixed printing resolutions. Recompute when the selected frame, its ancestors or source change. Show a compact row and an accessible information button, matching the other file inspector. Reuse the Curve histogram with a bounded sample for large images.

## Data contracts

Store optional `data-original-path` on image and bitmap use placements, resolved from the existing fileSystem implementation with a browser filename fallback. Treat it as plain untrusted text only. Project recipients can see this provenance. EXIF text and numeric fields come from the embedded source on demand. Omit GPS and binary fields. The histogram uses the Curve calculation with the longer side capped at 1024 px. There is no separate EXIF database.

## Performance and packaging

Only the selected image needs source dimensions. Defer metadata parsing and histogram readback to the dialog and cancel stale UI updates. Reuse the existing exifr dependency.

## Rollout

Ship import, allowlist, UI and regression coverage together without a new preference.

## Open decisions

1. ~~How to handle nonuniform scaling?~~ Decided 2026-12-19. Compare the lower axis and show both axis values in the dialog when different.

## Risks and follow-ups

Source edits and transcodes may strip EXIF. Low resolution is advisory. A browser cannot supply an absolute local filesystem path.

## Test plan

1. Exercise equality, insufficient resolution, rotation, stretch, printing, invalid sizes and placement changes with unit and browser tests.
2. Check dialog fields, metadata failure and histogram rendering, including keyboard operation.
3. Verify import path handling and inspect the project and exported SVG after a round trip.

Chrome confirmed 250, 125 and 500 DPI for a 250 px image at 25.4, 50.8 and 12.7 mm. A generated JPEG exposed its EXIF Make and rendered the histogram. The browser filename survived save and reopen. The desktop renderer exposed the full path of a 5530 × 3879 JPEG, kept it in project serialization and omitted it from plain SVG. Escape returned focus to the information control.
