# Trace with Preview

| Field | Value |
| --- | --- |
| Status | Brightness and transparency previews implemented locally, verified in Jest and Chrome |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio web and Electron, desktop layout, 2D workspace |
| Owner area | Image editing and SVG editor |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/ActionsPanel.tsx`, `packages/core/src/web/helpers/image-edit.ts`, `packages/core/src/web/helpers/image/selectedBitmap.ts`, `packages/core/src/web/app/svgedit/operations/delete.ts` |
| Companion PRD | [Local bitmap tracing in Swiftray WebAssembly](swiftray-trace.md) |
| External repos | Swiftray, local WebAssembly tracing |

## Summary

Add **Trace with Preview** beside Trace and Outline. Adjust a monochrome trace over
the source bitmap, inspect details and apply the displayed geometry in one undoable operation.
Offer **Outline by Transparency** in the Outline dropdown for cutouts, including white subjects.

## Background and current state

In `ActionsPanel.tsx`, Trace is disabled for gradient images.
`helpers/image-edit.ts` uses Swiftray in `traceImage` and replaces the image.
Its separate `potrace` operation makes an outline and keeps the source. Neither action
lets the user judge which small marks or holes survive before committing.
In `helpers/swiftray-trace/outline.ts`, the existing cutout mask is selected only for
`data-no-bg` images. An ordinary white PNG on a transparent background can have no
brightness contour, or just one around its printed details.

## Goals and non-goals

Support a single selected local raster or bitmap instance, including gradient images.
Preserve source resolution, transparent margins, layer and placement. Limit this feature to
editable, unclipped 2D bitmaps. Camera tracing, color separation, multiple selections,
and mobile preview actions are out of scope. The companion PRD covers both one-click actions.

## Scenarios and acceptance criteria

1. Select a gradient PNG with a dark ring and a small dot. In Object → Conversions,
   open Trace with Preview. Expect an overlay at source resolution with threshold 128 and an ignored area of 10 px².
   For a monochrome image start at its existing threshold. Change the lower and upper
   brightness limits, speckle area, smoothing and optimization. Changes update the actual
   path and counts. At area zero include small contours. Increasing the limit can remove
   small dots **and small holes**. Completely transparent pixels stay out even at 255.
2. Drag a slider continuously. The overlay updates as results arrive and dims while
   pending. Only the newest result can enable Apply. Zoom in, drag to pan or fade
   the bitmap without retracing. An empty trace, a
   changed source or an unreadable image cannot replace the bitmap. A failed worker can
   be retried. A rejected parameter set can be adjusted directly. Oversized images show a size warning.
3. Scale, rotate or mirror a bitmap with unequal transparent margins. Apply. The selected
   compound path occupies the traced pixels' positions, including holes. By default it
   replaces the bitmap. With Keep original image enabled both are on the same layer.
   Undo once restores the source and stacking order. Redo recreates the path without
   recomputing. Other placements of the same image remain unchanged.
4. Cancel, close or press Escape while computing. No path, history entry, image edit or
   pending callback changes the document. Reopen to start a fresh session.

5. Select a white sticker with a printed dot on a transparent PNG. In Object → Conversions,
   open the arrow beside Outline and choose Outline by Transparency. Preview the entire
   sticker, including white pixels. Include opacity 128/255 and above. Ignore areas up to
   10 px² and holes. Keep separate objects. Inspect shadows with zoom and fade. Apply once
   to add the displayed silhouette above the unchanged image. Undo once to remove only
   the new path. Cancel or change selection during preparation to prevent any edit.
6. Open the arrow on an opaque image, a fully transparent image or a solid rectangle with
   only an internal hole. Explain that the image needs a foreground and transparent
   background. The transparency option cannot create a rectangular outline from these inputs. If the
   mask produces no contours, disable Apply and suggest an alternative. The main Outline
   button must still run immediately. For empty output, give feedback and preserve the source.

## Must not change

Paths below are relative to `packages/core/src/web/`.

- `app/components/beambox/RightPanel/ActionsPanel.tsx` via `ObjectPanel.tsx` in 2D —
  Trace remains one click for non-gradient images, Outline keeps its original
  behavior, the mobile list and all other object actions remain unchanged.
- `ActionsPanel.tsx` via `ObjectPanel.tsx` for retained 3D source types — no preview action.
- `interfaces/ILang.ts` and all 23 locale dictionaries under `app/lang/` via `helpers/i18n`
  and `helpers/useI18n` — existing keys and menu labels keep their meanings.
- `ActionsPanel.module.scss` via `ActionsPanel.tsx` — retain label wrapping, mobile
  actions and access to the primary Outline button in a narrow dock.
- `ActionsPanel.spec.tsx` — existing buttons retain their click, disable and tooltip coverage.
- `helpers/swiftray-trace/oneClick.ts` via `helpers/image-edit.ts` — keep one-click
  thresholds, transforms, original retention, cancellation and single history entry.
- `helpers/swiftray-trace/outline.ts` via `outline-mask.worker.ts` — keep automatic
  brightness and legacy flattened cutout behavior, including mask ranking.
- `helpers/image-edit.spec.ts` and `helpers/swiftray-trace/outline.spec.ts` — retain
  existing one-click, cancellation, histogram and alpha coverage.
- `app/components/dialogs/TracePreview/` via `ActionsPanel.tsx` — the brightness preview
  retains its controls, selectable output mode and stale-result guards.

## Design

Use a dedicated dialog under `app/components/dialogs/TracePreview/`. Reuse
`canUseSelectedBitmap` and bitmap instance resolution. Decode the original image once.
The dialog owns a local canvas and an SVG overlay in source pixel coordinates, independent
of editor zoom. Keep each finished frame paired with its input settings. While newer
settings are pending, dim the previous frame and disable Apply. A changed selection,
image reference, processing state or placement invalidates the result before insertion.
Apply the displayed path data with a pixel-to-image transform inside the original transform.
Insert beside the source and use `deleteElements([element], true)` for replacement so
shared definitions participate in the existing undo protocol. No preview DOM enters the editor.

Open the dropdown on demand. Decode the captured original and prepare a mask in the
existing outline worker. Require a background pixel on the edge below alpha 128 and at
least one foreground pixel. Reuse the captured frame and prepared mask in preview.
Use Swiftray outline mode for top-level contours and always keep the original.

## Data contracts

`helpers/swiftray-trace` creates a disposable session from RGBA ImageData. Each request
sets inclusive brightness bounds `cutoff` and `threshold` (0–255), `speckle` (0–1000 px²,
suppress areas at or below the limit), `smoothing` (0–1.334) and `optimize` (0–5).
Defaults are 0, 128, 10, 1 and 0.2. The result carries `d`, `contours` and `segments`.
For transparency the worker clears RGB, leaving alpha intact. Black composited on
white has brightness 255 minus alpha. Use inclusive brightness 0–127, speckle 10,
smoothing 1 and optimization 0.2. No custom persisted attributes or machine API changes.

## Performance and packaging

Use one worker session per dialog and keep the source in memory across slider updates.
Every 40 ms, submit the newest pending settings only if the worker is idle. This lets
slow requests finish and refresh the overlay during a continuous drag. Stop polling once
the matching result or failure arrives. Reject sources above 16,777,216 pixels or 32,768 pixels on either
side before allocating a drawing surface. Zoom, pan, fade and the output choice have no
effect on computation. Dispose of the worker on close.

## Rollout

Ship the optional action with the Swiftray worker and bundled WebAssembly build.
Both direct commands also use the local engine. If it fails to load, preserve the source and report the failure.

## Open decisions

1. ~~Should preview replace one-click Trace?~~ Keep the two distinct (2026-12-16).
2. ~~Switch ordinary images to automatic alpha masking?~~ Use an explicit desktop
   option and retain brightness behavior on the primary button (2026-12-16).

## Risks and follow-ups

Check very detailed images for SVG paint cost as well as worker latency. Potrace's speckle
filter can close tiny holes. Make this visible beside the controls and allow zero filtering.

## Test plan

- Scenarios 1–2 — exercise source decoding and limits, defaults, empty or failed results,
  retries, rapid requests, view changes and the Apply gate with focused Jest tests.
  With a simulated 100 ms worker and slider adjustments every 10 ms for 360 ms,
  check for dimmed updates during input and enable Apply only for the final frame.
- Scenarios 3–4 — verify placement, image instances, one-step Undo/Redo, stale selection,
  cancellation and cleanup. Check the existing image actions in the right-panel tests.
- In the web editor, compare the overlay and result on a transparent image before and after
  resizing and rotation. Check the gradient switch and undo history after cancellation.
- Scenarios 5–6 — test eligibility against alpha 127/128, opaque and blank masks,
  separate objects and interior holes. Verify menu dispatch and empty feedback. Check the
  preview against the selected path, original placement and single-step undo in the editor.

### Desktop web verification, 2026-12-16

Chrome 159 at 1280 × 780, using the local production build and Swiftray trace revision
`85038e605bcb42d7767c`. Ten PNG imports passed. On a 640 × 420 image containing a
520 px white label and a dark dot, Outline produced a 130.55 px dot. The transparency
option produced a 519 px silhouette for that label, a plain white label and a black
label. The nested-hole and disconnected-parts fixture produced two outer contours.
The path matched the preview before and after insertion. Undo restored the bitmap alone.
Cancellation, a filtered 2 × 2 px speck, a blank brightness trace and the three
ineligible backgrounds left the document unchanged.
