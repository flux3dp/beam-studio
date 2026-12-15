# Fit a replacement image and save a processed bitmap

| Field | Value |
| --- | --- |
| Status | Implemented and tested in Chrome |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio web and desktop, 2D desktop layout |
| Owner area | Objects panel, bitmap editing and export |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/ActionsPanel.tsx`, `packages/core/src/web/helpers/image/selectedBitmap.ts`, `packages/core/src/web/app/svgedit/bitmapInstances/model.ts` |
| Companion PRD | [Bitmap instances](bitmap-instances.md) |

## Summary

Offer two secondary image actions. Fit a new picture into the existing frame with transparent margins, or save a PNG of the current processed bitmap alone.

## Background and current state

`app/actions/beambox/svg-editor.ts` replaces an image inside its current geometry. Bitmaps from `app/svgedit/operations/import/readBitmapFile.ts` stretch to fit that geometry. `helpers/file/export/handlers/export.ts` exports the entire canvas. The existing `helpers/image-edit.ts` batches pixel changes and detaches an edited bitmap instance.

## Goals and non-goals

Preserve placement and aspect ratio when substituting a photo. Save one processed local image at the resolution of its committed pixels. Exclude interactive crop, fill, offsets, new editable placement metadata, mobile tools, 3D projections and whole-document export changes.

## Scenarios and acceptance criteria

1. Select a 60 × 40 mm bitmap beside a text label. Use the fit replacement action and choose a square PNG with a circle. The circle stays round, all edges remain visible, each side gains 10 mm of transparent padding, and the label stays put. Existing rotation and reflection apply to the whole frame.
2. Replace the second of three copies. The other copies do not change. Undo once restores the previous pixels and link. Redo restores the new pixels. Cancelling the picker or choosing an unreadable file leaves the artwork and history untouched.
3. Select a 600 × 400 processed image next to a circle. Save its PNG. The file contains only those 600 × 400 processed pixels with transparency, independent of viewport zoom, position, scale and rotation. No history, selection, project title or saved state changes.
4. Try a vector, group, multi-selection, restricted image, missing reference, unsupported mask or external URL. No PNG is written. A stale selection, changed source or failed decode must also stop the operation. A cancelled save does nothing.

## Must not change

- `ActionsPanel.tsx` → `ObjectPanel.tsx` — keep ordinary Replace With, crop, image processing, tracing, mobile and 3D actions. The new buttons appear only on individual 2D bitmaps.
- `OptionsBlocks/ImageOptions/index.tsx` → `OptionsPanel.tsx` — gradient and threshold still update the selected image, Promark depth and 3D texture updates remain separate. A cache entry belongs to one original source. Values within 0.0000001 of an integer pixel retain that pixel through canvas allocation.
- `app/lang/*.ts` and `interfaces/ILang.ts` → `helpers/useI18n.ts` — add action names and explanations without changing existing labels.
- `helpers/file/export/handlers/export.ts` → File menu — ordinary PNG and JPG continue to export the canvas, with white backing for JPG.
- `app/svgedit/bitmapInstances/model.ts` → copy, display and export — no shared definition or sibling placement is changed.

## Design and data contracts

Decode the replacement in its native orientation, then centre it on a transparent raster whose aspect ratio matches the frame. Store the padded original and its processed display through the existing image command. This keeps the document and output formats unchanged.

Resolve shared instances with `bitmapSource`. The PNG command reads only the current processed `href`. Decode and encode through a clean local canvas, without serializing the drawing or falling back to original pixels. Use the standard write dialog on both platforms and check the selection, source and permissions again after asynchronous work. `helpers/image/bitmapProcessing.ts` keeps a pending threshold or gradient render from exporting its predecessor. Layer tint and the workspace clip are display-only. Unsupported masks and filters block these actions.

## Performance and packaging

Bound the output surface before allocating it to 100 million pixels and a maximum side of 32,767 pixels. Release decoded bitmaps after use. No new dependency or remote processing.

## Rollout

The existing commands stay in place. Removing the two secondary buttons leaves all resulting artwork readable.

## Open decisions

1. ~~Offer fill and repositioning?~~ Deferred on 2026-12-16. Fit centres the whole image and preserves all edges.
2. ~~Include the canvas rotation in PNG?~~ Excluded on 2026-12-16. PNG uses the object's local pixels.

## Risks and follow-ups

The stored display may have been downsampled by Beam Studio. Export uses that resolution to reproduce committed processing. Transparent margins become part of the replacement bitmap.

## Test plan

Exercise scenarios 1–4 with Jest using controlled pixel sources and the real selection constraints. Run the ActionsPanel, bitmap instance and file export regression suites. Local Chrome checks on 2026-12-16 verified transparent margins around a centred square in a 60 × 40 mm frame. Decoding the 600 × 400 PNG confirmed processed pixels and excluded the adjacent circle. A second run verified a shared bitmap, one undo and redo, and the saved .beam file after reopening. Desktop and EXIF orientation remain release QA checks.
