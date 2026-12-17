# Affinity SVG source layer names

| Field | Value |
| --- | --- |
| Status | Implemented locally, synthetic fixtures verified 2026-12-14 |
| Author | Codex |
| Created | 2026-12-14 |
| Target product | Beam Studio web and desktop |
| Owner area | SVG import, By source layer |
| Related code | Under `packages/core/src/web/app/svgedit/operations/import/` — `importSvg/index.tsx`, `importSvg/index.spec.tsx`, `vectorImport/affinityLayers.ts`, `importSvg/utils/detectSvgSource.ts`, `vectorImport/layerTransforms.ts`, `importSvg/utils/uploadAndDivideSvg.ts` |

## Summary

Use the display names of Affinity SVG layer groups and separate the named layers of an unambiguous artboard. Apply this only to the source-layer input shared by both dividers.

## Background and current state

Ticket #77609 describes missing names and layers from Affinity Designer 2.6.8. The original export is unavailable. This change addresses the independently reproduced compatibility cases. In the import folder, `vectorImport/prepareSvg.ts` repairs the Serif namespace, and `importSvg/utils/detectSvgSource.ts` detects actual Serif metadata for import guidance. `importSvg/index.tsx` prepares a separate by-layer string for `importSvg/utils/uploadAndDivideSvg.ts`. Both the bundled divider and local FluxSVG use the first named group, accept Inkscape layer labels and ignore Serif display names. A named artboard therefore absorbs the layers underneath it. The engine results reach `importSvg/utils/processOutputData.ts` after this information has been lost.

## Goals and non-goals

Preserve non-Latin names, separate repeated labels, and keep the original geometry and ordering. Support the existing local and compatibility imports without engine, protocol or file-format changes. Exclude content recovery from previously saved BEAM files and reconstruction of an arbitrary design hierarchy.

## Scenarios

1. Import two groups with only Serif metadata, or with a technical SVG ID and a different display name.
2. Import two layers below a named or translated Affinity artboard.
3. Import mixed artwork, hidden objects, text or documents from other editors.

## Acceptance criteria

1. Choose By source layer and import two groups labelled `切割` using the Serif namespace, once with IDs and once without. The result contains separate `切割` and `切割_2` layers with one visible path each. The group IDs in the divider input still resolve to their original groups. Repeat with local SVG preprocessing on and off.
2. Import a Serif-namespace SVG with an `Artboard` wrapper and two groups A and B. Expect separate A and B layers. Repeat with explicit Serif child labels, a numbered artboard and nested translation and scaling. The display labels win and geometry retains transform order. Verify that a generic named group containing ordinary named groups stays one layer.
3. Repeat using By color and Single Layer. Their inputs retain the ordinary normalized SVG. Existing Inkscape labels, Illustrator exports, text, use targets, CSS and hidden content retain their existing behaviour. A mixed, referenced or composited container stays intact if exposing its children would change rendering.

## Must not change

Paths are relative to `packages/core/src/web/app/svgedit/operations/import/`.

- `importSvg/index.tsx` prechecks called by `importSvg` — preserve size warnings, source guidance, normalization, error reporting and cancellation before division.
- `importStl/importSvgFile.ts` calling the same prechecks — keep the single-layer extrusion input unchanged.
- `vectorImport/layerTransforms.ts` called by `performSvgPreChecks` — retain transform order, sibling handling and conservative skips for references, effects and CSS transforms.
- `handleImportFile.ts` calling `importSvg` — preserve import options, undo and completion semantics.

## Design

In `vectorImport/affinityLayers.ts`, read group names by namespace URI from the detached document after source detection in `importSvg/index.tsx`. Use the existing Inkscape layer metadata contract for the by-layer XML. Leave real object IDs untouched. Remove an ID in the temporary XML only for a pure, unreferenced structural wrapper with at least two named child groups. In an Affinity document, an Artboard or numbered Artboard can contain plain IDs. Other ID-only wrappers require explicit child labels. A custom-named Serif layer takes priority over any ordinary subgroups. Keep the wrapper nodes and pass their transforms down in document order where safe. Declaring the Serif namespace alone does not promote ordinary groups. Explicit Inkscape layers take precedence. Skip definitions, nested SVGs and non-group objects. Keep the normal source text for every other mode.

## Data contracts

Use the existing `byLayer` field. Assign unique names before division in document order. Start suffixes at `_2`, skipping existing names and keys used for bitmap payloads and the unnamed root. No persistent canvas attributes, additional uploads or preferences.

## Performance and packaging

Operate on the already parsed document, avoiding a second parse or a new worker. No binary or dependency changes.

## Rollout

Ship in shared core as one import change with synthetic regression cases. Compare both dividers with matching fixtures.

## Open decisions

1. ~~Can a named wrapper simply keep its ID and use a blank label?~~ 2026-12-14 — no. The local divider falls back to the wrapper ID while FluxSVG accepts a blank override. Only safe structural wrappers can relinquish their name.

## Risks and follow-ups

Some exported groups cannot be distinguished from layers. Keep an ambiguous composition together. Referenced artboards retain the same normalized XML. In a fixture with two paths and one `use` of their parent artboard, both engines retained all four shapes. The local divider groups the copy in one extra layer, while FluxSVG places the copy in two child layers. This pre-existing difference is outside the name conversion. The original Affinity SVG and expected layer list would be needed to verify the full customer case.

## Test plan

1. Check namespace aliases, missing declarations, duplicate names, Unicode, ID and label precedence, and reserved keys using Jest in band and local divider probes.
2. Run the original two-path artboard example and a labelled version through both engines. Compare layer counts, source labels and transform placement.
3. Check styling, references, ordinary groups, visibility, text, other editors, and the non-layer routes with the existing import and preprocessing tests.

On 2026-12-14, 308 tests passed across 19 suites for SVG import, preprocessing, STL reuse and the SVG parser. Chrome then imported 22 synthetic source-layer cases with each engine. Names and content counts agreed on 21, including CSS rules, nested transforms and native text. The text case retains one editable text object with WASM and a symbol with FluxSVG. The referenced-artboard case kept four shapes in both engines and the existing difference in grouping and bounds. Neither case changed the corresponding engine’s original bounds. Repeating the labelled board in the two other modes produced two colour layers or one merged layer in both engines. The missing original SVG limits the conclusions for #77609.
