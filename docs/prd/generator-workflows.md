# Six generator workflows

| Field | Value |
| --- | --- |
| Status | Implemented locally · web workflows verified 2026-12-20 |
| Author | Codex · UIUX team and four laser workflow reviewers |
| Created | 2026-12-19 |
| Target product | Beam Studio web and desktop |
| Owner area | Editor · Generators |
| Related code | `packages/core/src/web/app/components/Generators/generators.config.tsx`, `packages/core/src/web/app/components/dialogs/{PuzzleGenerator,KeyChainGenerator,StampGenerator,RecipeGenerator,MaterialTestGeneratorPanel}/` |
| Related PRDs | [Beginner generators](beginner-generators.md), [Editable text](generator-editable-text.md), [Stamp previews](stamp-preview-modes.md) |

## Summary

Let people recognize the tool they opened, make the first meaningful edit, and inspect the result before importing. Scope covers the six tools from Puzzle through Material Test in the basic tools drawer.

## Background & current state

Paths below start at `packages/core/src/web/app/components/` unless specified. The registry in `Generators/generators.config.tsx` routes Coaster and Nameplate through one lazy recipe dialog and the other four through separate entry points. At 1366 × 860 in Traditional Chinese, the puzzle and keychain preview icons lack visible names. Keychain initially reports 0 × 0. Stamp already has four views in `dialogs/StampGenerator/components/Preview.tsx`. Its basic controls give little guidance on mirroring. In `dialogs/RecipeGenerator/components/CoasterFields.tsx` the motif is hidden in a select. `RecipeGenerator/recipes.ts` uses a translated name with the default font. The web default Noto Sans failed to draw 工作室, leaving the initial preview empty. `MaterialTestGeneratorPanel/index.tsx` draws a temporary grid on the canvas and knows the frame size before import.

## Goals & non-goals

Keep the first action visible. Label previews, show dimensions of the actual drawing and make errors recoverable. Keep laser settings, machine communication, fabrication limits, undo and document tabs unchanged. A material illustration conveys appearance only.

## Scenarios

A maker compares puzzle layouts, personalizes a keychain, checks a seal before mirroring, chooses a coaster motif, fits a name between holes or checks that a material grid fits the stock.

## Acceptance criteria

1. Open Generators via the left rail. Each tool shows its purpose and opens by keyboard or pointer. Close returns to the editor. Long titles wrap without covering Close.
2. Puzzle — change the shape and piece controls. Switch labeled preview modes by keyboard. The size and visible geometry agree and the template selection is evident.
3. Keychain — select a category, personalize text and change scale. While building, avoid reporting an empty design as 0 × 0. Inspect the layers and hole without losing edits.
4. Stamp — change invert and mirror. See what reaches the canvas and what the impression looks like. Keep the four preview modes, template-change warning and template-specific tabs.
5. Coaster — choose a shape, size and motif visually. Add or clear lettering. Check both the finished appearance and paths. A blank coaster has only a cut contour. A bad size keeps the last valid design identified and blocks import.
6. Nameplate — open in zh-TW with the web default font. The starter design renders. Change name, dimensions and holes, and inspect the two openings. An unsupported font or empty name must preserve input and prevent import. Presets change only dimensions.
7. Material Test — open on an empty canvas. The disabled artwork sample action explains that objects are needed. Change the grid count or spacing and check the live footprint and number of samples. Exceed the work area, correct it, then collapse and restore the controls. Cancel restores the original document. Import keeps the previewed grid once.
8. At desktop, narrow and touch sizes, keep essential actions accessible by scrolling only the intended region. Verify English, Traditional Chinese and a longer locale.

## Must not change

- `Generators/index.tsx` and `Generators/Generators.module.scss` — the editor drawer keeps its existing item IDs, ordering, focus restoration and restricted list. Box and Code continue to launch as before.
- `Generators/Projects/Browser.tsx` — desktop and mobile keep search, a single result on Enter, project categories and subview navigation.
- `../widgets/DraggableModal.tsx` — Puzzle and Keychain use the full viewport on resize and keep Import in view.
- `../widgets/DraggableModal.tsx` — Stamp and the two recipe dialogs recenter on resize and remain draggable.
- `../widgets/DraggableModal.tsx` — Material Test and all other callers keep their existing anchor, drag offsets and top-bar bounds by default.
- `../widgets/ElementPicker/{PresetSelector,SelectedItemSlot}.tsx` and slot styles — Keychain ElementControl and CustomShapeElementGroup retain their presets, custom shapes, Clear and More. A preset is drawn only once.
- `../widgets/ElementPicker/{PresetSelector,SelectedItemSlot}.tsx` and slot styles — Stamp ElementTab keeps independent choices for each template slot and allows clearing.
- `../widgets/ElementPicker/SelectedItemSlot.tsx` — Keychain DecorationPathSelector keeps every decoration in place while changing or clearing the choice.
- `../widgets/IconSelectorGrid.tsx` — ElementPicker presets retain their keyboard order, keys and active states.
- `../widgets/IconSelectorGrid.tsx` — Keychain ShapeVariantSelector keeps stroke-only icons. DecorationPathSelector keeps filled previews.
- `../widgets/IconSelectorGrid.tsx` — Stamp BorderTab keeps aspect-specific thumbnails and frame selection.
- `../lang/*.ts` and `../../interfaces/ILang.ts` — the desktop and mobile tool browsers retain localized titles and accessible descriptions. Each generator retains existing keys. The Tools menu retains its dispatch IDs.
- `dialogs/RecipeGenerator/types.ts` — Projects and other importers retain RecipeBuild geometry, labels, parts and page fields.
- `dialogs/RecipeGenerator/recipes.ts` — only choose a locale-specific bundled font for starter settings with the web fallback. Keep explicit faces, editable text, missing-glyph checks and retries.
- All other changes stay in the five generator folders, their tests or new shared presentation components. Keep `GeneratorDialog`, `GeneratorFooter`, the layer/export helpers and the work-area and device APIs compatible.

## Design

Use the existing launcher artwork with a short description in the title. Keep the main preview, settings and footer stable. Allow the centered dialogs to recenter on resize while Material Test remains anchored beside the drawing. Provide labeled, keyboard-operable mode choices. Show exact puzzle counts for rectangular grids and grid dimensions for clipped shapes. Bring scale and text to the top of Keychain. Reserve a separate thumbnail for custom elements and give preset grids a dedicated clear action.

Coaster offers a leaf, coffee cup, heart, flower and a blank option. Both recipes use their actual cut and engraving paths for a wood illustration and a precise design view. Show mounting guidance only when relevant. Reuse stamp impression rendering and the live material grid.

## Data contracts

Preview mode belongs to the dialog. No extra canvas attributes or serialized preferences. Keep the recipe form and latest-revision contract in `dialogs/RecipeGenerator/useRecipeStore.ts`. New motifs use the same closed-path fitting as the leaf. Use measured frame geometry for material tests.

## Performance and packaging

Reuse local artwork, vector paths and the existing 150 ms recipe debounce. Keep the recipe shell lazy. Avoid another renderer or service.

## Rollout

Land the title and controls with the dialog changes, then exercise all entry points and targeted regression suites.

## Open decisions

1. ~~Replace existing previews?~~ 2026-12-19 — Keep technical views available. Add visual guidance where it clarifies output.

## Risks & follow-ups

Fonts vary by platform. A screen illustration cannot predict wood grain, kerf, or stamp pressure. Physical checks remain separate.

## Test plan

Use launcher and dialog tests for 1–7, geometry and store tests for 2–7, and isolated browser sessions for 1–8. Review actual screenshots independently at normal and constrained widths. Verify imports and cancel paths without sending a job to a device.

On 2026-12-20 the focused Jest run passed 497 tests across 63 suites, including both launcher snapshots. Chrome checks covered all six imports and single-step undo, keyboard selection, invalid coaster size recovery, editable 工作室 lettering with a pair of mounting holes, and six material samples in a 75 × 90 mm frame. A 545 mm grid exceeded the test canvas and blocked import until corrected. The web type check produced the same 320 diagnostics as the pre-change revision when source line numbers were excluded. Focused ESLint covered 111 TypeScript files and left one pre-existing Fast Refresh warning on the Puzzle launcher.

Reviewed Traditional Chinese, English and German in desktop windows. Resizing to 1024 × 720 kept every footer in view. The five mobile-enabled dialogs also fit at 390 × 844. No physical machining, device-specific touch keyboard or Electron verification was performed.

## Personalized orders · 2026-12-20

### Background and scope

Four independent laser-shop reviewers examined the six browser workflows. They asked for a view a customer can approve, a larger range of artwork and fewer opportunities to confuse a preview with a machining instruction. The recipes already share the form revision guard in `dialogs/RecipeGenerator/useRecipeStore.ts`, and `dialogs/KeyChainGenerator/builders/buildSvgViews.ts` already assembles the cut body, engraving and raised pieces. Reuse those inputs. Keep the same entry points, original technical views, and native editable text.

### Scenarios and acceptance

1. Personalize a keychain, rotate it by drag or keyboard, zoom and reset, and change its finish. The 3D view shows the physical opening, edge and raised layer. Hardware and finish are illustrative. Removing the opening removes the hardware. Switching views preserves settings and never adds hardware to the exported cuts.
2. Open the coaster motif library. Choose a built-in shape, change the size and add text and a border. Switching back to a preset or None replaces the artwork. A missing shape cannot silently turn into a blank engraving. New silhouettes have a single closed cut contour.
3. On a two-hole nameplate, select different icons before and after the text or reflect one at the other end. Switch between undecorated, simple and ornamental treatments. The text and ornaments stay inside the material and away from the mounting holes. Oversized names that would be illegible block import. Clear either icon independently and verify the result after import, undo and reopen.
4. Change a puzzle's pattern and compare its wood appearance to the design and cut layout. Image placement and clipping agree. Check a stamp's actual positive and negative impressions, including mirroring, against its selected thumbnail. Preserve original stamp engraving defaults.
5. Choose a smaller test grid, inspect both axes without rotating the sheet and restore the full settings. Count changes preserve ranges, block dimensions and spacing. Cancel removes the temporary grid and import commits only the displayed cells.
6. Review actual output independently with Japanese minimalist, European ornate, American rustic and American modern reviewers. Record practicality and aesthetics separately for each tool. Iterate on concrete deductions until each rating reaches 95 or report outstanding gaps.

### Must not change

- `Generators/PreviewModes.tsx` — Keychain and Puzzle keep a labeled design and exploded view. Coaster and Nameplate preserve their existing mode controls.
- `../lang/*.ts` and `../../interfaces/ILang.ts` — existing translation identifiers remain valid for every caller.
- `dialogs/RecipeGenerator/types.ts` — Projects and Assembly Lab keep the original build schema, labels and sheet coordinates. Original forms with no extra fields retain their geometry.
- `dialogs/RecipeGenerator/builders/buildRecipe.ts` and `recipes.ts` — existing text, fonts and revision invalidation remain authoritative. Only a matching resolved build can be imported.
- `dialogs/KeyChainGenerator/builders/buildShape.ts` — existing punch and ring callers keep physical hole dimensions, validity checks and the original boolean results.
- `common/StampPreview/StampPreview.module.scss` — StampMakerPanel Proof and Views retain their existing paper and photo backgrounds. Only the generator's new paper selector activates the kraft style.
- `dialogs/MaterialTestGeneratorPanel/TableSettingForm.tsx` — InnerEngraving retains its axis options, localized units and conversion. The 2D grid shares the same localization and continues to engrave the existing English titles.
- All other implementations are local to these five feature folders. Reuse the existing element browser, artwork loader, work area and output APIs without altering their protocols.

### Design, data and verification

Coaster uses six validated cut perimeters. The element library supplies the engraved motif. An arbitrary icon might have gaps, disconnected paths or internal holes, so it is never promoted to the outside cut. All decorative bands are closed engravings. On the nameplate the first and last icons shrink with the name, with a 3 mm minimum and a target size no larger than 82% of fitted text height where space allows. A missing library item blocks import until it is replaced or cleared.

Puzzle preserves the piece aspect ratio as either finished dimension changes. The optional mountain illustration becomes ordinary user-replaceable image content. The assembled view clips it to the cut boundary and the other views preserve bleed. In Material Test, leave columns horizontal when the number fits the pitch. Constrained cells keep rotated numbers. The separate interactive proof always shows horizontal dimensions and units. No materials or machine settings are inferred from its colors.

Keep preview-only settings out of the generated document. Use the existing element browser and fitted vector geometry. Keep icon selections and ornament choices in the successful import's per-tab settings. Use closed filled contours for engraved ornamentation. Render 3D only on demand, release graphics resources on unmount, and retain technical previews if graphics initialization fails. Verify the five scenarios with targeted geometry and interaction tests, real browser imports, changing viewport sizes and reviewer rounds. No physical calibration or machine dispatch is part of this change.

### Review results

Four independent Astra reviewers assessed browser captures from the standpoint of custom laser orders. Each score is practicality / appearance out of 100. These are interface reviews only. In round three, 47 of the 48 individual ratings reached 95. The American modern reviewer found one misaligned Coaster label. Shortening it and top-aligning all six choices brought the last pair from 96 / 94 to 97 / 96 on reinspection. All other ratings in the table come from round three.

| Tool | Japanese minimalist | European ornate | American rustic | American modern |
| --- | --- | --- | --- | --- |
| Puzzle | 96 / 97 | 97 / 95 | 97 / 97 | 98 / 97 |
| Keychain | 97 / 96 | 98 / 95 | 97 / 96 | 97 / 95 |
| Stamp | 98 / 97 | 98 / 97 | 98 / 97 | 98 / 97 |
| Coaster | 97 / 95 | 96 / 95 | 96 / 95 | 97 / 96 |
| Nameplate | 97 / 96 | 98 / 97 | 97 / 96 | 97 / 96 |
| Material test | 98 / 95 | 98 / 96 | 98 / 96 | 98 / 95 |

In the Traditional Chinese 1366 × 860 session, all six Coaster icons had a top position of 125 px and the tiles measured 66 px high. At 390 × 844 the same controls used three columns. The two-hole nameplate imported as four decoration paths, editable 工作室 and three cut paths. A 5 × 5 check selected 160 mm/s and 58% at the centre. The finished-keychain preview follows the real opening but illustrates a nominal 3 mm sheet and 1.55 mm raised layer. The ring is for visual reference and is not exported.

## Decorative trim review · 2026-12-20

### Scope and acceptance

The earlier tool-level ratings did not measure the ornament as a standalone design. Four new reviewers with no inherited context assessed nameplate and coaster captures independently. Nameplate trim scored 76–82 for practicality and 65–69 for appearance. Coaster borders scored 81–85 and 70–76. Reviewers found the small repeated sprig hard to read and the continuous beads indifferent to the shape.

1. Open either recipe and edit the border. Compare drawn samples. Combine an outer rule with an independent ornamental style, clear each independently and return to the main form without losing edits. A plate may put ornamentation at the top, bottom or both.
2. Adjust the spacing from the edge, size of ornament and the relevant line or bead controls. Keep the current work in view. Magnify a detail in either wood or design preview and return to the full view without changing exported geometry.
3. Check a 60 × 20 mm drilled plate, long lettering, two icons, and six coaster silhouettes from 40 to 150 mm. Reserve space for the engraving and hole edges before fitting the label. Keep the label editable. Changing the frame cannot change cuts, add machining instructions or overlap the motif. Reject illegible lettering through the existing validation.
4. On a 90 mm hexagon, select a single frame and the mountain scene with trees. Show the cup, enter a 73 mm diameter, compare 0 mm and 2 mm of allowance on each side and apply the larger suggestion. The suggested coaster must clear the entered cup plus both allowances. In the mountain example at 5.5 mm height, the 73 mm cup needs a 77 mm clear area with 2 mm reserved on each side. The suggested size is 108 mm. With zero allowance it is 102 mm. Switching to the design view hides the cup, allowance and guides. Neither the overlay nor the allowance changes the export. Only accepting the suggested size changes the part. Do not offer an out-of-range size.
5. With the same 90 mm hexagon and a 60 mm cup, verify that the preview distinguishes the 2.2 mm clearance on each side from the 0.2 mm left after the 2 mm allowance. Round both down to the nearest tenth of a millimetre. At zero allowance omit the duplicate reading.
6. Import, undo and reopen. Keep the last successful design and clear all decoration on reset. Verify using geometry tests, rendered desktop and mobile screens, and independent review with no previous scores or reviewer context supplied. Physical engraving remains unverified.

### Contract

The stores in `dialogs/RecipeGenerator/useRecipeStore.ts` keep the optional trim settings with the form. `components/Frames.tsx` uses separate controls for the frame and motif. Plates can follow the lettering, use an explicit span or omit the leaders and adjust the motif width. The cup preview in `components/Preview.tsx` uses the final `rimCount` engraving paths from `builders/buildCoaster.ts`. `builders/ornaments.ts` measures the nearest point from the centre to the rim and verifies any suggested size by rebuilding that rim. One-sided placement allowance defaults to 2 mm and can be set from 0 to 10 mm. It concerns positioning a cup and does not model kerf. Both previews and the existing export consume the same filled, closed paths. Keep the previous sprig selection readable. Shared files outside the recipe folder are limited to the existing language contract and locale files listed above. No new dependencies, canvas attributes or device actions.

### Review and verification

The independent laser shop roles in `AGENTS.md` each review every style from fresh sessions. They receive the same current browser captures and functional evidence. Separate trim scores supersede tool-wide scores for the decorated examples. Reviewers identified the crushed lower scroll, isolated wave icons, competing beads, and scenery obscured by an ordinary cup. The artwork in `builders/flourishes.ts` now pairs an upright crown with a pendant, staggers the wave rows and varies the tree silhouettes. The local checks include 2,064 combinations of dimensions, frames, ornamentation, mounting holes and artwork. They check crossings between different paths. These checks cannot establish wood grain, contrast, beam width or heat response.

The tenth revision pairs a continuous two-branch laurel with a circular coaster, tapers the ends of the scrollwork and distinguishes the clearance on each side from the amount left after the allowance. Four fresh reviewers each read the same 27 browser captures. Nine of the sixteen ratings met 95, including all eight practicality ratings. Scores are practicality / appearance out of 100.

| Item | Japanese minimal | European ornate | American rustic | American modern |
| --- | --- | --- | --- | --- |
| Nameplate trim | 95 / 94 | 96 / 94 | 96 / 93 | 96 / 94 |
| Coaster border | 96 / 95 | 95 / 93 | 97 / 94 | 95 / 94 |

Remaining suggestions include a minimum span for short names, horizontal waves, a fixed-blank option for cup clearance, and finer control of the shoulder scrolls. The European and rustic reviewers wanted larger fans on the diagonal edges of the octagon. The modern reviewer wanted smaller ones. The visual target remains open. The final browser pass verified import, single-step undo and restoring the last settings for both recipes. All 152 targeted recipe and locale tests passed.
