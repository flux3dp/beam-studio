# Material picker for layer parameters

| Field | Value |
| --- | --- |
| Status | Partly implemented on branch simon, 2026-12-10; reworked 2026-12-11 to one level with material swatches (rollout step 4) — awaiting product-owner review. Built: rollout steps 1–4 in the app (search and grouping, the picker on the default panel, the phone panel and the object dialog, every preset on the first level with swatches). Not done: a FLUX materials specialist's sign-off of the material swatches and families (open decision 1), confirmation of the swatch photos' source and a look at the 34 generated ones (open decision 5), the other 21 languages, the 100 ms measurement on a reference tablet and the five-user formative test. |
| Author | Product design (Codex, UI/UX designer role) |
| Created | 2026-12-10 |
| Target product | Beam Studio desktop, web and mobile web. First guided catalogue for 2D laser layers. |
| Owner area | Layer parameters and presets. Product design would own naming and navigation. A FLUX materials specialist would approve recipe classification and coverage. |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/MaterialPicker/` (the picker, its index, catalogue, swatches and styles), `packages/core/src/web/assets/img/materials/` (swatch photos, served as `core-img/materials/`), `packages/core/src/web/app/constants/presetNames.ts`, `packages/core/src/web/app/constants/presets.ts`, `packages/core/src/web/helpers/presets/preset-helper.ts`, `packages/core/src/web/helpers/layer/layer-config-helper.ts`, `packages/core/src/web/app/components/beambox/RightPanel/ConfigPanel/`, `packages/core/src/web/app/components/dialogs/PresetsManagementPanel/`, `packages/core/src/web/app/components/dialogs/MaterialTestGeneratorPanel/` |
| Source findings | [81-1, material selection](../../uiux_analytics/81-missing-features-and-opportunities.md), [31-1 to 31-14, layer parameters](../../uiux_analytics/31-laser-parameters-and-presets.md), [delivery notes and commits](../../uiux_analytics/00-all-findings.md) |
| External repos | None required. Selection and review use the recipes shipped with Beam Studio. |

## 1. Summary

A teacher holding a 3 mm wood sheet opens **Choose material**, finds **3 mm · Cutting** under the Wood swatch, sees the settings for the document’s machine beside the list, and applies them to a named layer. Looking through materials never edits the project. Someone who has saved a recipe under a workshop name can find it under **My presets** without supplying material metadata.

Ship searchable groups first (31-4). Then replace the supported laser layer's flat list with one picker (81-1): every visible preset on its first level, grouped under its material's swatch, with the settings of the chosen row beside it (reworked 2026-12-11 from two steps, see open decision 3). Actual parameter values continue to come from the preset system. A material or thickness absent from that system has no suggested substitute.

## 2. Background & current state

Code baseline is `5e5168a7e`; line numbers in this section are at that commit (the build moved some of them, see §6). Paths beginning with `app/`, `helpers/` or `interfaces/` are relative to `packages/core/src/web/`. Short panel paths resolve under `app/components/beambox/RightPanel/`, and the two named management/generator folders are under `app/components/dialogs/`.

| Question | Evidence on this branch |
| --- | --- |
| What already describes a material? | `app/constants/presetNames.ts:5–31` defines material, optional process/detail and optional numeric thickness in mm, plus curated inch fractions. Counting the top-level keys in `presets` with `^  [a-z][a-z0-9_]*:` gives 107; `presetNames` has the same 107 keys (the pattern also matches two lines of its type and its `cut` helper there), including printing and inner engraving. `presetNames.spec.ts` checks that every `presets` key has a name. At the audit's own revision, `git show 658e08fc0:packages/core/src/web/app/constants/presets.ts` also gives 107. The audit quotes 84. Commit `70b1e1bd9` introduced the structured names before the audit. |
| Where do the numbers come from? | `app/constants/presets.ts:8–105` maps key → preset model → layer module → partial configuration. Wood 3 mm has 45% / 5 mm/s on beamo and 15% / 15 mm/s on Beambox II. Ador has separate 10 W and 20 W diode rows. beamo II has distinct **Plywood** and **Solid Wood** keys. These are existing software values. No cut quality was tested here. |
| Which machine? | `helpers/hooks/useWorkarea.ts` reads the document workarea. `helpers/presets/preset-helper.ts:getPresetModel` resolves HEXA RF by document wattage, Promark by laser source and wattage, and inner engraving to its own model. `getPresetsList` omits hidden and incompatible built-ins. It preserves custom entries with a looser rule, excluding a custom printing module when it differs from the requested module. Membership does not certify a user preset for the hardware. |
| What is selected? | `ConfigPanel/ConfigPanel.tsx:201–324,440–515,628–644` looks up a preset by key or name. The desktop list and object modal use Select, the mobile layer panel uses ObjectPanelItem.Select. The handler checks diode availability, previews changes in panel state, clears the estimate, writes immediately outside the object modal, checks cut layers with fills, and services two tutorial steps. |
| What is saved? | `interfaces/ILayerConfig.d.ts:196` defines a partial configuration with optional key, name, module, hide, isDefault and DPI overrides. `helpers/layer/layer-config-helper.ts:50,133,887–980` writes numerical layer attributes and `data-configName` (built-in key or user name). The custom sentinel is one space. `ConfigPanel/SpeedBlock.tsx:172–180` uses it on manual edits. `packages/core/public/js/lib/svgeditor/sanitize.js:198` permits the existing name attribute on groups. |
| Who manages presets? | `helpers/presets/preset-helper.ts:migrateStorage,importPresets,exportPresets` handles local ordering, visibility, modern JSON and the pre-2.4 settings pair. `PresetsManagementPanel/PresetsManagementPanel.tsx:270–336` stages list edits, commits import as a new baseline and calls postPresetChange on save/reset. That helper can reapply a named preset or clear a missing name and clamp speed. Opening the picker must never invoke it. |

The audit's 81-1 is P1, confidence 74, estimated M in the finding. Its tracking row reserves search/grouping for 31-4 and asks for an owner for material classification. The reports do not measure how often a novice chooses a wrong preset. Test that inference before expanding the catalogue.

The 31-* baseline matters to this placement. The tracker records scroll/layout, high-power guidance, field names and range feedback, a mixed-value rail, clearer vector-cap guidance, readable units, the save action and a zero-pass note (31-1/2/5/7/8/9/11/12). The linear slider remains intentional (31-6).

- **31-3, `cfd6d6cd0`**. `ConfigPanel.tsx:353–366,467–479` links the default panel to **Material Test Generator** for an all-laser selection. The link is absent in the mobile and object-modal branches. Parameter help lives alongside the individual blocks.
- **31-4/14, `4a0d22db9`, `30c7d6cf2`, `05fa9e935`**. `ParameterTitle.tsx`, `ConfigPanel.tsx` and the language tables now say **Preset / 預設**, use **雕刻** and give the modal its own title. The default selector still maps a flat list.
- **31-10, `8e26047da` through `f4049457c` as listed in the tracker**. The manager has visibility controls, discard confirmation and Duplicate as custom. Its `handleDuplicate` copies the displayed module's fixed values and drops dynamic DPI overrides. The guarded diode recipe has no duplicate action.
- **31-13, `ba2851672`**. `ConfigPanel/presetAvailability.ts` requires the beamo document add-on and an enabled diode on every selected layer for the diode-only recipe. The reason is visible and the handler rechecks before writing.

## 3. Goals & non-goals

- Find a supported material by its localised name, then a published combination of thickness and process. Make the machine, affected layers and proposed values readable before applying.
- Keep custom names, numbers, list visibility, saved projects and local preset imports usable. Manual editing and the ordinary preset list remain available.
- V1 covers named 2D laser presets on non-Promark document models with approved catalogue entries. Keep printing, UV ink/varnish, special UV Print, Promark marking and 3D inner engraving on their existing controls. Their relevant settings include ink, frequency or point spacing, which a power/speed review alone cannot explain.
- Exclude automatic material identification, ~~photographs~~ (photo swatches are in since 2026-12-11 as a recognition aid beside the name, open decision 4), safety certification, quality guarantees, generated settings, cloud sync, shop links and community recipes. A finish, coating or preparation requirement that cannot be stated accurately is grounds to withhold the guided entry. Existing list access continues.

## 4. Scenarios

| ID | Person and task |
| --- | --- |
| M1 | A teacher prepares an outline and a name on two beamo layers while the machine is off. One is a 3 mm cut, the other is an engraving with no thickness specified in its preset. |
| M2 | A small business applies one recipe to two Beambox II layers. A colleague opens the same design for another machine and must see that machine's values. |
| M3 | An experienced operator brings named presets and an older .beam file to the new version, and sometimes tunes a layer by hand. |
| M4 | A hobbyist uses a tablet or phone, searches in Traditional Chinese, and cancels a staged change in the object's Parameter Settings dialog. |
| M5 | An Ador operator switches modules. A beamo operator lacks the diode add-on. A workshop using HEXA RF has different DPI settings on two layers. |
| M6 | A new owner has stock of a thickness absent from the catalogue and wants to compare settings on a sample. |

## 5. Acceptance criteria

1. **M1 · Choose and inspect.** Make a beamo document, select the outline layer, and open Choose material from its parameter panel. Without any further click the list shows My presets (if any) and every material with its thicknesses and processes, each material under its swatch photo (wood grain for Wood, a clear sheet for Acrylic). Under Wood select 3 mm · Cutting. The settings beside the list show beamo, the layer name, 45%, 5 mm/s and 1 pass. Escape returns to the original values. Reopen: the layer's preset is already selected and its settings shown. Apply. Only that layer changes. Select the name layer, choose Wood → Engraving, and see “Thickness unspecified” with no invented thickness or required thickness input. Neither operation starts a job.
2. **M2 · Apply once.** Create a Beambox II document with two differently configured layers and select both. Choose the same Wood cut. The review shows **2 layers**, 15%, 15 mm/s and 1 pass. One Apply affects both, one Undo restores each layer's previous numbers **and preset identity**, one Redo restores the new settings. A third layer is unaffected. Switch the document workarea to beamo and reopen the picker. The review offers the beamo values in M1. Ordinary workarea-change rules run independently.
3. **M3 · Bring existing work.** Import preset JSON containing a visible custom name “Friday acrylic”, a hidden built-in and a custom name containing “3mm”. Open an older .beam with a customised layer. Opening, searching and cancelling leave the file clean and history untouched. The custom rows appear under My presets verbatim, first in the list, and accept a preview without a thickness. The hidden built-in is absent from the list and from search. Save the selected recipe, reopen the file, and see the same numbers and identity as with the existing preset path. Manually change speed: the layer reads Custom. With an unknown or unavailable old name, the picker never chooses a replacement.
4. **M4 · Touch and staged edits.** At 375 px open Layers → Choose material. Search 木材, pick 3 mm · 切割 and review without sideways scrolling: the list scrolls above the settings, the footer stays in view. Clear the search: the row stays selected. In Objects → Parameters on the same device, choose the same row and Use these settings. Only the parent form changes. Parent Cancel discards the staged selection and any other draft edits. Repeat and confirm the parent: one undoable edit. At 768 px verify the same actions using keyboard only (Down from the search box reaches the list, arrow keys move the selection and preview it, Tab reaches Apply). Switching units displays the curated inch label while retaining the same key and values.
5. **M5 · Verify context.** Open Wood 3 mm on Ador 10 W and 20 W laser layers separately. Review speeds are 6 and 8 mm/s respectively. Selecting both modules disables the guided action with a reason. On beamo try the metal diode row with the document add-on off, then with it on and a layer diode off. Each state gives its own reason and allows no write. On HEXA RF 60 W review Wood engraving on layers at base and high DPI: 30% and 14% respectively at 600 mm/s. Show both values with layer names and commit those exact values. A printer, Promark or unsupported document continues through its existing parameter UI.
6. **M6 · No match.** In a beamo document search for an unmatched term, clear it, and look for a 4 mm cut under Wood. Only published choices are listed. A missing thickness has an explanation and the desktop laser panel offers Material Test Generator. Opening it discards the picker draft. Cancel the generator and verify the original view, selection and layers return. Confirming a generated chart adds the normal test layers without applying a material choice.

## 6. Must not change

The main integration is `ConfigPanel/ConfigPanel.tsx`. Keep the picker, its derived index, presentation and styles together. Reuse the existing list, manager and generator APIs.

| Shared surface → caller | Behaviour to preserve |
| --- | --- |
| ConfigPanel → `RightPanel/LayerPanel.tsx:629` | Default panel writes a single history batch and re-reads selection after undo/redo. The parameter scroll area, labelled preset region, Save and Manage controls, manual fields and test link remain reachable. |
| ConfigPanel → `RightPanel/LayerPanel.tsx:590` | Mobile panel-item edits the current selection directly, retains its module control, and can return focus to the item on close. |
| ConfigPanel → `RightPanel/ObjectPanel.tsx:133` | Object modal reduces to the current layer, stages changes, preserves its move-to-layer path, and only writes when the parent confirms. Opening or cancelling a child preserves earlier parent edits. |
| Preset selection handler → tutorial requirements in `app/constants/tutorial-constants.tsx:200,362` | During either guided wood step keep the existing selector and its highlighted position. Only the correct committed built-in advances the lesson. Searching or dismissing cannot advance it. Built as: the picker is not shown while the new-user tutorial dialog is open (`MaterialPicker/useMaterialPickerShown.ts`), so the whole lesson uses the list; the picker never calls the tutorial. |
| Preset selection handler → `helpers/layer/check-cut-layer-fill.ts` | Cutting and kiss-cut built-ins on a layer containing fills retain the advisory. A custom name ending in “cutting” does not trigger it. |
| `layer-config-helper.ts:applyPreset` → `ConfigPanel.tsx` `handleSelectPresets` | Apply actual defaults, per-layer DPI, clamping and the existing mode-specific writes. Include the name in the same batch as the numbers. ~~Its final name write at line 933 currently omits the batch.~~ Fixed 2026-12-10: the name write joins the batch it is given, so one Undo restores the previous preset name with the numbers (`layer-config-helper.spec.ts`, "writes the preset name in the same undo step"). |
| `layer-config-helper.ts:resolvePresetConfig` (new) → `applyPreset`, `ConfigPanel.tsx` `handleSelectPresets` (staged payload), `MaterialPicker/review.ts` | One calculation of what a preset writes: dpi overrides for the layer's dpi, forced keys defaulted, speed clamped to the workarea, omitted keys left out. `applyPreset` writes the same keys and values in the same order as before; the panel's payload is unchanged for every preset, dpi and module. |
| `applyPreset` → `helpers/layer-module/change-module.ts:135` | Unchanged resolution and confirmation; its batch now also restores the preset name on undo (the name it writes is the one the layer had). |
| `applyPreset` → `helpers/layer-module/change-module.ts:135` | Switching module retains the existing replacement-preset resolution, confirmation and history. |
| `applyPreset` → `layer-config-helper.ts:postPresetChange` | Its built-in and custom reapplication paths pass applyName false. Keep the existing reconciliation on workarea, preset management and source changes. Browsing is read-only. |
| `presetNames.ts` → `helpers/presets/preset-helper.ts:getPresetName` | Existing labels keep their material, operation, optional curated inch label and unknown-key fallback. |
| `presetNames.ts` → `helpers/layer/check-cut-layer-fill.ts:isCutPreset` | Existing process identifiers keep their meaning. |
| `interfaces/ILang.ts` → `app/lang/index.ts` and its locale dictionaries | Add the picker namespace (`material_picker.*`) in every shipped locale. Existing preset keys, interpolation and custom names continue to work. Done for `en.ts` and `zh-tw.ts`; the other 21 locales are left to the translation pass. |
| `ConfigPanel/ConfigPanel.tsx` → `MaterialPicker/MaterialPickerTrigger.tsx` (`currentPreset`, added 2026-12-11) | Read-only: the preset the slot already names (`dropdownValue`) is passed so the trigger can show its material's swatch; undefined for Custom and Various Presets. `dropdownValue`, the label, the options and every handler are unchanged in all three branches (default, panel item, object modal). |
| `ConfigPanel/ConfigPanel.tsx` default branch → `RightPanel/LayerPanel.tsx` | Where the picker is not shown (printing, Promark, inner engraving, UV, the new-user tutorial) the preset dropdown keeps its id, label, options, disabled reasons and immediate apply; it gains search and material groups (step 1). The Material Test Generator link stays directly under the preset slot. |

The same regression fixtures exercise the adjacent entry points. Files read but not changed by the build: `apps/web/webpack.config.js` and `apps/app/webpack.config.js` (they copy `packages/core/src/web/assets/img` to `core-img`, which serves the swatches), `ConfigPanel/presetAvailability.ts`, `ConfigPanel/initState.ts`, `ConfigPanel/ParameterTitle.tsx` (`PRESET_TITLE_ID`), `Generators/showMaterialTestGenerator.ts`, `RightPanel/ObjectPanelItem.tsx`, `contexts/DialogContext.tsx`, `helpers/presets/preset-helper.ts`.

- `ConfigPanel/ParameterTitle.tsx` — Manage opens on the current module/preset and refreshes when closed.
- `ConfigPanel/SaveConfigButton.tsx` — single-layer custom saving checks name/key collisions, preserves the parameters, and restores focus.
- `dialogs/PresetsManagementPanel/PresetsManagementPanel.tsx` — preserve reorder, hide/show, import/export, guarded duplication, save and discard semantics. Custom laser entries without module remain accessible.
- `components/Generators/generators.config.tsx` — the existing mode router still opens the 2D or inner-engraving generator with its existing platform visibility.
- `svgedit/operations/import/importBvg.ts` — reopen retains document settings including source-specific reconciliation. The picker introduces no save, load or sanitiser migration.

## 7. Design

### 7.1 Entry and one list

Built in `RightPanel/MaterialPicker/` (`MaterialPickerTrigger.tsx` in the slot, `MaterialPicker.tsx` the dialog, `MaterialThumbnail.tsx` the swatches). The picker replaces the list when `useMaterialPickerShown` holds: a laser module on one of the models in `catalogue.ts`, and the new-user tutorial not running. Keep the entry in the existing Preset slot, above Power and Speed, where the result is visible. Keep the panel heading's save and manage icons. One button contains the current material’s 24 px swatch, the preset name and a trailing chevron. My presets use the saved-preset tile. Custom and Various Presets use the neutral tile. The button is named Choose material. Hovering or focusing it shows the localized action and full preset name, including when the field truncates the name. On the phone the preset pill carries a 16 px swatch and shares its touch target with the caption. A guided tutorial continues to use the familiar list.

```text
Parameter Settings (Outline)
Preset                              [Save] [Manage]
[ ▦  Wood - 3mm Cutting                          ▾ ]
Material Test Generator
Power                 45 %          Speed    5 mm/s
```

**One level (since 2026-12-11, open decision 3).** The dialog lists every ordinarily visible preset of the document's model and module at once: no material step to drill into and no separate Preset list. Information architecture:

- **Grouping by material.** Material is what the user holds in their hand, so it is the heading: the material's swatch (32 px) and its localised name, sticky while its rows scroll under it. Families (wood, acrylic, metal …) only tint the fallback tiles; a third heading level would make the list deeper without helping the choice.
- **Order.** My presets first when custom entries exist (the user's own recipes are the most likely choice), then materials ordered by their first member in the preset manager's order (so reordering in Manage Parameters still decides), then any built-in without material metadata under "Preset list" (none ship today; `presetNames.spec.ts` requires metadata for every key).
- **Rows.** Inside a material, numeric thicknesses ascending, then rows without a thickness, manager order otherwise. A row says only what the heading does not: the thickness, set in medium weight with tabular figures, then the localised process — “3 mm · Cutting”, “1/8″ (3 mm) · Cutting” in inch mode, “Engraving” where the recipe has no thickness, “Engraving (Diode Laser)”, “Kiss Cut”. A row restates the parts of its preset's own label (`getPresetName` builds “Wood - 3mm Cutting” from the same `presetNames.ts` entry), so the grouping makes no claim the label does not. Two presets of one material with the same thickness and process keep their full labels. Custom rows show the name verbatim. Values are not shown in rows; they would make every row heavy and are one selection away.
- **Material, preset, thickness.** Material is the group, thickness and process name the preset inside it, and the preset is what is applied. Thickness only selects a recipe; it never edits object height, focus or document thickness.
- **Selection and review.** Selecting a row (click, or arrow keys inside the list) shows its settings beside the list: the 48 px swatch, the material name, “3 mm · Cutting” (or “Thickness unspecified · Engraving”, or “My presets” as the source of a custom name), then Settings to apply. The layer's own preset starts selected and scrolled into view. Nothing else is selected for the user, except that a search narrowed to one selectable row selects it; it stays selected when the search is cleared, and still waits for Apply. A selected row the search hides is kept for when it shows again but cannot be applied while hidden.
- **Unavailable rows** stay in place, disabled, with their reason under them (diode add-on, overlapping custom names).

```text
Choose material                                            [Close]
beamo  ·  Outline
[Search materials and presets          ]  ┌───────────────────────────┐
[★] My presets                            │ [▦]  Wood                 │
      Friday acrylic                      │      3 mm · Cutting       │
[▦] Wood                                  │ Settings to apply         │
      3 mm · Cutting                   ✓  │ Power              45 %   │
      5 mm · Cutting                      │ Speed            5 mm/s   │
      Engraving                           │ Pass Count            1   │
[◇] Acrylic                               │ Thickness missing? Only   │
      3 mm · Cutting                      │ published thicknesses …   │
[⬡] Metal                                 └───────────────────────────┘
      Engraving
      Engraving (Diode Laser)
      Enable Diode Laser in Document Settings to use this preset.
                                              [Cancel] [Apply to layer]
```

**Swatches** (`MaterialThumbnail.tsx`, `materialThumbnails.ts`). Every material has a swatch photo (since 2026-12-11; before that only eleven did and the rest showed tiles). Ten come from FLUX Go (Wood, Plywood, Solid Wood, New Zealand MDF, Bamboo, Cork, Black and Opaque Acrylic, Metal and the stainless steels, Cardboard, Cardstock); the other 34 were generated on 2026-12-11 with Codex image generation, each from the same framing prompt with five of the FLUX Go photos attached as style references — one flat sample on a white seamless tabletop, camera 30–40° above, the face filling the top 80–85 % and the near edge across the bottom, soft neutral light from the upper left, no text, marks or props, legible at 32 px — and one line naming the material, so a material that needs a new swatch can get one in the same style. Several materials share a photo where they are the same stock to the eye (304/430 stainless steel and Metal, Canvas Fabric and Canvas). The family tile (wood, acrylic, metal, warm metals, leather, textile, paper, stone, glass, plastic, with a line glyph) is now only the fallback for a photo that fails to load and for a material added later without one. My presets get the app's blue tile. Rounded corners and a hairline inside the edge keep pale swatches from bleeding into the white dialog. Swatches are decorative (`aria-hidden`): the name beside them is the label, which matters most where photos look alike at 32 px (white and grey plastics, clear acrylic and PC, gloss leather and black acrylic). The 160 × 160 JPEGs (under 14 KB each, about 260 KB for all 44; `materialThumbnails.spec.ts` checks size and dimensions) live in `packages/core/src/web/assets/img/materials/`, which both apps copy to `core-img/` like the other raster assets, so they stay out of the JS bundle and load lazily when a row scrolls into view.

On mobile, stack the list above the settings and keep the footer in view: the list is the scroll area, the settings take at most 40% of the screen. Rows have at least a 44 px touch target on a coarse pointer. Reflow on rotation without losing the draft.

**Commit.** Always show resolved power, speed and pass count on a supported laser. Show each additional setting the preset will write, with its existing panel label/unit and any forced default. When layers will receive different values, show “Varies by layer” and an expanded named list for those fields. State current document model/module/watt where applicable. The review describes layer settings. Existing vector caps, high-power warnings, zero-pass notes and export checks continue to describe effective behaviour. On Apply close to the originating panel and refresh the displayed values. In a parent modal the footer says **Use these settings**. The parent remains open with its own Confirm/Cancel.

```text
Parameter Settings                           [Close]
Current Layer   Outline
Preset          [ ▦  Wood - 3mm Cutting           ▾ ]
Power           45 %                Speed     5 mm/s
                                  [Cancel] [Confirm]
```

### 7.2 Empty, unavailable and recovery states

| State | Screen and action |
| --- | --- |
| No current choice | Show Choose material. Entering never selects a replacement for a hidden, deleted, unknown, or custom preset. If no eligible layer is selected, disable the entry with “Select a laser layer.” |
| No results / no published size | Keep search and Clear search available. Beside the list show the missing-thickness note. Never interpolate or choose a neighbouring size. The default all-laser panel offers the generator at its original location and in the picker's empty result. An empty My presets section is omitted. |
| Mixed selections | Homogeneous eligible modules may differ in values. Identify all targets and resolve each separately. If module, 2D mode or recipe availability conflicts, refuse the whole guided application. Existing per-layer/manual editing remains accessible. |
| Unsupported mode | Keep the existing list wherever the branch renders it. Preserve the absence of a preset control for LayerModule.UV_PRINT. Do not promote custom entries into the guided catalogue as manufactured recommendations. |
| Missing/invalid material metadata | A built-in without `presetNames.ts` metadata is listed with its full label under Preset list at the end. Ambiguous prepared/coated materials require classification review. If the derived index fails entirely, show “Material list unavailable.” and every preset in one flat group. If the underlying recipe is missing, disable Apply. |
| Duplicate custom identifiers / failed layer write | Disable ambiguous rows and show “Preset names overlap. Open Manage Parameters.” If a commit fails, roll it back and show “Couldn’t apply these settings. Choose again.” Dismiss returns to refreshed choices. |
| Selection/model/module/DPI or preset list changes while open | Invalidate the proposed values: clear the selection and show the updated context with a short message; choosing again clears it. If the target disappears, close and focus the parameter region. Revalidate against live state immediately before either staged or immediate commit. Never silently retarget. |
| Loading, offline, signed out, no machine | Use the local catalogue synchronously once layer context is ready. Before then, disable the entry and expose “Reading layer settings…”. Same flow offline in a loaded app and signed out. A document workarea is sufficient. |
| Generator | Offer the link in the current supported **default all-laser** context. Close the picker first. On cancel, focus its launcher. Keep the generator out of the phone and nested object review in v1: chart preview mutates temporary layers. Never suggest a specific recipe from a chart result. |

**Keyboard and assistive technology.** Use a labelled modal with contained focus. Initial focus is search. Every row is a native radio of one group (one `name`), its row the label, so arrow keys move through the whole list across materials and preview each row; each material is a `radiogroup` labelled by its heading, and the headings (h3) allow heading navigation. Down from the search box focuses the selected row, or the first row that can be chosen, without choosing it. Tab goes search → list → Cancel/Apply. Enter in search never commits a recipe. Escape closes the picker only, including inside a parent modal. Announce result count, context changes and the selected summary (“Wood · 3 mm · Cutting”) in one polite status. A disabled row stays in the radio group, skipped by the arrow keys, and is described by its reason. The input method editor's Enter confirms composition only. Swatches are hidden from assistive technology.

### 7.3 Copy contract

Existing material, process, power, speed, repeat, module and setting names come from `app/lang/en.ts` and `zh-tw.ts` under `beambox.right_panel.laser_panel`. Example pair: **Wood / 木材**, **Cutting / 切割**, **Engraving / 雕刻**. Reuse localised formatting for percentages, lengths and counts. “Thickness unspecified” means that the published recipe supplies no thickness.

| English | Traditional Chinese |
| --- | --- |
| Choose material / Search materials and presets | 選擇材質 / 搜尋材質與預設 |
| Materials / My presets / Preset list | 材質 / 我的預設 / 預設清單 |
| Choose a preset to see the settings it applies. | 選擇一個預設，即可查看將套用的參數。 |
| Thickness and process / Thickness unspecified | 厚度與加工方式 / 未指定厚度 |
| Settings to apply / Varies by layer | 將套用的參數 / 各圖層不同 |
| Power / Speed / Pass Count | 功率 / 速度 / 執行次數 |
| Apply to layer / Apply to %(count)d layers | 套用至圖層 / 套用至 %(count)d 個圖層 |
| Use these settings / Cancel / Back / Close | 使用這組參數 / 取消 / 返回 / 關閉 |
| Parameter Settings / Current Layer / Confirm | 參數調整 / 目前圖層 / 確認 |
| No matches / Clear search / Material list unavailable. | 找不到符合的項目 / 清除搜尋 / 無法顯示材質清單。 |
| Preset names overlap. Open Manage Parameters. | 預設名稱重複，請開啟「管理參數」。 |
| Couldn’t apply these settings. Choose again. | 無法套用這組參數，請重新選擇。 |
| Thickness missing? Only published thicknesses are listed. | 找不到厚度？清單只顯示已有預設的厚度。 |
| No materials for this setup. / Select a laser layer. | 目前設定沒有可選的材質。 / 請選取雷射圖層。 |
| Select layers with the same laser module. / Reading layer settings… | 請選取使用相同雷射模組的圖層。 / 正在讀取圖層參數… |
| Layer settings changed. Choose again. / %(count)d results | 圖層參數已變更，請重新選擇。 / 共 %(count)d 個結果 |
| Enable Diode Laser in Document Settings to use this preset. | 請先在「文件設定」中開啟「二極體雷射」，才能使用此預設。 |
| Turn on Diode Laser for each selected layer to use this preset. | 請先為每個選取的圖層開啟「二極體雷射」，才能使用此預設。 |
| Material Test Generator / Manage Parameters / Save current settings as a preset | 材質測試產生器 / 管理參數 / 將目前參數另存為預設 |

## 8. Data contracts

| Record or boundary | Contract |
| --- | --- |
| Identity | Built-in reference = existing preset key. Custom reference = exact existing name in the custom collection. Keep these as distinct types in picker memory. Resolve against the current visible list before commit. For imported duplicates or a custom name colliding with a built-in identifier, refuse the ambiguous selection and direct the user to Manage Parameters. |
| Material definition | Use `PresetName.material` as the material ID and translation key, `thicknessMm?: number` as the numeric size, `preset?` as the process/detail ID. Example: `wood_3mm_cutting → { material: 'wood', thicknessMm: 3, preset: 'cutting' }`. Derive groups by joining visible built-in keys to this table. Validate unique variant per material, size and process within each model/module, or require a reviewed distinguishing label. Do not parse display strings, key suffixes or names typed by users. |
| Classification policy | Product design reviews language and search labels. ~~The proposed materials owner approves guided entries by key and applicable context, including any preparation qualifiers. Keep an explicit version-controlled list of reviewed entries (`guidedPresetKeys`, `heldOutPresetKeys`). Hold `steel_engraving_spray_engraving` out until the preparation can be labelled accurately.~~ Since 2026-12-11 (open decision 3) every visible built-in is listed under its `presetNames.ts` material, which only restates its existing label, so there is no guided subset to approve: `catalogue.ts` keeps `guidedModels` only. `steel_engraving_spray_engraving` reads Metal · Engraving exactly as its label “Metal - Engraving” does in the preset list; labelling its spray preparation is a `presetNames.ts`/language change for both. The materials owner now reviews the material → family and swatch mapping in `materialThumbnails.ts` (open decision 1). |
| Units | Join on exact numeric mm. `inchLabels` is a display table. Both 0.8 mm and 1 mm map to 1/32″. In inch mode always append the exact mm size, e.g. “1/32″ (0.8 mm)”. Custom names containing units remain literal. The speed preview follows SpeedBlock (mm/s or in/s). |
| Recipe resolution | Intersect reviewed keys with the per-model/per-module visible presets and the diode gate. Evaluate each layer's current DPI, defaults for forced keys, preserved omitted values and speed clamp through the same calculation as apply. Share a pure resolution step with `applyPreset` and the modal payload. A second table of numeric settings would drift. Material thickness selects a recipe only, with no implicit edit to object height, focus, document thickness or path/fill geometry. |
| Persistence and compatibility | Persist only the fields the existing preset pathway writes. No material IDs on SVG groups, new .beam blocks, changes to `presets`, or extension to preset JSON. A legacy untagged custom is always valid in My presets where the ordinary list admits it. Duplicates created in the manager become custom, including fixed values. Unknown metadata is never required by the file reader. |
| Edits and restore | A manual edit keeps today's Custom identity. To restore, choose the desired recipe and Apply, or use Undo. Persistent “edited from” provenance (31-4) would require distinguishing the original recipe across saves, rename, deletion and import. Defer that independent change. |
| Transaction | Picker draft is ephemeral. Validate the complete target set before any write. One immediate batch covers attributes and identity on every target. On failure roll back the batch, re-read the panel and show the existing error surface. Modal writes only on parent confirmation. Opening/cancelling creates zero undo steps and no time-estimate invalidation. |

## 9. Performance / packaging

Ship metadata with the application and build the local index on context/catalogue changes. Filter that index on input. Verify search responds within 100 ms on a reference tablet with 1,000 custom names, recording device and measurement at release. Catalogue review and localisation can ship in an ordinary app update. No runtime network dependency or hardware round trip.

## 10. Rollout (PR plan)

1. **Search and grouping, 31-4.** *Built 2026-12-10 (`MaterialPicker/presetOptions.ts`, `search.ts`).* Ship search in the default laser preset list, grouping visible named presets by existing material metadata and custom names under My presets. Preserve the immediate-selection interaction and guided tutorial. Useful for the present flat-list task while owners review guided classifications.
2. **Two-step review, 81-1.** *Built 2026-12-10 (`MaterialPicker/`, `resolvePresetConfig`, name in the undo batch); the numeric witnesses are unit tests in `review.spec.ts`. The first set is live but unreviewed, see open decision 1.* Ship the first reviewed set on the default panel, beginning with beamo and Beambox II wood/acrylic. Introduce the shared resolver, name-inclusive undo and context guard. Preserve all other entries through Preset list (superseded by step 4). Verify the numeric witnesses above before enabling each model.
3. **Parity and release.** *Built in the app 2026-12-10: the phone panel item, the object dialog's staged path, coverage of Beambox, Beambox Pro, HEXA, Ador, beamo II and HEXA RF through `guidedModels`, and the guarded beamo diode row. Not done: owner sign-off on coverage, the other 21 languages, the modality tests with real assistive technology.* Extend reviewed coverage to Beambox, Beambox Pro, HEXA, Ador, beamo II and HEXA RF laser variants, including the guarded beamo diode case. Ship the phone panel and deferred object-modal path. Keep unreviewed model/module combinations on the existing preset UI. Complete translations, modality tests and owner sign-off on coverage. Reverting the entry point exposes the earlier list immediately since storage has not migrated.
4. **One level and swatches.** *Built 2026-12-11 (`MaterialPicker.tsx`, `materialIndex.ts`, `MaterialThumbnail.tsx`, `materialThumbnails.ts`, `assets/img/materials/`, `ConfigPanel.tsx` passes `currentPreset`).* Every visible preset on the picker's first level, grouped under its material's swatch, the settings of the selected row beside the list; the material step, the Preset list and Back are gone. Swatches in the list, the review and the trigger. `applyMaterialPreset`, the staged object-modal path, the context guard and the live revalidation before Apply are unchanged. Not done: the swatch source confirmation (open decision 5) and a materials owner's look at the family mapping (open decision 1).

## 11. Open decisions

1. **Classification ownership.** *Open, narrowed 2026-12-11. ~~The guided rows come only from the explicit list in `MaterialPicker/catalogue.ts` (`guidedPresetKeys`), so an approver signs off (or trims) that file; acrylic with film, black/opaque acrylic and the spray-prepared steel preset are held out in `heldOutPresetKeys`.~~ With every preset on the first level (decision 3) there is no guided subset left to approve; what still wants a FLUX materials/application owner is the material → family mapping and which swatch photo stands for which material (`materialThumbnails.ts`), plus any later “recommended” emphasis. No approver has been named.* A FLUX materials/application owner could sign off recipe identity and preparation with product design owning labels, or design alone could classify from names. Recommend the joint review and a named materials approver. Waiting until release risks relabelling ambiguous materials after people have used them.
2. **Coverage after the first laser release.** *Open; not part of this build.* Invest next in Promark marking-specific review, or in user-authored material tags. Recommend Promark next because its built-ins already have structured marking variants. Validate that priority with five novice tasks and a review of parameter-related support cases. Deferral leaves both workflows on the preset list and postpones the need for a persistent user-tag schema.
3. ~~**Two levels: reviewed material rows first, every other preset one level down.** The first screen listed only the guided materials (`guidedPresetKeys`); a material opened a second step of thicknesses and processes, and every other preset waited behind a Preset list button with a named review (§7.1 as built 2026-12-10). The split kept unreviewed presets from looking like manufacturer recommendations.~~ **Decided 2026-12-11: one level.** The product owner found the presets tucked into a second level for no clear reason. Weighed: (a) nothing on the guided list had been reviewed, so the split protected nothing yet; (b) a row only restates its preset's existing label (`getPresetName` composes it from the same `presetNames.ts` entry), and step 1 already groups every built-in by material in the plain dropdown; (c) the split cost a click for the few guided materials and two for the rest, and hid most presets behind a button. Outcome: every visible preset is listed at once under its material, with search, My presets, disabled reasons and the review beside the list (§7.1). Revisit if a materials owner wants to mark recommended recipes: emphasis inside the one list, not a second level.
4. ~~**A text list, no photographs.** §7.1 step 1 (2026-12-10): official names differ by finish or substrate and a photograph cannot establish either; §3 excluded photographs.~~ **Decided 2026-12-11: swatches as a recognition aid.** The name stays the label and the source of truth; the swatch (32 px in the list, 48 px in the review, 24 px on the trigger) only helps the eye find a material. Only photos that show the material exactly or closely are used; a weak match (black ABS, iron, galvanised steel) and every material without a photo get a tinted family tile instead, so a photo never suggests a substrate the preset was not made for. *Amended 2026-12-11:* the product owner asked for a photo on every material; the 34 missing ones were generated to show exactly the named material (black ABS, iron and galvanised steel included), so tiles remain only as the load-failure fallback.
5. **Source and rights of the swatch photos.** *Open.* The ten JPEGs in `assets/img/materials/` come from FLUX Go (`assets/beamgo-materials/`, wired in its `src/beamgo-material-images.ts`), the same company's app; FLUX Go documents no origin or licence for them (its `docs/ASSETS.md` covers only one other image). Confirm FLUX owns or licenses them before release; if not, the tiles alone carry the list (delete the photo map entries in `materialThumbnails.ts`, nothing else changes). The other 34 were generated with Codex image generation on 2026-12-11 (see Swatches) and carry no third-party rights, but nobody from FLUX materials has yet checked that each one shows its material faithfully (finish, colour, film); a wrong one is replaced by regenerating that file alone with the same prompt.

## 12. Risks & follow-ups

Imported custom names may look like official materials. Their section and source remain visible throughout review. A swatch photo could be read as the exact substrate (oak-like board for generic Wood, stainless sheet for Metal); the name stays beside it and weak matches use tiles, but comprehension should be checked with the M1 task. The photos' rights are unconfirmed (decision 5). Unspecified thickness, prepared metal and look-alike marketing fractions need explicit comprehension checks. Physical results, customer demand, ticket volume, actual device latency and assistive-technology behaviour were not verified. Defer recent choices until repeat-use tests show an advantage over My presets. This keeps v1 free of another preference and avoids stale suggestions after a machine change.

## 13. Test plan

Unit coverage on this branch (2026-12-10, one-level list 2026-12-11), all under `RightPanel/MaterialPicker/` unless noted: `MaterialPicker.spec.tsx` (M1–M6 flows on one level, swatches, current-preset preselection, single-match selection, keyboard entry from search, focus, staging, context guard, failure), `review.spec.ts` (numeric witnesses of M1, M2, M5), `materialIndex.spec.ts` (grouping of every built-in, ordering, row labels, duplicates, flat fallback, custom names, overlaps, inch labels, zh-TW search, model coverage), `MaterialThumbnail.spec.tsx` (photo, tile, load failure, tones), `materialThumbnails.spec.ts` (every material has a family and a photo, every photo is bundled, used, 160 × 160 and under 14 KB), `pickerContext.spec.ts`, `applyMaterialPreset.spec.ts` (one batch, rollback, cut-with-fill advisory), `MaterialPickerTrigger.spec.tsx`, `useMaterialPickerShown.spec.tsx`, `presetOptions.spec.ts`, `search.spec.ts`, plus `ConfigPanel/ConfigPanel.spec.tsx` and `helpers/layer/layer-config-helper.spec.ts`. The browser, device and assistive-technology checks below are still to be run.

| Acceptance | Fixture and observable check |
| --- | --- |
| M1 | Offline beamo fixture, two layers, close before apply, apply cut then engrave. Compare all resolved attributes to the current preset list, check the one-space Custom case and the cut-with-fill advisory separately. |
| M2 | On Beambox II apply to mixed power, speed and source names. Inspect values and labels after Undo/Redo, counts of history entries, untouched third layer and time estimate. Repeat with selection deleted between preview and Apply. |
| M3 | Open pre-feature files and both JSON import shapes. Use hidden, reordered, duplicate-name, missing-key and untagged presets. Exercise Manage, Save as preset, export/reimport, locale change and .beam round trip. Compare with the branch's normal open/reconciliation and verify browsing adds no diff. |
| M4 | 375/768/1280 px, zh-TW and English, IME input, keyboard and screen reader. Test search by material, preset name and units including the shared inch fraction. Confirm focus return, footer visibility, staged selection plus manual edits, parent Cancel and Confirm. |
| M5 | Ador 10/20 W and 1064, beamo add-on and layer diode flags, beamo II plywood vs solid wood, HEXA RF 30/60/80 W and high DPI. Test changing context in an open picker. Verify Promark UV/inner engraving, ink layers, UV Print and tutorial keep their respective entry points. |
| M6 | Empty search, hidden last variant, missing mapping, 4 mm stock, signed out and disconnected. Confirm test chart preview/cancel and chart insertion have their existing generator history. Measure response with large custom catalogue. |

For the formative test in 81-1, give five first-time users the M1 task and one piece of stock with an unlisted thickness. Record which material, process, layer and recipe they choose before prompting. The proposed release target is at least four of five finding the intended listed recipe unaided, with all five recognising that the unlisted thickness has no recommendation. Report observed task errors alongside the counts.
