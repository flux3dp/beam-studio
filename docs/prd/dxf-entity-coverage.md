# DXF text support and omitted objects (#77299)

| Field | Value |
| --- | --- |
| Status | Implemented and tested locally |
| Author | Astra |
| Created | 2026-12-14 |
| Target product | Beam Studio desktop and web |
| Owner area | Core editor / DXF import |
| Related code | `packages/core/public/js/lib/dxf2svg.js`, `packages/core/src/web/app/svgedit/operations/import/importDxf.ts`, `packages/core/src/web/app/components/dialogs/DxfUnitDialog/index.tsx` |

## Summary

Offer visible 2D CAD text at import and explain which objects were left out. Preserve the existing geometry by default in a mixed drawing.

## Background and current state

Before this change, the entity handler in `packages/core/public/js/lib/dxf2svg.js` discarded MTEXT despite having a parser. TEXT, ATTRIB, ATTDEF and VIEWPORT went through its unknown-type branch. The converter reported unique names only. `importDxf.ts` uses the result for unit selection and layer symbols. It previously gave users one unsupported-type warning even when the omitted objects are hidden metadata or sheet views.

## Goals and non-goals

Import visible text in model space, including values attached to block references. Preserve explicit paragraphs and basic alignment, rotation and scale. Distinguish skipped artwork from visibility and layout exclusions. Exact SHX font matching, rich typography, viewport projection and generating contours from labels, hatch fills or points are out of scope.

## Scenarios

1. A drawing has outlines, annotations, hidden attribute data and layout viewports.
2. A block repeats with different labels, including a constant attribute.
3. Some or all of a drawing cannot be converted.

## Acceptance criteria

1. Open or paste a DXF with a line, visible MTEXT, invisible ATTRIB and a paper-space VIEWPORT. Choose a unit. Check the visible text option to include the labels and see the updated size. With it off the original geometry remains. Neither choice creates a viewport border or hidden label. The exclusion details name the types and counts. Repeat with outlying centerlines and verify both choices independently affect the size.
2. Open a DXF with nested rotated inserts, a constant ATTDEF and per-instance ATTRIB records. Include text. Check that the values appear once, the constant follows its block and placed values stay at their supplied positions. Text-only files can be imported. Literal markup remains text.
3. Open a DXF with a line, two HATCH records and malformed text. The line imports with one report including the counts by type. Open a file containing only unsupported objects. It fails with details and leaves the canvas and history untouched. Cancelling a mixed import also leaves the canvas unchanged.

## Must not change

- `packages/core/public/js/lib/dxf2svg.js` → `importDxf.ts` — retain existing path shapes, layer grouping, CAD unit scaling, block recursion and array limits.
- `packages/core/src/web/app/svgedit/operations/import/vectorImport/dxfCenterlines.ts` → `importDxf.ts` — filter only outlying visible centerlines on request, retaining other entities and their diagnostics.
- `packages/core/src/web/app/svgedit/operations/import/importDxf.ts` → `handleImportFile.ts` — preserve success/cancel/failure states, version and size warnings, destination checks, source symbols and single-step undo.
- `importDxf.ts` → `importDxfFromClipboard.ts` — keep silent failure for fallback and cancellation as handled.
- `packages/core/src/web/app/components/dialogs/DxfUnitDialog/index.tsx` → `packages/core/src/web/app/actions/dialog-caller.tsx` — retain existing scale validation, centerline option, single resolution and cancellation.
- `packages/core/src/web/interfaces/ILang.ts` and `packages/core/src/web/app/lang/*.ts` → `importDxf.ts` and `DxfUnitDialog/index.tsx` — preserve existing translation keys and substitution arguments. Other consumers are unaffected.

## Design

Classify objects during expansion of referenced blocks. Use the existing block transform chain for definitions and the enclosing coordinate system for attached values. Render escaped text inside DXF symbols with a fallback font. Measure its transformed footprint with the same conversion used for the canvas. Let the unit dialog switch between geometry-only and combined bounds. Group excluded and unsupported counts separately. Never create geometry for VIEWPORT.

## Data contracts

Keep the converter's `outputLayers` fragments, legacy `skipped` names and `bbox`. Add per-type `skippedCounts` and `excludedCounts`, valid `textCount` and geometry-only bounds `geometry`. The third `toSVG` argument selects text. Each omitted record is counted once per expanded instance in referenced blocks. Excluding an insert suppresses its contents without opening its block. Pass optional text extents and a text selection through the existing unit dialog promise. No new persisted attributes.

## Performance and packaging

Use the existing RequireJS converter in both clients. Measure both bounds in one conversion per centerline variant. Keep customer files out of fixtures.

## Rollout

Ship parser, import flow, translations and synthetic regression tests together.

## Open decisions

1. ~~Should labels be included by default?~~ 2026-12-14 — require an explicit choice for mixed drawings to avoid introducing unexpected processing. Allow text-only imports with the option visibly selected.

## Risks and follow-ups

Font substitution and reduced formatting affect text dimensions. Explicit paragraphs use the supplied line spacing. Automatic wrapping is not reconstructed. Unsupported writing modes, embedded multiline attributes and dynamic fields are reported. The option discloses this. Check preview, saving and reopening with representative system fonts in both clients.

## Test plan

1. Import and dialog specs exercise mixed drawings, unit choices, visibility, layout and centerlines.
2. Real converter fixtures cover text, attribute precedence, transforms and escaping.
3. Import specs cover partial and total failures, counts, cancellation, clipboard and history. Compare aggregate results on the private reproduction locally.

On 2026-12-14 the three targeted Jest suites passed (105 tests). The private case previously produced one path with four unsupported type names. The revised converter retained the same path and bounds with either choice, recovered two visible MTEXT objects when enabled and excluded hidden fields and a sheet viewport. No unsupported records remained in that case.

Offline Chrome verification on 2026-12-14 opened the original #77299 drawing using the actual dialog. Default import produced one path. Opting in added two text elements. Both imports measured 127 × 101.6 mm in the editor. The dialog reported 123 ATTDEF records, 123 hidden ATTRIB records and one paper-space VIEWPORT as exclusions. No job was sent.
