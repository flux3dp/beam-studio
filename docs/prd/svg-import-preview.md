# SVG import preview

| Field | Value |
| --- | --- |
| Status | Implemented locally · browser comparison and Web E2E complete · human and desktop validation pending |
| Author | Codex with independent product design and engineering review |
| Created | 2026-12-18 |
| Target product | Beam Studio shared SVG import, Web and Electron |
| Owner area | Vector import and dialogs |
| Related code | packages/core/src/web/app/svgedit/operations/import/importSvg/index.tsx, utils/determineImportType.tsx in that folder, packages/core/src/web/app/components/dialogs/RadioSelectDialog.tsx and packages/core/src/web/app/actions/dialog-caller.tsx |
| Preview implementation | packages/core/src/web/app/components/dialogs/SvgImportPreview/{index.tsx,styles.module.scss,useSvgPreview.ts} and packages/core/src/web/app/svgedit/operations/import/importSvg/preview/analyzeSvg.ts |
| Companion PRD | [Design handoff usability](design-handoff-usability.md) |

## Summary
Replace the schematic with the user's own artwork and concise estimates for the available grouping choices. Keep selection reversible and local until confirmation.

## Background and current state
The first handoff iteration showed a star illustration in determineImportType.tsx to explain lost fills. It could not tell makers whether their file had usable layer groups. performSvgPreChecks in importSvg/index.tsx already has a parsed document from vectorImport/prepareSvg.ts, applies Affinity and transform preparation and preserves separate normalized and by-layer sources. importSvg chooses a module and type before uploadAndDivideSvg. appendUseElement.ts assigns named and color layers and changes non-printing single-layer fills. Actual destination layers can be reused. The preview estimates the file's groups, not the number of new layers created in an existing project.

## Goals and non-goals
Use browser rendering, JS and effective SVG styles without an extra WASM or backend call. Show the source geometry, the grouping effect and an outline preview for non-printing single layer. Keep real import processing authoritative. No changes to color preferences, output, files, machine calls, the initial file-size warning or the 18-case study baseline.

## Scenarios
A. A first-time maker compares a filled star and border. B. A layered illustration uses named groups, CSS inheritance and hidden objects. C. A printer imports a design with fills. D. A dense or unusual file opens without blocking cancel. E. Presets, target-module prompts and automated imports keep their current interactions.

## Acceptance criteria
1. Drop a two-color SVG under 100 MiB. The dialog shows artwork from this file, one source grouping and two color groups. Toggle by keyboard or pointer. Single Layer outlines visible vector shapes while preserving the view, and switching back restores the original. Do not draw a placeholder star. Confirm and compare with resulting layers.
2. Use nested named groups and loose shapes, definitions, duplicate colors, inherited paints, hidden elements and styles. Report estimates or omit unsupported counts. Keep image and outline rendering isolated from the editor. No scripts, external requests, SVG event handlers, stylesheet leakage or focus theft. Never mutate the document passed to the divider.
3. Printing keeps fills and hides unsupported options. Existing module or source-specific guidance, skip-by-layer and persisted selection work. Explicit types and a single eligible option bypass the dialog.
4. Threshold is strictly less than 100 × 1024 × 1024 bytes, matching existing binary MB checks. Large files, missing browser APIs, unsupported structures and failures must leave import/cancel available. Allow bounded work and graceful original-art fallback. Release preview resources on close and replacement.
5. Check English, Traditional Chinese, desktop and narrow viewports. Each row is a target, the selected row is marked by a radio and border, focus is visible and a single radio group supports arrow keys. Long labels wrap. The primary action remains reachable. Cancel leaves artwork, undo and preferences unchanged.

## Must not change
Paths relative to packages/core/src/web/app/.
- svgedit/operations/import/importSvg/index.tsx — all importSvg callers retain module selection, destination checks, preflight warnings, cached options, single upload, bitmap and text behavior, rollback and history.
- svgedit/operations/import/importSvg/utils/determineImportType.tsx — importSvg keeps values layer, color and nolayer, preference IDs, guide, shortcuts and printing semantics.
- actions/dialog-caller.tsx — determineTargetModule and PresetsManagementPanel retain default width, OK, cancel, saved value and simple radio rows. determineImportType keeps the same promise and lifecycle. No other dialog entry changes.
- components/dialogs/RadioSelectDialog.tsx and stylesheet — showRadioSelectDialog retains ordinary groups, default focus, labels, predictable IDs and confirmation behavior. Rich rendering is opt-in.
- lang/*.ts and ../interfaces/ILang.ts — existing consumers keep all released strings. Replace the unreleased illustrative caption. Provide localized, compact labels.
- Web regression specs under apps/web/cypress/e2e/ only change how SVG choices are found and confirmed, with additional coverage in right-panel/svg-engine-local.spec.ts. canvas/upload-with-machine.spec.ts — machine upload still works. right-panel/disassemable.spec.ts — disassembly stays available. right-panel/svg-laser-layering.spec.ts — grouping and persistence are retained. right-panel/svg-pdf-ai.spec.ts — other file types keep their controls. top-bar/path-preview.spec.ts — preview entry stays reachable.
- New preview-only code must not write to global preferences, svgcontent, the input document, the divider or the selected layers.

## Design
Use a 760 px centered dialog, artwork to the left, choices to the right, 20 px gutter, 8 px row spacing and short descriptions. Show concise counts alongside each title. Keep any estimates clearly distinguished from confirmed output. Keep a stable artwork frame, readable selection state, a single import action, and source-specific help only when applicable. Stack on compact widths and allow body scrolling.

For up to six known colors, show the swatches next to the color count. The preview caption identifies original artwork or a simulated import. For simple ungrouped source geometry show the single-color rendering. Keep original colors when comparing paint groups. For single-layer laser work set no fill and a black non-scaling stroke on visible vector geometry in the preview copy only. Preserve text and clipping definitions. Keep the fill warning specific to the artwork and the module.

## Data contracts
Pass an optional Document or Blob from validation into the choice dialog. Clone the detached checked DOM, strip active content, use the importer's flattenStyles and normalizeStaticStyles, then walk inherited attributes, named groups and local references. Mixed raster files omit uncertain counts. Render only with image resources, never add uploaded XML to the live editor. Keep computed metadata and URLs in memory only. A preview failure never resolves or rejects the import. Respect the three existing import types.

## Performance and packaging
Reuse the checked document. Avoid per-mode reads of the original file. Limit expensive walks, cancel stale work, release temporary rendering contexts and object URLs. No new production dependencies.

Above 25,000 elements or 1,000,000 path commands, only show an original artwork Blob. Stop expanding references after 60,000 visits or depth 64. Unsupported styles may fall back to original artwork. These limits bound the extra analysis. The existing preflight and browser's own decode still cost time and memory.

On 2026-12-18 the Web comparison used Chrome 159.0.8154.59 and bundled Swiftray 2.8.0, revision b67607d9baa79eebf1b8. Six generated SVGs covered 600,000 polygon vertices, 12,000 paths, a 200,000-point spiral, 24 transformed layers, 4,096 references and 9,000 CSS-styled shapes. Each ran on three paths once on a fresh page then six times in counterbalanced order. After common prepareSvg, median warm analysis for the production JS preview took 9.40–68.90 ms. One real by-layer preprocessSvg worker call plus preview assembly took 105.25–708.40 ms. The per-file WASM to JS ratio was 6.31–22.39 for analysis and 3.73–8.25 including decoding and sampling a 320 × 212 thumbnail. This compares application workloads, including conversion in the worker. It does not isolate parser throughput or measure the whole import. All three paths gave the same counts for these fixtures. The getComputedStyle comparison mounted only trusted generated samples inside an isolated test frame.

## Rollout
Local implementation, fixture comparisons in the Web editor, focused in-band tests, full project lint, and baseline diagnostics comparison. Remove the optional presentation to revert without migration.

## Open decisions
1. ~~Select the preview path by comparison with Swiftray.~~ 2026-12-18. Retain JS for preview. No complex fixture met the threshold of less than 30% extra time for WASM. Keep existing local or fallback processing at confirmation.
2. ~~Confirm compact, translated layouts and basic estimates.~~ 2026-12-18. Checked English and Traditional Chinese, 620 and 1280 px widths, plus source, color and outline output in a clean Web editor. A two-layer, three-color fixture created Board and Flowers by source, three named hex layers by color and one layer with two objects in single-layer mode.
3. Validate comprehension with people, especially whether a maker can predict removed fills. The previous 18 paired agent sessions used the schematic.

## Risks and follow-ups
Computed CSS differs from vector conversion for some paint servers, text, mixed bitmap files and unsupported elements. Treat it as a preview. Keep untrusted XML out of the parent document. The 100 MiB cap is not a proxy for path complexity.

## Test plan
A–E map to the five criteria. Compare before and after confirmation on real fixtures in a fresh editor, check cancellation and redisplay, and exercise short, narrow and translated layouts. Test the size boundary with synthetic metadata and verify that changing modes does not invoke the divider.

Web verification included seven browser scenarios, ten passing offline Cypress cases in svg-engine-local.spec.ts, and two additional drop-and-cancel cases with 25,001 circles and metadata padding. A 104,857,599-byte file decoded an original thumbnail. A 104,857,600-byte file kept the compact radio selector. Neither left artwork. These last two checks cover the byte boundary only.
