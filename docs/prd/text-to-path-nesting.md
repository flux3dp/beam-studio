# Convert text to nestable paths

| Field | Value |
|---|---|
| Status | Implemented and verified locally on 2026-12-16 |
| Author | Beam Studio |
| Created | 2026-12-16 |
| Target product | Beam Studio desktop and web |
| Owner area | Canvas text conversion |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/ActionsPanel.tsx`, `packages/core/src/web/app/components/beambox/RightPanel/OptionsBlocks/TextOptions/index.tsx`, `packages/core/src/web/helpers/path/convertToPath.ts`, `packages/core/src/web/app/actions/beambox/font-funcs.ts`, `packages/core/src/web/helpers/path/weldPath.ts` |

## Summary

Convert to Path should weld touching or overlapping letters and let Smart Nest move each independent letter. Keep all contours belonging to one glyph in the same path.

## Background and current state

`font-funcs.ts` reads positioned outlines from fontkit and normally joins them into one SVG path. `ActionsPanel.tsx` offers a separate Weld Text action that uses `weldPath.ts` to merge glyphs into one object. Splitting contours after conversion separates counters from their letters. Heiti TC (黑體-繁) Light and Medium are the regression cases for missing strokes. A first Chrome check at 300 SVG units found 15 closed contours, one object and the same stroke length as the source in each face at default spacing.

## Goals and non-goals

Preserve the visible outline, interior holes, glyph positioning and selection. Produce independent paths in one reversible operation. Keep the explicit Weld Text action and noninteractive conversion contracts. No new file fields, font downloads, or changes to the nesting algorithm.

## Scenarios

1. A designer converts an alphabet to cut loose letters.
2. A designer uses negative tracking or a script font to make connected lettering.
3. A label contains disconnected strokes, multiple lines or spaces.
4. Several transformed labels share a selection.
5. A previous font was flagged as single-line. Changing to an outline font should restore closed contours.

## Acceptance criteria

1. In Object → Convert to Path, convert `ABCDEFGHIJK` in 黑體-繁 Light and Medium. Each face produces 11 selected paths and 15 closed contours. A and D each retain one counter and B retains two. All edges including straight closing lines remain visible. Deselect and move one letter, then select all and open Smart Nest. Each letter can be placed independently.
2. Reduce the spacing of `OO O` until the first two letters overlap. Only those two weld. Their union has no interior seam and preserves all unobstructed counter space. Bounding boxes alone must never join disjoint letters. Contact at a shared edge counts as connected.
3. Convert `i 三` and a second line of separated letters. The dot and stem stay together, all strokes of 三 stay together and spaces create no object. Empty outlines must not delete the source. Open single-line font strokes remain open.
4. Rotate a label and select it with another label. Convert, deselect, undo and redo. Each part retains its placement, layer, color and fill mode. Undo restores both editable texts in one step and redo recreates the same parts.
5. With the developer switch visible, mark `ABCDEFGHIJK` as single-line, then choose a different family (黑體-繁). The switch turns off. Convert and verify 15 closed contours. Undo the conversion, then the font change. The original family and single-line setting both return. Changing only a style keeps the setting.

6. Apply Smart Nest to A–K. Preview the actual outside ring and its counters, including when a counter appears first in the SVG. Reserve the full exterior for packing and keep disconnected strokes together using a bounding box. Confirm 11 objects and 15 closed contours in both the overlay and the applied drawing.

## Must not change

Paths below are relative to `packages/core/src/web/`.

- `app/components/beambox/RightPanel/ActionsPanel.tsx` → ObjectPanel — preserve button visibility, variable text restrictions, Tab and the explicit Weld Text action.
- `app/components/beambox/RightPanel/OptionsBlocks/TextOptions/index.tsx` → OptionsPanel — preserve font selection, missing-glyph notice, automatic fallback and style changes.
- `helpers/path/convertToPath.ts` → ActionsPanel — preserve non-text shape and use conversions, original text-on-path guide group and Tab's one-outline contract.
- `helpers/path/convertToPath.ts` → `helpers/clipper/offset/validateAndPrepareOffsetData.ts` — one outline for offset.
- `helpers/path/convertToPath.ts` → `helpers/convertToImage/index.ts` — one outline for rasterization.
- `helpers/path/convertToPath.ts` → `helpers/path/convertElementsToPathInTempGroup.ts` — retain parent history and single-path temporary conversion.
- `helpers/path/convertToPath.ts` → `app/actions/beambox/export/withTaskScene.ts` — retain reversible weld and hull modes, UV and full-color exceptions.
- `helpers/path/convertToPath.ts` → `app/actions/beambox/export-funcs.ts` — retain temporary text replacement and restoration.
- `helpers/path/convertToPath.ts` → `helpers/file/export/handlers/export.ts` — retain cancellation and restoration.
- `app/actions/beambox/font-funcs.ts` → `helpers/path/convertToPath.ts` — keep font substitution, cancellation and legacy single-object modes.
- `app/actions/beambox/font-funcs.ts` → `app/svgedit/operations/import/importStl/importText.ts` — one outline for mesh import.
- `app/actions/beambox/font-funcs.ts` → `helpers/generator/textToPath.ts` — preserve glyph scaling and joined data.
- `app/actions/beambox/font-funcs.ts` → `app/components/dialogs/KeyChainGenerator/builders/buildCustomBaseShape.ts` — preserve string outline.
- `app/actions/beambox/font-funcs.ts` → `app/components/dialogs/CodeGenerator/svgOperation.ts` — preserve string outline.
- `app/actions/beambox/font-funcs.ts` → `app/svgedit/text/outlineGlyphs.ts` — preserve positioned outlines for previews.
- `helpers/path/weldPath.ts` → `app/actions/beambox/font-funcs.ts` — Weld Text produces one compound object, including for disjoint glyphs.
- `helpers/path/weldPath.ts` → `app/svgedit/text/outlineGlyphs.ts` — preview remains one welded path string.

## Design

Only the explicit Convert to Path action opts into splitting. Use fontkit glyph boundaries before combining outlines. Group glyphs by actual contour contact or filled containment, then unite each connected set as complete compound paths. Retain original curve commands when no boolean is needed. Each part goes into the original parent's stacking position with a unique ID. Use the existing temporary multi-selection and a single history batch. Keep the guide and transform of text-on-path wrappers. Record the original rotation pivot in both directions of the metadata change so undo and redo leave the letters in place.

## Data contracts

The local fontkit result already has a glyph array. Legacy FluxSVG provides a flattened string without reliable glyph identity. Prefer the local outline for conversion into parts. Preserve the existing fallback if the face cannot be read locally. Legacy welding must also accept compact contours, including a triangle written without spaces. The internal conversion result exposes all parts alongside the first path for existing callers. Hull framing gets a separate transient group. Persist standard SVG paths only.

The user-set `data-single-line` attribute requests open strokes in `helpers/fonts/singleLineFont.ts`. Changing families in TextOptions used to carry that setting to the next font. In Chrome, switching from Heiti SC to Heiti TC Light with the switch on left only 2 of the 15 contours closed. Clear the marker on a deliberate change of family in the same history batch. Keep explicit settings on file load and when the family is unchanged.

## Performance and packaging

Reject disjoint bounds before contour checks and avoid serial unions of long prefixes. Reuse Paper.js. No additional package or distributed font assets.

## Rollout

Ship the conversion option and its regression tests together. Existing projects keep their original text or path data until the user converts text.

## Open decisions

1. ~~Should an unconnected dot be a separate piece?~~ Decided 2026-12-16 to preserve each glyph's contours together.

## Risks and follow-ups

Legacy conversion alone cannot identify individual glyphs. Single-line fonts explicitly marked by the user do not define filled regions. Keep their open strokes.

## Test plan

| Coverage | Local verification |
|---|---|
| 1 | Chrome with the local macOS Heiti TC fonts supplied to the web test. Both Light and Medium produced 11 paths with 15 closed contours at 300 SVG units. Combined stroke lengths matched the source at 11140.61 and 11251.12 units respectively. The desktop font loader returned identical outlines. A separate keyboard entry at 100 units kept all 15 contours. Smart Nest previewed and applied 11 of 11 parts. |
| 2 | Chrome with `OO O` at −0.18 em produced two parts. Jest checks shared edges, transitive contact, overlapping bounds, a glyph entirely inside a hole and containment of one detached stroke. |
| 3 | Chrome retained 2, 3, 7 and 10 contours respectively in the four parts of `i 三 國 語`. Also checked vertical and multiline labels, and explicitly open strokes. |
| 4 | Chrome preserved separate layer colors, fill and IDs across a two-label undo and redo. A curved label retained its hidden guide and the same rotation center on redo. Temporary export and hull framing both restored the editable source. |
| 5 | Switching from a marked Heiti SC label to Heiti TC restored all 15 closures. Undoing the conversion and font change restored the original marker. The Fira Sans Cypress case verifies closed contours and one-step conversion history on a web font. |

The targeted Jest run covered eight suites. The two Cypress specs in `apps/web/cypress/e2e/right-panel/text-to-path*.spec.ts` cover seven cases, including the overlapping digits of Mr Bedfort, substitution, the separate Weld Text command and paste in place.
