# Beginner generators — coaster and nameplate

| Field | Value |
| --- | --- |
| Status | Implemented on branch simon, 2026-12-10 — awaiting product-owner review. Coaster and nameplate both built; the physical samples, Path Preview cut order, real-font coverage and the latency target still need a browser/machine check (see Risks & follow-ups) |
| Author | Product design (Codex, UI/UX designer role) |
| Created | 2026-12-10 |
| Target product | Beam Studio 2D editor, Electron, web and mobile web |
| Owner area | Generators, canvas import, content design and usability research |
| Related code | `packages/core/src/web/app/components/dialogs/RecipeGenerator/` (new: shell, recipes, builders, import), `packages/core/src/web/app/components/Generators/`, `packages/core/src/web/app/components/boxgen/`, `packages/core/src/web/app/components/dialogs/KeyChainGenerator/`, `packages/core/src/web/app/components/dialogs/StampGenerator/`, `apps/app/src/node/menu-manager.ts` |
| Source finding(s) | [41-M1, Generators](../../uiux_analytics/41-generators.md), [implementation index](../../uiux_analytics/00-all-findings.md) |
| Companion PRD | [Project templates](project-templates.md) covers opening an authored project. These tools add personalized geometry to the current project. |
| External repos | None. Generate and preview local geometry, then use the ordinary canvas and machine workflow. |

## Summary

Build **Coaster Generator** first. A first-time user can change one size, see its physical dimensions and import a finished outline and engraved motif without typing or loading a font. Follow with **Nameplate Generator** to fit a name to a specified width and height, optionally between two mounting holes. Both recipes use one preview and import flow. Each has its own release criteria below.

## Background & current state

Code references were checked at `5e5168a7e` on `r5/prd`. Core paths below are relative to `packages/core/src/web/`. In the caller table, `Generators/` refers to `app/components/Generators/`. The audit proposes nameplates/tags and coasters at confidence 50, estimated L per subject. The index calls for a product brief per subject and prioritization against community work or Design Market demand. This document specifies each subject independently. No demand ranking or field trial was verified. The scenarios below are proposed tasks for validation.

- `app/components/Generators/generators.config.tsx` lists box, code, puzzle, keychain, stamp and material test in regular 2D. It omits the 2D material test on mobile. In inner engraving it returns only the 3D material test. `app/components/beambox/SvgEditor/SvgEditor.tsx:132` also gates rendering by development mode and platform.
- `Generators/index.tsx` and `Generators/mobile/MobileGenerators.tsx` use the registry for names, descriptions, keyboard activation and closing the drawer on launch. `app/components/beambox/TopBar/useMenuData.ts`, `app/actions/beambox/menuActions.ts` and `apps/app/src/node/menu-manager.ts` supply the Tools menu entry and dispatch. These descriptions and menus landed in `6ae3f60b3`.
- `app/components/boxgen/Boxgen.tsx` has controls and a box preview. Its `ExportButton.tsx` has a second step for pages, labels, joined paths and compensation. `app/stores/boxgenStore.ts` holds dimensions and export options. A single flat object needs no layout/export step.
- `app/components/dialogs/KeyChainGenerator/constants/categories/shapes.ts:188` already defines a **tag** category, with a top-center hole, an element slot and two text slots. Its `exportToCanvas.ts` can create base, engraving, emboss guide and separate emboss layers. A single-hole souvenir tag alone would duplicate available functionality.
- `app/components/dialogs/StampGenerator/useStampStore.ts` schedules preview rebuilds after 150 ms quiet time. Its `exportToCanvas.ts` captures engraving and outline geometry, optionally mirrors on export, places all parts with one offset and selects them together. The keychain and stamp skills under `.agents/skills/` document their distinct geometry pipelines. The new recipes need neither emboss nor mirroring.
- `Generators/rememberedSettings.ts` stores last successful settings in renderer memory. `Generators/ResetToDefaultButton.tsx` confirms reset and manages focus. `Generators/cutSettingsNotice.tsx` lists actual new cut layers and can open Layers to review them. Remembered settings, placement and cut notices landed in `53bc99f36`, `3f2cb3ba2` and `b641264de`.

## Goals & non-goals

- Finish a useful design with one screen per subject. Preview the precise geometry that will land on the canvas, at a stated physical size. Import once and move or undo the complete result.
- Keep size, preview, error recovery, cut-layer review and keyboard behavior consistent across the two recipes. Author separate shape builders where their geometry differs.
- Defer phone stands and card boxes (fit/joints/material thickness), bookmarks and simple ornaments (start with authored templates), CSV batches, logos, AI, material presets, machine control and parametric re-edit after import. Existing advanced generators keep their own interfaces.

## Scenarios

| ID | Situation |
| --- | --- |
| G1 — coaster | A teacher on a beamo makes a 90 mm circular coaster with an engraved leaf. They want pupils to distinguish the two operations. |
| G2 — nameplate | A Beambox II owner puts “Studio 12” on a 120 × 40 mm door plate with two mounting holes, then makes a second name without redrawing it. |
| G3 — shared shell | A tablet hobbyist with no machine attached changes size, makes a typing error and cancels once before importing. They later work offline. |
| G4 — existing project | A user moving from LightBurn has layers and artwork in place. They need an additive import with predictable units, undo and a way to review cut parameters. |

## Acceptance criteria

**G1 — independently releasable coaster**

1. Open the 2D editor > Generators > Coaster Generator signed out. Defaults show Circle, 90 mm, Leaf, an empty optional text field, a 90 × 90 mm preview and the two operation labels. No machine picker or font request is necessary for this default.
2. Import. Measure a 90 mm diameter closed contour, one visible centered engraved leaf, no hidden duplicate contour and no empty text object. The two localized layers and the Review cut settings notice appear. Save as .beam, reopen it and compare geometry and scale with the preview.
3. Select Rounded square, 80 mm, None and blank text. Import exactly one 80 × 80 mm outline with 4 mm corners and one cut layer. Choose a leaf plus “Tea” on the next import. Both appear inside the outline, separate and readable.
4. Enter 39 or 151 mm, leave size empty or use nonnumeric input. Keep the entered value visible, explain the inclusive range, and disable Import until corrected. An object larger than the current bed cannot import even when within recipe range.

**G2 — independently releasable nameplate**

1. From Tools > Generators open Nameplate Generator, enter `Studio 12`, choose 120 × 40 mm and Two mounting holes. Import. Measure the plate and two 4 mm circular openings on the horizontal centerline, centers 6 mm from the left and right edges. Text reads normally and clears both holes.
2. Reopen via the drawer. The last successful values are present. Change the text to `工作室` using a font with those glyphs, turn holes off and import. The second plate has one outline, no hole, and the exact visible glyphs. Neither import alters the first plate.
3. Blank or whitespace-only text, an unavailable glyph or text that cannot fit at the minimum letter height blocks import and identifies the field. A longer valid name fits by uniform scaling. No ellipsis, missing characters, clipping or unrequested line breaks in the output.
4. Switch between the two generators. Their remembered inputs are independent. A new editor tab/reload starts both from defaults. Reusing last settings is confined to this tab, including names.

**G3 — recover in the shell**

1. At 375 and 768 px, open either recipe from the available generator list. Reach the preview, primary action, Cancel and Reset using keyboard and touch. Changing a number while it is temporarily blank must not silently replace it.
2. Edit dimensions and text, tap the backdrop, then press Esc. Background click keeps the form open. Esc opens a discard choice, default **Keep editing**. Discard returns to the editor with the exact prior drawing/selection/undo state. Reopening uses the prior successful import or factory defaults.
3. Type rapidly (including a Chinese IME candidate). While a font/build is pending, Import stays unavailable. Only the most recent valid preview can commit. With the app available offline, the default coaster works. For unavailable fonts give a usable correction and keep every field.
4. Reset to default, cancel its confirmation, then confirm on a second try. Only the current recipe resets. Failed builds, Cancel and Reset alone do not replace remembered values. A signed-out user or a user without a selected machine can still import into a compatible 2D work area.

**G4 — keep control of the current job**

1. Start a project with existing layers including a name identical to a recipe's cut layer. Zoom/pan. Import twice. Verify each complete result is in view where space allows, all its parts move together, new layer names are unique and existing layer settings and contents are intact.
2. Undo once. The second import and its layers disappear while the first remains visible. Redo restores geometry, position and relative layer order. Review settings opens the correct actual surviving cut layer, including a renamed layer. Dismissing the notice changes neither geometry nor selection.
3. Cause an import failure between creating layers. No partial layer, geometry, undo step or new remembered settings survives. Retry creates one result. Repeated activation during a pending import also creates one result.
4. Enter inner engraving. No new 2D recipe can launch through drawer, web menu or native action. The existing 3D material-test gate still applies. No generator sends a machine command on preview or import.

## Must not change

| Existing shared file or symbol to edit | Caller — regression contract |
| --- | --- |
| `app/components/Generators/generators.config.tsx`, getGenerators | `Generators/index.tsx` — existing rows keep relative order, description, icon, name and single activation. |
| Same registry | `Generators/mobile/MobileGenerators.tsx` — current mobile sheet still closes on launch and omits 2D material test. |
| Same registry | `app/components/beambox/TopBar/useMenuData.ts` — existing Tools IDs and mode filtering match the displayed list. |
| Same registry | `app/actions/beambox/menuActions.ts` openGenerator — stale or ineligible requests do nothing, existing IDs close the drawer and open the same dialog. |
| `app/icons/generator/GeneratorIcons.tsx`, add `Coaster` and `Nameplate` | `Generators/generators.config.tsx` — the six existing rows keep their icons. |
| `app/actions/beambox/menuActions.ts`, add two dispatch entries | `helpers/menubar/AbstractMenu.ts` — existing menu click actions, device dispatch and example fallback continue to work. |
| `apps/app/src/node/menu-manager.ts`, Tools submenu | `apps/app/src/node/electron-main.ts` — keep native menu ordering, existing shortcuts, translated labels and pre-editor disabled state. |
| `helpers/menubar/menuItemStatus.ts`, generator IDs | `helpers/menubar/AbstractMenu.ts` — disable/enable editor-only actions at the normal route boundaries. |
| Same ID list | `app/stores/menuItemStatusStore.ts` — initial web menu state continues to mirror initially disabled desktop items. |
| `helpers/addOn/innerEngraving.ts`, INNER_ENGRAVING_DISABLED_MENU_ITEMS | `app/actions/beambox/beambox-global-interaction.ts` — 2D actions stay unavailable in 3D, old per-mode overrides are restored on exit and the dev-only material test is still exceptional. |
| `Generators/rememberedSettings.ts`, extend the GeneratorKey type | `app/components/dialogs/CodeGenerator/index.tsx` — existing code settings survive successful import in the same renderer. |
| Same type | `app/components/dialogs/PuzzleGenerator/index.tsx` — opening/resetting a new subject never writes puzzle settings. |
| Same type | `app/components/dialogs/KeyChainGenerator/index.tsx` — reopen the keychain category/state last imported in this tab. |
| Same type | `app/components/dialogs/KeyChainGenerator/KeyChainGenerator.tsx` — only successful keychain export remembers its state. |
| Same type | `app/components/dialogs/StampGenerator/index.tsx` — reopening still checks that the remembered stamp is available in the active locale. |
| Same type | `app/components/dialogs/StampGenerator/StampGenerator.tsx` — successful stamp import retains its own settings. |
| `interfaces/ILang.ts` and `app/lang/*.ts` | `app/lang/createI18n.ts` — existing labels and translations still resolve, including native Tools titles. |

Consume the current footer, reset button, cut notice, layer manager, placement, history and font helpers without changing their contracts. Box retains its page-layout step, labels and compensation. Keychain keeps its contour holes and emboss options. Stamp keeps its export-only mirror and template switching. The new shared shell serves only these two new builders.

## Design

### Entry and shared shell

Add the two named rows after Stamp and before Material Test in regular 2D. On phone insert them after Stamp. Mirror the order in Tools where the generator submenu is offered. Use the existing drawer pattern of a title and one sentence. Selecting the subject opens its recipe directly.

```text
Generators
…
Coaster Generator       Make a round or square coaster.
Nameplate Generator     Fit a name to a plate with optional mounting holes.
…
```

One dialog shows a drawing at fit-to-panel scale and its physical size. Display filled shapes with the label Engrave, dashed unfilled outlines with Cut. Use the dashed line in the preview and a continuous contour on the canvas. Import always reads the same resolved build as the preview. Keep the preview independent of the canvas until Import. Remember only settings of successful imports, in this tab. Reset uses the existing confirmation, “Reset the current settings to their defaults?” /「要將目前設定還原為預設值嗎？」, with Cancel initially focused. A second launch while open focuses the existing dialog.

```text
Coaster Generator                                               [Close]
Design preview             | Shape           (•) Circle  ( ) Rounded square
       [leaf inside ring]  | Diameter (mm)   [90   ]
       90 × 90 mm          | Motif           [Leaf v]
       ▧ Engrave  - - Cut  | Text (optional) [                 ]
                           | Font            [Default v]   (when text is entered)
[Reset to default]                             [Cancel] [Import to Canvas]
```

**Coaster recipe.** One size field changes label to Side for a rounded square and retains its numeric value when switching shapes. Accept 40–150 mm in 0.1 mm increments, initially 90 mm. Rounded-square corner radius is 4 mm. Offer one FLUX-authored filled leaf and None. Use centered geometry within a central square of side 60% of the diameter/side. With both motif and text, allocate the top 60% of that square to the motif and the bottom 30% to one line, leaving 10% gap. With only one, center it in the square. Do not create an engraving layer if both are empty.

```text
Nameplate Generator                                             [Close]
Design preview             | Name            [Studio 12        ]
     o   Studio 12   o     | Font            [Default v]
       120 × 40 mm         | Width (mm)      [120  ]
       ▧ Engrave  - - Cut  | Height (mm)     [40   ]
                           | Mounting holes  ( ) None  (•) Two holes
                           | 4 mm holes, 6 mm from each end
[Reset to default]                             [Cancel] [Import to Canvas]
```

**Nameplate recipe.** Rounded rectangle, 3 mm corner radius. Width 60–200 mm, height 20–80 mm, both in 0.1 mm increments. Defaults 120 × 40, holes off, localized editable sample **Studio**. One mandatory text line up to 40 grapheme clusters. Two holes have fixed 4 mm diameter and symmetric centers. Center text in a rectangle inset 4 mm on all sides, increasing the left/right inset to 12 mm when holes are present. The sample text is actual engraved content and always appears in preview. This recipe covers the flat plaque. Hardware selection and batch personalization are follow-ups.

**Text for both recipes.** Optional coaster text uses the same single-line 40-grapheme limit. Preserve internal spaces and graphemes, trim ends, reject line breaks. Resolve the editor’s default font first. Show the resolved family in the picker alongside the available app faces. If it cannot outline the entered characters, keep the text, identify the problem and let the user choose a face. Use one resolved face for both preview and output. If coverage changes while editing, ask the user to choose another available face. Scale the ink bounds uniformly to fit the allotted region, targeting at most 12 mm ink height on coasters and 60% of plate height on nameplates. Below 3 mm total ink height with visible text, show the fit error. Use the finished outline paths in the preview so missing glyphs are never silently exported. Imported lettering is editable as vector outlines. To change spelling, reopen the generator and import a new copy.

**Responsive and error states.** On tablet use two columns only when the labeled fields and preview both fit. Below 800 px stack a compact preview above controls. On phone use a full-height dialog, scrollable fields and a footer above the software keyboard/safe area. All valid controls remain reachable at 375 px. Show a dimension summary even when a preview cannot be built. Display an inline explanation beside invalid input. Keep the last valid preview dimmed and labelled **Previous preview**. Enable Import only after the newest build is valid and fits the current work area at 1:1. Do not rescale to fit the bed. If the work area changes mid-dialog, revalidate.

```text
Previous preview
Width (mm) [                     ]
Enter a value from 60 to 200 mm.
[Cancel]                        [Import to Canvas] (disabled)

Discard changes to this design?
[Keep editing]                                  [Discard]
```

Background clicks do nothing. Cancel/Close/Esc leave immediately for untouched state, or ask about changes made since opening. Cancel remains available while building a preview. Ignore results after cancellation. During the short final commit disable repeat import and close. A failed commit returns to the form with all values and Retry. Progress says what is loading. A font failure offers a font change. While an operation takes longer than a few seconds, show stage text or the existing progress tips. Offline with installed/cached assets, no machine or signed-out uses the same form. If the selected remote font cannot load, do not substitute a different outline without confirmation.

### Copy, focus and output

| English | Traditional Chinese |
| --- | --- |
| Coaster Generator / Make a round or square coaster. | 杯墊產生器／製作圓形或方形杯墊。 |
| Nameplate Generator / Fit a name to a plate with optional mounting holes. | 名牌產生器／製作指定尺寸的名牌，可加上安裝孔。 |
| Design preview / Previous preview | 設計預覽／上一次的預覽 |
| Shape / Circle / Rounded square | 形狀／圓形／圓角正方形 |
| Diameter (mm) / Side (mm) / Width (mm) / Height (mm) | 直徑（mm）／邊長（mm）／寬度（mm）／高度（mm） |
| Motif / Leaf / None | 圖案／葉子／無 |
| Text (optional) / Font / Default | 文字（選填）／字型／預設 |
| Name / Studio / Mounting holes / Two holes | 名稱／工作室／安裝孔／兩孔 |
| 4 mm holes, 6 mm from each end | 孔徑 4 mm，孔中心距左右兩端各 6 mm |
| Engrave / Cut / Import to Canvas / Reset to default | 雕刻／切割／匯入至畫布／還原為預設值 |
| Coaster - Engrave / Coaster - Cut | 杯墊 - 雕刻／杯墊 - 切割 |
| Nameplate - Engrave / Nameplate - Cut | 名牌 - 雕刻／名牌 - 切割 |
| Enter a value from %s to %s mm. / Use at most one decimal place. | 請輸入 %s 至 %s mm 的數值。／最多只能輸入一位小數。 |
| Enter a name. / Use one line of up to 40 characters. | 請輸入名稱。／請輸入單行文字，最多 40 個字元。 |
| Shorten the text or increase the size. / Choose a font that contains every character. | 請縮短文字或加大尺寸。／請選擇包含所有字元的字型。 |
| This design exceeds the work area. Reduce its size. | 設計超出工作範圍，請縮小尺寸。 |
| Loading font… / Updating preview… / Importing to canvas… | 正在載入字型⋯／正在更新預覽⋯／正在匯入至畫布⋯ |
| This font is unavailable. Choose another font or retry. | 無法使用此字型，請選擇其他字型或重試。 |
| Couldn't build this preview. / Couldn't import this design. | 無法建立此預覽。／無法匯入此設計。 |
| Discard changes to this design? / Keep editing / Discard | 要捨棄此設計的變更嗎？／繼續編輯／捨棄 |
| Review cut settings / Review settings / Cancel / Retry / Close | 確認切割參數／查看參數／取消／重試／關閉 |

Use the existing `generators.cut_settings_body` message “The cut layers use default settings. Check power and speed for your material.” /「切割圖層使用預設參數。請依材質確認功率與速度。」 Use actual, collision-resolved layer names in the notice. No new material or time claims accompany the design.

Focus the first editable field on open. Label preview with subject, dimensions and operations as text. Use labelled radio groups and unit-bearing field names. Plain Enter in a text field commits input. Activating the Import button starts import. Trap focus in the dialog, suspend canvas shortcuts and keep Esc from dismissing the outer dialog while the IME or a nested confirmation is open. Use polite status on completion, linked errors on blur/submit, and avoid announcing every keystroke. On cancel restore the Generators launcher or Tools menu trigger. On success return focus to the selected canvas artwork/editor and expose the cut notice as a separate reachable action.

### Implementation (2026-12-10)

- Everything new lives in `app/components/dialogs/RecipeGenerator/`: `RecipeGenerator.tsx` (the shared shell on `DraggableModal`, `GeneratorFooter`, `ResetToDefaultButton`), `components/` (preview, fields, font picker), `recipes.ts` (defaults, parsing, dimensions per recipe), `builders/` (paper.js geometry in its own paper project, fontkit lettering, the leaf), `useRecipeStore.ts` (one Zustand store per recipe, 150 ms funnel, revision counter so stale builds never publish), `exportToCanvas.ts` (one batch, rollback) and `open.ts`, which the registry calls to load the rest on demand.
- The leaf is the Element panel's FLUX shape `nature/i_plants-1`, copied as path data into `builders/motifs.ts`.
- Lettering is laid out with the face's own fontkit layout (`builders/text.ts`), so the preview and the import share the same outlines and no DOM measurement is needed. A face is loaded only by its exact postscript name; `getFontOfPostscriptName` falling back to another face counts as unavailable.
- The font picker lists `Default (<resolved family>)` and the families of `requestAvailableFontFamilies()`; picking a family uses its regular face. There is no style picker.
- Layers: engrave `#ff7a45`, cut `#000000`, the stamp generator's colours. The discard question reuses `image_edit_panel.discard` / `keep_editing`, already translated in every language.
- Focus: the first field (the checked shape radio, or the name) is focused after the dialog opens and on a second launch. Returning focus to the launcher on Cancel is left to antd: the drawer row that launched the dialog has already closed.

## Data contracts

- Recipe ID `coaster` or `nameplate`. Coaster values are shape, sizeMm, motif, text and font reference. Nameplate values are widthMm, heightMm, holes (none/pair), text and font reference. Each owns immutable defaults. Input strings in progress remain in form state until validated for a successful import.
- The build returns the recipe revision, resolved dimensions in mm, unfilled closed cutting contours, filled engraving paths, validation state and resolved font. The same result drives preview and import. Stale asynchronous work cannot publish to a closed dialog or a different recipe.
- Use 10 scene units per mm as in `app/svgedit/operations/placeNewContent.ts`. Convert units once, apply a common origin and offset to **all** contours. Bake transforms into path data before passing through `helpers/generator/exportPaths.ts`, which consumes path data, fill and stroke.
- Preflight every required path before mutating the document. `helpers/generator/textToPath.ts` may skip an unresolved text element. An expected nonempty label must yield complete outlines. Reject missing coverage, nonfinite coordinates and zero-area cutting contours.
- Build one undo batch, create unique operation layers via `helpers/layer/layer-helper.ts`/`app/svgedit/layer/layerManager.ts`, engrave before cutting, internal hole contours before the outer boundary. Verify actual job ordering in preview, independent of the panel's visual stack. Use default document settings and identify cut layers for review.
- Publish only after every layer and path has been added and placed. On failure roll back this batch and restore prior selection/current layer. On success select all created objects as a temporary group, remember the recipe values, close and call the existing cut notice. No new persisted data-* attributes, font dependency in the output, account identifier or generator metadata.

## Performance / packaging

Load the recipe shell and its builder on demand. Use small FLUX-owned vector motif data and existing font services. A blank text field skips font work entirely. Coalesce preview rebuilds around a 150 ms quiet interval and discard stale builds. Set a target of a current preview within 300 ms of a settled local input on a representative tablet with the font ready. Measure separately for cold fonts, IME input and first load. No benchmark or offline glyph-coverage claim is established yet.

## Rollout (PR plan)

1. Deliver the coaster end to end, with the shell, default leaf, optional text, both entries, validation, undo, reset and cut review. Ship independently of nameplates. No migration of old generators. **Built 2026-12-10.**
2. Qualify nameplates as a separate recipe. Add mounting-hole geometry, name fitting and localized sample text. Require G2 and the shared G3/G4 checks before showing its entry. **Built 2026-12-10, entry visible**; the G2/G3/G4 browser checks are still to run before release.
3. Review first-time sessions and topic demand before adding further subjects. Ask participants to produce a specified size without coaching, identify cutting versus engraving, then find the settings they would review. Record completion and failures by subject, language and device.

## Open decisions

1. ~~**Which topic gets the first release?** Coaster first or nameplate first. Recommend the coaster because it delivers a complete, font-independent default and tests the shell with fewer geometry dependencies. Ask the community/content owner to compare recent requests and Design Market subject counts, with period, denominator and duplicate rules recorded, before funding a second recipe. These signals have not been verified. Reversing priorities after shell work is modest. Reversing after media, translations and QA is more expensive.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet. Both recipes were built in the same change, the coaster first.
2. ~~**Nameplate launch scope.** A flat plate with optional paired holes, or include free placement, custom fastener diameters and batch names. Recommend the fixed pair. Collect examples of actual mounting needs before expanding. Adding options later is possible without migrating saved projects because output is plain geometry.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet.

## Risks & follow-ups

Still to verify outside unit tests (2026-12-10): the .beam save/reopen measurement and the job order in Path Preview, real-font coverage for CJK and combining-mark names (only Montserrat and fake faces were exercised), the 375/768 px layouts, and the 300 ms preview target. Nominal dimensions describe artwork. Material, kerf and hardware fit vary. Validate the two physical samples with the intended machines and stock before publishing photos or suggesting hardware. Font outlines, tablet latency, real cut order and relative topic demand need verification. The Template catalog can supply ready-made designs for people who do not want to set dimensions. Add a generator for one of those subjects only when users repeatedly change a specific parameter.

## Test plan

| Criteria | Verification |
| --- | --- |
| G1 | Test both shapes at endpoints/defaults, motif only, text only, both and neither, bed too small, invalid decimals and unchanged canvas before Import. Measure .beam reopen bounds and check paths/operations in Path Preview. |
| G2 | Use short, long, accented, CJK, combining and unsupported-glyph names. Measure holes, clearance and lettering at min/max sizes, with holes on/off. Try unavailable font and canceled/failed import between successes. |
| G3 | Exercise drawer, native Tools and web Tools, keyboard/Esc/IME, late font result, default/dirty reset and screen rotation. Run offline after app load and signed out at 375/768/1440 px in en/zh-TW. |
| G4 | Seed existing same-name layers and selection, fail second-layer creation, undo/redo and review after rename/delete. Verify desktop and phone cut notice behavior, native menu enable/disable, 3D dev gate, and smoke all six existing generator entries in their supported modes. |

Unit coverage (2026-12-10), all under `app/components/dialogs/RecipeGenerator/`: geometry of both recipes at defaults and limits in `builders/buildCoaster.spec.ts` / `builders/buildNameplate.spec.ts`; lettering, grapheme limit and missing glyphs with the bundled Montserrat in `builders/text.spec.ts`; font resolution and errors in `builders/buildRecipe.spec.ts`; input parsing in `recipes.spec.ts`; debounce, stale builds, reset and close in `useRecipeStore.spec.ts`; one undo step, layer order, rollback and repeated activation in `exportToCanvas.spec.ts`; the dialog (defaults, errors, work-area check, import, discard, reset, fonts) in `RecipeGenerator.spec.tsx`; remembered settings and second launch in `index.spec.tsx`; registry order, mobile and 3D gating in `Generators/generators.config.spec.tsx`; Tools menu dispatch in `app/actions/beambox/menuActions.spec.ts`.
