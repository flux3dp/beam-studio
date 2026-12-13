# Local outlines for imported SVG text

| Field | Value |
| --- | --- |
| Status | Implemented. Local Chrome and targeted Jest checks completed on 2026-12-13. |
| Author | Codex |
| Created | 2026-12-13 |
| Target product | Beam Studio web and desktop |
| Owner area | SVG import preflight |
| Related code | `packages/core/src/web/helpers/svg-preprocessing/{preprocess.ts,text.ts,resolveFont.ts,loadLocalGlyphs.ts,localGlyphs.ts,text.spec.ts}`, `packages/core/src/web/helpers/potrace/Potrace.ts` |
| Companion PRD | [Local divider](svg-preprocessing-v2.md), [Comparison corpus](svg-preprocessing-corpus.md) |

## Summary

In [SVG preprocessing 2.6.0](svg-preprocessing-v2.md#static-import-extensions-in-260), the 2D importer preserves plain labels, regular multiline text, simple local path labels and supported positioned spans as native text. Browser layout can split a label into multiple editable runs. For packaged fonts the importer primes local outlines and registers the font before measuring. This document covers the remaining outline route, including SVG extrusion. The outline-specific cases below can be exercised by leaving editable text disabled in the harness.

Keep locally displayable labels, text on paths and simple mixed-script spans in the local SVG divider. Supply editable path geometry to Swiftray, retain the exact font route where possible, and signal when an outline had to be traced from a local rendering.

## Background and current state

[The comparison](../analysis/svg-preprocessing-comparison.md) found four text files, each in two import modes, that used compatibility mode. The Arial sample lacks font bytes in a normal browser. Two SVGs from `tools/svg-preprocessing/corpus.mjs` omit a family, one with a text path and one with the Chinese spans 匯入 and 文字. The Illustrator → Inkscape sample contains 32 DroidSans labels in a document with inherited `xml:space="preserve"`. It includes a trailing space, labels with matrix transforms and inline styles.

In the original comparison, `helpers/svg-preprocessing/text.ts` rejected preserved whitespace, missing families and unavailable faces. `resolveFont.ts` accepts a matching bundled or installed face. `preprocess.ts` only submits a prepared document after the whole conversion succeeds. `app/svgedit/operations/import/importSvg/utils/uploadAndDivideSvg.ts` retains the original for compatibility. Paths are already the normal local output for resolved fonts.

## Goals and non-goals

- Preserve positioning, styles, path alignment, holes and true vector edit operations after import. Prefer original font outlines to any approximation.
- Never upload fonts, request external fonts, mount the supplied SVG, require local-font permissions or introduce a file-specific exception.
- Do not change normal text editing, turn outline imports into typed text, or implement unsupported joining scripts, variable positioning lists, vertical text, CSS effects or remote resources.

## Scenarios

1. Import a named face that renders locally but whose bytes are unavailable.
2. Import a text path or Chinese span with no font-family.
3. Import inherited preserved whitespace and transformed labels.
4. Import an exact bundled face or a document containing an unsupported glyph or layout.

## Acceptance criteria

1. Use local SVG preprocessing and import the Arial sample by color and by source layer. Confirm a filled Flux outline can be disassembled and edited as vectors in both. The import result signals traced text when the original bytes were unavailable. No bitmap part or secondary divider is required.
2. Use the unnamed textPath sample with a 10% start offset. Verify Beam follows the curve and the guide stays in definitions. In the CJK sample verify all four characters remain visible and the second span starts after its explicit dx. Compare the occupied bounds and images with a browser rendering of the same SVG.
3. Import the Illustrator → Inkscape sample in both modes. Verify all 32 label runs have outlines, including NodeMCU and V3.0 Lolin. Preserve the original non-text geometry, labels' fill and transforms. Test repeated spaces, leading spaces and trailing spaces. Do not trim preserved whitespace.
4. Import Montserrat Medium text and textPath. Expect the existing fontkit geometry without a tracing notice. For a known missing glyph, unsupported script, invalid reference or excessive work, leave the entire original available for compatibility. No partial output may be submitted or surfaced as successful.

## Must not change

- `helpers/svg-preprocessing/text.ts` — `preprocess.ts` continues to process detached XML, enforce layout limits and fail atomically on unavailable geometry.
- `helpers/svg-preprocessing/preprocess.ts` — `app/svgedit/operations/import/importSvg/utils/uploadAndDivideSvg.ts` keeps the original for fallback, all part names, layer order, offsets and Blob types. The caller owns any user notice.
- `helpers/svg-preprocessing/preprocess.ts` — `tools/svg-preprocessing/harness.ts` runs the product path unchanged and can continue using its own restricted font resolver.
- `helpers/svg-preprocessing/preprocess.spec.ts` — existing missing-font coverage must still fail safely without a glyph-rendering surface. Network, worker and invalid-layer regressions stay covered.
- No changes to the divider binary, shared path engine, font picker, content sanitizer or imported SVG editor.

- `tools/svg-preprocessing/serve.mjs` — the standalone corpus page serves the same isolated glyph tracing worker and no arbitrary paths. Only a local glyph import requests this additional worker.

Rasterize at the original optical size in the renderer. Transfer one bounded glyph bitmap at a time to a dedicated Potrace worker, then dispose it on completion or rejection. This keeps legacy tracing modules out of the editor bundle and preserves the existing image editor worker.

## Design

Resolve a local face first. If bytes are unavailable, lazily load a bounded local glyph renderer and the existing Potrace implementation. Render individual supported characters to an offscreen 2D canvas at 224 pixels per em. Measure each advance at the author's font size to retain optical spacing. Use pair measurements, the baseline, tracking, anchor, explicit span positions and the same path tangent placement used for vector glyphs. Preserve counters with even-odd fill and attach the original paint.

Let the browser choose its standard font when the family is absent. A named stack retains its order. Reject registered host web faces before drawing and never mount author CSS. Reject blank, clipped or colored glyphs and compare ink with a noncharacter's mask to catch a missing-glyph box. This is a visual check that cannot certify Unicode coverage for every font backend.

Cache repeated glyphs per import, cap work and yield between expensive steps. Existing exact font handling, including full fontkit shaping, remains preferred. Compare output with the browser source because another renderer can choose a different fallback face.

## Data contracts

`preprocessSvg` adds optional `tracedText: true` only to completed local results containing a traced path. Exact outlines and non-text inputs retain the old shape. The importer can warn about font substitution and approximate outlines without submitting any font or user label to a service.

## Performance and packaging

Load tracing code on demand only. Each document allows 16 traced font and size combinations, 256 distinct traced characters, 12 million glyph-mask pixels, 12 MiB of path text and 4,096 input UTF-16 code units. Yield between glyphs after a 6 ms time slice. Each Potrace fit runs on a dedicated worker. Abort a stalled trace after ten seconds and release the worker on success or failure. Retain the normal Swiftray worker for all separation and output. No new dependency, font asset, external service or machine.

## Rollout

1. Land text preflight with notices in the import caller. Validate both local separation modes with the same restricted resolver as the comparison.
2. Re-run the full comparison independently. Verify packaged desktop font access before release.

## Open decisions

1. ~~What should an unavailable font produce?~~ Use a locally traced vector and signal the approximation if the browser can render supported glyphs. Otherwise retain the original compatibility route (2026-12-13).
2. ~~Force a generic serif default?~~ Keep the browser's standard face. In this Mac environment a forced serif changed the reference image of the curved label by 80.02% and the CJK label by 74.00%. Measuring at the author's font size and keeping even-odd counters also reduced differences (2026-12-13).

## Risks and follow-ups

Fallback faces differ by operating system. A traced contour is an approximation. Small details and kerning can differ from the original font. The notice must identify these limits. Unsupported complex scripts or fonts with missing glyphs must stay out of the successful local result.

## Test plan

1. Jest tests for exact and traced branches, source integrity, inherited spacing, positioned spans, missing glyphs, injected family names, unsupported positioning and budgets.
2. Headless Chrome checks against the original comparison corpus in both modes, including Montserrat controls. Inspect layer names, path presence and browser-rendered differences. Verify the test makes no requests for external fonts.
3. Run targeted suites in band from the repository root. Coordinate full-corpus timing and product UI verification with the parent implementation.

### Local results

The original `da1d28f5edbd706f1b89` corpus inputs were replayed through the unchanged `tools/svg-preprocessing/harness.ts` on a separate local page with worker revision `956b5f65a638b3578008`. Both modes returned WASM vectors for all four text inputs. Each result carried the tracing flag. The two bundled Montserrat controls used fontkit without the flag. The only font request observed was for the bundled control font from localhost.

Chrome rendered the original in an image and separately rendered the source-layer SVG using the returned width and height for both. The [comparison metric](../analysis/svg-preprocessing-comparison.md) uses a 640-pixel long edge and an alpha-weighted difference. Browser contexts independently reported `zh-TW` and `en-US` as their language. Both used the same Mac font installation.

| Input | Source-layer result | zh-TW | en-US | Largest occupied-bound change in canvas units |
| --- | --- | ---: | ---: | ---: |
| Arial Flux | 1 vector path | 3.63% | 3.63% | 0.625 |
| Beam on a curve | 1 vector path | 12.96% | 12.96% | 1.25 |
| 匯入 and 文字 | 2 positioned paths | 5.96% | 5.96% | 0.625 |
| Illustrator → Inkscape | 32 label paths plus 31 original paths | 5.93% | 5.93% | 0 |

These are source comparisons, separate from any Ghost comparison. Curve fitting and raster antialiasing change edges. The text-path implementation positions each glyph on a sampled tangent. The curved label retains more difference, with its right bound at 156.25 versus the source's 157.5. No installed missing face can be recovered from its name alone. The figures describe this machine and cannot establish a match to the author's original font installation.

In the local English web editor, importing all four SVGs by source layer showed the tracing notice and passed undo, redo and undo again. In the Traditional Chinese web editor, importing the CJK document by color showed the translated notice. Disassembling the SVG produced two editable compound paths with even-odd counters and distinct horizontal positions. External HTTP and every WebSocket were blocked for these editor checks. No hardware was used.

All 36 tests passed across four suites with `npx jest -c packages/core/jest.config.ts --runInBand '/helpers/svg-preprocessing/|importSvg/utils/uploadAndDivideSvg.spec.ts'`.
