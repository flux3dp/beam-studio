# Centerline Trace

| Field | Value |
| --- | --- |
| Status | Implemented locally. Verified in Jest and Chrome and with the bundled Electron worker. |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio web and Electron, 2D desktop layout |
| Owner area | Image conversions and SVG editing |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/ActionsPanel.tsx`, `packages/core/src/web/app/components/dialogs/TracePreview`, `packages/core/src/web/helpers/swiftray-trace` |
| Companion PRD | [Trace with Preview](trace-preview.md) |

## Summary

Add **Centerline Trace** to the right of **Trace with Preview** in Object → Conversions. Preview and apply the center of each pen stroke as an editable, unfilled SVG path. Processing stays on the device.

## Background and current state

`helpers/swiftray-trace/bitmap.ts` inserts filled contours. These enclose both sides of a pen stroke, so engraving their outlines can produce two lines. The [xTool center tracing workflow](https://support.xtool.com/article/2527?from=learning-center) shows a useful way to check the result against a dimmed original. Beam's `app/components/dialogs/TracePreview/TracePreview.tsx` already provides zoom, pan, fade and original retention.

## Goals and non-goals

Handle signatures, pen drawings and high-contrast line art, including light lines on dark backgrounds. Preserve junctions, open ends and loops. Do not infer pen order, stroke pressure or line width from a scan. No automatic photo cleanup, camera tracing, mobile actions or changes to Swiftray.

## Scenarios and acceptance criteria

1. Select a single editable bitmap or instance, including a gradient image. In Conversions find Centerline Trace immediately after Trace with Preview, on its right when both labels fit. Open it on a thick line crossing a circle. Expect a bright single stroke over the faded image, connected intersections, no fill and no second outline. A separate ring forms one closed path. Check dark and light themes and narrow panels.
2. On light ink over black, enable Invert. Adjust the brightness limits, ignored area and simplification. Empty space outside a transparent drawing stays empty. Start at the saved monochrome threshold or 128 for a gradient image, with an ignored area of 2 px² and 0.85 px simplification. Raising the area limit removes isolated marks and fills small holes. Set it to 0 to keep them. Reset restores initial settings. Zoom, pan and fade do not retrace. During adjustments only the latest completed result can be applied.
3. Rotate or mirror an image with unequal margins. Apply, check placement on its original layer and verify a single Undo restores the source. Redo restores the strokes. Repeat with Keep original and on a shared bitmap. Cancel leaves the document untouched.
4. Empty, oversized, excessively detailed and changed sources disable Apply. A detailed image can be retried with different settings. Locked, masked, multiple and 3D selections have no enabled action.

## Must not change

- `beambox/RightPanel/ActionsPanel.tsx` via ObjectPanel — preserve one-click Vectorize and Outline, transparency dropdown, filled preview and mobile actions.
- `app/icons/action-panel/image/index.ts` via ActionsPanel — existing icons retain their identifiers and line styles.
- `app/components/dialogs/TracePreview/index.tsx` via ActionsPanel and OutlineOptions — open the current filled and transparency dialogs with a single source argument.
- `TracePreview.tsx` and `useTrace.ts` via showTracePreview — preserve original defaults, hints, overlay, cancellation and stale-result guards in those two modes.
- `helpers/swiftray-trace/index.ts` via useTrace — preserve WASM preview and transparency session protocol, timeout and cancellation.
- `helpers/swiftray-trace/index.ts` via oneClick.ts — preserve WASM modes and limits.
- `helpers/swiftray-trace/bitmap.ts` via TracePreview and oneClick.ts — preserve filled paths by default, layer placement, shared bitmap ownership and undo.
- `helpers/image-edit-workers.ts` via oneClick.ts — retain the mask worker.
- `apps/app/webpack.config.js` via Electron renderer — retain every existing worker and asset entry.
- `interfaces/ILang.ts` and `app/lang/*.ts` via i18n — preserve all existing strings and formatting arguments.

## Design

Reuse the preview shell, original source decoder and sampled settings. Add a dedicated worker. Compute brightness from RGBA, optionally invert before compositing on white and exclude fully transparent pixels. Remove small 8-connected ink components and fill small 4-connected interior holes. Thin the mask using two alternating Guo–Hall passes over changed neighbors, protecting one-pixel right-angle bends. Walk each surviving edge once. Avoid diagonal shortcuts across corners. Simplify each stroke independently with iterative Douglas–Peucker and keep distinct bends between junctions. Preserve true closed loops and stop at shared junctions. Insert one compound path with fill set to none and the normal layer stroke.

## Data contracts

Use the trace session's first-message pixel buffer and settings-only updates. Reuse the inclusive brightness range, speckle area in source pixels and optimization value as simplification tolerance in source pixels. Invert defaults to off. The worker returns SVG data in source coordinates, stroke count in the existing contours field and segment count. Empty geometry is valid. Complexity failures carry no partial paths.

## Performance and packaging

Reuse the preview's 16,777,216 pixel, 32,768 pixel side and 15 second limits. Limit a thinning frontier and connected skeleton to 2 million pixels each, and thinning and simplification to 64 million inspections each. Limit output to 25,000 strokes and 100,000 line segments. Refuse the entire result when any bound is exceeded. Package the local worker with web and desktop. No extra services or downloads.

In a Node 24 smoke test, a synthetic grid of 11 px strokes spaced 90 px apart took 97 ms at 2048 × 2048 and 478 ms at 4096 × 4096. These are single measurements of the algorithm, excluding preview scheduling, image decoding and drawing. Fully filled shapes and dense textures can take longer.

## Rollout

Ship the new action and worker together with all locales. No project migration or persistent setting.

## Open decisions

1. ~~Separate dialog?~~ Decided 2026-12-16. Share the existing inspector for consistent preview and document lifecycle.

## Risks and follow-ups

Thresholding can connect adjacent marks or split faint lines. Dense textures and filled shapes can produce unintuitive skeletons. Inspect the overlay before applying. Pixel thinning can shorten square ends.

## Test plan

Run in-band Jest geometry and action tests for 1–2, preview and history tests for 2–4 and worker lifecycle tests for 4. Verify both buttons and real worker output in a desktop browser with line art. Inspect the Electron worker entry and check shared types.

### Local verification

- Six focused suites passed with 151 tests and 27 snapshots. Geometry fixtures include 1–30 px bars, corners, a tee, a cross, a ring, pinholes, transparency, inversion and a dense mask rejected before any partial result.
- In Chrome, import a 1040 × 700 transparent test PNG with intersecting pen lines, a ring and a cross. Both Traditional Chinese at 1280 px and English in dark mode at 1024 px showed the two actions in the same row. Both produced 31 subpaths and 248 segments. Invert cleared the preview, Reset restored it. The applied SVG data equaled the preview. Undo and Redo passed, as did reopening the original filled preview.
- The Electron 40 renderer development build emitted the centerline worker. Running the emitted bundle in a worker thread on the same fixture reproduced the counts, handled inversion and reused the original pixels. This checks the packaged worker separately from the desktop UI.
