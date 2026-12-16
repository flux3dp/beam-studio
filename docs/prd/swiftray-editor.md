# Swiftray editor worker

| Field | Value |
| --- | --- |
| Status | Implemented, under review |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Electron |
| Owner area | Path and bitmap editing |
| Related code | `packages/core/src/web/helpers/swiftray-editor/`, `packages/core/src/web/assets/assets/swiftray-editor/`, `tools/swiftray-editor/` |
| External repos | Swiftray `src/editor_wasm/` |
| Companion PRD | [Simplification preview](simplify-preview.md), [Image actions](image-object-actions.md) |

## Summary

Run path fitting, dashed outline segmentation and bitmap edits in an isolated worker with a small Swiftray C++ module.

## Background and current state

Under `packages/core/src/web/`, the original `app/components/dialogs/SimplifyPreview/geometry.ts`
used `helpers/path/simplifyPath.ts` for straight segments and rejected paths above 12,000 commands.
Swiftray's `src/image_trace_wasm/trace.cpp` can generate up to 200,000 segments including cubic curves.
`helpers/grayscale.ts` composites onto white and treats the threshold as an exclusive upper bound.

## Goals and non-goals

Keep CPU work off the UI thread. Preserve subpaths, hard turns and isolated curves. Decode each
bitmap once and produce its original and display PNGs together. Keep undo, selection, alerts
and persistence in the callers. No new backend service or machine interaction.

## Scenarios and acceptance criteria

1. Preview a traced photo with over 1,000 contours and over 12,000 commands. Smooth line and
   cubic runs can lose anchors. Closed and open subpaths retain order, endpoint positions and
   direction. Small closed loops survive. An unreduced result returns the original string.
2. Invert a bitmap containing partial transparency. The full-color PNG keeps the dimensions
   after browser EXIF orientation, inverts RGB and retains alpha. The optional display PNG
   uses the editor's shading and threshold rules, including the all-transparent case.
3. Cancel a request or fail to load the module. The worker terminates, the caller gets a
   fallback signal and a subsequent request can succeed.

## Must not change

- `declarations/svg-pathdata.d.ts` — preserve the SVGPathData type used by existing path, boolean and corner helpers while exposing the version 6 parser and transformer types. No runtime change.

All worker, package, test and sync files are new. The companion PRDs
cover call sites. Existing boolean, trace and SVG preprocessing reactors stay independent.

## Design and data contracts

A request owns a short-lived worker, bounded scratch space and a fresh WASM instance.
The worker loads the versioned binary via HTTP or a local file URL. Only the client posts
requests. It returns null on startup failure, cancellation, timeout or runtime failure.

- `tryDashOutlines(outlines, signal?)` accepts a batch of SVG paths, composed matrices,
  normalized dash arrays and signed offsets. It returns local path strings, `dense`
  for excess intervals or null for fallback. Both converters use this worker before
  clipping and rotary mapping. See [dashed lines](dashed-lines.md) for geometry and
  measured browser results.
- `trySimplifyPath(source, matrix, strength, signal?)` returns node counts, path data and
  padded transformed bounds, or `too_large` or `unavailable` for rejected input. Normalize
  relative and shorthand commands in the worker. Fit homogeneous runs with bounded
  subdivisions, protecting command boundaries, endpoints and sharp turns. Keep exact isolated
  curves, quadratics and arcs. Preserve a repeated closing edge for the node editor.
  Split each line or cubic run into batches of up to 128 segments. Standard tolerance is
  1% of the largest absolute anchor displacement from the contour start on either axis,
  capped at 0.5 local units. Gentle and Strong scale this by 0.5 and 3. Keep the original
  closed contour if fewer than three anchors would remain or signed area would change
  by more than 10%. Arc area uses a cubic approximation only for that check.
- `tryImportGrayscale(source, width, height)` draws the oriented source into a single offscreen canvas using the same display dimensions as JS. Apply the normal grayscale threshold of 254 in bands. Only the display PNG returns to the caller. See [bitmap import and editing](bitmap-import-edit.md) for measurements.
- `tryEditBitmap(source, operation, display, signal?)` accepts a Blob, inversion or a 256-byte
  lookup table, and optional grayscale settings. A null display setting reuses the original
  PNG. The result includes both blobs, `isBlank` for an all-transparent display and
  `hasMixedAlpha` for source images containing both fully transparent and visible pixels.
  Threshold accepts 0–256 to cover the inverted monochrome setting. For bands with
  partially transparent pixels, read the edited original back from the canvas before
  converting it to grayscale. This reproduces the browser's own premultiplied-alpha
  rounding. Opaque and fully transparent bands need no second read.
  For color curves, use `VideoFrame.copyTo` in the browser's native RGBA or BGRA
  byte order, before premultiplication can change lookup indices. Swiftray writes
  RGBA in either case. A frame with rotation or reflection uses the browser's oriented
  canvas path. A partially transparent curve input without unpremultiplied access
  returns null so the caller can use its existing full-resolution decoder.

## Performance and packaging

Compile with Zig for wasm32-wasi without host imports. Ship a deterministic source archive
with the binary. Rebuild and validate with `node tools/swiftray-editor/sync.mjs <build-directory>`
and `node tools/swiftray-editor/sync.mjs --check`. The module is 17,618 bytes. The 26,327-byte
archive includes the license, sources, build script and tests. Rebuilding the unpacked kit
with Zig 0.17.1 produced a byte-identical binary and archive.

[Stamp bevels and sharpening](stamp-sharpen-wasm.md) extend this reactor with a reusable
filter workspace. The stamp worker keeps one instance while the dialog is open.
The editor worker uses a separate instance for each sharpening job. The binary
and source sizes above include these extensions and the dashed outline reactor.

The worker accepts up to 16 Mi characters and 500,000 SVG commands. Bitmap processing
uses at most 262,144 pixels per band and accepts up to 64 Mi pixels and 32,768 per axis.
Each request has a 30-second timeout.

On 2026-12-16, `node tools/swiftray-editor/benchmark.mjs` measured the following in
Chrome 159 on an Apple M4 Pro. Each value is the median of three fresh workers.
Path timings include message transfer, parsing, fitting and result encoding.
Bitmap timings include decoding and PNG encoding.

| Case | Result | Median |
| --- | --- | ---: |
| Gentle | 42,819 → 42,541 nodes | 105 ms |
| Standard | 42,819 → 41,732 nodes | 108 ms |
| Strong | 42,819 → 36,412 nodes | 97 ms |
| Invert 4,096 × 3,072 PNG | Full color | 398 ms |
| Invert same PNG | Full color and grayscale | 708 ms |

The vector fixture is a 1,536 × 1,536 synthetic mask traced by the packaged Potrace
engine. All 5,180 contours survived at each setting. The 2,023,697-character input
exceeded the legacy preview limits. The bitmap fixture is a deterministic, high-entropy
38,091,264-byte PNG. The benchmark checks output pixels and dimensions. Actual editor
costs also include UI work and history changes. Timings vary with CPU load.

The browser benchmark also tests inversion at alpha 2 and threshold 254,
and grading an unpremultiplied PNG at alpha 250 with a 255 → 55 curve. The 3,000 × 2,100
`apps/web/cypress/fixtures/flux.png` comparison against Jimp and the editor's normal
display path found zero decoded pixel differences across all 6.3 million pixels
for the original, grayscale display and white-background composite. In Chrome 159
the canvas display URLs matched the legacy MD5 for both inversion and grading.
PNG encoding can differ across browsers, so compare hashes within the same runtime.

## Rollout

Ship the module and client with the editor and job integrations. Caller fallbacks remain available when
a browser lacks worker, WebAssembly or OffscreenCanvas support.

## Open decisions

1. Should a future release retain parsed paths between strength changes? Measure before caching.

## Risks and follow-ups

The fit is approximate. Extremely close features can move relative to one another.
Canvas may quantize partially transparent color channels and clear RGB at zero alpha.
Verify overlay appearance before applying to important designs.

## Test plan

1. Exercise the native run fitter and packaged WASM against mixed, compound, curved, large,
   malformed and degenerate fixtures. Compare counts with the editor's vertex list.
2. Check exact RGBA and display bytes on threshold and alpha edge cases, and compare
   representative large-image timings.
3. Test cancellation, failure, asset verification and fresh-worker recovery. Run affected Jest
   suites in band. Exercise real browser encoding with the benchmark.

The standalone reactor tests and Chrome benchmark passed. The two worker suites plus
the simplification, image editing and curve suites passed 87 tests in band. A separate native build
using AddressSanitizer and UndefinedBehaviorSanitizer passed 25,000 randomized runs.
