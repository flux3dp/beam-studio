# Local stamp bevels and sharpening

| Field | Value |
| --- | --- |
| Status | Implemented, under review |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Electron |
| Owner area | Bitmap editing |
| Related code | `packages/core/src/web/app/components/StampMakerPanel/`, `packages/core/src/web/app/components/dialogs/image/`, `packages/core/src/web/helpers/swiftray-editor/`, `packages/core/src/web/assets/assets/swiftray-editor/`, `tools/swiftray-editor/` |
| External repos | Swiftray `src/editor_wasm/`, FLUXGhost `fluxghost/api/opencv.py` (reference) |
| Companion PRDs | [Swiftray editor](swiftray-editor.md), [Bitmap editing](bitmap-import-edit.md) |

## Summary

Run stamp bevels and photo sharpening in Swiftray C++ inside Beam's workers. Both tools should work with no machine connected and no local backend running.

## Background and current state

`StampMakerPanel/raster.ts` builds the proof before `addShoulder` computes a physical distance field in JavaScript. `StampMakerPanel/stampTask.ts` keeps one worker per dialog and skips obsolete requests. `dialogs/image/index.tsx` previously required a machine to open Sharpen on web. `dialogs/image/Sharpen.tsx` called `helpers/api/open-cv.ts` for preview and final output. FLUXGhost's `cmd_sharpen` uses a zero-sigma Gaussian kernel and saturating weighted addition on all four channels.

## Goals and non-goals

Preserve the appearance of previous output, including the stamp's independent contact proof and sharpening of alpha. Keep the editor responsive. No changes to the stamp padding policy, project format, backend protocol, print settings or 3D photo processing.

## Scenarios and acceptance criteria

1. Select a bitmap with a black mark at the edge. Open Stamp Maker, choose a 0.35 mm bevel, switch among all profiles and mirror the result. The bevel changes with the profile, the ink proof stays the same and the output mirrors both channels. Repeat at non-square pixel pitch, with fractional widths and with the module unavailable. The same settings must produce the same gray values and placement as the JS renderer.
2. Disconnect from FLUXGhost. Select a photo and open Sharpen from Objects or the menu. Preview strength 2, radius 1, then apply. The preview uses its scaled radius. The saved original has full upright dimensions and Undo and Redo each require one step. Compare a transparent PNG, one-pixel axes and radius 100 against the previous filter on identical decoded input.
3. Set either control to zero and apply. The dialog closes without a change. Cancel during a render or change a preview before it returns. A stale request must never apply. A failed filter must leave the current artwork intact.

## Must not change

Paths below are relative to `packages/core/src/web/`.

- `app/components/StampMakerPanel/raster.ts` via `stamp.worker.ts` — preserve preparation, widening, proof, blank detection, flip, dimensions and overflow checks.
- `app/components/StampMakerPanel/raster.ts` via `StampMakerPanel/index.tsx` — preserve local placement and center.
- `app/components/StampMakerPanel/stampTask.ts` and `stamp.worker.ts` via `useStampBitmap.ts` — retain a single transferred source, latest-result ordering, error reporting and termination.
- `app/components/dialogs/image/index.tsx` via `RightPanel/ActionsPanel.tsx` — keep bitmap selection checks and one dialog per action.
- Same via `app/actions/beambox/menuActions.ts` — preserve action names and dispatch.
- Same via Curve, Upscale and Rotary Warp — retain existing availability, login and size checks.
- `app/components/dialogs/image/Sharpen.tsx` via `showSharpenPanel` — preserve compare, cancellation, preview scaling and exclusive commit.
- `helpers/swiftray-editor/{client,engine,editor.worker,bitmap,revision}.ts`, packaged module and `tools/swiftray-editor/sync.mjs` via Simplify Preview — preserve path fitting, cancellation and geometry.
- Same via `app/svgedit/operations/import/readBitmapFile.ts` — preserve oriented import and threshold rules.
- Same via `helpers/image-edit.ts` — retain invert and color table channel order, alpha and display conversion.
- Swiftray `src/editor_wasm/{editor.cpp,build.sh,package_source.py,test.mjs}` via Beam's sync tool — retain previous exports, no host imports and a complete reproducible source kit.

## Design and data contracts

Use the existing standalone C++17 reactor. In the stamp worker load it once, supply the prepared gray channel, width, height, physical pitches, radius in mm and one of linear, broad or steep. Replace only the bevel pass. On failure retain the JS pass using the same input.

Send a Blob, integer radius in pixels and numeric sharpness to the editor worker. Return a PNG Blob. Decode once with browser orientation. Apply a separable Gaussian with reflected edges, 8-bit fixed-point coefficients, round after both passes and saturate weighted sums. Process alpha like the other channels. Keep the original source for each preview and confirmation.

## Performance and packaging

Use one byte per stamp pixel plus a 16-bit nearest-site index and a shared column envelope. For sharpening keep a ring of horizontally blurred rows, avoiding a second full image of 16-bit values. Bound input dimensions using each tool's existing worker limits. Update and verify the binary and bundled source together.

## Rollout

Ship the client and module together. Keep JS stamp compatibility. Retain the legacy sharpening call for clients that cannot complete a local job.

## Open decisions

1. ~~Verify the precision of fractional strength.~~ Resolved 2026-12-16. Match OpenCV 4.11.0 arm64 float rounding including the final unpaired pixel.

## Risks and follow-ups

Different image decoders may produce different source pixels. Compare the kernel separately from browser decoding and PNG encoding. Large radii require more time per pixel.

## Test plan

1. Compare stamp output with JS byte for byte across profiles, unequal pitches, threshold, flip and widening. Verify worker recovery, coalescing and size limits.
2. Compare C++ and packaged WASM with the installed OpenCV implementation. Test small axes, large radii, fractional strength, alpha and browser orientation.
3. Run affected Jest suites in band, a real browser worker, offline package reconstruction and sync checks. Exercise cancel, no-op and failure handling.

On 2026-12-16, 2,400 deterministic OpenCV comparisons on arm64 matched all
114,353,600 output bytes. Width × height covered 1 × 1, 1 × 23, 14 × 1, 9 × 17,
57 × 51 and 321 × 213. Each used every integer radius 1–100 with strength 1,
0.3, 2.55 and 20. The packaged tests include a separate 2,000-case reference digest.
Chrome 159 passed `node tools/swiftray-editor/filters.mjs`, including transparent
RGB at zero alpha, all three stamp profiles, module reuse and JS fallback.
The web app with WebSockets blocked applied Sharpen to EXIF 6 JPEGs at
280 × 400 and 3,000 × 4,000. Both retained upright corners, dimensions and
one-step Undo and Redo. The related 23 Jest suites passed 199 tests in band, including the curve editor and both kinds of stamp padding.

The same 2,400 input pairs passed a native C++ build with AddressSanitizer
and UndefinedBehaviorSanitizer, alongside randomized stamp sizes and radii.
Rebuilding the bundled source produced byte-identical WASM and source archives.
The previous editor benchmark also passed with the extended binary.
When a worker can read raw RGBA or BGRA and use CompressionStream, nonopaque
images bypass canvas encoding to retain exact RGB at every alpha. Canvas-only
environments may round partial-alpha color or clear hidden RGB.
