# Curved text

| Field | Value |
| --- | --- |
| Status | Implemented in the editor. Full circles, shape conversion, wrapped start positions and transformed guides verified in Chrome and Cypress Electron on 2026-12-14. Both text converters and the first desktop v3 launch verified in Electron on 2026-12-19. |
| Author | Astra |
| Created | 2026-12-14 |
| Target product | Beam Studio desktop and web, 2D editor |
| Owner area | Object panel, SVG text editing |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/ActionsPanel.tsx`, `packages/core/src/web/app/actions/beambox/textPathEdit.ts`, `packages/core/src/web/app/svgedit/operations/import/importSvg/utils/insertText.ts` |
| External repos | Swiftray `src/svg_preprocessor/divider.cpp` in SVG preprocessor 2.7 or later (optional source identity) |

## Summary

A designer setting a name on a badge can bend a single line directly from Actions. A designer fitting a label to existing artwork can pick a path by its Object List name. Both see live, editable text on the bed before making a change. Edit Path takes the designer to the geometry they can actually modify, including a guide that arrived hidden inside an SVG.

## Background and current state

Paths below are relative to `packages/core/src/web/` unless otherwise stated.

- `app/components/beambox/RightPanel/ActionsPanel.tsx` offers Create Text on Path for a multi-selection. `app/actions/beambox/textPathEdit.ts` moves both members under a wrapper on the path layer. Its Edit Path picks the first descendant path and enters node mode. `app/svgedit/operations/pathActions.ts:253` clears normal selection in that mode.
- `app/svgedit/operations/import/importSvg/utils/insertText.ts` creates a private, unpainted hidden guide for imported path text. In 2.6 the visible original, when present, was separate artwork. In 2.7 a source index can pair the two. An SVG can also reference a definition directly.
- `app/components/ObjectList/projection.ts` supplies active layer rows, duplicate suffixes and object labels. `app/components/beambox/RightPanel/ObjectPanel.tsx` gives Deform temporary ownership of the inspector.
- `app/svgedit/transform/recalculate.ts:107` clears transforms on the text inside a path group. Preserve pose on the wrapper or guide. `app/svgedit/operations/clipboard/helpers/paste.ts:96` rebinds the text to its copied local path.

## Goals and non-goals

Reduce the steps from a straight label to an arc, preserve typography, keep layer decisions explicit, and make hidden geometry discoverable. Do not expand to multi-line layout, warped glyph outlines, new machine settings, or automated modification of the power of existing artwork. Retain the two-selection command.

## Scenarios and acceptance criteria

| ID | Procedure | Observable result and boundaries |
| --- | --- | --- |
| A | Select a horizontal single-line label, open Object → Actions → Curve Text. Switch the arc between up and down, adjust diameter and type a value. | A compact inspector takes the place of object controls. The center of the baseline stays fixed, reading order stays left to right and a larger diameter flattens the arc. Rotation follows the label. Empty or undersized input cannot silently clip glyphs. Unsupported variable, vertical, wrapped, parameter or multiline text cannot be applied. |
| B | Open Paths on a canvas with duplicate path names and two layers. Choose a different layer's path. Try an empty canvas, a locked layer and a short path. | Show the Object List label, suffix and layer. Preview follows the chosen geometry and updates without selecting the path. Only available paths on this canvas are candidates. Explain an empty list or insufficient length. The source's geometry, paint, layer and power remain intact. |
| C | Toggle modes, press Escape or Cancel. Repeat and Apply. Undo, redo and reopen the file. | Cancellation leaves the original DOM, order and history intact. One Apply replaces the original label on its layer with editable text on path. The result matches preview, retains font styling and supports text editing. One Undo restores the exact pre-edit label. Redo restores the curve. Preview must not be serialized. |
| D | Apply B, click Edit Path, move a node on the original, undo and redo it, then hide the path layer. | Select the actual path, never a stale first descendant. The text follows edits and survives layer hiding. A deleted source leaves the last usable local geometry. A locked source is never silently unlocked. |
| E | Open a label linked into defs or an imported 2.6 hidden guide. Click Edit Path twice, hide the generated layer, save and reopen. | First edit produces a selectable stroke on a **Text Path** layer at **0%** power in the same canvas. Reuse the linked path for the second edit. Shared definitions stay intact. Never adopt a user's same-named layer or change its settings. Hidden guide artwork leaves text readable. Undo the exposure in one step. |
| F | Use the old multi-selection action, then Edit Path, Detach, undo. Test duplicate labels and switch canvases. | Existing inline artwork stays in its group during editing. Detach leaves editable straight text. A private invisible guide must not leak as a second selected object. References never resolve by display name on another canvas. |
| G | Import an SVG with a simple visible stroke referenced by two labels, including a label before its path. Repeat with the path inside defs. Select each label and click Edit Path. | Both visible references select the same editable path on its own original layer. Never create a second copy in the painted artwork. For a definition use E. An ambiguous or composite path stays in the source artwork and its private text guide remains available. |
| H | Drag opposite corner and side grips on an arc in either direction. Repeat after rotating and moving, undo, redo and reopen. | Release retains the last live glyph bounds and opposite anchor to within 1 CSS pixel. A single gesture is one history step. Font size, offsets and the local path stay editable. |
| I | Bind to a longer path, resize, double-click, replace text, select characters and exit. Change the source and undo it. | The edit frame, caret, selection and displayed dimensions follow the transformed label. Typing may change its natural width. Entering and leaving edit alone must not move it. The original path remains independent. Set width to 120 mm then height to 53 mm with the ratio unlocked. Both fields track the displayed label on reselection. |
| J | On a short arc or linked path select all, type more characters than fit, then shorten the label. | Keep the entire string editable, follow SVG clipping and bound only visible characters. The caret remains at the nearest visible end while typing past it. The frame does not stretch to the document origin. |
| K | Choose a rectangle, rounded rectangle, ellipse, circle, polygon, polyline or line in Paths. Move Start Position to 0%, 25% and near the seam. Cancel, then apply and undo. | Show the first glyph at that fraction of the path length. Limit an open path to the range that fits. Let closed shapes wrap across the seam. Apply converts just the chosen shape into an editable path with the same identity, paint, grouping, transform, layer and order. Cancel and one Undo preserve the original shape. |
| L | Choose 360° in both directions and drag back toward a shallow arc. | The minimum diameter fits one complete turn. The midpoint stays on the original baseline and neither endpoint clips a letter. |
| M | Apply Arc, resize and rotate. Reveal its path. Repeat with hidden imported guides and with a scaled saved label. | Check the start, midpoint, end, bounds and node grips against the original baseline. Selection alone must not move the label. The exposed stroke has editable coordinates in the destination layer. |
| N | Save filled curved text with its editable 0% guide. Reopen and run Paths with each text converter, then hide the guide layer and replay. | Both converters produce engraving. Hiding the layer removes only the editable stroke. The private guide never adds a stroke. Returning to Design preserves editable text. If both converters produce no outlines for a nonblank curved label, report an error and stop preparation. |
| O | Start desktop v3 with an existing 1.0 choice or the 2.0 default. Open Preferences, choose 1.0, apply, open a second document and restart. | The first launch selects 2.0 without a prompt. Both the second document and the next launch respect the later 1.0 choice. |

## Must not change

- `apps/app/src/main.ts` (repository root) → Electron renderer startup — retain version reporting, launch routes, file opening and tab synchronization. Preserve unrelated preferences, including the task path engine.
- `helpers/api/svg-laser-parser.ts` → `convertTextToPathByGhost` — keep the upload protocol and all guide geometry. Leave visible artwork, document markup and normal SVG imports untouched.
- `app/actions/beambox/font-funcs.ts` → `helpers/path/convertToPath.ts` — preserve valid legacy placement, Fontkit glyph positioning, undo and restoration of temporary job geometry.
- `app/actions/beambox/textPathEdit.ts` → TextOptions — keep legacy start offsets, anchors and undo. Report closed-path positions as fractions of one turn.
- `app/components/beambox/RightPanel/TextCurve` → ObjectPanel — preserve focus, dismissal and preview isolation. Shape conversion and binding share a single history entry.
- `app/components/beambox/RightPanel/OptionsBlocks/TextOptions/components/StartOffsetBlock.tsx` → TextOptions — keep 0–100% input on desktop and mobile, including multi-value display. Retain one decimal place.
- `app/components/beambox/SvgEditor/SvgEditor.module.scss` → Workarea — use geometric precision for path text on the canvas only. Keep ordinary text metrics, other SVG artwork and the saved markup unchanged.
- `app/actions/beambox/svg-editor.ts` → context panel updates — preserve group position, line and shape fields. Use pre-rotation transformed width and height for a curve, including after changing another field.
- `app/svgedit/operations/import/importSvg/index.tsx` → file import — move every new label and source by the same origin translation, preserve selection, history and original layer assignment.
- `app/svgedit/path/Path.ts` → node editing — keep ordinary path and detached corner editing coordinates. An inline path inside a scaled text group uses the same coordinates as its displayed stroke.
- `app/svgedit/svgcanvas.ts` → mouse selection and double click — preserve stroke proximity picking outside a direct curved glyph hit, grip priority, locked layers and temporary groups.
- `app/svgedit/utils/getBBox.ts` → selection, dimensions, resize and alignment — retain ordinary group, stroke, fit text and detached measurement.
- `app/svgedit/transform/recalculate.ts` → mouse, dimension panel, group operations and undo — retain ordinary shape absorption, fit text, existing rotations and group history.
- `app/svgedit/selector.ts` → selection manager and text editing — preserve stroke-aware bounds of visible artwork and ordinary text grips.
- `app/svgedit/text/textactions.ts` → mouse and keyboard editing — preserve plain and vertical text, focus and deletion history.
- `app/svgedit/text/textedit/renderText.ts` → typing, panel and history replay — keep line wrapping, fit text and ordinary live dimensions.

- `app/components/beambox/RightPanel/ActionsPanel.tsx` → ObjectPanel — keep multi-select attachment, conversions, variable-text restrictions, mobile controls and 3D dispatch.
- `app/components/beambox/RightPanel/ObjectPanel.tsx` → right panel — preserve Deform ownership and the existing inspector when there is no curve draft.
- `app/actions/beambox/textPathEdit.ts` → ActionsPanel — preserve offset, baseline, inline attachment and detach history.
- `app/actions/beambox/textPathEdit.ts` → `app/svgedit/text/textactions.ts` — removing the last character must still remove the text and private guide in the same undo step.
- `app/actions/beambox/textPathEdit.ts` → `app/svgedit/path/Path.ts` — the internal detach contract for deleting path nodes still returns a command and text.
- `app/components/beambox/SvgEditor/RealSvgEditor.tsx` → SvgEditor — mounting and parking the canvas must retain editor state and clean up observers.
- `packages/core/public/js/lib/svgeditor/sanitize.js` (repository root) → SVG file load — allow only the scoped guide metadata and SVG visibility needed for this feature, retain external reference filtering.
- `app/lang/en.ts`, `app/lang/zh-tw.ts`, `interfaces/ILang.ts` → language loader — retain existing translations and require all 14 curve strings in each of the 23 locale files under `app/lang/`.
- `helpers/svg-preprocessing/editableText.ts` → preprocessSvg — accept only bounded integer guide references. Older results lack this optional field and remain valid.
- `app/svgedit/operations/import/importSvg/utils/processOutputData.ts`, `textGuideSources.ts` and `insertText.ts` → importSvg — preserve the color and layer destination, single undo, placement, stale-document checks and existing symbol handling of unrelated shapes and print artwork.
- `../swiftray/src/svg_preprocessor/divider.cpp` → editable 2D divider — keep source markers import-local. Retain existing paint membership, transform rules, strict planning and shapes without text.
- `helpers/svg-preprocessing/preprocess.spec.ts` and `app/svgedit/operations/import/importSvg/utils/processOutputData.spec.ts` — keep invalid-text, stale-target and normalized dash coverage for ordinary SVG imports.
- `apps/web/cypress/e2e/right-panel/svg-engine-local.spec.ts` → verify disconnected editor interactions while preserving existing source-layer, pattern and undo tests.

## Design

**Entry and hierarchy.** Use a curved baseline glyph and a full action label. Start with Arc since it needs no drawing preparation. Reuse the inspector width, paired choices, 12 px vertical rhythm and primary Apply / secondary Cancel order of Deform. Use small, meaningful drawings of the two arc directions. Keep keyboard focus visible. Provide accessible control names and localized status text alongside icons. On a small screen use a bottom sheet with independent scrolling.

**Geometry.** Measure rendered advance in SVG units. Seed diameter near the line width for a readable moderate bend. Use a circular arc centered on the baseline midpoint. Limit the 110% guide margin to a single turn. The lower diameter in mm is the advance divided by π and by ten, rounded upward to a tenth. Split major arcs at the midpoint so the endpoints may coincide. Paths uses a percentage from the first point in source direction. Default to centering the line. Show the starting position on the preview. Use the same SVG geometry during selection and conversion.

**Closed paths.** Chromium clips letters after the last point. Keep the artwork as one turn and give only the hidden guide a second turn for wrapping. A private marker identifies the offset scale. Existing imported offsets and centered arcs keep their SVG semantics. Hide the temporary overlay from all saves.

**Transform and edit.** Keep the baseline and its glyphs in one local coordinate space. Store a leading editable rotation and the remaining affine transform on the wrapper. Read the same mapping for selection, caret and pointer hit testing. Only the original path can update a linked baseline. Test H, I and J in a real SVG renderer, recording bounds before and after mouseup and comparing undo and redo.

Use SVG `text-rendering: geometricPrecision` on the workarea's path labels to avoid resolution-dependent font rounding as the wrapper scale changes. For scenario I check both panel dimensions and the rendered bounds against the requested size to within 0.02 mm.

**Interaction.** Switching options preserves the draft. Focus the panel on entry. Escape or Cancel discards, selecting another object closes, and Apply is explicit. The live preview uses a clone outside svgcontent and temporary styling to hide the selected original and its handles. Keep previews out of history, machine output and saved files. Explain how to hide the created path layer to omit its stroke. Zero power is an initial setting, not a promise about machine motion.

## Data contracts

For a closed single-contour shape, `path[data-text-guide-wrap="1"]` holds two absolute-start laps. The native percentage is half the displayed percentage. Opening a linked contour changes this marker to `0` and restores the one-lap offset. The opposite transition restores the second lap. Unguided arcs and imported references without a marker retain their original anchor and offset. Conversion uses the same geometry as the preview and retains the source ID and paint.

A 2.7 placement can carry `guide.index`, a positive import-local integer identifying a painted path with the same geometry. A matching temporary `data-guide-index` in a divided part identifies the paint and layer, independent of part order. Strip this marker before symbol import. Insert a fresh editable path from the validated placement geometry for simple laser paths. Link its generated ID to each local guide only after the parts have been inserted. Do not infer identity from identical path coordinates or import source identifiers into the editor. Composite paints, dashes, effects and print paths retain normal symbol handling.

When a linked label is transformed independently, remember its original local SVG transform in `g[data-text-guide-frame]`. Map future source edits into that frame. Replaying an edit to the source must restore the label at its edited position and size, including after reload. A shared group transform moves both the frame and the label. Older files use the current mapping until transformed.

Use the native `g[data-textpath-g]` with `text[data-textpath]`, `data-origx/y` and `textPath[href]` bound to a hidden local path. Link a local guide to its editable source via `path[data-text-guide]` containing its SVG ID without the hash and resolve it only within its canvas. Local geometry is a fallback if the source is removed or hidden. Maintain it on changes to source geometry, including history replay. Translate between source and wrapper coordinate systems without baking viewport zoom. Preserve shared definitions. Materialize private geometry only on Edit Path, with a unique path ID and a layer created via `helpers/layer/layer-helper.ts` and configured via `helpers/layer/layer-config-helper.ts`. Only reuse an unlocked, visible `g[data-text-guide-layer]` at 0% power. Use batch commands for both curve creation and guide exposure.

## Performance and packaging

Build the Object List projection when needed. Limit draft updates to one label and one path. Track linked paths and their ancestors through scoped geometry observers. Register and retire links on structural edits, including history replay. Apply the relative matrix to the private path coordinates because changing only a hidden path transform left glyphs stationary in Chrome 159. No new renderer dependency, font package, worker or backend endpoint.

## Rollout

1. Ship the inspector and reversible SVG command together with their tests.
2. Ship guide exposure, persistence and source synchronization in the same release. Gate on A–M. Existing documents need no eager migration.
3. On the first desktop v3 launch, `apps/app/src/V3-initialization.ts` upgrades a saved 1.0 text converter to 2.0 before the welcome page and preloaded editor read preferences. Record completion in `localStorage` under `beam-studio-v3-initialized`, including profiles already on 2.0. Keep this independent of the change log and the web build. Only the guide copy in the FluxSVG text upload may drop `display="none"` inside `<defs>`. An empty legacy outline falls back to Fontkit.

## Open decisions

1. ~~Should applying an arc add a visible production stroke?~~ Resolved 2026-12-14. Keep the guide private until Edit Path.
2. ~~Should choosing an existing path adopt its layer settings?~~ Resolved 2026-12-14. Keep the text on its original layer and use the path as a reference.

## Risks and follow-ups

Compound paths have gaps and arbitrary direction. The rendered preview is the final check of spacing. Imported text with complex transforms and missing IDs requires reference and placement checks. Check converted output independently if the font engine changes. Future work can add tracking, direction reversal and multiline presets after testing real designs.

## Test plan

For N, inspect the text upload and the prepared FCode with the guide layer visible and hidden. Exercise empty legacy output and a failed fallback in the font conversion tests. For O, verify the stored and active converter on first launch, in preloaded tabs and after restarting the same profile.

On 2026-12-19, desktop 3.0.0 produced 3,311 engraving segments with FluxSVG and 3,316 with Fontkit for the same saved arc. Hiding the 0% layer removed all 65 vector segments and left both engraving counts unchanged. Simulating an empty FluxSVG response produced the Fontkit result and preserved the 1.0 preference. The first launch upgraded 1.0 to 2.0 in both the welcome page and preloaded editor. A manual switch back to 1.0 survived opening another document, a normal restart and a quick exit and relaunch. These checks generated FCode locally without running a machine.

Scenarios K–M were verified on 2026-12-14. In Chrome 159 a rotated rounded rectangle and ellipse retained all seven letters at 95.5% before and after Apply, Undo, Redo and SVG reload. A line kept its requested 25.5% offset. Both full-circle directions kept all glyphs visible. A saved arc with 4.11018× scale revealed a 372.90 mm wide guide in layer coordinates. The five sampled points on a rotated SVG imported from a definition remained within 0.001 CSS pixel of the original. Cypress covers both converted shapes and both full-circle directions in `apps/web/cypress/e2e/right-panel/text-curve.spec.ts`.

On 2026-12-14 the related 228 Jest suites covered 2,164 tests and 227 snapshots. All snapshots and 2,163 tests passed in the combined run. One ShapeTransform keyboard test timed out and passed on rerun with the same timeout. The four Cypress Electron specs for curves, local SVG import, design preview and text history passed 34 tests without retries against the production web bundle with the development service worker.

On 2026-12-14 in Chrome 159 at 1280 × 800 an upward arc measured 208.7 × 95.6 CSS pixels at the last pointer move and 148.9 × 56.1 after release before the fix. In the production build with geometric precision, both readings were 208.3 × 95.3. A second resize from the opposite corner held at 239 × 116. A rotated and nonuniformly scaled linked label retained its 177.2 × 173 pixel bounds and position after source edit, undo and SVG reload. The panel and measured canvas bounds both retained 120.00 × 53.00 mm after editing and reselecting. A legacy inline node moved by 50 × −30 CSS pixels with its grip following the transformed path to within one pixel. Cross-layer SVG placement checks both local path data and the relative screen transform after import and history replay.

- `apps/web/cypress/e2e/right-panel/text-curve.spec.ts` exercises F and H–J, comparing the last pointer position with the released and restored bounds. Test a label over its own stroke. Clicking the label must edit it directly, while Edit Path and picking the exposed part of the stroke still work.
- `app/svgedit/text/curve/bounds.spec.ts` checks partial and complete overflow, visible glyphs at zero and the fast path for long labels.

On 2026-12-14 the editor, panel, language and curve Jest suites passed 91 tests across six suites. Chrome 159 on macOS verified the English and Traditional Chinese workflows for arc preview, cancel, apply, undo and redo, selection and editing of an existing transformed path, a rotated shared definition and a dropped SVG with a hidden guide. Hiding its 0% layer retained glyph positions across SVG serialization and reload. Changing the source after reload updated the private guide. The 375 × 775 mobile viewport kept both actions within the screen and applied the arc. A 2.7 import of two labels and one painted stroke retained one source and both references through undo, redo, Edit Path, editing and serialization. The two-layer variant passed in Cypress Electron alongside the temporary arc and guide exposure cases. Real touch devices, screen readers and physical output were not tested.

- G — exercise references before and after the label, reused sources, invalid indices, definition-only paths and symbol fallback. Verify the linked stroke is the selected object and that no duplicate remains in the symbol.

- A–C — geometry unit tests and inspector interactions, including Escape, validation, transformed text, ordering and command replay. Compare live preview and committed SVG on a real browser.
- D–E — verify source changes, removal, hiding, private guide promotion, defs preservation, save/load and canvas isolation. Check the actual layer configuration and selection after editing.
- F — run existing ActionsPanel and text path regressions in band. Exercise inline and private detach separately. Verify narrow layout, keyboard focus and labels in English and Traditional Chinese.
