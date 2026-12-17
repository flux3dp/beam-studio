# Large photo import and editing

| Field | Value |
| --- | --- |
| Status | Implemented, under review |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio web and desktop |
| Owner area | Import, bitmap operations, image dialogs |
| Related code | `packages/core/src/web/app/svgedit/operations/import/readBitmapFile.ts`, `packages/core/src/web/helpers/image-data.ts`, `packages/core/src/web/helpers/image-edit.ts`, `packages/core/src/web/app/components/dialogs/image/`, `packages/core/src/web/app/components/ImageEditPanel/` |
| External repos | Swiftray editor WASM |
| Companion PRDs | [Editor worker](swiftray-editor.md), [Bitmap instances](bitmap-instances.md), [Trace](swiftray-trace.md) |

## Summary and background

Keep the source photo's upright frame from Import through Invert. Use the browser decoder for opening the three editing tools. Previously `readBitmapFile.ts` swapped dimensions and `helpers/image-data.ts` reapplied EXIF to already oriented pixels. `useImageEdit.ts` waited 100 ms and decoded the full photo through Jimp. `ImageEditPanel/index.tsx` waited 1000 ms and converted the entire original to PNG before Konva loaded it. The compare dialog chose a layout while both dimensions were zero, then again with a new photo and the previous dialog width.

## Goals and non-goals

Fit oversized 2D photos without upscaling or rotating. Keep image operations local where supported, retain full source resolution and avoid blocking progress on opening. Keep the sharpening algorithm and project format. [Local sharpening](stamp-sharpen-wasm.md) removes the machine connection requirement.

## Scenarios and acceptance criteria

1. Import a portrait JPEG with asymmetric corners into a landscape work area. All edges fit, corners match the original, and the longer side can remain vertical. Repeat with landscape JPEG, EXIF reflections, and a small PNG. Neither a small picture nor an embedded SVG bitmap changes scale.
2. Invert once with Gradient on, then undo. The same frame stays selected, each RGB channel reverses, alpha survives, and undo restores the original. With Gradient off the existing threshold rule still applies. A blank result from mixed transparency retains its hint.
3. Open Curves and Sharpen on a 12 MP photo. The first visible frame has a photo and controls. Wait, resize, drag a curve point and reset it. The layout settles and stays still, and Compare continues to show the starting preview. Confirming applies to the full original once.
4. Open Edit Image, erase a spot and cancel or confirm. The canvas is fitted and uses the same full-resolution coordinates as before. A failed decode reports a read error and closing early drops late work.

## Must not change

Paths are relative to `packages/core/src/web/`.

- `app/svgedit/operations/import/importBitmap.ts` via File, paste and AI image import — retain the 3D route and printing layer colour rules.
- `app/svgedit/operations/import/readBitmapFile.ts` via SVG and STL import — retain embedded positions, offsets, transaction and image-ready behaviour.
- `helpers/color/updateElementColor.ts` and `helpers/color/setElementsColor.ts` — tint a prepared grayscale import without generating a second bitmap at the SVG frame size. Keep all other layer updates and full-colour conversions.
- `app/svgedit/operations/import/readBitmapFile.ts` via photo-plane import — retain original pixel geometry and wait for texture readiness.
- `helpers/image-data.ts` via grayscale import, replacement, layer options, crop and image edits — preserve threshold, alpha, downsampling, callbacks and errors.
- Same file via full colour and channel splitting — preserve Jimp and CMYK handling.
- `app/actions/beambox/svg-editor.ts` via Replace With — keep the existing rectangle and history.
- `helpers/swiftray-trace/bitmap.ts` via Outline, Vectorize and Trace with Preview — use the displayed orientation, preserving size limits, cancellation and placement.
- `helpers/image-edit.ts` via Objects and menu commands — preserve undo, instance isolation and existing AI and tracing actions.
- `helpers/image-edit-panel/useImageEditTask.ts` via Crop, Stamp Maker and filter previews — keep cancellation and latest-preview wins. All full-resolution commits remain exclusive.
- `app/components/dialogs/image/useImageDialogSize.ts` via crop — retain viewport bounds, resize and crop coordinates.
- `app/components/ImageEditPanel/components/KonvaImage.tsx` via Edit Image — preserve masking, cache pixel ratio, rounding and wand sampling.

- `helpers/api/open-cv.ts` → Sharpen — retain the original cache key, binary protocol and pixel dimensions. Only a missing image requires an upload.
- `helpers/image/originalColors.ts` → print preview, PDF, thumbnails and worker results — keep the original colour source and return a data URL with its MIME type.
- `helpers/image/sharpenInput.ts` → OpenCV upload — leave PNG and other sources without orientation unchanged and keep their alpha.

## Design and data contracts

Measure the decoded dimensions once for geometry and apply a single scale factor to the SVG rectangle. Keep the original local URL. Draw the same browser-oriented frame in display and trace. Send a local Blob and invert or lookup operation to the editor worker, retaining the existing fallback, original URL and processed PNG history contract. Preview work uses a bounded working image. Edit Image reuses the decoded source at its original dimensions. Limit filter previews to a 600 px long edge and clamp both image dimensions to at least one pixel. Keep the inline image out of the text baseline so a scrollbar cannot cause the compare view to alternate between wide and stacked layouts. A fast preview never opens a second modal. Delayed previews may request a progress indicator after 300 ms.

OpenCV's `need_upload` path decodes raw pixels with Pillow. For EXIF orientations 2 through 8, send an upright full-resolution PNG generated in the browser. Keep the original URL for cache lookups. A cache hit skips orientation handling. The stored original and unrelated upload routes stay unchanged.

## Performance and rollout

On 2026-12-16, an M4 Pro running local Chrome opened three 12 MP JPEGs (portrait, landscape and EXIF 6). Median milliseconds from click to the first visible photo, or to replacement of the image source for Invert, were as follows.

| Operation | Before | After |
| --- | ---: | ---: |
| Curves | 627 | 56 |
| Sharpen | 645 | 68 |
| Edit Image | 2,153 | 188 |
| Invert | 1,605 | 430 |

Opening a filter used local image data with a simulated connection check. These measurements exclude applying Sharpen. At the time of this comparison Sharpen used the OpenCV service. Standalone grayscale imports from 1 MP up to 64 Mi pixels with each dimension at most 32,768 use the Swiftray worker for the display PNG. The source remains untouched. Use browser processing for small images, unsupported environments, failed workers and embedded images. Apply the layer tint without regenerating the display. Check the destination again before insertion so a document switch discards obsolete work.

A separate import comparison used Chrome 159 at 1,440 × 1,000 and the same three JPEG files with three runs per file and setting. Baseline has the orientation fix and two display passes. Each cell is the median of nine runs from file change to SVG image load plus two animation frames, in milliseconds. Long tasks use the 50 ms browser cutoff.

| Downsampling | Display before → after | Cumulative long tasks | Longest single task |
| --- | ---: | ---: | ---: |
| On | 404 → 326 | 302 → 135 | 121 → 135 |
| Off | 709 → 439 | 587 → 145 | 245 → 145 |

All corner samples and frame positions matched. With downsampling disabled the old second pass rescaled two portrait display PNGs to 2,812 × 3,750. These now keep the source dimensions of 3,000 × 4,000. The other six comparisons, including two 6.3 MP transparent PNG runs, matched decoded RGBA hashes. Comparing against the corrected browser fallback at equal dimensions gave identical hashes and samples in all eight cases. The browser can still stall while inserting the SVG image.

## Open decisions

None.

## Risks and follow-ups

Older saved documents may contain display pixels with the previous extra rotation. Opening leaves those stored pixels alone. Reprocessing reads the original in browser orientation. Colour-managed images can differ between browser and Jimp decoders.

## Test plan

Exercise scenarios 1–2 in import and image helper suites. Cover scenarios 3–4 with filter, panel, cancellation and error tests. Check corner samples, geometry, frame timing and layout changes with local Chromium and the same fixtures before and after.

Local Chrome checks passed for EXIF orientations 1–8, extra-wide and tall PNG files, individual Undo/Redo of Invert, Curves and Erase, and a 576 × 600 fixture with non-overlay scrollbars. The latter changed layout 89 times in 90 frames before the fix and zero times afterwards. A local FluxGhost simulator also applied Sharpen and verified the four corners and Undo/Redo on reflected, rotated and 12 MP sources. Desktop and mobile web Cypress image flows passed all 14 cases, including hashes for curve adjustments, brightness, inversion and tracing. No physical machine was used.
