# Bitmap memory across repeated Swiftray exports

| Field | Value |
| --- | --- |
| Status | Implemented locally in Swiftray. Verified on macOS with native and loopback WebSocket tests. Packaged daemon validation remains open. |
| Author | Codex for FLUX Product |
| Created | 2026-12-16 |
| Target product | Beam Studio with native Swiftray |
| Owner area | Job preparation and SVG import |
| Related code | `packages/core/src/web/app/actions/beambox/export-funcs-swiftray.ts`, [Bitmap instances](bitmap-instances.md) A9 |
| External repos | Swiftray `src/server/worker.cpp`, `src/canvas/canvas.cpp`, `src/parser/my_qsvg_handler_qt6.{h,cpp}`, `src/parser/mysvg/mysvg-functions.h`, `src/toolpath_exporter/toolpath-exporter-fcode.cpp`, `src/toolpath_exporter/toolpath-utils.{h,cpp}` |

## Summary

Release the temporary SVG tree after each load. Keep each placement independently editable while allowing adjacent copies of the same embedded bitmap to share decoded pixels within a single parse.

## Background and current state

An operator reported a Swiftray footprint near 14 GB after preview and repeated output of a 40-placement bitmap array. In Beam, `uploadToParser` in `export-funcs-swiftray.ts` invokes `loadSVG`. The bitmap instances contract expands shared artwork to ordinary images for job preparation. Swiftray `Worker::handleAction` in `src/server/worker.cpp` replaces the canvas on upload and keeps it available across conversions. Before the fix, both `Canvas::loadSVG` overloads in `src/canvas/canvas.cpp` deleted the Qt SVG tree only on error. The handler destructor in `src/parser/my_qsvg_handler_qt6.cpp` releases its reader and style selector. It leaves the document to the caller. Every inline placement triggered a new decode in `createImageNode`, and the global `g_image` also retained the final bitmap.

Even when the canvas was reused, `ToolpathExporterFcode::convertBitmap` in `src/toolpath_exporter/toolpath-exporter-fcode.cpp` created an `ImageSharpenDialog` for each shaded, non-PWM bitmap. In `src/windows/image-sharpen-dialog.cpp`, loading the dialog populates a graphics scene with a preview pixmap. `src/widgets/components/base-graphicsview.cpp` creates scenes without a parent in its constructor and reset. They outlive the dialog.

## Goals and non-goals

Stop previous uploads from retaining pixels. Reduce duplicate decoded pixel allocations without resampling. Leave file formats, drawing rules, controller behavior, user interfaces and the Beam upload contract unchanged.

## Scenarios and acceptance criteria

| ID | Operation | Observable result |
| --- | --- | --- |
| A | In one offscreen native process, load 40 copies of a PNG as a BVG layer, preview, then repeatedly replace the canvas and convert to FCode. | The 40 placements survive. After warm-up, process memory between jobs ceases growing by one decoded array per upload. The same conversion on the same canvas remains available. |
| B | Load the same embedded PNG twice with different geometry and shading, followed by a different PNG. Invert one copy. | Equal inputs share pixel storage before editing. Placement settings and geometry stay separate. Distinct inputs retain distinct pixels. An edit detaches its own pixels only. |
| C | Keep a copy of a loaded image, destroy the canvas and inspect the copy. Try a rejected recursive reference followed by a valid document. | The retained copy has no other owners after teardown. Rejection does not leave a partial layer or affect a retry. |
| D | Compare native conversions before and after on the same generated input. | Matching FCode motion bytes, time and placement count, excluding timestamped metadata. No hardware connection. |

## Must not change

| Shared code in Swiftray | Caller and behavior to preserve |
| --- | --- |
| `src/canvas/canvas.cpp` byte-array load | `Worker::handleAction` — document bounds, selections and bitmap flags remain available for conversion and framing. |
| Same | `handle_cli_mode` — BVG import uses the original view box. |
| Same | `MainWindow::loadCanvas` drop handler — BVG placements and selection remain intact. |
| Same | `MainWindow::openFile` — BVG layer settings stay intact. |
| `src/canvas/canvas.cpp` file load | `MainWindow::loadCanvas` drop handler — SVG and converted PDF/AI selections remain transformable. |
| Same | `MainWindow::openFile` — keep the layering prompt and imported shapes. |
| Same | `MainWindow::openImageFile` — preserve imported paths and images after temporary file removal. |
| `src/parser/my_qsvg_handler_qt6.{h,cpp}` | `Canvas::loadSVG(QByteArray&, ...)` — preserve placement-specific color, shading, transforms and STL metadata. |
| Same | `Canvas::loadSVG(QString)` — preserve relative file lookup and supported image formats. |
| Same | `SvgUseTest::load` — callers continue owning the Qt document and handling failure. |
| `src/parser/mysvg/mysvg-functions.h` | `MyQSvgHandler::startElement` — preserve definition expansion, visibility, order and path, text, image and use geometry. |
| `src/toolpath_exporter/toolpath-exporter-fcode.cpp` | `Worker::handleAction` — keep the same sharpening, dithering, output bytes and estimated time for shaded non-PWM images. Leave threshold, PWM and printing branches unchanged. |
| `src/toolpath_exporter/toolpath-utils.{h,cpp}` | `ToolpathExporterFcode::convertBitmap` — use the existing radius 2 and strength 1 on the transformed ARGB32 copy. |
| `tests/test_svg_use.h` and `tests/test_toolpath_utils.h` | `tests/main.cpp` — existing suites remain registered. |

## Design and data contracts

Scope the Qt document to the importing function on both success and failure. Swiftray shapes own their own Qt values. Read the image from its Qt SVG node during shape collection. Keep reuse local to one handler and match the exact embedded bytes. Each placement continues through the normal shape and metadata path. Run the same OpenCV Gaussian blur and weighted sum directly on the detached transformed image for non-PWM shading. This avoids creating any dialog or preview scene on the worker. Keep the original dithering call and compare with the former calculation on representative images. No transport or command changes.

## Performance and packaging

On 2026-12-16, offscreen macOS arm64 tests with Qt 6.7.2 loaded an 8 × 5 array of 512 × 512 RGBA PNGs into a 100 × 70 mm work area. Each placement measured 9 × 9 mm at 10 dots/mm. Each isolated process ran one preview and seven conversions. The native harness measured peak resident memory with `getrusage` and live heap with `malloc_zone_statistics` after exporter destruction. All measurements are in MiB.

| Native scenario | Peak RSS before | Peak RSS after | Live heap before, jobs 1 → 8 | Live heap after, jobs 1 → 8 |
| --- | ---: | ---: | ---: | ---: |
| Reload the same shaded array each job | 396.27 | 46.73 | 47.28 → 337.58 | 2.13 → 2.13 |
| Convert the same canvas repeatedly | 115.91 | 45.77 | 47.28 → 57.30 | 2.13 → 2.13 |
| Reload two interleaved images with alternating shading and threshold | 391.34 | 79.47 | 46.56 → 331.85 | 28.13 → 28.13 |

The repeated array held one decoded buffer across 40 placements in the fixed version. The mixed case held 27 because the parser remembers only the most recent embedded image. After canvas destruction the live heap returned to 1.08–1.09 MiB in each fixed run.

A separate parser-only loopback test used the native server and worker, sent binary JSON uploads and reassembled output chunks. Idle RSS after jobs 1 and 8 went from 109.72 → 404.50 MiB before the fix to 54.39 → 56.91 MiB after. This exercises the parser protocol without connecting to hardware. The packaged application was left unchanged.

### High-resolution WebSocket check

On 2026-12-16 two independent runs used the final native changes, including shared row-stride handling. Each run sent a 27,001,044-byte SVG containing 40 copies of a synthetic 4096 × 4096 RGBA PNG to an isolated loopback parser. The work area and placements stayed the same. Reload before the preview and each of 15 exports. Stop the test server if sampled RSS exceeds 1 GiB. The unpatched build was not run at this size. The FCode script SHA-256 was `fb2128f3faa24bdad084b4fb09079cd814e9ffabdbccd3f55d278064ab788954` for all 30 files, with 251,995 script bytes and 573.458069 seconds per job.

| End of step | Run 1 live heap / RSS in MiB | Run 2 live heap / RSS in MiB | Run 2 macOS physical footprint in MiB |
| --- | --- | --- | --- |
| 1 | 80.07 / 356.19 | 80.07 / 357.50 | 329.39 |
| 8 | 66.44 / 734.08 | 66.44 / 657.22 | 612.31 |
| 16 | 66.01 / 673.55 | 66.01 / 511.53 | 433.64 |
| Empty replacement after 900 ms | 1.97 / 451.75 | 1.98 / 458.72 | 433.09 |

Peak RSS was 830.83 and 708.70 MiB. Live heap via `malloc_zone_statistics` fell by about one decoded 64 MiB buffer on replacement. RSS and physical footprint remained elevated. These measurements do not identify ownership of the entire residual footprint. No global allocator purge was added. Test the packaged daemon and original artwork separately, particularly less compressible photos with larger serialized uploads.

## Rollout

Review the native change with the Beam integration notes. Validate the packaged daemon before release.

## Open decisions

1. ~~Is there significant retained growth after repeated conversions of an already loaded canvas?~~ Yes. On 2026-12-16 each additional conversion retained 1.43 MiB on the small shaded fixture. Include the headless sharpening fix.

## Risks and follow-ups

The active canvas intentionally keeps source pixels until replacement. Serialized SVG and output buffers may still dominate peak memory for large inputs. The scaled fixture cannot establish the precise cause or size of every allocation in the reported session.

## Test plan

- A and D use a bounded offscreen harness calling `Canvas::loadSVG` and `ToolpathExporterFcode::convertStack` with real image decoding and production conversion. Compare peak RSS, post-job RSS and FCode script hashes.
- B and C use native Google Tests for image ownership, pixel sharing, independent edits, placement attributes and invalid SVG recovery. Run the existing SVG reference tests.
- All 33 native tests across the SVG, toolpath, texture, refraction and STL suites passed, including a shared QImage with padded rows and a stride change on detach. The old and new sharpeners produced identical pixels for 45 deterministic inputs, including single-pixel rows and columns.
- The SHA-256 digest of the FCode script section and the time estimate matched across all 24 paired native jobs. The identical array produced 252,235 script bytes and 579.200256 seconds in each run, including the 14 WebSocket outputs. The mixed case produced 246,907 script bytes and 547.777161 seconds. Timestamped metadata was excluded.
- The FLUXGhost smoke suite passed all 18 checks, including `toolpath.divide_svg`.
