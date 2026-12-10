# Material picker for layer parameters

| Field | Value |
| --- | --- |
| Status | Partly implemented on branch simon, 2026-12-10 — awaiting product-owner review. Built: rollout steps 1–3 in the app (search and grouping, the two-step picker on the default panel, the phone panel and the object dialog). Not done: a FLUX materials specialist's sign-off of the guided list (every entry in `catalogue.ts` is still proposed), the other 21 languages, the 100 ms measurement on a reference tablet and the five-user formative test. |
| Author | Product design (Codex, UI/UX designer role) |
| Created | 2026-12-10 |
| Target product | Beam Studio desktop, web and mobile web. First guided catalogue for 2D laser layers. |
| Owner area | Layer parameters and presets. Product design would own naming and navigation. A FLUX materials specialist would approve recipe classification and coverage. |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/MaterialPicker/` (the picker, its index, catalogue and styles), `packages/core/src/web/app/constants/presetNames.ts`, `packages/core/src/web/app/constants/presets.ts`, `packages/core/src/web/helpers/presets/preset-helper.ts`, `packages/core/src/web/helpers/layer/layer-config-helper.ts`, `packages/core/src/web/app/components/beambox/RightPanel/ConfigPanel/`, `packages/core/src/web/app/components/dialogs/PresetsManagementPanel/`, `packages/core/src/web/app/components/dialogs/MaterialTestGeneratorPanel/` |
| Source findings | [81-1, material selection](../../uiux_analytics/81-missing-features-and-opportunities.md), [31-1 to 31-14, layer parameters](../../uiux_analytics/31-laser-parameters-and-presets.md), [delivery notes and commits](../../uiux_analytics/00-all-findings.md) |
| External repos | None required. Selection and review use the recipes shipped with Beam Studio. |

## 1. Summary

A teacher holding a 3 mm wood sheet can choose **Wood → 3 mm · Cutting**, see the settings for the document’s machine, and apply them to a named layer. Looking through materials never edits the project. Someone who has saved a recipe under a workshop name can find it under **My presets** without supplying material metadata.

Ship searchable groups first (31-4). Then replace the supported laser layer's flat list with one two-step picker (81-1). Actual parameter values continue to come from the preset system. A material or thickness absent from that system has no suggested substitute.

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
- Exclude automatic material identification, photographs, safety certification, quality guarantees, generated settings, cloud sync, shop links and community recipes. A finish, coating or preparation requirement that cannot be stated accurately is grounds to withhold the guided entry. Existing list access continues.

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

1. **M1 · Choose and inspect.** Make a beamo document, select the outline layer, and open Choose material from its parameter panel. Choose Wood. Select 3 mm · Cutting. Review shows beamo, the layer name, 45%, 5 mm/s and 1 pass. Escape returns to the original values. Reopen and Apply. Only that layer changes. Select the name layer, choose Wood → Engraving, and see “Thickness unspecified” with no invented thickness or required thickness input. Neither operation starts a job.
2. **M2 · Apply once.** Create a Beambox II document with two differently configured layers and select both. Choose the same Wood cut. The review shows **2 layers**, 15%, 15 mm/s and 1 pass. One Apply affects both, one Undo restores each layer's previous numbers **and preset identity**, one Redo restores the new settings. A third layer is unaffected. Switch the document workarea to beamo and reopen the picker. The review offers the beamo values in M1. Ordinary workarea-change rules run independently.
3. **M3 · Bring existing work.** Import preset JSON containing a visible custom name “Friday acrylic”, a hidden built-in and a custom name containing “3mm”. Open an older .beam with a customised layer. Opening, searching and cancelling leave the file clean and history untouched. The custom rows appear under My presets verbatim and accept a preview without a thickness. The hidden built-in is absent from search. Save the selected recipe, reopen the file, and see the same numbers and identity as with the existing preset path. Manually change speed: the layer reads Custom. With an unknown or unavailable old name, the picker never chooses a replacement.
4. **M4 · Touch and staged edits.** At 375 px open Layers → Choose material. Search 木材, pick 3 mm · 切割 and review without sideways scrolling. Back returns to the search and scroll position. In Objects → Parameters on the same device, choose the same row and Use these settings. Only the parent form changes. Parent Cancel discards the staged selection and any other draft edits. Repeat and confirm the parent: one undoable edit. At 768 px verify the same actions using keyboard only. Switching units displays the curated inch label while retaining the same key and values.
5. **M5 · Verify context.** Open Wood 3 mm on Ador 10 W and 20 W laser layers separately. Review speeds are 6 and 8 mm/s respectively. Selecting both modules disables the guided action with a reason. On beamo try the metal diode row with the document add-on off, then with it on and a layer diode off. Each state gives its own reason and allows no write. On HEXA RF 60 W review Wood engraving on layers at base and high DPI: 30% and 14% respectively at 600 mm/s. Show both values with layer names and commit those exact values. A printer, Promark or unsupported document continues through its existing parameter UI.
6. **M6 · No match.** In a beamo document search for an unmatched term, clear it, choose Wood and look for a 4 mm cut. Only catalogued choices are selectable. A missing thickness has an explanation and the desktop laser panel offers Material Test Generator. Opening it discards the picker draft. Cancel the generator and verify the original view, selection and layers return. Confirming a generated chart adds the normal test layers without applying a material choice.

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
| `ConfigPanel/ConfigPanel.tsx` default branch → `RightPanel/LayerPanel.tsx` | Where the picker is not shown (printing, Promark, inner engraving, UV, the new-user tutorial) the preset dropdown keeps its id, label, options, disabled reasons and immediate apply; it gains search and material groups (step 1). The Material Test Generator link stays directly under the preset slot. |

The same regression fixtures exercise the adjacent entry points. Files read but not changed by the build: `ConfigPanel/presetAvailability.ts`, `ConfigPanel/initState.ts`, `ConfigPanel/ParameterTitle.tsx` (`PRESET_TITLE_ID`), `Generators/showMaterialTestGenerator.ts`, `RightPanel/ObjectPanelItem.tsx`, `contexts/DialogContext.tsx`, `helpers/presets/preset-helper.ts`.

- `ConfigPanel/ParameterTitle.tsx` — Manage opens on the current module/preset and refreshes when closed.
- `ConfigPanel/SaveConfigButton.tsx` — single-layer custom saving checks name/key collisions, preserves the parameters, and restores focus.
- `dialogs/PresetsManagementPanel/PresetsManagementPanel.tsx` — preserve reorder, hide/show, import/export, guarded duplication, save and discard semantics. Custom laser entries without module remain accessible.
- `components/Generators/generators.config.tsx` — the existing mode router still opens the 2D or inner-engraving generator with its existing platform visibility.
- `svgedit/operations/import/importBvg.ts` — reopen retains document settings including source-specific reconciliation. The picker introduces no save, load or sanitiser migration.

## 7. Design

### 7.1 Entry and two steps

Built in `RightPanel/MaterialPicker/` (`MaterialPickerTrigger.tsx` in the slot, `MaterialPicker.tsx` the dialog). The picker replaces the list when `useMaterialPickerShown` holds: a laser module on one of the models in `catalogue.ts`, and the new-user tutorial not running. Keep the entry in the existing Preset slot, above Power and Speed, where the result is visible. Keep the panel heading's save and manage icons. The trigger shows the current preset or Custom/Various Presets and the action Choose material. Inside the picker, **Preset list** offers direct access to all ordinarily visible choices, including unclassified entries. It uses the same preview and commit as material browsing. A guided tutorial continues to use the familiar list.

```text
Parameter Settings (Outline)
Preset                              [Save] [Manage]
Wood - 3mm Cutting                 [Choose material]
Material Test Generator
Power                 45 %          Speed    5 mm/s
```

1. **Choose a material.** Use a text list. Official names often differ by finish or substrate and a photograph cannot establish either. Show My presets above Materials when custom entries exist. Search matches localised material, complete preset label, process, metric/curated inch thickness and literal custom name. Trim whitespace, case-fold and normalise Unicode, tolerate “3mm” and “3 mm”. All query terms must match one eligible entry. On a material match show a single material row. Preserve manager order inside groups and order groups by first visible member. Keep custom names verbatim.

```text
Choose material                                  [Close]
beamo  ·  Outline
[Search materials and presets                          ]
My presets
  Friday acrylic                                       >
Materials
  Wood                                                 >
  Acrylic                                              >
                                     [Preset list]
```

2. **Choose thickness and process.** Show only existing combinations. List numeric thicknesses ascending, then rows with unspecified thickness. Show the localised process (including Kiss Cut or Engraving (Diode Laser) as applicable). Selecting a row previews it. With a single eligible option it may be highlighted on entry, but still requires Apply. With several choices select the current exact identity if present, otherwise await an explicit selection. A custom row skips thickness and opens its named review. A thickness-specific match from search narrows the options and Back retains the query.

```text
[Back]  Wood                                      [Close]
beamo  ·  Outline
Thickness and process                Settings to apply
(•) 3 mm  ·  Cutting                 Power          45 %
( ) 5 mm  ·  Cutting                 Speed        5 mm/s
( ) Thickness unspecified            Pass Count        1
    Engraving
Thickness missing? Only published thicknesses are listed.
                                 [Cancel] [Apply to layer]
```

```text
[Back]  My presets                               [Close]
Friday acrylic
Beambox II  ·  2 layers
Settings to apply
Power              <resolved value> %
Speed              <resolved value> mm/s
Pass Count         <resolved count>
                              [Cancel] [Apply to 2 layers]
```

On mobile, stack context → choices → review, then a sticky footer. Controls have at least a 44 px touch target. At tablet widths use two columns only if names and values fit. Keep one scroll area above the footer, scroll the focused choice into view, and reflow on rotation without losing the draft.

```text
[Back]  Wood                [Close]
beamo · Outline
Thickness and process
(•) 3 mm · Cutting
( ) 5 mm · Cutting
( ) Thickness unspecified · Engraving
Settings to apply
Power 45 %    Speed 5 mm/s
Pass Count 1
[Cancel]           [Apply to layer]
```

**Preset list and no-match screens.** Preset list searches the original labels and custom names. Choosing one opens the same named review. Clear search returns to the full list without selecting a row. The test link shown here is available in the default all-laser context only.

```text
[Back]  Preset list              | Choose material
[Search materials and presets  ] | [4 mm wood                 ]
My presets                       | No matches
  Friday acrylic               > | [Clear search]
Materials                        | [Material Test Generator]
  Wood - 3mm Cutting           > | [Preset list]       [Close]
```

**Commit.** Always show resolved power, speed and pass count on a supported laser. Show each additional setting the preset will write, with its existing panel label/unit and any forced default. When layers will receive different values, show “Varies by layer” and an expanded named list for those fields. State current document model/module/watt where applicable. The review describes layer settings. Existing vector caps, high-power warnings, zero-pass notes and export checks continue to describe effective behaviour. On Apply close to the originating panel and refresh the displayed values. In a parent modal the footer says **Use these settings**. The parent remains open with its own Confirm/Cancel.

```text
Parameter Settings                           [Close]
Current Layer   Outline
Preset          Wood - 3mm Cutting  [Choose material]
Power           45 %                Speed     5 mm/s
                                  [Cancel] [Confirm]
```

### 7.2 Empty, unavailable and recovery states

| State | Screen and action |
| --- | --- |
| No current choice | Show Choose material. Entering never selects a replacement for a hidden, deleted, unknown, or custom preset. If no eligible layer is selected, disable the entry with “Select a laser layer.” |
| No results / no published size | Keep search and Clear search available. On detail show the missing-thickness note. Never interpolate or choose a neighbouring size. The default all-laser panel offers the generator at its original location and in the picker's empty result. An empty My presets section is omitted. |
| Mixed selections | Homogeneous eligible modules may differ in values. Identify all targets and resolve each separately. If module, 2D mode or recipe availability conflicts, refuse the whole guided application. Existing per-layer/manual editing remains accessible. |
| Unsupported mode | Keep the existing list wherever the branch renders it. Preserve the absence of a preset control for LayerModule.UV_PRINT. Do not promote custom entries into the guided catalogue as manufactured recommendations. |
| Missing/invalid catalogue mapping | Omit that guided row, keep the original preset list and settings available. Ambiguous prepared/coated materials require classification review. If the derived index fails entirely, show “Material list unavailable.” and Preset list. If the underlying recipe is missing, disable Apply. |
| Duplicate custom identifiers / failed layer write | Disable ambiguous rows and show “Preset names overlap. Open Manage Parameters.” If a commit fails, roll it back and show “Couldn’t apply these settings. Choose again.” Dismiss returns to refreshed choices. |
| Selection/model/module/DPI or preset list changes while open | Invalidate the proposed values, return to the first step with updated context and a short message. If the target disappears, close and focus the parameter region. Revalidate against live state immediately before either staged or immediate commit. Never silently retarget. |
| Loading, offline, signed out, no machine | Use the local catalogue synchronously once layer context is ready. Before then, disable the entry and expose “Reading layer settings…”. Same flow offline in a loaded app and signed out. A document workarea is sufficient. |
| Generator | Offer the link in the current supported **default all-laser** context. Close the picker first. On cancel, focus its launcher. Keep the generator out of the phone and nested object review in v1: chart preview mutates temporary layers. Never suggest a specific recipe from a chart result. |

**Keyboard and assistive technology.** Use a labelled modal with contained focus. Initial focus is search. Tab reaches headings' controls, results and footer. Results are buttons, Enter opens detail. Use a labelled radio group for variants, arrow keys change the preview, Tab reaches Apply. Enter in search never commits a recipe. Escape closes the picker only, including inside a parent modal. Back returns focus to the originating result. Announce result count, context changes, disabled reasons and the selected summary in one polite status. A disabled option exposes its explanation in reading order. The input method editor's Enter confirms composition only.

### 7.3 Copy contract

Existing material, process, power, speed, repeat, module and setting names come from `app/lang/en.ts` and `zh-tw.ts` under `beambox.right_panel.laser_panel`. Example pair: **Wood / 木材**, **Cutting / 切割**, **Engraving / 雕刻**. Reuse localised formatting for percentages, lengths and counts. “Thickness unspecified” means that the published recipe supplies no thickness.

| English | Traditional Chinese |
| --- | --- |
| Choose material / Search materials and presets | 選擇材質 / 搜尋材質與預設 |
| Materials / My presets / Preset list | 材質 / 我的預設 / 預設清單 |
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
| Classification policy | Product design reviews language and search labels. The proposed materials owner approves guided entries by key and applicable context, including any preparation qualifiers. Keep an explicit version-controlled list of reviewed entries (built: `MaterialPicker/catalogue.ts`, `guidedPresetKeys` and `guidedModels`, with `heldOutPresetKeys` giving the reason for each key held out on purpose; status of every entry: proposed, not approved). Start with the well-described wood/acrylic variants after review, expand to the remaining eligible 2D laser rows in reviewed batches. A key like `steel_engraving_spray_engraving` currently resolves to generic Metal / Engraving. Hold it out until the preparation can be labelled accurately. |
| Units | Join on exact numeric mm. `inchLabels` is a display table. Both 0.8 mm and 1 mm map to 1/32″. In inch mode always append the exact mm size, e.g. “1/32″ (0.8 mm)”. Custom names containing units remain literal. The speed preview follows SpeedBlock (mm/s or in/s). |
| Recipe resolution | Intersect reviewed keys with the per-model/per-module visible presets and the diode gate. Evaluate each layer's current DPI, defaults for forced keys, preserved omitted values and speed clamp through the same calculation as apply. Share a pure resolution step with `applyPreset` and the modal payload. A second table of numeric settings would drift. Material thickness selects a recipe only, with no implicit edit to object height, focus, document thickness or path/fill geometry. |
| Persistence and compatibility | Persist only the fields the existing preset pathway writes. No material IDs on SVG groups, new .beam blocks, changes to `presets`, or extension to preset JSON. A legacy untagged custom is always valid in My presets where the ordinary list admits it. Duplicates created in the manager become custom, including fixed values. Unknown metadata is never required by the file reader. |
| Edits and restore | A manual edit keeps today's Custom identity. To restore, choose the desired recipe and Apply, or use Undo. Persistent “edited from” provenance (31-4) would require distinguishing the original recipe across saves, rename, deletion and import. Defer that independent change. |
| Transaction | Picker draft is ephemeral. Validate the complete target set before any write. One immediate batch covers attributes and identity on every target. On failure roll back the batch, re-read the panel and show the existing error surface. Modal writes only on parent confirmation. Opening/cancelling creates zero undo steps and no time-estimate invalidation. |

## 9. Performance / packaging

Ship metadata with the application and build the local index on context/catalogue changes. Filter that index on input. Verify search responds within 100 ms on a reference tablet with 1,000 custom names, recording device and measurement at release. Catalogue review and localisation can ship in an ordinary app update. No runtime network dependency or hardware round trip.

## 10. Rollout (PR plan)

1. **Search and grouping, 31-4.** *Built 2026-12-10 (`MaterialPicker/presetOptions.ts`, `search.ts`).* Ship search in the default laser preset list, grouping visible named presets by existing material metadata and custom names under My presets. Preserve the immediate-selection interaction and guided tutorial. Useful for the present flat-list task while owners review guided classifications.
2. **Two-step review, 81-1.** *Built 2026-12-10 (`MaterialPicker/`, `resolvePresetConfig`, name in the undo batch); the numeric witnesses are unit tests in `review.spec.ts`. The first set is live but unreviewed, see open decision 1.* Ship the first reviewed set on the default panel, beginning with beamo and Beambox II wood/acrylic. Introduce the shared resolver, name-inclusive undo and context guard. Preserve all other entries through Preset list. Verify the numeric witnesses above before enabling each model.
3. **Parity and release.** *Built in the app 2026-12-10: the phone panel item, the object dialog's staged path, coverage of Beambox, Beambox Pro, HEXA, Ador, beamo II and HEXA RF through `guidedModels`, and the guarded beamo diode row. Not done: owner sign-off on coverage, the other 21 languages, the modality tests with real assistive technology.* Extend reviewed coverage to Beambox, Beambox Pro, HEXA, Ador, beamo II and HEXA RF laser variants, including the guarded beamo diode case. Ship the phone panel and deferred object-modal path. Keep unreviewed model/module combinations on the existing preset UI. Complete translations, modality tests and owner sign-off on coverage. Reverting the entry point exposes the earlier list immediately since storage has not migrated.

## 11. Open decisions

1. **Classification ownership.** *Open. The code side of the recommendation is in place: the guided rows come only from the explicit list in `MaterialPicker/catalogue.ts`, so an approver signs off (or trims) that file. No approver has been named and nothing on the list is approved; the proposed first set (wood, plywood, solid wood, acrylic, and the beamo diode metal row of M5) is live on this branch so the flow can be reviewed. Acrylic with film, black/opaque acrylic and the spray-prepared steel preset are held out with their reason in `heldOutPresetKeys`.* A FLUX materials/application owner could sign off recipe identity and preparation with product design owning labels, or design alone could classify from names. Recommend the joint review and a named materials approver before enabling any row. Waiting until release risks relabelling ambiguous materials after people have used them.
2. **Coverage after the first laser release.** *Open; not part of this build.* Invest next in Promark marking-specific review, or in user-authored material tags. Recommend Promark next because its built-ins already have structured marking variants. Validate that priority with five novice tasks and a review of parameter-related support cases. Deferral leaves both workflows on the preset list and postpones the need for a persistent user-tag schema.

## 12. Risks & follow-ups

Imported custom names may look like official materials. Their section and source remain visible throughout review. Unspecified thickness, prepared metal and look-alike marketing fractions need explicit comprehension checks. Physical results, customer demand, ticket volume, actual device latency and assistive-technology behaviour were not verified. Defer recent choices until repeat-use tests show an advantage over My presets. This keeps v1 free of another preference and avoids stale suggestions after a machine change.

## 13. Test plan

Unit coverage on this branch (2026-12-10), all under `RightPanel/MaterialPicker/` unless noted: `MaterialPicker.spec.tsx` (M1–M6 flows, focus, staging, context guard, failure), `review.spec.ts` (numeric witnesses of M1, M2, M5), `materialIndex.spec.ts` (grouping, ordering, custom names, overlaps, inch labels, zh-TW search, catalogue integrity), `pickerContext.spec.ts`, `applyMaterialPreset.spec.ts` (one batch, rollback, cut-with-fill advisory), `MaterialPickerTrigger.spec.tsx`, `useMaterialPickerShown.spec.tsx`, `presetOptions.spec.ts`, `search.spec.ts`, plus `ConfigPanel/ConfigPanel.spec.tsx` and `helpers/layer/layer-config-helper.spec.ts`. The browser, device and assistive-technology checks below are still to be run.

| Acceptance | Fixture and observable check |
| --- | --- |
| M1 | Offline beamo fixture, two layers, close before apply, apply cut then engrave. Compare all resolved attributes to the current preset list, check the one-space Custom case and the cut-with-fill advisory separately. |
| M2 | On Beambox II apply to mixed power, speed and source names. Inspect values and labels after Undo/Redo, counts of history entries, untouched third layer and time estimate. Repeat with selection deleted between preview and Apply. |
| M3 | Open pre-feature files and both JSON import shapes. Use hidden, reordered, duplicate-name, missing-key and untagged presets. Exercise Manage, Save as preset, export/reimport, locale change and .beam round trip. Compare with the branch's normal open/reconciliation and verify browsing adds no diff. |
| M4 | 375/768/1280 px, zh-TW and English, IME input, keyboard and screen reader. Test search by material, preset name and units including the shared inch fraction. Confirm focus return, footer visibility, staged selection plus manual edits, parent Cancel and Confirm. |
| M5 | Ador 10/20 W and 1064, beamo add-on and layer diode flags, beamo II plywood vs solid wood, HEXA RF 30/60/80 W and high DPI. Test changing context in an open picker. Verify Promark UV/inner engraving, ink layers, UV Print and tutorial keep their respective entry points. |
| M6 | Empty search, hidden last variant, missing mapping, 4 mm stock, signed out and disconnected. Confirm test chart preview/cancel and chart insertion have their existing generator history. Measure response with large custom catalogue. |

For the formative test in 81-1, give five first-time users the M1 task and one piece of stock with an unlisted thickness. Record which material, process, layer and recipe they choose before prompting. The proposed release target is at least four of five finding the intended listed recipe unaided, with all five recognising that the unlisted thickness has no recommendation. Report observed task errors alongside the counts.
