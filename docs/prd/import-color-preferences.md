# SVG color rules in Preferences

| Field | Value |
| --- | --- |
| Status | Implemented and tested locally on 2026-12-14 |
| Author | Beam Studio engineering (Codex) |
| Created | 2026-12-14 |
| Target product | Beam Studio desktop and web |
| Owner area | Preferences, SVG import and layer color configurations |
| Related code | `packages/core/src/web/app/components/settings/modal/SettingsContent.tsx`, `packages/core/src/web/app/components/dialogs/LayerColorConfig.tsx`, `packages/core/src/web/app/svgedit/operations/import/appendUseElement.ts` |

## Summary

Add an Import category to Preferences. Reuse the layer color editor and explain exactly when a saved color sets speed, power and passes. Make color editing consistent across Enter and blur, including existing short and RGB keys.

## Background and current state

`app/components/beambox/TopBar/useMenuData.ts` exposes the editor inside the layer menu. `app/actions/dialog-caller.tsx` opens the standalone panel. `selectImportLayer` in `appendUseElement.ts` matches saved rows for new layers. It deliberately preserves reused layers. A replay of the three colors from [#77102](https://flux3dp.zendesk.com/agent/tickets/77102) on HEXA matched the settings, including a stale legacy index. Two independent defects were reproduced in `LayerColorConfig.tsx`. Enter bypasses normalization, and editing an existing row can create duplicates. Reading the first row then conflicts with the last entry in the generated legacy index.

## Goals and non-goals

Make color setup discoverable and keep one editor. Stage changes from Preferences until Apply. Keep standalone Save. Preserve existing layer settings and import choices. No machine profiles, position controls, artwork edits, automatic machining mode changes or new external calls.

## Scenarios

1. A user opens Import to see which color parameters will apply next time.
2. A user edits a mapping, switches categories, then applies or cancels.
3. A user edits a hex or RGB value from the original menu or Preferences.
4. A user imports three colors into a new document or a document that already contains a matching layer.

## Acceptance criteria

1. On web and desktop, open Preferences → Import. With no saved mapping, the page explains how to set one up. Visiting or cancelling does not activate defaults. A saved list shows its actual values. The entry is reachable on narrow screens.
2. Edit a row and confirm. The summary changes. Switching categories and back preserves the draft. Cancelling the inner dialog keeps the previous draft. Cancelling Preferences discards it. Apply persists the map. A failed write uses the normal retry path.
3. In the original color dialog, type a short hex or integer RGB triple and press Enter. Repeat by clicking out. Saving and reopening shows an uppercase six-digit key in both cases. A malformed value or a duplicate cannot replace a different row. Existing ambiguous rows must be corrected or removed before saving. Deleting one row never removes another.
4. Import an RGB SVG by color on HEXA. New red, green and blue layers receive their respective saved speed, power and passes, including old valid shorthand. Reimport after changing the red layer manually. Its values stay unchanged. A source-layer or single-layer import does not apply these mappings.

## Must not change

Paths below are relative to `packages/core/src/web/`.

- `app/components/settings/categories/index.ts` → category imports — add one named export, preserve existing bindings.
- `app/components/settings/modal/constants.tsx` → `SettingsModal.tsx` — preserve existing category order, visibility rules and initial category.
- `app/components/settings/modal/types.ts` → `desktop/SettingsSidebar.tsx` — keep category values and keyboard selection.
- `app/components/settings/modal/types.ts` → `mobile/MobileCategoryTabs.tsx` — preserve mobile categories and Reset.
- `app/components/settings/modal/SettingsContent.tsx` → `SettingsModal.tsx` — existing sections, scrolling, staged edits and Apply/Cancel stay intact.
- `app/components/settings/modal/SettingsContent.tsx` → `mobile/MobileSettingsModal.tsx` — same editor and staging behavior on mobile.
- `app/components/dialogs/LayerColorConfig.tsx` → `app/actions/dialog-caller.tsx` — existing menu still opens directly and Save persists immediately. Reset, Add, Delete and Cancel remain available.
- `app/svgedit/operations/import/appendUseElement.ts` → SVG imports — preserve layer reuse, scale, speed limits, undo grouping and artwork placement.
- `selectImportLayer` → text and bitmap imports — use the same target layer and module rules. Do not create a second layer for a later part.
- `app/lang/*.ts` and `interfaces/ILang.ts` → `useI18n` — additive localized descriptions only.

## Design

The new category explains the distinction between new and existing layers and previews saved rows. An Edit button opens the existing table. Done stages settings through `useSettingStore.setConfig`. The enclosing Apply writes the staged value. The menu keeps its standalone Save. The same parser handles both editing and import matching. An existing full-length key retains priority if a legacy shorthand would conflict. Row identity is separate from editable color values.

## Data contracts

Preserve the `layer-color-config` value in `interfaces/IStorage.d.ts`, with ordered color rows and a compatibility index keyed by canonical color. No automatic writes on opening, no new persisted keys. Retain speed, power, passes, explicit zeros and unmapped layer behavior.

## Performance and packaging

No additional libraries, filesystem operations or network requests. Only the selected category renders its preview. Color matching remains bounded by the saved palette size.

## Rollout

Ship the input fix and the additional entry point with localized strings and tests. Check both import engines and the legacy menu before release.

## Open decisions

1. ~~Include fixture position?~~ Deferred on 2026-12-14 to [machine setup planning](../backlog/svg-fixture-position.md).

## Risks and follow-ups

Legacy profiles can contain conflicting values. Never silently overwrite a configured layer. The source application may emit a different color. A successful sample replay cannot establish the original customer's preference state.

## Test plan

1. Open Preferences with no mapping and with saved rows at desktop and phone widths.
2. Test staging, category changes, inner cancel, outer cancel and Apply with the real settings store.
3. Exercise Enter, blur, shorthand, RGB, invalid and duplicate colors. Verify row identity after edit and delete.
4. Test matching and non-matching rows, stale dictionary indices and reuse. Replay the customer SVG offline and compare actual layer values.
