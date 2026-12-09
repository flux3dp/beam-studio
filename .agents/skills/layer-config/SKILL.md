---
name: layer-config
description: Layer parameters — the per-layer `data-*` config, the ConfigPanel blocks that edit it, and the side effects one parameter has on another. Use when adding or changing a layer parameter, writing or reviewing a ConfigPanel block (multi-layer writes, the default / modal / panel-item UI types), or adding a side effect.
---

# Layer config

A layer parameter is a `data-*` attribute on the layer `<g>`. The attributes are the source of
truth; `useConfigPanelStore` is only the panel's view of the selected layers, each key as
`{ value, hasMultiValue }`, re-read from the layers by `initState()`.

- `packages/core/src/web/helpers/layer/layer-config-helper.ts` — `attributeMap`, `baseConfig`
  defaults, the key lists, `getData` / `writeDataLayer`, `getMultiSelectData`
- `packages/core/src/web/interfaces/ILayerConfig.d.ts` — `ConfigKeyTypeMap`
- `packages/core/src/web/app/components/beambox/RightPanel/ConfigPanel/` — `ConfigPanel.tsx`
  (the three UI types, `onSave`), one block per parameter, `sideEffects.ts`, `initState.ts`
- `packages/core/src/web/app/svgedit/text/paramsLabel.ts` — which keys a params label offers

## The three UI types

Every block takes `type` and is mounted three ways. A block is done only when all three work.

| `type` | Where | Writes |
|---|---|---|
| `default` | right panel | to the layers at once |
| `panel-item` | mobile `LayerPanel` | to the layers at once, in a popover or `ObjectPanelItem` |
| `modal` | `ObjectPanel` → `dialogCaller` `'config-panel'` | **deferred**: `change()` only, the layers are written by `ConfigPanel.onSave` |

The shape every handler follows (`PowerBlock`, `DpiBlock`):

```ts
change({ key: value });           // panel state, all three types
if (type !== 'modal') {           // layers, default and panel-item only
  const batchCmd = new history.BatchCommand('Change key');
  layerManager.getSelectedLayers().forEach((name) => { /* writeDataLayer(..., { batchCmd }) */ });
  batchCmd.onAfter = initState;   // undo / redo re-reads the panel
  undoManager.addCommandToHistory(batchCmd);
}
```

- A block that writes without the `type !== 'modal'` guard changes the layer while the modal is
  open, and Cancel no longer cancels. Blocks that started dev-only tend to lack `type` altogether;
  give them one before showing them outside `DevBlock`.
- In `modal`, the panel shows only what is in the store. A value derived from the edit goes into
  the same `change()` payload (`PowerBlock` adds `frequency`), so the modal displays it and
  `onSave` writes it like any other changed key.
- `modal` is single-layer (`ConfigPanel` collapses the selection). `default` and `panel-item` are
  multi-layer.

## Writing to several layers

A block's handler writes to **every** selected layer, so a block must be correct for each of them,
not just for the one whose value the panel shows.

- `getMultiSelectData` merges the selection into one value: a boolean is `true` if any layer has
  it, `height` is the max, `diode` is on if any is on, everything else is the current layer's.
  `hasMultiValue` says the layers disagree.
- So a block shown because of a merged value (`highQuality.value` is true when one of three layers
  has it) is also editing the layers that do not qualify. Decide per layer inside the write loop,
  or hide the block while the gating key `hasMultiValue`.
- A value that depends on the layer's own data (speed, module, frequency) is computed per layer in
  the loop with `getData(layer, …)`, never once from the panel state. The panel may show the
  current layer's result, or nothing when the inputs `hasMultiValue`.
- One `BatchCommand` for the whole edit, side effects included: one undo step.
- After a write that changed keys the handler did not `change()`, refresh the panel: `initState()`,
  or `update({ key: getMultiSelectData(…) })` for a single key.

## Side effects

A side effect is a write to another key caused by an edit (dpi rewrites preset values, power
clears `minPower`, fullcolor repaints, high quality clears its overrides). It lives in
`sideEffects.ts` and has to reach the layer in both write paths: the block's per-layer loop for
`default` / `panel-item`, and `onSave` for `modal`. Two ways to cover the modal:

- **Changes function** (preferred when the inputs are in the panel state): a pure
  `get…Changes(…, context) => Partial<ConfigKeyTypeMap>`, plus an `apply…(layer, …, batchCmd)` that
  builds the context from the layer and writes the changes. The modal handler passes the result to
  `change()`; `onSave` then writes it like any edit and the modal shows it before Save. One rule,
  both paths (`getHighQualityChanges`, `getBacklashOverrideChanges`).
- **Replay in `onSave`**, for each key in `changedKeys`, when the effect needs what is on the layer
  before the edit (`applyDpiOverrides` reads the old dpi and preset). Order matters: effects that
  set defaults run before the `changedKeys` writes so the user's own edits win; cleanups
  (`clearMinPower`) run after.

A side effect wired into the block only silently does nothing when the parameter is edited in the
modal.

When a control is shown only while another key is on, its value keeps applying after it is hidden
— the backends read each attribute on its own. The side effect that hides it also resets it.

## Backend-picked values with a user override

When the backends pick a value themselves (by model, speed, module) and the user may override it,
store a boolean `<key>Override` next to the value instead of reusing 0 as "auto" — unless 0 is
outside the value's range (laser frequency: 0 = machine default). `OverrideBlock` is the UI: a
switch with a `?` tooltip, the automatic value as a caption while off, the input while on, hidden
for a selection that disagrees on the switch. Turning it on starts from the automatic value, off
resets the value. `Backlash` and `MinPadding` are built on it. The automatic value shown in the
frontend copies the backend table (`getHighQualityBacklash`); keep the three copies in sync.

For beamo II the resulting numbers — acceleration, backlash and min padding per add-on, speed and
Detailed Engraving state — are tabulated in `docs/fbm2-engraving-defaults.zh-TW.md` for the people
who test and tune them. Any change to those defaults, in either backend or in `sideEffects.ts`,
updates that file in the same PR.

## Adding a parameter

1. `ILayerConfig.d.ts`: the type. `layer-config-helper.ts`: `attributeMap` (`data-<name>`),
   `baseConfig` default, and each list it belongs to — `booleanConfig` (stored as `'1'`; a
   `false` default removes the attribute), `timeRelatedConfigs` (invalidates the time estimate),
   `presetRelatedConfigs` (an edit switches the preset to custom), the per-module key lists if
   presets carry it.
2. `packages/core/public/js/lib/svgeditor/sanitize.js`, the `g` list. Without it the attribute
   works in the session and is stripped when the file is reopened.
3. `paramsLabel.ts`: a unit in `configUnitMap`, and the key in whichever of
   `getAdvancedBlockKeys` / `getDevBlockKeys` / `getRecommendedConfigKeys` mirrors where the block
   is rendered. These functions repeat the render conditions of `AdvancedBlock` / `DevBlock` /
   `ConfigPanel`; change both together. The result is then intersected with `getAllConfigKeys`,
   which drops `devKeys` outside dev mode: a key that leaves `DevBlock` also leaves `devKeys`.
4. The block, following the handler shape above. `NumberBlock` already handles the three types,
   multi-layer writes, preset and time-estimate bookkeeping; a hand-written block (a switch, a
   select) does each of those itself.
5. The backends, both: `../fluxclient-dev/fluxclient/toolpath/svgeditor_factory.py` (the
   `(name, 'data-…', type, default)` table) and `../swiftray/src/parser/my_qsvg_handler_qt6.cpp`
   (`getAttr`). The path engine preference picks one per export, so a key read by only one of
   them works for some users and not others.
6. `hiddenKeys` in `paramsLabel.ts` for a key that is not worth showing on a label (an override
   flag, a key only another key gives meaning to).
7. Specs: `sideEffects.spec.ts` for the effect, the block's own spec for the `modal` path (no
   layer write) and the multi-layer path. A new prop on `NumberBlock` also goes into its shared
   mock (`src/__mocks__/…/ConfigPanel/NumberBlock.tsx`).

Done when, for each of `default`, `panel-item` and `modal`: the edit reaches the layer, one undo
restores everything it changed, a saved file reopens with the value, and with several layers
selected only the layers that should change did.

## Changing where a parameter shows

Moving a block between `ConfigPanel`, `AdvancedBlock` and `DevBlock`, or changing its condition,
touches the same places as steps 3 and 4: the mirrored condition in `paramsLabel.ts`, the `type`
prop if the block was dev-only, and a reset for the value when the block can now be hidden while
set. When the same block can show in both `AdvancedBlock` and `DevBlock`, both ask one shared
predicate (`hasHighQualitySettings`) so exactly one of them renders it.
