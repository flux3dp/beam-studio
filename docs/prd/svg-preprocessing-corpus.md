# SVG preprocessing comparison corpus

| Field | Value |
| --- | --- |
| Status | Swiftray 2.3.0 verified in Chrome on 2026-12-13. [Template results](../analysis/wasm-template-verification.md) |
| Author | Codex |
| Created | 2026-12-12 |
| Target product | Beam Studio web and desktop SVG import |
| Owner area | Import regression testing |
| Related code | `packages/core/src/web/app/svgedit/operations/import/importSvg/utils/uploadAndDivideSvg.ts`, `packages/core/src/web/helpers/api/svg-laser-parser.ts`, `tools/svg-preprocessing/` |
| External repos | FLUXGhost and FluxSVG via the installed app, Swiftray via a WASM test page |
| Companion PRD | [SVG preprocessing engine 2.0](svg-preprocessing-v2.md) |
| Playground | Local comparison page at `http://127.0.0.1:8797/svg-preprocess-test.html` |

## Summary

Compare the installed FluxSVG divider with Swiftray WASM using identical prepared inputs in Chrome. Keep native results, fallback decisions and errors separate. The report should expose output differences that deserve inspection, alongside observed latency.

## Background and current state

The editor requests either `divide_svg` (color, single) or `divide_svg_by_layer` (source layers) via `packages/core/src/web/helpers/api/svg-laser-parser.ts`. The former returns strokes and colors. Source mode uses named SVG parts. A PNG can have a separate offset. `packages/core/src/web/app/svgedit/operations/import/importSvg/utils/processOutputData.ts` and `parseSvg.ts` subsequently adapt the divider output. The [browser feasibility study](../analysis/fluxsvg-browser-feasibility.md) identifies repeated parts, canvas units, dashed strokes and bitmap placement as possible sources of discrepancies.

## Goals and non-goals

- Measure both division modes on repository templates, real exports and constructed SVGs. Compare output after division and before placement in the editor.
- Show first-use and warm latency separately, including real fallback overhead where available.
- Exclude native process startup, editor interaction, machine operations and application code changes. Do not infer machining equivalence from an image match.

## Scenarios

1. A contributor runs the installed Ghost service against the corpus before building WASM.
2. A contributor opens the local test page to compare both engines under the same browser.
3. A reviewer investigates missing paths, changed layers or a fallback and wants the exact inputs and outputs.
4. Before shipping a WASM revision, verify every bundled project variant and every sheet, including those hidden by season. The original corpus in `tools/svg-preprocessing/corpus.mjs` covers stamp assets and does not enumerate the FLUX Picks catalog.

## Acceptance criteria

1. Run the baseline from the repository root. Observe one result per SVG per division mode. Inspect the manifest for input sizes, hashes and optional external inputs. A missing opt-in corpus or failed connection must be explicit.
2. Run the comparison with a local page and Ghost. Inspect a simple path, grouped CSS, reuse, dashed strokes, clip, mask, gradient, text, textPath, and embedded PNG with an offset. Record native, fallback with reason or error per mode. Keep Ghost output after fallback out of native speed and correctness totals. A first-use run uses a fresh browser context. Warm samples reuse the connection and engine.
3. Open the result directory. Inspect the normalized input and divided parts for mismatches. Check layer names, drawable elements, viewport, rendered coverage, bitmap dimensions and offsets. For malformed responses or differences in behavior across repetitions report the error rather than adjusting the data.

4. Run `node tools/svg-preprocessing/verify-templates.mjs` offline. Match the catalog to the actual files and check every decompressed SHA-256, model and sheet count. Test SVG separation by source layer and color. Independently run each original canvas through the worker and playback preparation, preserving layer settings. Report a failed import, missing geometry, missing operation, timeout or fallback by file and canvas and fail the run. No template may be skipped because it is seasonal.

## Must not change

- `helpers/projectTemplates/openTemplate.ts` — continue opening authored BVG scenes directly with their metadata. The additional SVG import checks must never replace project opening.
- `PathPreview/localVectors.ts` — local playback may use normal flat laser module profiles. Preserve original dimensions, speed, module, repeats and order. Keep unsupported multi-operation jobs on the complete native workflow.
- `tools/svg-preprocessing/` — existing corpus and parity scripts keep their CLI and baselines. The template runner loads only local assets, with no machine commands or network fallback.

The verifier reads original assets without editing any fixtures or browser settings. Run it without a machine connection.

## Design

Use a single headless Chrome page per warm pass, process cases serially and time calls with the browser's monotonic clock. For Ghost start at encoding the prepared string for upload and stop after all parts arrive. Include connection setup only on first use. For WASM include deferred initialization on first use. Exclude common input normalization, writing artifacts and computing comparison metrics. Record fallback decision time and total time to use Ghost separately. Keep explicitly unsupported files in the denominator.

Render matching named parts independently and record their original order. Compare alpha-weighted pixels, selected stroke positions, visible part presence, shape counts, viewport and image dimensions and bitmap offset. Preserve complete artifact bytes and per-input hashes. Use Chrome to render the original clipping, mask, pattern and two bundled-font inputs separately when the engines disagree.

## Data contracts

The test page exposes `prepareSvgForCompare(text, byLayer)` returning normalized SVG text and `preprocessSvg(text, byLayer)` returning `{engine: 'wasm', parts}` or `{engine: 'fallback', reason}`. Parts are named SVG strings or Blobs and an optional PNG with `bitmapOffset`. The Ghost adapter follows upload_plain_svg, continue, upload, ok, divide, named byte ranges and final ok. Later complete parts replace earlier parts of the same name.

## Performance and packaging

Use the repository's Playwright installation and local Chrome. Keep generated input and result artifacts outside source control. Use small synthetic fixtures, fixed trusted files and no remote fetches. Time a subset repeatedly and run every fixture for coverage.

## Rollout

1. Check the standalone baseline against installed FLUXGhost.
2. Run both engines, publish observed differences in `docs/analysis/svg-preprocessing-comparison.md` and provide the rerun command.

## Open decisions

1. ~~Which analysis boundary?~~ Measure the divider interface to isolate preprocessing costs (2026-12-12).

## Risks and follow-ups

Browser font choice, viewport clipping and raster antialiasing can affect visual comparisons. Report these separately from structural evidence. A mismatch may be an improvement or a regression. Examine important outliers and follow up with editor checks.

## Test plan

1. Verify the existing backend binary, upload framing, duplicate names and reference part counts in a baseline run.
2. Exercise both routes for all inputs, validate the fallback split and repeat cold and warm samples. Compare direct and fallback outputs against the same Ghost request.
3. Inspect anchors, holes, clipping, named layers and shifted bitmap cases. Test the reporting logic with controlled matching and differing inputs.

### Verification

The local corpus comprises 47 constructed cases, 64 stamp templates, three Cypress files and eight optional exports. The inspection checks passed controlled identical, recolored, omitted, translated and malformed parts. See [measured results](../analysis/svg-preprocessing-comparison.md) for the full set, including 30 fresh contexts and 30 warm repetitions per selected benchmark. [Runner instructions](../../tools/svg-preprocessing/README.md) describe offline inputs and the smaller baseline.

## 2.3 — Project imports and flat printing preview

Status — verified on 2026-12-13. 696 project variants passed both division modes. Local playback passed on all 1,947 canvases. See the [verification report](../analysis/wasm-template-verification.md) for starter files, print charts and stamp borders.

### Goals and acceptance

- Open every FLUX Picks BVG, additionally divide its SVG by color and layer, then simulate every canvas in a Worker without a server. Check file hashes, visible geometry, valid replay and finite times. Preserve fixed-width strokes, 10-unit/mm BVG viewports, large nested vector groups and embedded PNG/JPEG images. Reject malformed input, oversized allocations and deep recursion.
- In Beam Studio Preview with local processing enabled, include the Ador single-cartridge and beamo II four-color print layers alongside laser layers. Use Swiftray's shared print slicing and print-head layout, include passes and direction, and expose print travel separately from laser firing. Check solid paths, actual images, blank or invalid images, clipping, ordering, repeat, and unsupported hardware. Check single-channel and four-color records in Chrome. Include all 26 flat examples in `apps/app/public/examples` and report any missing model mapping. The eight Promark files use the native galvo path. Exercise the shared printer geometry in a native Qt test. Colorimetric matching requires separate device testing.
- This is a motion preview in document space. Physical nozzle calibration, color management for actual deposition, prespray, cleaning, machine-specific macros and generation of executable job files remain with the native exporter. Reject unsupported jobs as a whole. Never send a simulated job.

### Contract and regression boundaries

- src/toolpath_exporter/factories/printer.cpp — PrinterBitmapFactory::generate_task_code and preparatory blocks keep the same sliced X/Y boxes, padding and order, including multipass and interpolation.
- src/toolpath_exporter/factories/printer-4c.cpp — the 4C factory continues to use the inherited slicer for print blocks and preparatory blocks. Its packing, head offsets and refresh logic stay native.
- src/svg_preprocessor — preserve the SVG division interface, laser-only ABI and compatibility failures. The printer entry point is additive. Keep input size, decoded pixel, move and planner limits. The 512 MiB WASM heap and Worker timeout remain bounded.
- `PathPreview/localPathOptions.ts` — `prepareLocalPaths` reads print settings without changing existing laser defaults, machine discovery or task creation.
- `PathPreview/localVectors.ts` — `collectLayers` preserves detached layer order, repeat and visibility. Unsupported model and module combinations reject the whole job.
- `helpers/svg-preprocessing/client.ts` — `preprocessSvg` retains serial request handling and cancellation. Print bitmap requests stay private to the active simulation.
- `helpers/svg-preprocessing/revision.ts` and `tools/svg-preprocessing/sync.mjs` — About and packaging use the same cache key for the loader, WASM and worker. Reject a runtime without the print export.
- Beam Studio localVectors, client and worker — preserve all-or-nothing planning, immutable live artwork and fallback. The release branch uses the existing two-dimensional path preview entry point. Keep file import and actual machine output independent.

### Rollout and verification

Build with the pinned SDK and Qt kit, exercise the Node ABI tests and desktop slicing tests, run the offline browser verifier, and publish the matched loader and WASM with the build commit and hashes. Verify the final Actions artifact with the Beam Studio sync tool. No automatic tag or desktop release.
