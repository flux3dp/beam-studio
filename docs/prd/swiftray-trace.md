# Local bitmap tracing in Swiftray WebAssembly

| Field | Value |
| --- | --- |
| Status | Implemented, tested in a local web editor and verified against the packaged desktop assets |
| Author | Beam Studio engineering |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Electron, desktop 2D editor |
| Owner area | Image editing, Swiftray |
| Related code | `packages/core/src/web/helpers/swiftray-trace/index.ts`, `packages/core/src/web/assets/assets/swiftray-trace/worker.mjs`, `tools/swiftray-trace/sync.mjs` |
| Companion PRD | [Trace with Preview](trace-preview.md) |
| External repos | Swiftray commit `2b369d88`, standalone `src/image_trace_wasm`, libpotrace 1.16 |

## Summary

Run the adjustable vector preview entirely on the user's device. Each dialog owns a dedicated worker and a small Swiftray module. The editor receives the exact SVG geometry that it will apply.

## Background and current state

Beam's `helpers/image-tracer/image-tracer.worker.ts` uses ImageTracer's detailed preset. `helpers/potrace/potrace.worker.ts` has a separate JS trace/posterize flow. Swiftray's `src/windows/image-trace-dialog.cpp` and `third_party/QxPotrace/src/qxpotrace.cpp` already use an inclusive brightness interval, area filter, corner smoothing and curve optimization. The shipped SVG planner in `assets/assets/svg-preprocessing` has its own import and job APIs.

## Goals and non-goals

Reuse the native tracer, keep input pixels out of network requests, bound resource use and prevent stale responses. No changes to existing vectorization, outlines, machine code, SVG planning or desktop Qt dialogs. Centerline tracing and photo segmentation are outside the scope of this binary outline tool.

## Scenarios and acceptance criteria

1. Open Trace with Preview on a transparent image with a dark ring and a separate dot. Vary the brightness range, smoothing and area limit. Only the newest result can apply. Alpha zero stays empty even at 255. A zero area limit preserves the hole and dot. Raising the limit may remove both small islands and holes.
2. Change several settings while tracing. The editor stays responsive, sends RGBA once and buffers only the last waiting option set. Closing the dialog releases the worker immediately. Reopening starts a new session.
3. Try an empty mask, invalid image or missing module. Empty masks report zero contours. Failures reject cleanly without changing the image. A source above 16,777,216 pixels is rejected before tracing.
4. Run the same fixture in the web and desktop assets. Require the same SVG commands, matching revision and no host imports.

## Must not change

- `apps/web/webpack.config.js` and `apps/app/webpack.config.js` — CopyPlugin must preserve existing SVG worker bytes, keep other assets on their current paths and copy trace files byte for byte.
- `apps/web/webpack.prod.js` — GenerateSW still caches the SVG planner on demand and skips source maps and template assets. Trace assets use a separate revision and runtime cache.
- `.gitattributes` — LF and binary rules apply only to the new Swiftray trace assets. Keep the SVG module revision unchanged.
- `.github/workflows/global.ci.yml` and `web.ready-for-deployment.yml` — verify both packaged engines without changing triggers, runner settings or publication steps.
- `.github/workflows/web.e2e.yml` — compare emitted web assets before running the existing tests.
- `.github/workflows/app.cd.linux.yml`, `app.cd.mac.yml` and `app.cd.x64.yml` — preserve platform-specific packaging and the SVG verification, add the same comparison for trace assets.
- New helper, asset and build paths have no pre-existing callers. The dialog's editor and translation contracts are in the companion PRD.

## Design

[Potrace's library API](https://potrace.sourceforge.net/potracelib.pdf) converts a packed bitmap to signed, closed paths with corners and cubic segments. The [Qt QImage](https://doc.qt.io/qt-6/qimage.html) and [QPainterPath](https://doc.qt.io/qt-6/qpainterpath.html) interfaces used in desktop Swiftray hold pixels and geometry. The browser already supplies RGBA and consumes SVG, so the standalone C++17 target skips the Qt UI and uses the same Potrace parameters directly. The existing 11 MB planner stays independent. The new module uses Zig's Clang driver as a cross-compiler, with no browser-side WASI, Qt, filesystem or Emscripten runtime.

[OpenCV’s contour functions](https://docs.opencv.org/4.x/d3/dc0/group__imgproc__shape.html) could provide polygon extraction and approximation, with separate curve fitting and serialization work. [AutoTrace](https://github.com/autotrace/autotrace) supports centerline tracing and is a possible future candidate for line drawings. The existing Swiftray desktop implementation matches the requested filled-outline workflow.

## Data contracts

`createTraceSession(ImageData)` provides `trace(options)` and `dispose()`. Options are cutoff and threshold (inclusive integer 0–255), speckle (maximum ignored integer area 0–1000 px²), smoothing (0–1.334), optimize (0–5). Return a pixel-space SVG path string, contour count and number of drawn L/C commands. An empty result is valid. Superseded requests reject with AbortError. Worker initialization, protocol, memory, complexity and timeout failures never fall through to a different algorithm.

## Performance and packaging

Transfer one copy of RGBA to a local worker, compute luminance once inside WASM, reuse the packed mask for geometry-only adjustments, run one job at a time. Limit linear memory to 256 MiB, path output to 4 MiB and 100,000 segments. Start only on demand. Ship pinned source and license information with the binary. Validate the worker and WASM as a pair with a content revision.

### Local measurements

The standalone module weighs 24,628 bytes (11,355 bytes with gzip). Chrome on localhost, 2026-12-16, used the real worker on three white canvases. Each contained a 10 × 10 grid of gray disks with radius height / 25, centered in each cell, and luminance 11 × (column + row), zero-based. Each run created a worker, transferred the full image once and varied the upper threshold as 100 + 8 × (index mod 6) with other controls at defaults. First call includes startup and transfer. Subsequent figures are the median and nearest-rank p95 for 20 worker round trips per size, excluding image decoding, UI scheduling and painting. This is a low-complexity fixture. Detailed photos or noisy line art can take much longer.

| Source | First call | Median adjustment | p95 |
| --- | ---: | ---: | ---: |
| 600 × 400 | 14.6 ms | 0.8 ms | 1.6 ms |
| 2048 × 2048 | 36.5 ms | 7.8 ms | 9.0 ms |
| 4096 × 4096 | 127.4 ms | 23.3 ms | 28.1 ms |

The dialog samples settings at 40 ms intervals while pending and runs one trace at a time. While dragging, an intermediate completed frame may appear dimmed, but cannot be applied. The worker is terminated on cancellation, timeout (15 seconds), disposal or fatal failure.

## Rollout

Build in Swiftray, install and verify the assets in Beam, then expose the optional preview using the existing bitmap action panel. The old direct action stays available independently.

With sibling checkouts, follow Swiftray’s `src/image_trace_wasm/README.md` to build, then run the following from Beam Studio.

```sh
node tools/swiftray-trace/sync.mjs ../swiftray/build/trace
node tools/swiftray-trace/sync.mjs --check
node tools/swiftray-trace/sync.mjs --check apps/web/dist/assets/swiftray-trace
node tools/swiftray-trace/sync.mjs --check apps/app/public/assets/swiftray-trace
```

Use the last two checks after the respective builds. The standalone source kit is available under `assets/swiftray-trace/source.tar.gz`. Extract it and run `sh compile.sh` inside `swiftray-trace` to rebuild without a network connection.

## Open decisions

1. ~~Bundle with the existing SVG planner?~~ Decided 2026-12-16. A dedicated small module keeps the worker cancellable without interrupting unrelated tasks.

## Risks and follow-ups

Noisy images can have excessive contour density even at modest sizes. Reject costly results explicitly and measure realistic and pathological input separately. Do not infer physical precision or a maximum path error from Potrace parameters.

## Test plan

Use native-library geometry fixtures in the compiled module for 1 and 3, Jest session tests for 2 and 3, the asset verification tool and browser tests for 4. Verify editor history separately in the companion PRD.

The compiled tests covered signed rings and nested islands, alpha, color conversion, thresholds, speckle removal, optimization, invalid settings, bounded output and repeated calls. Rebuilding the packaged source produced byte-identical WASM. The live editor traced a 600 × 400 grayscale bitmap, changed settings, applied three contours and restored the original bitmap with one Undo.
