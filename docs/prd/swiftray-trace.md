# Local bitmap tracing in Swiftray WebAssembly

| Field | Value |
| --- | --- |
| Status | Implemented locally, including both one-click commands |
| Author | Beam Studio engineering |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Electron, 2D editor (desktop and phone for one-click actions) |
| Owner area | Image editing, Swiftray |
| Related code | `packages/core/src/web/helpers/swiftray-trace/index.ts`, `packages/core/src/web/assets/assets/swiftray-trace/worker.mjs`, `tools/swiftray-trace/sync.mjs`, `packages/core/src/web/helpers/image-edit.ts`, `packages/core/src/web/helpers/swiftray-trace/oneClick.ts` |
| Companion PRD | [Trace with Preview](trace-preview.md) |
| External repos | Swiftray commit `d0e9d493`, standalone `src/image_trace_wasm`, libpotrace 1.16 |

## Summary

Run Vectorize, Outline and Trace with Preview locally with Swiftray. A single compound path is applied at the source position. Vectorize replaces the bitmap and preserves holes. Outline leaves the bitmap under a solid silhouette of every separate foreground object. Preview remains adjustable.

## Background and current state

Before this change, `helpers/image-edit.ts` used ImageTracer detailed and resized a temporary group of paths for Vectorize. Outline rendered up to three JS Potrace layers, selected one by opacity and simplified a compound path. In a 1254 × 1254 street scene, 41.54 s of 44.27 s elapsed after the ImageTracer worker replied. A separate instrumented run found 16,812 temporary nodes for this image. The group's measured 1254.978 × 1255.045 bounds triggered both width and height adjustment, spending 35.92 s of 36.70 s of post-processing on those passes. Transferring a single path and applying one placement matrix avoids both passes. Swiftray's `src/windows/image-trace-dialog.cpp` and `third_party/QxPotrace/src/qxpotrace.cpp` already use an inclusive brightness interval, area filter, corner smoothing and curve optimization. The shipped SVG planner in `assets/assets/svg-preprocessing` has its own import and job APIs.

## Goals and non-goals

Reuse the native tracer, keep input pixels out of network requests, bound resource use and prevent stale responses. Keep existing entry points, gradient restrictions and one-step undo. No changes to machine code, SVG planning or desktop Qt dialogs. Centerline tracing and photo segmentation are outside the scope of this binary outline tool.

## Scenarios and acceptance criteria

1. Open Trace with Preview on a transparent image with a dark ring and a separate dot. Vary the brightness range, smoothing and area limit. Only the newest result can apply. Alpha zero stays empty even at 255. A zero area limit preserves the hole and dot. Raising the limit may remove both small islands and holes.
2. Change several settings while tracing. The editor stays responsive, sends RGBA once and buffers only the last waiting option set. Closing the dialog releases the worker immediately. Reopening starts a new session.
3. Try an empty mask, invalid image or missing module. Empty masks report zero contours. Failures reject cleanly without changing the image. A source above 16,777,216 pixels is rejected before tracing.
4. Run the same fixture in the web and desktop assets. Require the same SVG commands, matching revision and no host imports.
5. With a single bitmap selected in Object → Conversions, switch Gradient off and use Vectorize. Trace at the current strict brightness threshold, retaining marks and holes larger than 10 px², replace only that placement and select one path. The menu command behaves identically. At zero or on blank output keep the image. An empty trace explains how to include smaller features. The gradient guard stays in effect.
6. Select a ring with an interior island and a detached disk. Use Outline with Gradient on or off. Keep the bitmap, add one filled path above it with two exterior subpaths and no internal cuts. For a background-removed object, preserve disconnected parts and skip the transparent background. An opaque black rectangle has an exterior. Blank or transparent images must not add an empty path.
7. For either command, try a translated, scaled and mirrored bitmap instance. Keep transparent margins and sibling placements unchanged. Undo once and redo once. Cancel, change selection or replace the source mid-flight, or block the module. No stale edit, lost image or stuck progress indicator is allowed.

## Must not change

- `helpers/image-edit.ts` via `app/actions/beambox/menuActions.ts` and `app/components/beambox/RightPanel/ActionsPanel.tsx` — keep the same commands, availability and completion semantics. Other image operations, camera tracing in `helpers/image-trace-panel/trace-and-import-path.ts` and SVG text processing in `helpers/svg-preprocessing/traceGlyph.ts` retain their own algorithms.
- `helpers/image-data.ts` via image import and display and `helpers/swiftray-trace/bitmap.ts` via tracing — use the same browser-decoded frame for all eight EXIF orientations. Apply the orientation once, including reflections.
- `packages/core/public/js/lib/svgeditor/sanitize.js` via reopening a document — keep `data-no-bg` on plain images as well as bitmap instances. Keep the rest of the allowlist intact.
- `helpers/image-edit-workers.ts` via Outline and the Electron webpack entry — use a dedicated mask worker, release it before loading the shared trace engine and preserve the other workers.
- `helpers/swiftray-trace/bitmap.ts` via `app/components/dialogs/TracePreview` — preserve placement, cancel, preview fidelity, history and keep-original behavior.
- `helpers/swiftray-trace/index.ts` and `assets/assets/swiftray-trace/worker.mjs` via preview — omitted mode continues to trace all contours with the existing limits. `tools/swiftray-trace/sync.mjs` via CI still validates the emitted files.
- `apps/web/cypress/support/image.ts` via desktop and mobile image tests — retain bitmap hashes and verify the updated vector geometry without depending on temporary SVG IDs.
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

One-click Vectorize uses original pixels with an inclusive upper bound one level below the image threshold and the same 10 px² area filter as Trace with Preview. Set the preview area to zero to include the smallest dots and holes. Outline prepares Rec.709 grayscale, prioritizes the existing posterized levels by opacity and traces the first non-empty result at speckle area 10. On a background-removed image with transparent background, the mask uses alpha ≥ 128 so a white subject is included. On flattened legacy cutouts it uses the existing 254 preparation and a single automatic level. The mask worker prepares the histogram, ranks thresholds by opacity (later layers win ties) and transfers the same RGBA buffer back. All path extraction and fitting run in Swiftray. The native outline traverses only top-level contours. This excludes holes even in wireframe mode, regardless of fill rule.

`createTraceSession(image, mode?)` accepts ImageData with optional mode `vector` or `outline`. Omitting mode selects preview. The session provides `trace(options)` and `dispose()`. Options are cutoff and threshold (inclusive integer 0–255), speckle (maximum ignored integer area 0–1000 px²), smoothing (0–1.334), optimize (0–5). Return a pixel-space SVG path string, contour count and number of drawn L/C commands. An empty result is valid. Superseded requests reject with AbortError. Worker initialization, protocol, memory, complexity and timeout failures never fall through to a different algorithm.

## Performance and packaging

Transfer one copy of RGBA to a local worker, compute luminance once inside WASM, reuse the packed mask for geometry-only adjustments, run one job at a time. Limit linear memory to 256 MiB, preview and outline output to 4 MiB and 100,000 segments. Allow 8 MiB and 200,000 segments for the non-interactive detail-preserving Vectorize command. Start only on demand. Ship pinned source and license information with the binary. Validate the worker and WASM as a pair with a content revision.

### Local measurements

On an Apple M4 Pro using the production web editor on localhost in Chrome 159, each command ran three times on each 1254 × 1254 PNG. The median below spans the click through the animation frame after the editor inserted the resulting path. Import and gradient changes are excluded. The earlier version is Beam `de75434c2`. The updated version uses trace asset `85038e605bcb42d7767c`. These measurements include editor changes, curve fitting and differences in the output.

| Source | Earlier Vectorize | Updated Vectorize | Earlier Outline | Updated Outline | Updated subpaths (Vectorize / Outline) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Lace cutout | 1,400 ms | 146 ms | 1,074 ms | 157 ms | 1,218 / 1 |
| Hatched owl | 37,996 ms | 396 ms | 3,472 ms | 289 ms | 16,158 / 2,396 |
| Street scene | 44,269 ms | 394 ms | 2,226 ms | 251 ms | 17,641 / 2,405 |

The owl produced 101,357 Vectorize segments. It would exceed the interactive limit. The street scene demonstrates that automatic thresholding can leave thousands of disconnected regions. Remove the background first to isolate a photographic subject. Undo and redo succeeded for every source and mode.

### Original preview benchmark

The current module weighs 24,832 bytes (11,459 bytes with gzip). The following synthetic measurements used the original preview revision `2b369d88`. Chrome on localhost, 2026-12-16, used the real worker on three white canvases. Each contained a 10 × 10 grid of gray disks with radius height / 25, centered in each cell, and luminance 11 × (column + row), zero-based. Each run created a worker, transferred the full image once and varied the upper threshold as 100 + 8 × (index mod 6) with other controls at defaults. First call includes startup and transfer. Subsequent figures are the median and nearest-rank p95 for 20 worker round trips per size, excluding image decoding, UI scheduling and painting. This is a low-complexity fixture. Detailed photos or noisy line art can take much longer.

| Source | First call | Median adjustment | p95 |
| --- | ---: | ---: | ---: |
| 600 × 400 | 14.6 ms | 0.8 ms | 1.6 ms |
| 2048 × 2048 | 36.5 ms | 7.8 ms | 9.0 ms |
| 4096 × 4096 | 127.4 ms | 23.3 ms | 28.1 ms |

The dialog samples settings at 40 ms intervals while pending and runs one trace at a time. While dragging, an intermediate completed frame may appear dimmed, but cannot be applied. The worker is terminated on cancellation, timeout (15 seconds), disposal or fatal failure.

## Rollout

Both one-click actions use the same versioned Swiftray module in Beam. The dedicated preview remains independently accessible.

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

Use native-library geometry fixtures in the compiled module for 1 and 3, Jest session tests for 2 and 3, the asset verification tool and browser tests for 4. Verify editor history separately in the companion PRD. For 5–7 check the single-click wrapper, cancellation, threshold ordering, native topology and browser results with the same sources used before the change.

Editor tests use a ring with a nested island and a separate square. Check for exactly two closed contours, solid even-odd fill in the hole and an empty gap. An asymmetric EXIF-6 JPEG must align with the displayed bitmap in all three modes. Compare one-click results on dense linework, nested cutouts and a textured street scene.

The compiled tests covered signed rings and nested islands, alpha, color conversion, thresholds, speckle removal, optimization, invalid settings, bounded output and repeated calls. Rebuilding the packaged source produced byte-identical WASM. The live editor traced a 600 × 400 grayscale bitmap, changed settings, applied three contours and restored the original bitmap with one Undo.
