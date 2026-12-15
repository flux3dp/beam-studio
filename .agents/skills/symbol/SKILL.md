---
name: symbol
description: Symbols (元件) — reusable definitions with linked instances on the canvas. Covers the definition/instance DOM model and its data-symbol-* attributes, multi-layer instance parts, rebuilding instances from a definition, the in-tab edit mode (stashed canvas, gate), the paste, layer-operation and unlink hooks, variable text offsets, the symbol library (.bsym files, desktop userData and web IndexedDB) and its sanitizing. Use when working on app/svgedit/symbolDef/, components/SymbolsDrawer/, the symbolLibrary implementations, TopBar/SymbolEditControls, or any canvas, layer, clipboard or save code that walks elements and so meets `g[data-symbol-instance]` or `symbol[data-symbol-def]`.
---

# Symbols

Spec: `docs/prd/symbol.md` (Traditional Chinese, living document). Section 4.2 is the regression
contract: every shared file the feature touches, with what its callers must keep doing. Add a row
when you touch another shared file.

Locations:

- Model and operations: `packages/core/src/web/app/svgedit/symbolDef/`
  - `constants.ts` (`SymbolAttr`, `defSelector`, `instanceSelector`), `getters.ts`
  - `instance.ts` (parts, `syncInstanceParts`), `redefine.ts` (`rebuildInstances`, `redefineSymbol`)
  - `convertToSymbol.ts`, `convertCheck.ts`, `unlinkSymbol.ts`
  - `copyContent.ts` (`copyWithNewIds`), `paste.ts`, `clipboard.ts`, `layerOps.ts`, `vtOffset.ts`,
    `updateCopyColor.ts`
  - `editMode/` (`session.ts`, `gate.ts`, `leave.ts`, `store.ts`)
  - `library/` (`symbolFile.ts`, `addToDocument.ts`, `actions.ts`, `importPicker.ts`, `editTab.ts`)
- UI: `components/SymbolsDrawer/`, `components/beambox/TopBar/SymbolEditControls.tsx`,
  `RightPanel/OptionsBlocks/SymbolVtOffsetBlock.tsx`, the symbol branches of `ActionsPanel` and
  `OptionsPanel`
- Storage: `interfaces/ISymbolLibrary.ts`, `apps/app/src/implementations/symbolLibrary.ts`
  (files in `userData/symbol-library`), `apps/web/src/implementations/symbolLibrary.ts` (IndexedDB)

## Model

```html
<svg id="svg_defs"><defs>
  <symbol data-symbol-def="<def uuid>" data-symbol-name="Logo" data-symbol-version="1">
    <g data-symbol-layer="Cut">…content…</g>        <!-- one layer group per canvas layer used -->
    <g data-symbol-layer="Engrave">…content…</g>
  </symbol>
</defs></svg>

<g class="layer"><title>Cut</title>
  <g data-symbol-instance="<instance uuid>" data-symbol-ref="<def uuid>" data-group-ids="<group id>"
     transform="<T>">…copies…</g>
</g>
<g class="layer"><title>Engrave</title>
  <g data-symbol-instance="<same uuid>" data-symbol-ref="<def uuid>" data-group-ids="<same group id>"
     transform="<same T>">…copies…</g>
</g>
```

- A **definition** is a `<symbol data-symbol-def>` in `#svg_defs`. It is not `<use>`d: imported
  SVG symbols (`data-origin-symbol`, `data-image-symbol`, handled by `symbolMaker`) are a different
  thing that happens to share the tag. Select definitions with `defSelector`, never `symbol`.
- An **instance** is one or more `<g data-symbol-instance>` **parts**, one per layer the definition
  uses, holding synced *copies* of the definition content. Export, selection and layer parameters
  therefore need no symbol code. Parts of one instance share the instance uuid and are tied into one
  object by a cross-layer group id (`data-group-ids`, `svgedit/group/crossLayerGroup.ts`).
- Layers are matched **by name** (`data-symbol-layer` ↔ the layer `<title>`). Every layer rename,
  merge or delete has to keep definitions in step (`layerOps.ts`).
- An instance keeps its own transform as `[R][M]`; `recalculateDimensions` leaves it alone instead
  of pushing it into the children (the instance branch in `transform/recalculate.ts`). Content
  coordinates stay those of the definition; the base point is the definition origin.
- `getSelectedInstanceParts(selected)` answers "is the selection exactly one instance" for both a
  single part and the temp group of a multi-layer instance. Use it instead of testing attributes.

### Attributes

All in `SymbolAttr`; all persisted, so all whitelisted in `public/js/lib/svgeditor/sanitize.js`
(the `g` list for instance and layer-group attributes, the `symbol` list for definition ones).
`sanitize.spec.ts` has a test that fails when a `SymbolAttr` key is missing from its fixture: add the
new attribute to the whitelist **and** to that fixture.

| Attribute | On | Meaning |
|---|---|---|
| `data-symbol-def` / `-name` / `-version` | definition | uuid, display name, format version |
| `data-symbol-origin` | definition | `<source def id>:<hash>` of the clipboard package it was pasted from; lets a second paste reuse it. Dropped as soon as the definition is edited or loses a layer |
| `data-symbol-layer` | layer group | name of the canvas layer |
| `data-symbol-instance` / `-ref` | instance part | instance uuid, definition uuid |
| `data-symbol-vt-offset` | instance part | variable text offset of the instance |
| `data-symbol-slot` | — | reserved, unused |

`data-symbol-name` and `data-symbol-layer` hold names the user typed (`symbolTextAttrs`).
`svgToString` writes them as they are; any other attribute value that reads as a number is shortened
on save (`001` → `1`). A new attribute holding free text belongs in that set.

## Rebuilding instances

`redefineSymbol` / `rebuildInstances` (redefine.ts) → `syncInstanceParts` (instance.ts) is the one
path that makes instances match a definition. It runs on apply, on layer merge and move, and after
a paste. Consequences that have caused bugs:

- **Anything written only to the copies is lost at the next rebuild.** State that must survive
  belongs on the definition or on the instance part's own attributes. Variable text is the example:
  a copy's `data-vt-offset` = definition offset + the part's `data-symbol-vt-offset`
  (`shiftVtOffsets.ts` steps the instance offset for Array; `setInstanceVtOffset` changes both).
- A part is replaced in place only when it sits on the layer the definition names
  (`getPartLayerName` = closest `g.layer`). A part on any other layer is removed and recreated at
  the top level of the right layer — which pulls it out of a plain `<g>` it was grouped into. Paste
  (`preparePastedSymbols`) and move-to-layer (`moveSelectedToLayer`) keep groups holding instances
  on the instance's layer for that reason.
- Images: copies are colored with `updateCopyColor`, which skips recomputing an image display that
  already suits the layer. The originals of definition images are saved in the `.beam` image source
  block through `helpers/image/getImagesWithSource.ts`; an image collection that only looks at
  `#svgcontent` loses them for every instance after a reopen.
- Copy definition or instance content with `copyWithNewIds` (copyContent.ts), never with
  `drawing.copyElem` directly: copyElem renews every descendant id and leaves the references to them
  (`<textPath href>`, `clip-path`) on the old ids. Spec mocks that copy with `cloneNode` hide this.
- `redefineSymbol` takes the selection's temp group apart first. Parts of a selected multi-layer
  instance sit in `g[data-tempgroup]`, not on their layers; anything else that rebuilds
  (`rebuildInstances`, `syncInstanceParts`) must be called with the parts on their layers.
- More than 20 instances show a stepping progress.

## Code that walks the canvas

- Scanning `#svg_defs` (texts, images, labels, ids): decide whether definitions are wanted.
  `convertAllTextToPath` and the params-label redraw skip them; `getImageSource` includes them.
- Copying elements (`drawing.copyElem`, clone layer, slice): a copied instance part still carries the
  instance uuid. Either give it a new one (`paste.ts`) or unlink it (`unlinkInstanceGroup`, as
  `cloneLayer` and pass-through slicing do). Two parts with one uuid on one layer break the rebuild.
- Removing a layer or its content: go through `confirmDeleteSymbolLayers` /
  `removeSymbolsOnLayers` (delete, split full color layer, Print and Cut cut layers), in the same
  batch command.
- Ungroup on an instance unlinks it (`group/group.ts`). Flip mirrors the instance as a whole.
- Unlinking pushes the instance matrix into the children and calls `recalculateDimensions`; that
  returns `null` for a transform it keeps as written (`[R][M]` of a rotated group), so
  `unlinkInstanceGroup` records such a child transform itself. Keep that when changing it.
- Not available in inner engraving documents, nor with pass-through content (`convertCheck.ts`).

## Edit mode (`editMode/`)

Editing happens in the same tab. `enterSymbolEditMode` moves the content of every layer into
fragments (`session.stashed`), sets the main undo stack aside, and lays the definition content out
on the layers; `applySymbolEdit` / `cancelSymbolEdit` put everything back (`putCanvasBack`, which
also re-inserts layers that went missing). An apply is one command in the main history.

- While editing, the canvas holds **no instances and none of the user's other objects**. Anything
  that runs then and deletes "empty" layers, saves, exports or counts elements is wrong unless it is
  gated. `isSymbolEditing()` / `useIsSymbolEditing()` (store.ts) tell.
- Gate: menu actions pass through an **allow list** (`checkMenuActionInSymbolEdit`); a new menu
  action is blocked until it is added there on purpose. Other entry points call
  `blockedBySymbolEdit()` first (layer delete, merge, rename, reorder, split color, camera preview,
  the shortcuts in `svg-editor.ts`). Adding layers, changing layer parameters and duplicating a
  layer are allowed.
- Leaving the tab or the page asks about the symbol first (`leave.ts`), then about unsaved changes.
- A failed apply or cancel must still give the canvas back. session.ts does this without `finally`:
  every restore step runs inside `safely()` (logs and goes on, so one failing step does not stop the
  ones after it), and `applySymbolEdit` catches a failure, unapplies its batch command and resyncs
  the layers. A new step in either path goes inside `safely()` too. Entering is covered as well: the
  session exists before the definition is laid out, and a failure there leaves as a cancel does.
- `onEnd(true)` returning `false` (the library write failed) makes `applySymbolEdit` return `false`,
  which stops whatever was leaving the page.

## Library and files (`library/`)

- A symbol file (`.bsym`) is SVG text: one definition, the defs it refers to (gradients, clip paths,
  imported SVG symbols), the parameters of its layers, a thumbnail. Zips and folders hold several.
- **Files are untrusted** (other people's files, zips, the clipboard). `parseSymbolFile` runs the
  whole document through `svgedit.sanitize.sanitizeSvg` and takes the definition from the top-level
  `<defs>` only; image hrefs must be `data:`, `<a>` hrefs local, `<style>` survives only inside an
  imported SVG symbol and without `@import`. Only the metadata is read before that: the file
  version and the workarea from root attributes, and the thumbnail (kept only when it is a
  `data:image/` URL). Everything that ends up in the document is taken after the sanitize.
  After it, the direct children of each layer group are reduced to canvas objects
  (`CanvasElements.visibleElems`), empty layer groups are dropped, and a definition left without a
  layer group is refused as a damaged file.
- `Alert` renders string messages as HTML: names from files, layers and the library go through
  `utils/escapeHtml.ts` before they are put in a message.
- Inserting (`addSymbolFileToDocument`) renews every id, including nested ones and the ids inside
  `<style>` text. An imported SVG symbol's image version must keep the id `<symbol id>_image`
  (`symbolMaker.switchImageSymbol` matches the suffix).
- Prompts on insert and cross-tab paste: same name (keep both / replace) and same layer name (use
  the canvas layer / the symbol's parameters). Preferences > Editor > Symbol can answer them.
- `ISymbolLibrary` has two implementations. Desktop: the entry id is the file name and `index.json`
  is a cache that heals itself from the folder. Web: IndexedDB plus a `BroadcastChannel`. A library
  symbol is edited in a new tab or page (`editTab.ts`, `?symbolLibraryId=`); two tabs editing one
  entry is last write wins. That URL has a query, so page checks go through
  `hashHelper.isAtPage` (compares the path only), not a comparison with `window.location.hash`.

## Tests

- Specs sit next to each source file. `symbolDef/instance.ts` pulls in ESM-only dependencies through
  `symbolMaker`; a light spec either mocks it or imports from a module that does not (`vtOffset.ts`,
  `getters.ts`).
- The real `history` works in a spec once `window.svgedit.transformlist`
  (`getTransformList: () => ({ numberOfItems: 0 })`, `removeElementFromListMap`) and
  `window.svgedit.utilities.getRotationAngleFromTransformList` are stubbed; prefer that to a fake
  batch command when the test is about undo.
- The real `sanitize.js` can be `require`d in a spec after giving `window.svgedit` `getReverseNS`,
  `utilities.{getHref,setHref,getUrlFromAttr}` and `browser.isGecko` (see `symbolFile.spec.ts`).
- jsdom cannot do transforms: unlink, resize and rotation of instances need a check in the app.
