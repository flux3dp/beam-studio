# Trace with Preview

| Field | Value |
| --- | --- |
| Status | Implemented, editor integration tested with Jest |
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

## Background and current state

In `ActionsPanel.tsx`, Trace is disabled for gradient images.
`helpers/image-edit.ts` uses Swiftray in `traceImage` and replaces the image.
Its separate `potrace` operation makes an outline and keeps the source. Neither action
lets the user judge which small marks or holes survive before committing.

## Goals and non-goals

Support a single selected local raster or bitmap instance, including gradient images.
Preserve source resolution, transparent margins, layer and placement. Limit this feature to
editable, unclipped 2D bitmaps. Camera tracing, color separation, multiple selections,
and mobile preview actions are out of scope. The companion PRD covers both one-click actions.

## Scenarios and acceptance criteria

1. Select a gradient PNG with a dark ring and a small dot. In Object → Conversions,
   open Trace with Preview. Expect an overlay at source resolution with threshold 128.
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

## Must not change

Paths below are relative to `packages/core/src/web/`.

- `app/components/beambox/RightPanel/ActionsPanel.tsx` via `ObjectPanel.tsx` in 2D —
  Trace remains one click for non-gradient images, Outline keeps its original
  behavior, the mobile list and all other object actions remain unchanged.
- `ActionsPanel.tsx` via `ObjectPanel.tsx` for retained 3D source types — no preview action.
- `interfaces/ILang.ts` and all 23 locale dictionaries under `app/lang/` via `helpers/i18n`
  and `helpers/useI18n` — existing keys and menu labels keep their meanings.
- `ActionsPanel.spec.tsx` — the 2D image gains one option. Existing buttons retain their
  click, disable and tooltip coverage.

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

## Data contracts

`helpers/swiftray-trace` creates a disposable session from RGBA ImageData. Each request
sets inclusive brightness bounds `cutoff` and `threshold` (0–255), `speckle` (0–1000 px²,
suppress areas at or below the limit), `smoothing` (0–1.334) and `optimize` (0–5).
Defaults are 0, 128, 2, 1 and 0.2. The result carries `d`, `contours` and `segments`.
No custom persisted attributes or machine API changes.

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
