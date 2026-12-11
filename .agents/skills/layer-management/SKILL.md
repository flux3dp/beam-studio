---
name: layer-management
description: Layer system architecture — layerManager as the single mutation API, the passive layerStore, Layer DOM wrappers, and the resync/identifyLayers semantics. Use when reading or writing layer state, adding layer operations, debugging layer-panel/undo desyncs, or writing specs for code that imports layerManager.
---

# Layer Management System

## Purpose

Layers are `<g class="layer">` elements inside `#svgcontent`, each with a `<title>` child holding the
layer's logical name (unique in the document and the primary key everywhere; see Two Names). The DOM is the source of truth for
layer *content*; an in-memory cache of `Layer` objects plus selection state lives in a Zustand store
so React can subscribe. One rule keeps the two consistent:

**layerManager is the ONLY writer of layer state. Never call `useLayerStore.setState` outside
`svgedit/layer/` — ESLint `no-restricted-syntax` rules in eslint.config.js enforce this**
(specs and `__mocks__` are exempt; specs seed state with `useLayerStore.setState`). To keep the
rule un-bypassable, `layerStore.ts` has no default export and importing `useLayerStore` under an
alias is also lint-banned — always `import { useLayerStore } from '@core/app/stores/layer/layerStore'`.

## Two Names (multi-canvas)

The `<title>` is the **logical name**: the key every layerManager method, the store, `writeData`,
history and the clipboard use, unique in the document. People see the **display name**, unique per
canvas only (`svgedit/layer/layerNames.ts`). On the first canvas (`c0`) they are equal; elsewhere the
title is `<display>@@<canvasId>` and the group carries `data-layer-verbal-name`.

- Anything that shows, announces, engraves or records a name: `layer.getDisplayName()` /
  `toDisplayLayerName(name)`. Never print `getName()` or `getObjectLayer().title` as is.
- Anything that looks a layer up by a name it built itself ("Bitmap", a DXF layer, "Layer 1"):
  `layerManager.getLayerByDisplayName(name)`; then use that layer's `getName()`. After
  `createLayer(name)`, use the returned name, not the one passed in.
- Free-name loops ("Layer N", copy names): `layerManager.isLayerNameTaken(name)`, not `hasLayer`
  (which checks a logical name anywhere in the document).

## File Locations

- `packages/core/src/web/app/svgedit/layer/layerManager.ts` — the whole mutation API (singleton `layerManager`)
- `packages/core/src/web/app/svgedit/layer/layer.ts` — `Layer` class wrapping one `<g class="layer">` group
- `packages/core/src/web/app/stores/layer/layerStore.ts` — passive state container, NO actions
- `packages/core/src/web/helpers/layer/layer-helper.ts` — high-level operations (clone/merge/move/lock, UI alerts, history batches)
- `packages/core/src/web/helpers/layer/deleteLayer.ts` — delete flows + default-layer fallback
- `packages/core/src/web/helpers/layer/layer-config-helper.ts` — per-layer `data-*` config read/write;
  the `data-stl-*` inner-engraving keys (`innerEngravingConfigKeys`) are read, written and cloned only
  while the mode is active (`getReadableConfigKeys`), and `repeat` is forced to 1 then. A new layer key
  needs a `sanitize.js` `g`-list entry and a unit in `configUnitMap` (`app/svgedit/text/paramsLabel.ts`)

## State Shape (layerStore)

| Field | Meaning |
|---|---|
| `layers: Layer[]` | all layers, bottom → top, mirrors DOM order |
| `currentLayerName: null \| string` | layer receiving new elements |
| `selectedLayers: string[]` | panel selection (`setSelectedLayers` leaves it empty only when no layer exists) |
| `hasVector`, `hasGradient`, `hasStlPhoto` | derived flags for the selected layers (gradient and `hasStlPhoto` = Promark only; `hasStlPhoto` = a selected layer holds an inner-engraving photo plane, read by `getInnerEngravingBlocks`) |

## How to Access Layer State

- **React component, reactive**: `useLayerStore((s) => s.selectedLayers)` — subscription only.
- **Imperative read** (event handler, class method, helper): a `layerManager` getter
  (`getSelectedLayers()`, `getCurrentLayerName()`, …). `useLayerStore.getState()` is not used
  outside `svgedit/layer/` (specs excepted, where `setState` seeds the mock).
- **Any write**: a `layerManager` method. No exceptions (ESLint-enforced).

In specs, seed each read path where it lives: a component that only reads imperatively gets an
inline layerManager mock seeded directly (`const mockGetSelectedLayers = jest.fn();` →
`getSelectedLayers: () => mockGetSelectedLayers()` → `mockGetSelectedLayers.mockReturnValue([...])`),
with no `useLayerStore` seeding at all; seed the store mock only when the component subscribes via
the hook. Only a component that genuinely uses both paths needs the layerManager mock to delegate
to the store mock's `getState()` so one seed feeds both.

Rule of thumb: the hook exists to make React re-render; layerManager is the API. A component that
never subscribes (e.g. a class component like LayerPanel) should not import the store at all.

## Key layerManager Methods

- `setSelectedLayers(names, currentLayer?)` — sets selection AND current layer (defaults to
  `names[0]`; empty input falls back to `[currentLayerName]`), then re-runs `checkVector`/`checkGradient`.
  Names not on the active canvas are dropped (multi-canvas), so show a layer's canvas before selecting
  it. Never pair it with a preceding `setCurrentLayer` call — that's redundant. `selectLayerGroups(groups)`
  selects by group when the caller holds groups whose names may have changed.
- `identifyLayers()` — **fresh-document semantics**: rebuilds `Layer[]` from the DOM, adopts orphan
  visible elements into a new `Layer N`, resets current layer to the top. Use after loading/replacing
  a document (`setSvgContent` does this).
- `resync()` — **same-document semantics**: rebuilds from the DOM but PRESERVES current layer and
  selection, followed by group so a renamed layer (an undone rename) stays selected (dead current →
  first surviving selected → top layer; empty selection → `[current]`). Use after undo/redo or any operation that mutated layer groups behind the
  manager's back. Undo/redo already calls it centrally in `svgedit/history/utils/index.ts` — do NOT
  add `cmd.onAfter = resync` sprinkles or re-call it after undoable commands. (Exception:
  `setLayerVisibility` calls `resync()` right after acting and as `onAfter`, only while inner
  engraving is active, because the meshes re-render on layer store updates and a visibility toggle
  changes the DOM without publishing — see the `inner-engraving` skill.)
- `checkVector()` / `checkGradient(workarea?)` — recompute the derived flags (`checkGradient` sets
  both `hasGradient` and `hasStlPhoto`, from `image[data-stl-photo]`); auto-run on selection
  change, call manually only after mutating layer content in place (e.g. infill toggle).
- `createLayer(name?, historyOptions?)` — creates group + title in the DOM, registers it, makes it
  current. Prefer `layer-helper`'s `createLayer` wrapper when you need color/config/fullcolor init.
- `removeLayerByName(name, historyOptions?)` — detaches the group AND unregisters it from the store,
  so the name is immediately free for reuse (a stale registration once caused delete-then-recreate
  to yield "Layer 1 1"). If it was current, the top remaining layer becomes current, and the name
  is dropped from the selection (falling back to current) — callers need no selection cleanup. It
  does NOT recreate a default layer when the last layer is removed; delete flows should go through
  `deleteLayers` in `helpers/layer/deleteLayer.ts`, which does (the `deleteLayerByName` helper
  there delegates without that guard). `deleteLayerByName` and `cloneLayer` also sync the
  `stlStore` for 3D projection rects inside the layer (`svgedit/stl/sync.ts`); any new flow that
  removes or copies layer groups must do the same (see the `inner-engraving` skill).
- `reset(svgContent, identifyLayers?)` — repoint at a new `#svgcontent` (document swap).

`Layer` objects expose `getGroup()`, `setVisible`, `setName`, `setColor`, `setOpacity`,
`setFullColor`, `removeGroup` — attribute-level operations on the `<g>`; the undo-relevant ones
(`setVisible`, `setName`, `removeGroup`) emit history commands.

## Choosing identifyLayers vs resync

Ask: "is the user still working in this document?" Yes → `resync()` (selection must survive).
No / document just loaded → `identifyLayers()`. Calling `identifyLayers()` before `resync()` is a
bug, not belt-and-braces: identifyLayers resets current to top FIRST, and resync then faithfully
preserves that wrong value.

## Testing Gotchas

- The central mock `src/__mocks__/@core/app/stores/layer/layerStore.ts` is state-only
  (defaults: `selectedLayers: ['layer1']`, `currentLayerName: 'layer1'`). Seed with
  `useLayerStore.setState({...})`. There are no action mocks on it.
- Mock layerManager **inline per spec** with a factory containing only the members the code under
  test calls. Do NOT create a global `__mocks__` for layerManager — many specs exercise the real one.
- A spec whose component loads the REAL layerManager can crash with a `p-queue` ESM SyntaxError via
  the chain layerManager → layer.ts → undoManager → currentFileManager → dialog-caller → … →
  helpers/api/camera → p-queue. The fix is the inline layerManager mock above.

## Known Legacy Touchpoint

`cloneLayer` in layer-helper still uses `svgCanvas.getCurrentDrawing().copyElem` — the legacy
`public/js/lib/svgeditor/draw.js` survives only as the element-ID allocator + copyElem (clipboard
uses it too). Porting `svgedit.utilities.copyElem` to TS would remove it for both.
