---
name: material-browser
description: Material Browser — the catalog of materials, thickness variants and presets that replaces the legacy laser-config dropdown. Covers the bundled catalog derived from presets.ts, the mapping/curation layer, the flat user-data store, the apply pipeline (layer refs, DPI groups, configName compat), region/unit rules, and the PM CSV update workflow. Use when working on components/dialogs/MaterialBrowser/, constants/material-catalog/, stores/materialStore/, helpers/materials/, helpers/api/material-catalog/, or when applying a material parameter package from PM.
---

# Material Browser

Locations:

- UI: `packages/core/src/web/app/components/dialogs/MaterialBrowser/`
- Bundled catalog + curation: `packages/core/src/web/app/constants/material-catalog/`
- Parameter source of truth: `packages/core/src/web/app/constants/presets.ts` (keys the legacy
  dropdown lists) + `constants/material-catalog/presets.ts` (`materialBrowserPresets`, keys that
  exist only in the browser — never shown in legacy mode). The builder merges both
  (`bundledPresets`) per model scope, and presets.ts wins: a key may sit in both tables for
  different models (`wood_solid_*` / `acrylic_film_*` carry beamo II in presets.ts and the other
  machines in the browser-only table), but one `[key][model]` scope lives in exactly one of them
  (`index.spec.ts` enforces it). When main gains a key the browser table already has, delete the
  overlapping model scopes from the browser table — never let it shadow presets.ts.
- User data store: `packages/core/src/web/app/stores/materialStore/`
- Apply pipeline: `packages/core/src/web/helpers/materials/`
- Catalog cache + selectors: `packages/core/src/web/helpers/api/material-catalog/`
- Schema: `packages/core/src/web/interfaces/IMaterial.d.ts`
- Cloud contract: `docs/material-catalog-api.md` (+ `material-catalog-example.json`). The import seed for
  flux-id is NOT kept here — generate it on demand (step 4 of the CSV workflow) and hand it over.

## Overview

A full-window dialog (`showMaterialBrowser`) where the user picks a **Material** → a
thickness **Variant** → a **Preset**, and applies it to the selected layers. It replaces
`PresetDropdown` + `PresetsManagementPanel` in the layer ConfigPanel, but both modes still
exist behind one gate:

```ts
isMaterialBrowserActive() === checkMaterialBrowser() && globalPreference['use-material-browser']
```

`checkMaterialBrowser` (checkFeature.ts) = dev, `localStorage['dev-material-browser'] === 'true'`
(QA flag on release builds), or — only while `materialBrowserReleased` is `true` — the user's
locale matching an entry of `materialBrowserRegions` (currently `['tw']`, TW+HK). The constant is
`false` until the 2.7.2 preset package is confirmed; flipping it plus the region list is the whole
rollout step. The Preferences region picker (auto + released regions) appears on its own once the
list has more than one entry. Every old-UI/new-UI branch
(`svg-editor.ts`, `MaterialChip.tsx`, `switchPresetDpiGroup`, `initMaterialApply`) goes
through this one helper — never re-derive the gate.

Entry points: `MaterialChip` in the ConfigPanel (`writeLayers: false` for the mobile modal
variant, where Apply only stages config-store values) and the legacy menu path in
`svg-editor.ts`. Every entry point calls `initMaterialBrowser()` (material-apply.ts) first:
it installs the postPresetChange override and, while the gate is on, runs the store
migration. Idempotent, never at import time.

## Data model (IMaterial.d.ts)

| Type | Notes |
|---|---|
| `Material` | `id`, `category` (fixed set: wood/acrylic/leather/metal/plastic/paper/other), `nameKey` (bundled) or `name` (cloud/user), `image`, `regions?`, `tags?`, `shopLinks?`, `variants?`, `presets`. `source` absent = catalog, `'user'` = editable. |
| `MaterialVariant` | Thickness only, **one level, never a Material**. `thicknessNum`/`thicknessDen`/`thicknessUnit` store the marketed fraction exactly (⅛″ = 1/8) — display never converts. |
| `MaterialPreset` | `settings[model][module]` → `PresetValues`. Resolution order `[model][module]` → `[model]['*']` → `['*'][module]` → `['*']['*']` (`resolvePresetSettings`). `variantId?` scopes it to one variant; absent = whole material. `groupId?` links flat per-DPI siblings. `legacyKey` = presets.ts key. |
| `MaterialCatalog` | `{ materials, publishedAt, version }`. Bundled = version 0; any cloud version ≥ 1 supersedes. |
| `MaterialUserData` | Storage key `materials`: `userMaterials` (presets/variants always empty), flat `userPresets[]` / `userVariants[]` (owner = `materialId`), `presetOverrides` (edits on catalog presets = [Customized]), `disabledPresetIds`, `pinnedVariantIds` (catalog variants the user re-added via Add Thickness), `migratedFromPresets`. |

Rules that shape everything else:

- **The catalog is FLAT.** `dpiOverrides` never leave the bundled builder: a presets.ts scope
  with overrides becomes the base preset (declares `dpi: 'medium'`) plus one flat preset per
  higher option (`<key>_high` …), all sharing `groupId = key`. Scopes without overrides
  declare no dpi and leave the layer DPI untouched.
- **One authoritative thickness unit per variant.** The bundled builder emits mm or the
  curated inch fraction depending on the user's default-units; material/variant ids are
  unit-independent so layer refs and favorites survive a unit switch.
- **User content is flat.** Stored user materials never embed presets/variants; a
  material's effective presets/variants = catalog list ∪ flat user lists filtered by
  `materialId`. This is also the REST contract shape.
- **`legacyKey` and `configName` are compat only.** `data-materialId` / `data-presetId`
  on the layer are authoritative (both whitelisted in sanitize.js).

## Bundled catalog (`constants/material-catalog/`)

`getBundledCatalog()` builds the offline catalog from `presets.ts` + `mapping.ts` at first
access (memoized per unit). Parameter values are **never duplicated** in mapping.ts.

- `mapping.ts` — `materialDefs` (id, `nameKey` or a literal `name` — US shop materials carry
  `{ default, 'zh-tw' }` from PM's `name_en` / `name_zh` — image stem, category,
  `regions?`, `description?`, variants with `thicknessMm` + `thicknessInch`: `[num, den]`, or a
  plain number for products sold by decimal inches) and `presetMappings`
  (`key → { materialId, variantId?, nameKey, sourceKey? }`). Every preset-table key must be
  mapped exactly once; every mapping must target an existing material/variant
  (`index.spec.ts` enforces both). A mapping with `sourceKey` is a **copy**: it has no entry in
  the preset tables, the builder reads the source key's scopes and keeps the source as
  `legacyKey` (US shop products PM lists with an existing material's values).
- PM's `glass` / `stone` / `rubber` categories are filed under `other` (no tab for a single
  material), and canvas has one 1 mm variant although PM lists its UV cut as 0.8 mm (both carry
  the same 1/32″ label).
- PM's `wood_plywood` (beamo II only) is merged into `wood`, shown as Plywood: the two key
  families cover disjoint machines, so one material keeps beamo II files resolvable elsewhere.
- Material ids are PM's `material_id`s, which for most materials are the keys of main's
  `laser_panel.dropdown.materials`. PM's `parent_material_id` is NOT modelled: a child (hinoki
  under solid wood, black acrylic under acrylic) is its own material, and a variant stays thickness only.
- BeamGo (`fbg1_10` / `fbg1_20`) is not a PM package: its presets are the typed table in
  `beamgo-presets.ts`, spread into presets.ts. Each row carries a `materialId` from `materialDefs`
  (an existing material where one fits, else a BeamGo-only one), and `beamGoMappings` (mapping.ts)
  derives one mapping per key from it: engraving presets apply to the whole material, and the one
  cut is plywood 3 mm. Their `nameKey` is the BeamGo mode (`line` / `fill`), which
  `getPresetDisplayName` reads from `lang.beamgo`; the cut uses `cutting`. A new BeamGo material
  needs a `materialDefs` entry with a `nameKey` and its name in every language file under
  `material_browser.catalog.materials` (the legacy dropdown shows the same name).
- `constants.ts` — `MATERIAL_CATEGORIES`, `CATEGORY_COLORS`, `MY_MATERIALS_ID`
  (`'user_bucket'`), `RECENTS_LIMIT`.
- Names resolve through i18n. Materials: `beambox.material_browser.catalog.materials.<nameKey>`,
  else the legacy dropdown's `laser_panel.dropdown.materials.<nameKey>` — the catalog block
  only holds the materials the dropdown does not name. Presets: the operation
  (`cutting`, `engraving`, `printing`, `marking`, …) under `laser_panel.dropdown.presets`.
  US shop materials carry PM's English `name` and are not translated.
- Regions: CSV "TW+US" = omit `regions` (global — keeps EU/JP visible, deliberate);
  US-only = `['us']`; TW-only = `['tw']`. `getMaterialRegion()` maps the user's region;
  `getVisibleMaterials` hides region-gated materials, and the browser's `visibleMaterials`
  memo (index.tsx) additionally hides catalog materials with no preset for the current
  model/module — user materials are exempt. Display-only materials (no presets at all)
  therefore stay dormant in mapping/i18n/seed until presets ship.
- Images: `image: '<stem>'` → `core-img/material-catalog/<stem>.jpg`, bundled under
  `assets/img/material-catalog/` at ≤640px **square** (contract §5: 1:1 thumb + hero).
  Resize with `sips -Z 640 -s format jpeg -s formatOptions 80`; center-crop
  non-square sources first (`sips -c H W`).
- Inch fractions are **curated marketing labels**, not conversions: 2mm = 1/16″, 3mm = ⅛″,
  5mm = 3/16″, 6mm = ¼″ (the shop sells ¼″ sheets as 6mm), 7mm = 9/32″ (nearest 32nd,
  keeps it distinct from 6mm), 8mm = 5/16″, 10mm = ⅜″. Keep labels unique within a
  material. `inchDisplay` (`helpers/api/material-catalog/thickness.ts`) renders any reduced fraction
  typographically (precomposed glyph or super/subscript digits), so unusual denominators
  are fine to use.
- **Variants ARE filtered by machine** (`getVisibleVariants`, 2026-09-11): a catalog variant
  is listed only when a preset scoped to it resolves for the current model/module, or when
  the user pinned it; user-added variants always show. Every list in the browser (thickness
  Segmented, card badge, the three variant pickers) uses it. Add Thickness with a value
  matching a hidden catalog variant **pins** it (`pinVariant`) instead of warning
  "exists"; the delete icon shows for user variants and for pinned catalog variants only
  while the pin is the sole reason they are listed. `deleteVariant` on a pinned id drops the
  pin and cascades the user presets scoped to it, same as for a user variant.

## User data store (`stores/materialStore/`)

Zustand store persisting three storage keys: `materials` (MaterialUserData),
`material-favorites` (material ids), `material-recents` (`{ materialId, presetId, timestamp }`,
capped at `RECENTS_LIMIT`). The legacy `presets` key is **never written** by new code
(tests enforce). `initMaterialStore()` (called via `initMaterialBrowser()`) runs the one-way idempotent migration
(`migration.ts: convertLegacyPresets`) — legacy user presets become `origin: 'user'` presets
on the "My Materials" bucket (`ensureBucket()`), legacy hidden defaults become
`disabledPresetIds` (ids = presets.ts keys, plus the key's flat per-DPI siblings: one legacy
entry is several catalog presets). A legacy laser preset is filed under module `'*'`, a
printing one under its own module.

**Storage is the source of truth.** A `useStorageStore` subscription reloads the whole store on
every write of the three keys, whoever wrote it: this tab, another desktop tab
(`TabEvents.StorageValueChanged`), or another browser tab on the web (a `window` `storage`
listener in `index.ts` feeds those three keys into the storage store; the web has no main
process to relay them). Two consequences for any new action:

- Write storage before touching memory when one action changes several keys (`deleteMaterial`
  writes favorites and recents first), or the first write's resync wipes the pending edits.
- A write the storage refuses (web quota) is rolled back to the stored state and reported
  (`storage_full`); never leave memory ahead of storage.

**Anything "per preset" must think per DPI group.** The catalog is flat, so hide, name, copy
and migrate operate on every preset sharing the `groupId`, not on one id.

Actions take ids, not objects: `addPreset(materialId, preset)`, `updatePreset(presetId,
scope, moduleKey, values)` (user preset → replaced in the flat list; catalog preset →
`presetOverrides` overlay, `restorePreset` deletes it), `movePreset(presetId, targetMaterialId,
targetVariantId?)` (id unchanged so layer refs stay valid; same material + same scope is a
no-op, any other move re-appends at the end), `pinVariant(variantId)` (catalog ids only),
`deleteVariant` cascades scoped user presets and drops the pin,
`duplicateMaterial(source, name?)` copies a material into a user one **as the user sees it**:
the `presetOverrides` overlay is merged into the copied settings, an edited name and the
disabled state follow, and per-DPI siblings get the " - N DPI" suffix the browser shows.
`updatePreset` on a user preset merges into the cell the context resolves from; a value passed
as `undefined` removes the key (the editor sends that for a cleared field). On a catalog preset
it replaces the overlay cell, and a `name` is sent only for a real rename — storing the shown
name would freeze its language and DPI suffix.

`getExportData`/`importData` back `material-import-export.ts`
(`{ type: 'flux-material-library', version: 1, … }`). An imported file is persisted as is, so
`validateMaterialLibrary.ts: isMaterialLibrary` checks its shape first and a rejected or
unreadable file is reported (`import_failed`) with nothing written; extend the validator
whenever a field is added that the UI reads without checking. `importData` remaps colliding
ids and merges `presetOverrides` per preset, scope and module (`utils.ts: mergeSettings`), the
file winning key by key.

## Apply pipeline (`helpers/materials/material-apply.ts`)

1. `applyMaterialPreset(material, preset, { layers, batchCmd })` — per layer: resolve
   values for the workarea's `PresetModel` + the layer module (`resolveWithOverlay` = the pure
   `resolvePresetValues` from material-catalog utils bound to the store's `presetOverrides`),
   write `dpi` if declared, call the legacy `applyPreset` with
   `toLegacyPreset(...)` (keeps forced keys / speed clamping / configName), then write
   `data-materialId` + `data-presetId`. Pushes a recent and fires the preset tutorial hook.
   `stageMaterialPreset(material, preset, values, module)` is the mobile-modal flavor: same
   payload (forced keys, speed clamp) staged in the config store only.
2. `resolveMaterialRef({ presetId, configName })` — presetId first (user presets, then
   `materialCatalogCache.findPresetById`), then configName against catalog `legacyKey`s and
   user preset names. Null = Manual. **Never delete or rename a presets.ts key** — legacy mode
   and saved files depend on it; a key that no longer fits the catalog gets its own
   `presetMappings` entry (with a distinct `nameKey` if it shares a material, e.g.
   `canvas_fabric_printing` → Canvas / `printing_fabric`).
3. `switchPresetDpiGroup(layer, newDpi)` — when the layer DPI changes and the applied preset
   has a `groupId`, switch refs to the sibling declaring that dpi and apply only the keys
   that differ (manual tweaks on agreed keys survive). Called by `DpiBlock`, `sideEffects.ts`
   and the mobile modal's `onSave`.
4. `refreshLayerMaterialPreset(layer, { batchCmd })` — the ONE place a layer's preset is
   re-resolved after its context changed (machine, module, laser source). Returns whether the
   layer still has a preset:
   - hand-edited layer (`configName === CUSTOM_PRESET_CONSTANT`, written by every ConfigPanel
     block) → refs cleared, values kept: Manual. Re-applying would overwrite the user's edits
     with values for another machine.
   - otherwise `pickDpiGroupMember` picks, within the preset's DPI group, the member that
     resolves for the new context and declares the layer's dpi (else the `medium` base, else
     any), and applies it; none → refs cleared.
   `postMaterialPresetChange` (machine change) and `change-module.ts` (module change, gate on)
   both call it. Do not add a second re-apply path: the review bugs A1–A7 were all two paths
   disagreeing about when a ref is stale.
5. `postMaterialPresetChange` replaces the legacy postPresetChange body via
   `setPostPresetChangeOverride` (registered by `initMaterialApply()` while the gate is on).
   The legacy body would destroy the new refs if it ran in new mode.

Refs and legacy mode: the legacy `applyPreset` (with `applyName`) and the legacy dropdown clear
`materialId` / `presetId`, so a layer never keeps a ref that disagrees with its `configName`.
A user material's presets live in the store's flat list, not in `material.presets` — anything
walking "the material's presets" (as `pickDpiGroupMember` does) must union both.

`applyPresetRow.ts` (browser Apply, desktop and mobile) is where the legacy dropdown's side
effects are mirrored: the cut-preset fill warning (`isCutPreset` also knows browser-only keys
through `presetMappings`) and clearing the time estimate. A side effect added to the legacy
dropdown belongs here too.

`useAppliedMaterial` (ConfigPanel) derives the chip state from the config store: applied
material/preset/variant, mixed multi-selection, and the "modified" dot when live parameters
diverge from the preset. Numbers are compared with a tolerance, and on Promark UV a frequency
stored next to a power is ignored: apply derives one from the other (`uvPowerFrequency.ts`),
so `===` flagged a freshly applied preset.

## Catalog cache (`helpers/api/material-catalog/materialCatalogCache.ts`)

In-memory only (web localStorage quota). `getCatalog()` resolves immediately from
cache/bundle and fetches in the background; `getCatalogSync()` for the apply pipeline;
`refresh()` on browser open (silent failure). `CLOUD_CATALOG_ENABLED = false` until flux-id
ships `GET /api/beam-studio/material-catalog/`. Emits on `materialCatalogEventEmitter`.

Selectors (`selectors.ts`): `getVisibleMaterials`, `getMaterialsByCategory`, `searchMaterials`
(name, tags, translated category), `getSortedVariants(material, userVariants)` (every
variant, mm before inch, then by resolved thickness — duplicate checks and ref lookups),
`getVisibleVariants(material, model, module, userData)` (the machine-filtered subset the UI
lists; `VariantUserData` = the user-data fields it reads), `getPresetsForContext(material,
model, module, userData, variantId?)` → `ResolvedPresetRow[]` (`state: 'default' |
'customized' | 'user'`, per-DPI catalog presets get a " - N DPI" suffix in the browser only).

## UI structure

- `index.tsx` — layout: `ControlBar` (search, Add Material, import/export), `CategoryTabs`
  (categories + favorites/recents/"result"), `CatalogGrid` of `MaterialCard`s, or
  `MaterialDetail` when `detailMaterialId` is set.
- `MaterialDetail/` — hero (cover, tags, shop link, edit/duplicate/delete), thickness
  `Segmented` in a horizontally scrolling wrapper (`.variant-scroll`), preset list of
  `PresetRow`s with Apply / edit / disable / restore / move.
- `editors/` — `MaterialEditorModal`, `PresetEditorModal` (retarget to a variant or the
  whole material), `AddPresetFromLayerModal`, `AddVariantModal`, `MovePresetModal`,
  `ThicknessInput`; `editors/index.tsx` owns the modal openers (`showAddPresetFromLayer`,
  `showMaterialEditorModal`), while `show.tsx` at the folder root owns `showMaterialBrowser`
  so nothing under `editors/` imports the dialog upward. Add-from-layer and Move both offer
  a Thickness scope ('-' = whole material) via `utils/materialTargetOptions.ts`
  (`getMaterialTargetOptions` / `getVariantTargetOptions(material, model, module, userData)` /
  `findTargetMaterial`; target materials are region-filtered like the grid, or a preset could
  be filed where it is never listed); `showMovePresetModal(presetId, { model, module })` carries the
  machine context so the picker lists visible variants only.
- Editor rules that are easy to break: `PresetEditorModal` stores speed in mm/s but shows the
  user's unit (an untouched field keeps the stored value, a rounded round trip would drift it),
  and on Promark UV links power and frequency like the layer panel, since power wins on apply.
  `AddPresetFromLayerModal` captures complete values (`utils/captureLayerValues.ts`) and tags
  only the selected layers whose values match what was saved.
- `useMaterialBrowserStore.ts` — dialog-local state (activeTab, query, detailMaterialId,
  selectedVariantId, module, writeLayers, presetEditor). `reset(init)` on every open,
  seeded from the current layer's ref (R2: open focused on the applied material).
- `utils/` — `materialTargetOptions` (above), `getCoverStyle`/`fileToCoverDataUrl` (image or
  `coverColor`/category fallback),
  `getPresetDisplayParams` (parameter pills; speed follows default-units like SpeedBlock —
  in/s with 2 decimals under inches, other lengths stay mm like their ConfigPanel blocks).

## Applying a PM parameter package (CSV)

Since v5.4 PM ships `materials.csv` (one row per material: id, names, category, image, tags,
`parent_material_id`, region, `beam_studio_material_key`) and `presets.csv` (one row per
`preset_key + model + module`: material, operation, thickness mm + inch label, values,
`dpi_*_power`, `extra_params` JSON, `note`), plus an `images/` folder and a sources/licence
CSV. The package is the WHOLE catalog: a material, key or model scope it does not list is
removed — except keys and scopes that `main` has in `presets.ts`, which are never deleted here.
`jpp_<material>__<key>` rows are copies (`sourceKey`), not new values; check they equal the
source rows. Older packages were one flat CSV with a `status` and a `source` column. Workflow:

1. Dump `presets.ts` to JSON with a throwaway spec (`jest.unmock('@core/app/constants/presets')`,
   `fs.writeFileSync(JSON.stringify(presets))`), then diff every CSV row against
   `[preset_key][model][LayerModule value]` — don't trust the `status` column, rows marked
   `new` may already be in. Module names map to `LayerModule` numbers (`LASER_UNIVERSAL`
   = 15, 10W diode = 1, 20W diode = 2, 1064 = 4, PRINTER = 5, PRINTER_4C = 7).
2. `repeat = 1` in the CSV is the default — don't write it. `status = no_preset` rows are
   display-only materials (kept in mapping/i18n, hidden until presets exist).
3. New `preset_key`s: add to `material-catalog/presets.ts` (browser-only — legacy mode has no
   dropdown label for them), `presetMappings`, and (if a new material) a `materialDefs` entry +
   `en.ts`/`zh-tw.ts` names. New thicknesses = new variants. Value or scope changes to keys
   already in presets.ts stay in presets.ts and reach legacy mode too.
4. Run `material-catalog` specs (`index.spec.ts` diffs the mapping against both real preset tables; the
   builder-shape snapshot in `shape.spec.ts` uses a fixed 3-key fixture and should NOT change).
   If flux-id needs a fresh import seed, generate it
   from the real builder (throwaway spec calling `getBundledCatalog()` in mm mode, strip
   `image` — the seed never carries images) and copy it to
   `flux-id/fluxid/apps/beam_studio/tests/fixtures/material-catalog-seed.json`; it is not
   committed in this repo.
5. Check the CSV `image_filename` column for `MISSING`, and bundle any new photos.

Retiring or renaming a presets.ts key is **not** part of this: it touches
`legacyKeyAliases`, `constants/presetNames.ts`, and saved files that reference the key.

## Tests

- `constants/material-catalog/index.spec.ts` — mapping completeness + builder rules against the
  real presets.ts (mm + inch-mode variant checks); `shape.spec.ts` — output-shape snapshot on a
  3-key mocked preset set (stable across PM packages).
- `stores/materialStore/index.spec.ts` — actions, migration, never-writes-`presets`, resync on
  every storage write, quota rollback, the web `storage` event.
- `helpers/materials/validateMaterialLibrary.spec.ts` — one case per way a file can be malformed.
- `helpers/materials/material-apply.spec.ts`, `helpers/api/material-catalog/*.spec.ts`
  (selectors, cache, utils, thickness), `useAppliedMaterial.spec.ts`,
  `MaterialCard.spec.tsx`, `MaterialDetail/PresetRow.spec.tsx`.
- Central mocks: `checkFeature` mock returns `checkMaterialBrowser() === false` so legacy
  specs run the old UI; `globalPreferenceStore` mock carries `use-material-browser`;
  `__mocks__/@core/helpers/locale-helper.ts` stubs the ESM-only bcp-47 import.

## Related

- Decision/history log: memory `material-browser-feature.md` (this skill is the
  architecture doc; keep decisions there).
- Cross-repo: flux-id owns the cloud endpoint and admin; `docs/material-catalog-api.md`
  is the contract, `material-catalog-example.json` the shared fixture.
