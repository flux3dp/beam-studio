# Design handoff usability

| Field | Value |
| --- | --- |
| Status | Implemented locally · two-round Web retest complete · pending human validation |
| Author | Codex, HCI study |
| Created | 2026-12-17 |
| Target product | Beam Studio 2D editor, Web and desktop shared UI |
| Owner area | SVG import, canvas navigation, text editing, layer panel, rectangular arrays |
| Related code | Under packages/core/src/web/app/, svgedit/operations/import/importSvg/, svgedit/zoomToSelection.ts, components/beambox/{SvgEditor,RightPanel}/, components/common/ZoomBlock.tsx, components/dialogs/ArrayModal.tsx |

## Summary
Help a maker turn an imported vector into an editable, repeatable design without losing fill, losing sight of the work, or guessing about text extent, layer order and clearance.

The paired retest covers the first iteration described here. On 2026-12-18 the schematic in the SVG option dialog was superseded by the [file-specific preview](svg-import-preview.md). Its browser checks are separate from the paired ratings.

## Background and current state at the start of implementation
The previous controlled study used 18 independent simulated sessions on 743e6a2e2. All 18 first projects reopened with editable lettering. Two single-layer imports silently converted a filled star to outlines. Seven sessions lost the entire selection from view. All 18 first observed text bounds extended beyond the frame. These observations identify tasks to test, not human error probabilities. This change starts on 5ef3b5d92. No live machine is part of this study.

- svgedit/operations/import/appendUseElement.ts sets wireframe and removes fills for non-printing nolayer. importSvg/utils/determineImportType.tsx builds the radio choices.
- svgedit/zoomToSelection.ts caps the internal ratio at 2 / constant.dpmm. components/common/ZoomBlock.tsx calculates displayed zoom relative to screen density and offers fixed levels. These give different caps.
- components/beambox/RightPanel/OptionsBlocks/TextOptions/components/TextContentBlock.tsx updates text live. ObjectLayerRow.tsx already allows moving a selection. LayerPanel.tsx says layers normally run top to bottom.
- components/dialogs/ArrayModal.tsx expresses rectangular intervals as pitch at two decimal places, and provides a separate fit-to-sheet gap.

## Goals and non-goals
Keep effects visible at the point of decision. Preserve keyboard, touch, history, display units and non-default modes. Keep output generation, SVG conversion rules, files, hardware protocols, existing document settings and machine parameters unchanged. No inferred cut settings, automatic rearrangement, telemetry, template system or new browser storage.

## Scenarios
A. A seller imports a filled mark with an outline. B. A novice needs to inspect a small object at a corner. C. A Cricut user adds a name, then substitutes a wider name. D. A LightBurn or RDWorks user checks where text will go and whether the outside appears last. E. A Bambu Lab user wants a fixed count with a quarter-inch gap. Educators use C and D to verify their editable layers.

## Acceptance criteria
1. **P0, import.** Drop a two-color SVG with a filled mark and an unfilled border. Before confirmation show the difference between filled and outlines-only for non-printing Single Layer. Make the explanatory preview readable without hover, including when the preference is remembered. Label a schematic as illustrative. Printing must not warn of nonexistent fill loss. Confirm each choice separately, check reopen, cancel with no mutation, and keep legacy behavior for programmatic import.
2. **P0, zoom.** Select a 50.6 × 25.2 mm shape near the top left in a 1280 × 800 window. Use the visible focus control or percentage menu. Center the selection with its handles clear and show 200% for sufficiently small selections. Check View as well. Zooming with + or a preset should keep the selection in view when possible. With no selection, preserve ordinary zoom and Fit to Window. Keep the browser-copy choice accessible without covering the initial object. Do not change the geometry, selection or undo stack. Check large objects, narrow windows and non-editor uses.
3. **P1, text.** Show live placement feedback for a plain text insertion and rename. Let the user see the baseline and text bounds, and a non-blocking warning if the text extends beyond the intended reference or work area. Provide a clear reference, not arbitrary closed-path containment. Test insertion inside a simple rectangular artwork, JOY → a longer name → undo, moving and resizing back inside, no suitable reference, rotated art, fit text, path text, IME and closing the document. A guide must never be saved, exported or intercept clicks. No silent resizing.
4. **P1, layers.** Import by color. The user can identify the selected object's layer and the normal top-to-bottom position of each visible layer, locate the move action and predict the destination. Hide, show, reorder and undo, verify display names on another canvas. Omit or distinguish hidden layers and do not infer actual operations from color or imply verified job order. No change to layer mutation, locks, or print semantics.
5. **P1, array.** Select a complete design. Set 3 columns, 1 row and a 0.25 in horizontal edge gap in the manual rectangular array. Each pitch should equal measured width plus 6.35 mm to within 0.01 mm. Changing pitch/gap representation alone must not move previews. Preserve deliberate overlap via pitch input. Keep precision through switches, input clearing, different selection sizes, inch and mm, preview, Apply, Cancel, undo, circular and Fit modes.

## Must not change
Paths relative to packages/core/src/web/app/ unless noted. Existing entry points are included even when changes are limited to their children.
- svgedit/operations/import/importSvg/index.tsx, its utils/determineImportType.tsx and associated styles — SVG callers keep module, cancel, source guidance and preference behavior. Import of other sources supplying an explicit type stays noninteractive.
- components/dialogs/RadioSelectDialog.tsx, its module stylesheet and actions/dialog-caller.tsx — determineTargetModule keeps value and focus. PresetsManagementPanel keeps existing choices and confirmation. determineImportType preserves radio names, IDs, keyboard and stored values.
- components/common/ZoomBlock.tsx and its module stylesheet — CanvasControl 2D keeps fit, menus and percentage semantics. CanvasControl inner engraving keeps its custom zoom. EmbeddedCanvas, PathPreview and autoFit/AlignModal each keep independent zoom, reset and menu behavior.
- svgedit/zoomToSelection.ts — menuActions and PathPreview/OutlineNotice retain selection-only, history-free centering and no-op for empty selections.
- components/beambox/SvgEditor/CanvasControl.tsx and SvgEditor.tsx — SvgEditor and its index retain editing modes, overlays, focus, preview, text entry and their lifecycles.
- components/browserCopies/EditorBrowserCopies.tsx and styles — SvgEditor retains explicit consent and dismissal. RecentFilesPanel, WelcomeNotice and ManageCopies retain their own layouts and choices.
- components/beambox/RightPanel/OptionsBlocks/TextOptions/components/TextContentBlock.tsx — TextOptions keeps panel syncing, multiline text, undo and inner engraving source editing.
- components/beambox/RightPanel/ObjectLayerRow.tsx and styles — ObjectPanel keeps normal, mixed and single layer states. ObjectNameRow shares row styles and must retain the same editable layout.
- components/beambox/RightPanel/LayerPanel.tsx and LayerPanel/LayerList.tsx — dockable/constants retains panel resizing and tab behavior. LayerPanel retains reorder, touch, show/hide, long names and context actions.
- components/dialogs/ArrayModal.tsx and styles — menuActions keeps availability gating. ActionsPanel keeps preview, cancellation and selection semantics.
- lang/*.ts and ../interfaces/ILang.ts — existing keys used by all language consumers must keep their types. Provide English and Traditional Chinese and avoid missing labels in other locales.

- ../helpers/screenDpmm.ts (new) — ZoomBlock retains measurement, fallback and displayed percentages. zoomToSelection uses the same density without changing the document.
- components/beambox/SvgEditor/TextPlacementGuide/ (new) — SvgEditor retains pointer and keyboard ownership. The overlay stays outside #svgcontent and only measures plain lettering and unambiguous reference bounds. No changes to TextContentBlock.
- components/beambox/RightPanel/getLayerRows.ts and LayerPosition.tsx with its stylesheet (new) — LayerPanel/LayerList retains reverse display and original indices. ObjectLayerRow preserves names and move targets, even when layer_color_bar falls back to English.

## Design
A. Make the single-layer consequence explicit next to the option, with a compact before/after graphic. Keep alternatives visible without extra modals.
B. Place selection focus beside zoom and in its menu. Share the display-density conversion and anchor direct zoom on the selected work. Keep wheel/pan conventions.
C. Use a transient, pointer-transparent guide while placing/editing, show the reference frame and light visual bounds. Warn in words and color, clear on deselection. Preserve exact coordinates.
D. Add compact order markers and communicate ownership and moves in the existing Objects selector. Reflect normal order, including changes while the selector is open, without a second order model.
E. Offer edge gap and interval in manual array mode. Internally keep pitch and derive gap from the selection size. Show sufficient decimals and use the existing preview to explain the result.

## Data contracts
Presentation and transient state only. No new persisted SVG attributes. Keep 'layer', 'color', 'nolayer' and the array operation's geometric pitch. No file migrations.

## Performance and packaging
Bound overlay geometry work to active editing. Do not parse arbitrary SVG into a live document. Use existing components and assets. No new dependencies.

## Rollout
Review each of the five parts independently. Integrate on the local checkout, run focused in-band suites, type checks, lint after implementation, then browser checks and the six-cohort retest. No publication. Each UI change can be rolled back without migrating files.

## Open decisions
1. ~~Change Single Layer conversion?~~ 2026-12-17. Preserve conversion and communicate its effect.
2. ~~Change wheel behavior globally?~~ 2026-12-17. Preserve existing gestures.
3. Human validation of how frequently users need guidance and which interactions improve recommendation remains open.

## Risks and follow-ups
A preview can imply accuracy for unsupported SVG features. A bounding rectangle is not a cut path. Layer order is not a toolpath guarantee. Test long translations, shared computers, different input devices, fonts and true cross-device transfer with people before making satisfaction claims.

## Test plan
A–E map to 1–5 above. Run the same SVG and browser settings on a frozen pre-change build and the integrated build. Compare 18 isolated six-cohort sessions against the original role, model, 1–7 ease questions, 18-batch cap, and artifacts. Separate artifact pass, first text bounds, offscreen episodes, extension outcomes, tool limits and subjective feedback. Preserve counterexamples. Do not turn simulated ease into NPS.

## Results, 2026-12-18

Five independent Astra implementation tasks were integrated into the shared editor. All observations below concern the local Web build. The earlier pilot used 743e6a2e2. The controlled comparison used an untouched snapshot of 5ef3b5d92 and the integrated working tree on that revision. All 18 retest agents used the same frozen English UI. Later changes covered language completion, fallback handling for optional layer labels, module separation and formatting. Final Web build smoke tests covered English and Traditional Chinese. No code was published.

| Criterion | Evidence | Remaining validation |
| --- | --- | --- |
| 1 | In Chromium the option descriptions previously inherited a zero font size. The final build renders 13 px explanations, a schematic, and a warning before confirmation. The deliberate single-layer control still produced outlines. In free choice, outlines fell from 2/18 to 0/18. | No agent chose single layer in round two. Test comprehension with different marks, printing and remembered preferences in the field. |
| 2 | Three plus clicks with a selected corner tag at 44% reached 70% in both builds. The old bounds were above the viewport. The new center was near (543, 412). Selection focus reached 200%. Offscreen observations before lettering fell from 7/18 to 2/18. | Only six cases clicked the new focus button before lettering. Test discoverability, no selection, touch and desktop hardware. |
| 3 | The guide responded to JOY, a longer name and accented text. All 18 first observed text boxes exceeded the frame in both rounds. All 18 first files reopened with editable text. | No first-placement improvement. Check IME, font substitution and ambiguous artwork with people. The guide is not a collision detector. |
| 4 | L2 and L3 verified top-to-bottom order. L1 separated the border but did not reorder it. E3 verified a locked template with editable text after reopening. E1 pasted with an offset. | Check live drag, undo, locks, alternate canvases and actual machine output separately. |
| 5 | All three B cases used Gap. The six adjacent clearances measured approximately 6.35 mm from screen geometry. B1 and B3 were measured in preview, B2 after creation. A 920 × 665 check exercised Create and Undo. | Check other units, long translated labels, touch and material-specific manufacturing tolerances separately. |

The earlier and later sessions are matched by role and model with fresh contexts. They are independent simulations, with no customer NPS observations. The recorder replayed the opening batches of E1, B3 and S2 after an interruption. Object ID, type, text and screen geometry matched at all compared checkpoints. No time-on-task comparison was made.

Verification included a Web development build, 30 in-band Jest suites (394 tests and 10 snapshots), successful lint targets for all three projects (35 warnings), and a TypeScript diagnostic comparison. The core application had the same 583 diagnostics in the untouched baseline and the integrated version, compared by file, code and message. A clean global type check remains outstanding. No machine, desktop release or communications backend was involved.
