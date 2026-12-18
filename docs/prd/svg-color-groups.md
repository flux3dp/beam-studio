# SVG color layers and source groups

| Field | Value |
| --- | --- |
| Status | Implemented locally · verified in Chrome · desktop and production hardware not exercised |
| Author | Codex with independent editor and Swiftray engineers |
| Created | 2026-12-18 |
| Target product | Beam Studio Web and Electron 2D SVG import |
| Owner area | SVG import, layer management, cross-layer groups |
| Related code | packages/core/src/web/app/svgedit/operations/import/{appendUseElement.ts,importSvgString.ts,importSvg/utils/}, packages/core/src/web/app/svgedit/operations/parseSvg.ts, packages/core/src/web/helpers/svg-preprocessing/, tools/svg-preprocessing/ |
| External repos | Swiftray SVG preprocessor, delivered via the pinned source patch sequence in tools/svg-preprocessing/README.md |
| Related PRDs | [Cross-layer groups](cross-layer-group.md), [Preprocessing](svg-preprocessing-v2.md), [Preview](svg-import-preview.md) |

## Summary
Reuse compatible process layers across SVG files and keep a multicolor drawing selectable as the original group after color division.

## Background and current state
In appendUseElement.ts, selectImportLayer looks up color imports by hex display name and caches layer names per command via importSvgString.ts. A renamed layer loses the match, while a recolored layer can match the stale display name. parseSvg.ts groups all paths per paint. Swiftray 2.7.2 splits strokes and fills without a shared source identity. Existing app/svgedit/group/crossLayerGroup.ts already supports nested group IDs on layer children. multiFile/artwork.ts stages separate designs, with explicit merge and separate-canvas choices in multiFile/install.ts.

## Goals and non-goals
Keep process configuration and object relationships through consecutive imports without new prompts. Preserve physical layers for laser output. Avoid merging files, unrelated groups, canvases, or duplicate process settings into each other. No new project format, bitmap decomposition, automatic regrouping of existing jobs or change to explicit batch layout choices.

## Scenarios
A. Import ten designs sharing two paints. B. Rename a process layer, adjust it or protect it. C. Import overlapping nested groups, independent repeated instances and loose geometry. D. Undo, redo and reopen. E. Use legacy conversion, other grouping modes and explicit multi-file layouts.

## Acceptance criteria
1. In an empty project repeatedly import ten SVGs by color. Each contains a red outline and blue fill. Only two active process layers should remain, even after renaming a matching layer. Preserve its settings, position, previous artwork and chosen label.
2. Recolor a layer still named after its old paint, lock or hide it, use another module or switch canvas. Matching the name alone must not place new work on it. Prefer a valid conventional hex name over other matches. Otherwise choose a deterministic compatible visible layer. A unique replacement uses the requested paint and existing palette initialization.
3. Import a group with two colors and nested content beside another group sharing a paint. Selecting one group selects its corresponding members across layers only. Ungroup one level to access children. Identical XML ids in repeated files or separate instances must stay independent. Keep editable labels, guides and loose geometry. Do not accept file-supplied editor group IDs.
4. Undo one import to remove its members only. Redo and reopen a saved project. Cross-layer memberships and process assignments are retained.
5. Single-layer, source-layer, image trace, print, disabled WASM, backend fallback and STL conversion keep their original semantics. Empty or unsupported metadata must not cause guessed relationships. Preserve the separate-canvas and explicit layer merge choices of multi-file import.

## Must not change
Under packages/core/src/web unless otherwise noted.
- app/svgedit/group/crossLayerGroup.ts — selection/SelectionManager.ts retains selection expansion and temporary group removal. interaction/mouse/index.ts retains click and drag selection. group/group.ts and group/groupUnits.ts keep outermost membership and original order, including hidden and locked members. Only the current canvas contributes.
- app/svgedit/operations/import/appendUseElement.ts — importSvgString continues to create history entries and non-color placements. insertText and insertGuideSource use the same destination and keep coordinates and editability.
- app/svgedit/operations/parseSvg.ts — importSvgString keeps definitions, viewBox, normal colors and order. importStl/importSvgFile.ts keeps single-layer geometry.
- app/svgedit/operations/import/importSvgString.ts — importSvg/utils/processOutputData.ts keeps placement, cancellation, image conversion and cleanup. components/boxgen/ExportButton.tsx, dialogs/CodeGenerator/svgOperation.ts and dialogs/PuzzleGenerator/geometry/svgExport.ts keep generated artwork and history.
- app/svgedit/operations/import/importSvg/utils/uploadAndDivideSvg.ts — importSvg/index.tsx retains warnings, font handling and fallback. importStl/importSvgFile.ts retains its original flags and connection policy.
- app/svgedit/operations/import/importSvg/utils/processOutputData.ts and textGuideSources.ts — importSvg/index.tsx retains pre-insertion dash validation, guide relinking, destination guards and undo. processOutputData retains unmarked guides.
- app/lang/*.ts — determineImportType keeps its existing hint key. Briefly explain matching layers retain their speed and power.
- helpers/symbol-helper/symbolMaker.ts — reRenderImageSymbol avoids layout only for a vector with no raster cache. helpers/color/setElementsColor.ts preserves layer tint. app/svgedit/operations/clipboard/helpers/paste.ts preserves symbol restoration. app/components/beambox/RightPanel/{DimensionPanel/DimensionPanel,OptionsBlocks/MultiColorOptions}.tsx keep scales and forced cache updates. app/svgedit/interaction/mouse/index.ts keeps rerenders after drag. helpers/symbol-helper/registerImageSymbolEvents.ts and app/svgedit/operations/import/importBvg.ts retain document-wide refresh.
- helpers/svg-preprocessing/preprocess.ts, editableText.ts — uploadAndDivideSvg retains layer and bitmap checks, blank-file handling and outline retry. Test harnesses retain current positional arguments. insertText keeps placement validation and editable text.
- helpers/svg-preprocessing/client.ts and assets/assets/svg-preprocessing/worker.mjs — preprocessSvg keeps request serialization and errors. Initialization and playback keep progress, cancellation, planning and allocation limits.
- assets/assets/svg-preprocessing/swiftray-svg.mjs and swiftray-svg.wasm, helpers/svg-preprocessing/revision.ts — the worker retains existing ABI flags and planning functions. About, caches and packaging retain synchronized version and revision.
- Swiftray src/svg_preprocessor/{abi.cpp,divider.cpp,divider.h,VERSION,test.mjs} via tools/svg-preprocessing/patches/ — original flags, output limits and planner semantics remain intact. tools/svg-preprocessing/README.md retains the previous patch order and test instructions.

## Design
For color imports select a valid same-color destination on the active canvas, favoring the destination already chosen by this import, then a matching hex name, then the current layer, then the topmost compatible layer. An untouched default gray placeholder must not suppress saved palette settings. Avoid locked, hidden or reference layers and incompatible modules. Only new layers receive palette settings. Keep the preview as a count of file colors, independent of destination availability.

Request group signatures from the local divider for 2D color imports. During expansion, carry ancestor occurrence numbers onto each emitted vector and editable text. Partition each paint into ordered runs by membership. Remap occurrences to fresh Beam group IDs for each file using one map shared by strokes, fills, text and guides. Assign the existing data-group-ids on final layer children. Never persist transport attributes.

## Data contracts
Swiftray 2.8.0 accepts opt-in bit 4 alongside editable bit 2 for color division. Path data-source-groups and text sourceGroups contain space-separated positive occurrence IDs, outermost first, omitted when empty. Only local opted-in results can provide membership. Retain existing client return shapes for all other work.

## Performance and packaging
One divider call per ordinary import. Bound signature and symbol work. Preserve the unmarked fast path. Rasterizing every tiny group produces a viewport-sized image per group and starts a worker per image. For color parts with more than 32 placements, keep small symbols (at most 64 paths and 32 KiB of path data) as the existing vector use, as for dashed shapes. Keep normal thumbnail handling for complex symbols and cap concurrent grouped image jobs at four. Rebuild with the pinned Qt and Emscripten toolchain, publish a reproducible patch and synchronize the bundled assets and revision locally.

## Rollout
Verify the native contract, editor helpers, offline project round trip and worker. Revert the optional flag and asset set together if needed. Existing groups need no migration.

## Open decisions
1. ~~Confirm handling of repeated references and expensive definitions.~~ 2026-12-18. Each expansion receives its own identity. Clone only referenced definitions. A 4,096-instance import retained all placements.
2. ~~Verify the active canvas reuse behavior and compatibility with explicit batch settings.~~ 2026-12-18. Ten individual imports reused two layers. Keep the independent multi-file placement choices unchanged.

## Risks and follow-ups
A file can contain thousands of decorative groups. Keep resource bounds and avoid guessing relationships on unsupported conversion paths. Flattened bitmap regions cannot have multiple vector memberships. Groups refer to the normalized input to the native divider. Anonymous groups from normalization can contribute to that hierarchy. A same-paint run is one symbol, with the original constituent paths available via Disassemble. Shared opacity or object-bounding-box masks on ancestors split between independent paint runs can render differently. Large numbers of SVG uses still cost time on canvas, especially on the first selection and subsequent deselection.

## Test plan
A–B use editor and layer-manager tests plus ten successive browser imports. C–D use Swiftray contract tests, split-symbol and placement tests, browser selection, history and save/reopen. E uses the existing local engine, layer, printing and import regressions.


## Local results on 2026-12-18
- WebAssembly 2.8.0 revision b67607d9baa79eebf1b8, 11,087,658 bytes. The 2.7.2 baseline and patched 2.8.0 build reproduced byte for byte. All 45 engine tests and six vector boundary cases passed. A local comparison covered 320 combinations including existing modes and metadata stripped from opted-in output.
- A real offline Web editor imported ten different two-color badge files one after another. Each file contains two independent groups sharing colors, one of them nested. After renaming red to Cut line on the first import, all ten files retained two process layers, 30 red placements and 20 blue. Undo/redo restored 45 and 50 placements. Reopening the downloaded project in a separate browser context retained all 20 outer groups. Selecting and nudging one badge moved its three members only. After ungrouping the two inner members remained linked.
- A label and vector on separate colors retained their shared group and editable text. Two files referencing the same definition twice each created four independent groups in the offline Cypress case.
- A 4,800-path, 24-band contour sheet produced 240 placements across six layers. Switching small runs to direct vectors reduced the observed time from Import to selection from 3.42 s to 1.08 s. A 512-placement case took 0.31 s to deselect after the vector cache guard, previously 3.09 s. The exceptional 4,096-instance sheet took 9.61 s to select and 7.05 s to clear the selection. Times are individual local observations including browser automation and diagnostic instrumentation. These are separate from the repeated pre-confirmation comparison in the preview PRD.
