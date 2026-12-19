# Opening BEAM artwork at the final scale

| Field | Value |
| --- | --- |
| Status | Implemented locally, browser and Electron renderer checks complete |
| Author | Codex |
| Created | 2026-12-19 |
| Target product | Beam Studio desktop and web |
| Owner area | Editor project loading |
| Related code | `packages/core/src/web/helpers/beam-file-helper.ts`, `packages/core/src/web/app/svgedit/operations/import/setSvgContent.ts`, `packages/core/src/web/helpers/symbol-helper/symbolMaker.ts` |

## Summary

Show the incoming BEAM artwork at its fitted scale on the first visible frame and reduce avoidable preview work.

## Background and current state

In the supplied print-and-cut project a 1574 × 1830 PNG shares the scene with a vector symbol. Under `packages/core/src/web`, `app/svgedit/operations/import/setSvgContent.ts` gives the new SVG its workarea dimensions. `app/svgedit/operations/import/importBvg.ts` waits for symbol previews before `helpers/beam-file-helper.ts` restores the remaining blocks and fits the view. The browser can paint at unit scale during that wait. The same installation also calls `svgCanvas.embedImage` on embedded data URLs, causing another canvas PNG encode in `app/svgedit/svgcanvas.ts`.

## Goals and non-goals

Avoid the transient scale and redundant conversions. Preserve image geometry, print colors, source validation, editable originals and the existing history transaction. No changes to machine output.

## Scenarios and acceptance criteria

1. Open the supplied project on beamo II from a different zoom level. Watch each visible frame. The first visible bitmap has the same dimensions and position as the settled view. Check that the cut outline and color image are aligned, then undo and redo.
2. Cancel a workarea change or fail a load after installation starts. The original document stays visible on rollback. A subsequent valid open works.
3. Open an SVG with legacy external image links and a project with a PNG data URL. Retain the legacy link restoration and embedding path. Preserve embedded pixels without a second encode.

## Must not change

Paths below are relative to `packages/core/src/web`.

- `helpers/beam-file-helper.ts`, applyBeam, called by readBeam — local, recovery and cloud loads validate and guard revision before install, roll back failures, and publish one successful history command.
- `app/svgedit/operations/import/setSvgContent.ts`, postContentChange, called by installProject and its history callback — restore legacy image links, layers, selection and view behavior for string and document inputs.
- `helpers/symbol-helper/symbolMaker.ts`, makeImageSymbol, called by reRenderImageSymbol and SVG imports — preserve preview geometry, color, detached-source checks, background encoding for large sources and undo ordering.
- `helpers/image/updateImageDisplay.ts` — BEAM restore requests a display only, while clipboard, layer conversion and editor repaint retain their normal sampling.
- `helpers/image-data.ts` — image editing, clipboard, bitmap import, puzzle export, resolution changes and the image edit panel retain the full result. Only display-only full-color project restores may reuse a source PNG after the existing decoder has succeeded.

## Design and data contracts

Keep the canvas measurable while the BEAM transaction installs the SVG and fits the workarea. Suppress painting of the editor root during that interval only. Restore its previous opacity in the transaction cleanup. Skip embedding self-contained data URLs. Construct small SVG preview blobs directly with the existing MIME type. For full-color native-size project previews, reuse the original PNG bytes after the existing Jimp decode when the source contains only an 8-bit RGBA header, image data and terminator. Preserve the canvas path for color profiles, EXIF, animated PNGs, resized previews, grayscale and callers needing pixel buffers. No changes to the file format, IPC or the WASM API.

## Performance and packaging

Compare opening time and visible frame dimensions on the same browser and sample. Avoid starting a worker solely to wrap a small string in a Blob. No new runtime dependencies.

In a 1440 × 900 Chrome trace, QA observed the sample at 1574 CSS px before fit and 308 CSS px after. With the change, the first visible width was 308 CSS px. Large bitmap canvas encodes fell from three to one when the unsupported UV_PRINT layer was converted to grayscale. The load indicator was present for 945 ms before and about 500 ms after in two representative runs. A busy run still took about two seconds. In an isolated macOS Electron renderer with UV printing enabled, the file handler completed in 414 ms on one run. The full-colour preview matched the embedded PNG across all 11,521,680 decoded RGBA channels. This covers the preview only. Physical print and cut accuracy was not tested.

## Rollout, open decisions and risks

Ship with the editor. No open decisions. A failed install must restore visibility even if history rollback throws. Large preview payloads should retain background conversion.

## Test plan

The six focused suites passed 73 tests. Use the BEAM helper specs for transaction cleanup, setSvgContent specs for image links and symbolMaker specs for both preview paths. Exercise plain, profiled, resized and failed image reads in image-data specs. Check scenario 1 with a browser frame trace.
