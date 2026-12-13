# Local SVG sizing, decorations and partial paths

| Field | Value |
| --- | --- |
| Status | 2.7.0 tested in Chrome 159 and the Swiftray worker on 2026-12-14 |
| Author | Codex |
| Created | 2026-12-14 |
| Target product | Beam Studio web and desktop 2D import |
| Owner area | Vector import and text geometry |
| Related code | `packages/core/src/web/helpers/svg-preprocessing/`, `packages/core/src/web/app/svgedit/operations/import/importSvg/utils/`, `packages/core/src/web/app/actions/beambox/font-funcs.ts`, `tools/svg-preprocessing/check-w3c.mjs` |
| Companion PRDs | [SVG preprocessing](svg-preprocessing-v2.md), [Text curve](text-curve.md) |
| External repos | `../swiftray/src/svg_preprocessor/` worker, `../fluxghost/fluxghost/api/svgeditor_toolpath.py` reference only |

## Summary

Import responsive documents, decorated labels and the valid prefix of incomplete paths without uploading the document. Warn if the original page has no reference size or some geometry was discarded. Keep text editable until conversion to manufacturing paths.

## Background and current state

In `fluxghost/api/svgeditor_toolpath.py`, plain SVG upload forwards the document to FluxSVG for color or layer division. Both operations on the installed macOS backend yielded a 600 × 375 mm page for 100% × 100% and 50% × 25% without a viewBox. A 60 mm absolute height survived beside a 100% width. With a 480 × 360 viewBox and 100% dimensions the result measured 169.33 × 127 mm. Swiftray 2.6.0 `geometry.cpp` rejects unresolved percentages, malformed path syntax and odd coordinate counts. Beam `text.ts` rejects decorations when native placement and measured runs decline them. These account for six W3C SVG 1.1 fallbacks.

## Goals and non-goals

Use deterministic page dimensions, retain ordinary solid decoration lines, and warn once per import for incomplete visible contours. Keep clipping, planning, referenced guides and numeric limits strict. No new text formatting controls, external font downloads, animation playback or backend changes.

## Scenarios and acceptance criteria

1. Import an SVG with no viewBox using the 2D file picker. A page sized 50% × 25% resolves to 300 × 93.75 mm. A full-page rectangle matches it. A 60 mm height stays 60 mm. Each missing or auto dimension defaults to 100%, including files missing both dimensions. Show a size-check warning. A valid viewBox keeps its existing mapping without this warning. Zero and invalid dimensions remain errors.
2. Import text with underline, overline or line-through using attributes, CSS and styled spans. Check in Canvas, edit a word, save, reopen and convert to paths. The line stays with the text and changes length with the word. Each baseline has its own decoration geometry. Plain labels retain existing conversion. Unsupported line styles still follow compatibility handling.
3. Import a path with two valid segments, a bad arc flag and another valid subpath, together with an intact neighbor. Keep only the first two complete segments and the neighbor. Never join across a syntax error. Ignore an odd final coordinate in a polygon, closing only the valid polygon. Warn once and show the empty-file notice if nothing usable remains. Oversized and nonfinite inputs cannot lower existing safety limits.

## Must not change

Shared contracts outside this feature, relative to `packages/core/src/web/` unless noted.

- `app/svgedit/operations/import/importSvg/index.tsx` → `utils/uploadAndDivideSvg.ts` — both modes retain linked-image warnings, local readiness checks, empty-file handling and consent fallback.
- `app/svgedit/operations/import/importStl/importSvgFile.ts` → `uploadAndDivideSvg` — outline-only requests keep strict division.
- `importSvg/utils/processOutputData.ts` → `insertText.ts` — font fallback, guide transforms, undo and layer colors stay intact.
- `app/svgedit/operations/import/importSvg/utils/uploadAndDivideSvg.ts` → `app/lang/*.ts` and `interfaces/ILang.ts` — all 23 locales retain existing keys and add geometry and page warnings with the English fallback.
- SVG file load via `packages/core/public/js/lib/svgeditor/sanitize.js` — preserve the text decoration presentation attribute, keep the remainder of the allowlist unchanged.
- `app/actions/beambox/export/withTaskScene.ts` → `convertAllTextToPath` — keep geometry temporary and restore editable text after task preparation.
- `helpers/path/convertToPath.ts` → `app/actions/beambox/font-funcs.ts` — preserve glyph order, transforms, single-line fonts and the per-character array contract.
- `app/svgedit/warp/outlineText.ts` → `convertTextToPathByFontkit` — preserve glyph scaling and path positioning.
- `helpers/generator/textToPath.ts` → `convertTextToPathByFontkit` — ordinary generator strings keep the same outlines.
- `app/components/dialogs/CodeGenerator/svgOperation.ts` → `convertTextToPathByFontkit` — QR and code labels retain their existing glyph geometry.
- `app/components/dialogs/KeyChainGenerator/builders/buildCustomBaseShape.ts` → `convertTextToPathByFontkit` — existing silhouettes stay unchanged.
- `app/components/dialogs/RecipeGenerator/builders/buildRecipe.ts` → `convertTextToPathByFontkit` — existing recipe geometry stays unchanged.
- Swiftray `abi.cpp` → `Divider::run` in `divider.cpp/.h` — ordinary division and preview planning keep strict parser flags and budget checks.
- Swiftray `divider.cpp` → `geometry.cpp/.h` — clip paths, guides and plan paths never use partial recovery.
- Swiftray `image.cpp` → `viewport` — nested viewports keep inherited dimensions.
- `tools/svg-preprocessing/check-w3c.mjs` → worker and fixture replay — keep W3C and synthetic counts separate.

## Design

For missing, auto or positive percentage root dimensions with no viewBox, use the historical 600 × 375 mm reference converted to source units at 72 dpi. Apply author percentages independently and preserve explicit lengths. Resolve the same page when measuring text and raster effects. Warn only after successful import. Retain native decoration types as a restricted list. Convert lines at the final glyph positions using font metrics, keeping separate lines and path runs distinct. Stop a recoverable parser error at the last complete segment, before any later commands. Never invent missing parameters.

The divider tracks each local text path target. When the visible contour and the referenced guide have identical transforms, a single temporary `data-guide-index` on the emitted contour pairs it with `guide.index`. The editor removes the temporary attribute on ingest. References to defs, use copies, clipped or hidden objects and transform mismatches retain a self-contained guide. See [Text curve](text-curve.md) for editing and layer behavior.

## Data contracts

Editable division responses may include `estimatedViewport` and `incompleteGeometry` booleans and a validated `decoration` on native text placements. Regenerate the worker and revision together. No new persisted data attributes or WebSocket API changes in the divider.

## Performance and packaging

Retain the large-file worker fast path, 32 MiB source limit, 250,000-command limit and existing raster caps. Decoration geometry runs only on decorated text. Package the Swiftray worker via `tools/svg-preprocessing/sync.mjs`.

## Rollout

Ship worker, native text bridge and warnings together. Existing preference and unsupported-input fallback remain available.

## Open decisions

1. ~~How should a responsive root be sized?~~ 2026-12-14 — apply percentages to the legacy reference and ask the user to verify scale.

## Risks and follow-ups

A standalone responsive SVG lacks an embedding page. The inferred scale can differ from the original. Font metrics and solid ribbons approximate browser decorations, particularly curved text and descenders. Rich span boundaries can split editable labels. For decorated labels an unavailable font can block conversion. A visible conversion error avoids a job with missing decoration strokes. Import success does not establish pixel equality.

## Test plan

Map scenarios 1–3 to worker tests for both division modes, Jest tests for the placement and warning bridge, and Chrome W3C sweeps with linked and unavailable assets. Check the six original fallback fixtures separately. Validate decorated path conversion, including multiple baselines, RTL, hidden characters and the per-glyph contract. Run worker synchronization checks and the existing preview tests.

### Verification on 2026-12-14

- The production Web bundle placed all 512 nonempty results on the editor canvas and undid each import. The test compared editable label counts and image counts with local division and resolved the clip references in the source symbols. A further 113 standalone checks covered resource-dependent files, missing references and raster output. Canvas checks used isolated Chrome with application service workers blocked. The integrated Cypress Electron run used the development service worker to isolate caching.
- Of the 414 linked-resource documents with a vector or text comparison, 252 had at most 1% changed pixels and 11 had over 10% when measured against the original in Chromium. Median change was 0.71%. Bitmap cases are excluded. Differences require visual review.

- Swiftray 2.7.0 revision `f607636226c7aa99d3b1` passed 41 module checks against the synced assets, including matching and nonmatching guide transforms, hidden copies, malformed commands, numeric overflow and segment budgets.
- Chrome 159 replayed all 526 SVG 1.1 Second Edition fixtures with suite images and then without them. Both runs produced 512 local nonempty results, one empty page, and 13 fallbacks. The latter comprise five backdrop effects, four text span cases, two missing references, one duplicate ID and one foreignObject. The synthetic CSS underline comparison had zero changed pixels out of 80,000.
- The estimated page warning appears on `struct-frag-04-t`. Partial geometry warnings appear on `paths-data-18-f`, `paths-data-20-f` and `shapes-polygon-03-t`. Both `text-deco-01-b` and `text-text-03-b` produce native text. Counting those two new warning kinds and skipped image or reference warnings, 16 local results with suite images and 65 without images need review. These counts measure local handling. Pixel differences remain in the W3C corpus.
- A 50% × 25% page without a viewBox contained a full-page rectangle, one bad contour and a label at x=25%. The isolated browser editor showed both warnings, retained only the two valid lines, measured the rectangle at 300 × 93.75 mm and placed the text at x=75 mm.
- An isolated web build imported four offline Lobster labels including a textPath. Undo removed the labels and redo restored them. The sanitizer retained the three decorated labels. The same word used six subpaths without decoration, seven with an underline and eight with overline plus strike-through. `withTaskScene` delivered four finite vector paths and restored all four text elements afterward. No hardware output was sent.
- Targeted Jest suites for imports, local preprocessing and font helpers passed 413 tests in 35 suites in band.
