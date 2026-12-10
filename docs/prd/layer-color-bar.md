# Layer color bar (91-3)

| Field | Value |
| --- | --- |
| Status | Implemented on branch simon, 2026-12-11 — awaiting product-owner review |
| Author | Beam Studio engineering |
| Created | 2026-12-10 |
| Target product | Beam Studio desktop (Electron, macOS and Windows) and web, at tablet width and wider |
| Owner area | Editor chrome, layers, Preferences and the View menu |
| Related code | `packages/core/src/web/app/components/beambox/LayerColorBar/` (new), `packages/core/src/web/app/constants/layerColorPalette.ts` (new), `packages/core/src/web/helpers/randomColor.ts`, `packages/core/src/web/helpers/layer/layer-helper.ts`, `packages/core/src/web/app/components/beambox/SvgEditor/SvgEditor.tsx`, `packages/core/src/web/app/widgets/ColorPicker.tsx`, `packages/core/src/web/app/lang/layerColorBarLabels.ts` (new), `packages/core/src/web/app/actions/beambox/menuActions.ts`, `packages/core/src/web/app/components/beambox/TopBar/useMenuData.ts`, `packages/core/src/web/app/components/settings/categories/Editor/Workarea.tsx`, `apps/app/src/node/menu-manager.ts`, `apps/app/src/implementations/menu.ts` |

## Summary

Add the row of colour swatches that LightBurn, RDWorks and xTool Studio all keep under the canvas. One swatch stands for one layer colour. A click moves the selected objects to the layer of that colour, and creates the layer when the document has none; with nothing selected the click chooses the layer for what is drawn next. The bar can be turned off from the View menu, from Preferences, and from its own right-click menu.

The bar comes with a new set of twenty default layer colours: the families and the order of LightBurn's palette, with the saturation taken down and every colour dark enough to be read as a thin line on the white work area. The same twenty colours become the default colour sequence of new layers and the presets of the layer colour picker, so the bar, the "+" button and the picker agree. Colours already stored in a document are never changed, and import by colour keeps the file's exact colours.

## Background & current state

Paths beginning with `app/`, `helpers/` or `interfaces/` are relative to `packages/core/src/web/`. Line references describe the starting checkout `403803cf5` on `r6/colorbar`.

### The request

The product owner asked on 2026-12-10 (translated from Traditional Chinese): "LightBurn's colour bar (other laser software very often has one too), usually in the bottom row. If the colour chosen is not among the current layers, create a new layer. The default layer colours can follow LightBurn / xTool / RDWorks (rdlaser), but tune the colours a little so the saturation is not so strong — a bit more harmonious. The feature can be turned on and off through the menu."

### How other laser software does it

**LightBurn** (sources: <https://docs.lightburnsoftware.com/2.1/Reference/UI/ColorPalette/>, <https://docs.lightburnsoftware.com/1.7/Reference/UI/ColorPalette/>, <https://docs.lightburnsoftware.com/2.1/GetStarted/ColorsAndLayers/>)

- The Color Palette sits along the bottom of the main window by default and can be docked on the left. Closing the window hides it; Window → Color Palette brings it back.
- With objects selected, a click on a swatch assigns them to that colour, and the colour is the layer. With nothing selected, the click sets the layer of the shapes created next.
- A layer appears in the Cuts / Layers list once a colour is in use, and leaves the list when nothing uses it.
- The palette has 30 numbered layers (00–29) followed by two tool layers (T1, T2) that are never sent to the laser. Import matches the colours of a file to the palette.
- The documentation does not describe a mark for the active colour, tooltips, or what happens when the window is too narrow for all swatches.

**RDWorks** (sources: user manual copy <https://manualzilla.com/doc/5978845/user-s-manual-of>, community threads <https://forum.laseruser.com/viewtopic.php?p=25229> and <https://forum.laseruser.com/viewtopic.php?p=20889>)

- The manual calls it the Layer Bar: "Used to change the layering of selected objects." Section 2.8: "Click the color button on the Layer Bar to change the color of a selected object", and the colour of the button pressed becomes the colour of the current layer.
- The bar is in the bottom-left corner and holds about twenty colours. Layer parameters are saved per file.
- No complete RGB table is published. Values posted by users, in the posted order: `0,0,0` black, `255,255,255`, `0,0,255` blue, `255,0,0` red, `0,255,0` green, `250,128,114` salmon, `30,144,255` light blue, `255,255,0` yellow, `138,54,15` brown, `128,128,0` khaki, `0,128,92` teal, `255,69,0` orange, `64,0,128` purple. The threads agree that only black, blue, red and green are standard between machines.

**xTool Studio / XCS** (sources: <https://support.xtool.com/article/2532>, <https://support.xtool.com/article/778>, <https://support.xtool.com/article/798>)

- A colour bar sits at the bottom of the canvas with 8 preset colours, each one a layer: black, red, orange, yellow, green, cyan, blue, purple. xTool Studio 1.5 raised the number of layers.
- "Move to" on the colour bar moves the selected objects to that colour's layer. A click on a colour selects everything on that layer. The tooltip shows the layer name. Imported colours go to the closest layer colour.
- xTool publishes no hex values.

What the three share, and what this PRD takes from them: the bar is under the canvas; a swatch is a layer; a click with a selection moves the selection; black comes first and blue, red, green follow (LightBurn, RDWorks).

### Reference palettes

LightBurn's palette, from the documentation above, with the contrast of each colour against white (`#ffffff`, WCAG 2 contrast ratio). Seven of the first seventeen (00–16) are below 3:1, so a thin line in those colours is hard to see on a white work area.

| # | Hex | Contrast | # | Hex | Contrast | # | Hex | Contrast |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 00 | `#000000` | 21.00 | 11 | `#00A000` | 3.48 | 22 | `#F0B98D` | 1.75 |
| 01 | `#0000FF` | 8.59 | 12 | `#A0A000` | 2.79 | 23 | `#F6C4E1` | 1.51 |
| 02 | `#FF0000` | 4.00 | 13 | `#C08000` | 3.32 | 24 | `#FA9ED4` | 1.93 |
| 03 | `#00E000` | 1.80 | 14 | `#00A0FF` | 2.81 | 25 | `#500A78` | 12.68 |
| 04 | `#D0D000` | 1.65 | 15 | `#A000A0` | 6.99 | 26 | `#B45A00` | 4.77 |
| 05 | `#FF8000` | 2.52 | 16 | `#808080` | 3.95 | 27 | `#004754` | 10.35 |
| 06 | `#00E0E0` | 1.65 | 17 | `#7D87B9` | 3.48 | 28 | `#86FA88` | 1.31 |
| 07 | `#FF00FF` | 3.14 | 18 | `#BB7784` | 3.45 | 29 | `#FFDB66` | 1.35 |
| 08 | `#B4B4B4` | 2.07 | 19 | `#4A6FE3` | 4.49 | T1 | `#F36926` | 3.06 |
| 09 | `#0000A0` | 13.93 | 20 | `#D33F6A` | 4.48 | T2 | `#0C96D9` | 3.29 |
| 10 | `#A00000` | 8.42 | 21 | `#8CD78C` | 1.72 | | | |

Beam Studio's default sequence today (`app/constants/color-constants.ts:100-118`), seventeen Material Design colours: `#333333` 12.63, `#3F51B5` 6.87, `#F44336` 3.68, `#FFC107` 1.63, `#8BC34A` 2.10, `#2196F3` 3.12, `#009688` 3.67, `#FF9800` 2.16, `#CDDC39` 1.51, `#00BCD4` 2.30, `#FFEB3B` 1.22, `#E91E63` 4.35, `#673AB7` 7.33, `#03A9F4` 2.63, `#9C27B0` 6.30, `#607D8B` 4.37, `#9E9E9E` 2.68. Eight of the seventeen are below 3:1; the fourth layer a user adds is drawn in a yellow at 1.63:1.

### Layers and layer colours in Beam Studio today

- A layer is a `<g class="layer">` in `#svgcontent` with its name in `<title>`. Its colour is `data-color`; `data-lock="true"`, `display="none"`, `data-fullcolor` and `data-module` hold the lock, visibility, full-colour flag and module (`app/svgedit/layer/layer.ts:73-119,158,194`). All five attributes are already whitelisted in `packages/core/public/js/lib/svgeditor/sanitize.js:186-200`.
- `layerManager` is the only writer of layer state; `useLayerStore` holds `layers`, `currentLayerName` and `selectedLayers` for React (`app/stores/layer/layerStore.ts`). `layerManager.createLayer` appends the new layer on top and makes it current (`app/svgedit/layer/layerManager.ts:373-393`).
- **Default colour of a new layer.** `createLayer` in `helpers/layer/layer-helper.ts:88-119` sets the colour to the layer name when the name is a hex colour, else to the `hexCode` option, else to `randomColor.getColor()` (line 109). `helpers/randomColor.ts` walks `randomLayerColors` with a module-level index and wraps; `app/svgedit/svgcanvas.ts:1984` resets the index when the canvas is cleared, and line 1989 creates the first layer. The index does not know which colours the document already uses: after a file with five layers is opened, "+" gives the second colour of the list again.
- **"+" in the Layers panel.** `app/components/beambox/RightPanel/AddLayerButton.tsx:18-34` picks the first free name `<Layer> N`, calls `createLayer(name, { initConfig: true })` and selects the layer.
- **Layer colour picker.** `app/components/beambox/RightPanel/LayerPanel/LayerList.tsx:134-137,204-210` shows `ColorPicker` with the `cmyk` presets for 4C printing layers, `cmykw` for printer layers and the default presets for every other layer. The default is `objectsColorPresets`, nine Ant Design colours shared with the fill and stroke pickers (`app/widgets/ColorPicker.tsx:55-58`, `app/constants/color-constants.ts:120-130`). `app/components/beambox/RightPanel/LayerPanel.tsx:299` writes the colour through `changeLayersColor` as one history entry. A full-colour layer shows an icon instead of a picker (`LayerList.tsx:201-203`).
- **Move the selection to a layer.** `helpers/layer/moveToLayer.ts:9-49` re-parents the elements, redraws them in the layer colour and records `MoveElementCommand`s; `moveToOtherLayer` in `helpers/layer/layer-helper.ts:515-547` wraps it, makes the destination the selected layer, and asks for confirmation when an element crosses between a printing and a non-printing layer. The object panel's layer select and the canvas context menu use it.
- **Import by colour.** `app/svgedit/operations/import/appendUseElement.ts:62-79` names the target layer after the exact colour (`rgbToHex`) and creates it by that name, so the layer colour is the file's colour (`layer.ts:76`). `app/svgedit/operations/import/importDxf.ts:157-161` passes the DXF layer's `rgbCode` as `hexCode`. Neither reads the default sequence.
- **Printing and full-colour layers.** `app/constants/layer-module/layer-modules.ts:40-49` defines `laserModules`, `printingModules` and `fullColorModules`. On a printing layer `data-color` is one of the ink colours or unused (full colour); it does not identify the layer.
- **History.** One entry of the undo stack is one command; `BatchCommand` groups several (`app/svgedit/history/history.ts`). Undo and redo call `layerManager.resync()` centrally, and `useHistoryStore` exposes a `version` counter. The first entry of a document is treated as "not a change" when its text is exactly `Create Layer` (`app/svgedit/history/undoManager.ts:128`).
- **Optional editor chrome, as the standard toolbar did it (90-9).** The key lives in `GlobalPreference` (`interfaces/Preference.d.ts:77,127`), is resolved in `getInitStore` (`app/stores/globalPreferenceStore.ts:23,71`), and is written with `set`, which stores it and sends `TabEvents.GlobalPreferenceChanged` (`app/actions/beambox/beambox-preference.ts:185`); `apps/app/src/node/tabManager.ts:122-123` forwards it to the other tabs and the store applies it without writing back (`globalPreferenceStore.ts:114`). The web menu lists the checkbox under View → Toolbars (`app/components/beambox/TopBar/useMenuData.ts:640-656`, hidden on phones at line 655), the native menu under the same submenu (`apps/app/src/node/menu-manager.ts:589-603`), `app/actions/beambox/menuActions.ts:112-126,267` toggles it, `apps/app/src/implementations/menu.ts:50-51,105-121` keeps the native check mark in step, and `app/components/settings/categories/Editor/Workarea.tsx:91-104` offers the switches. `'auto-full-area-preview'` shows how to keep a default changeable: the key is optional, absent from `DEFAULT_PREFERENCE`, and resolved with `??` in the store (`Preference.d.ts:79`, `globalPreferenceStore.ts:25`).
- **The bottom of the editor.** `app/components/beambox/SvgEditor/SvgEditor.tsx:73-160` renders `#svg_editor` as a column: the banner, `#workarea-container` (rulers, canvas, its scrollbars), and absolutely positioned overlays — the resolution label 20 px from the bottom (`DpiInfo.module.scss:6`) and the Estimate time and zoom pills with a 20 px margin (`SvgEditor.module.scss:79-91`). The whole container is hidden in Path Preview (`SvgEditor.tsx:76`). Drawers open in a fixed container that reaches the bottom of the window (`app/widgets/dockable/ToolBarDrawerContainer.module.scss:3-11`). On phones (600 px and narrower, `app/stores/screenStore.ts:5`) the page has no dock layout and ends in a tab bar (`app/pages/Beambox.tsx:74-97`).

## Goals & non-goals

Goals

1. A colour bar under the canvas, on desktop and web, that moves the selection to a layer by colour and creates the layer when needed, as one undo step.
2. The bar shows which colours the document uses and which layer is current, and names layers in tooltips and to screen readers.
3. On and off from the View menu (web and native), Preferences and the bar itself; the choice is remembered and follows across tabs.
4. Twenty default layer colours derived from LightBurn's families and order, less saturated, each at least 3:1 against white, used by the bar, by new layers and by the layer colour picker.
5. Documents keep their stored colours; import by colour keeps exact colours.

Non-goals

- Phones (600 px and narrower). The canvas there already gives its bottom edge to the tab bar, and the layer panel is a full-screen sheet; a third row would take canvas height that phone users do not have. Tablets get the bar.
- Tool layers (LightBurn T1/T2). Beam Studio has no layer type that is kept out of the job; that is a feature of its own.
- Matching imported colours to the nearest palette colour (LightBurn, xTool). Import by colour keeps exact colours here, by requirement.
- Selecting all objects of a layer by clicking its colour (xTool). The Layers panel already has "Select all in layer".
- Docking the bar on another edge, reordering or editing the palette, per-document palettes.
- Swatches for printing, full-colour, UV ink and inner-engraving layers.
- Applying saved Layer Color Config parameters to layers created from the bar (see Risks & follow-ups).
- Translations other than English and Traditional Chinese in this change; the other 21 languages follow before release.

## Scenarios

1. **Turn the bar on and off.** A user who does not want the bar hides it from the View menu, and finds it hidden again after a restart and in the other tabs.
2. **Sort a drawing into layers.** A user selects the outline of a part and clicks red, then selects the text and clicks blue. Each click moves the selection to that colour's layer, creating it the first time.
3. **Choose the layer before drawing.** With nothing selected, a user clicks green and draws a rectangle; it lands on the green layer.
4. **Read the document from the bar.** A user opens a file and sees at a glance which colours it uses, which layer is current, and what each layer is called.
5. **Work without a mouse.** A keyboard or screen-reader user reaches the bar with Tab, moves along it with the arrow keys and applies a colour with Enter or Space.
6. **Add layers the usual way.** A user clicks "+" in the Layers panel several times, or changes a layer's colour with the picker, and gets colours from the same palette.

## Acceptance criteria

Unless a criterion says otherwise: open the editor (`#/studio/beambox`) in a window wider than 600 px with a laser work area (the default), in normal editing mode.

### 1. Turn the bar on and off

- **AC1.1 Default.** On a profile that never used the setting, the bar is shown as a 32 px row under the canvas, between the left tool column and the right panel. *Edge:* a profile from an earlier version behaves the same; nothing is written to storage until the user changes the setting.
- **AC1.2 Controls.** All of these act on the same setting and show the same state: View → Toolbars → Layer Color Bar in the web menu and the same item in the native menu on desktop (both toggle, with a check mark while the bar is on); the Layer Color Bar switch in Preferences → Editor, applied with the dialog's Apply button like every preference; right-click on the bar → Layer Color Bar, which is checked and turns the bar off. *Edge:* a bar that is off has no context menu; it comes back from the View menu or Preferences.
- **AC1.3 Remembered and shared.** The choice survives a restart. On desktop, a second tab shows or hides the bar when the first one changes it, without reloading, and its native menu check mark follows.
- **AC1.4 Where it does not appear.** No bar, whatever the setting: at 600 px and narrower; in Path Preview; in an inner-engraving document; with a work area that has no laser module (`fuv1`). *Edge:* the bar is shown but disabled (dimmed, not focusable, no tooltips) while the canvas is not in normal editing: camera preview, curve-engraving and autofocus modes, path editing and text editing. It keeps its height, so the canvas does not jump when the mode changes.
- **AC1.5 Layout.** With the bar on, the zoom pill, the Estimate time pill and the resolution label sit 20 px above the bar, as they sit 20 px above the window edge without it; the canvas scrollbar ends above the bar; an open drawer (Elements, Beamy, generators) ends above the bar. The right panel and the left tool column keep their full height.

### 2. Move the selection to a colour's layer

Operate: select one or more objects, click a swatch.

- **AC2.1 Layer exists.** The objects move to the laser layer whose colour is the swatch colour and are drawn in it (with View → Use Layer Color on). That layer becomes the current layer. The objects stay selected. One Undo puts every object back on its former layer in its former stacking order; Redo moves them again.
- **AC2.2 No layer has the colour.** A new layer is created on top with that colour, the next free name `Layer N` (as "+" names it) and the default parameters of a new layer; the selection moves into it; it becomes the current layer. One Undo removes the layer and returns the objects; Redo brings both back.
- **AC2.3 Several layers share the colour.** The target is the current layer when it has the colour; otherwise the top-most one that is neither locked nor hidden.
- **AC2.4 Already there.** When every selected object is already on the target, nothing moves and the undo history gets no entry; the target becomes the current layer.
- **AC2.5 Only locked or hidden layers have the colour.** Nothing moves and no layer is created. A warning names the layer: `Layer “…” is locked or hidden. Unlock and show it to move objects to it.` Clicking again replaces the message instead of stacking a second one.
- **AC2.6 Printing layers in the selection.** When a selected object sits on a printing layer, the existing confirmation ("Move selected element to … and convert it into laser element?") is shown first, with the target's name. Cancel leaves everything as it was — no layer is created either.
- **AC2.7 Printing layers are never targets.** A printing or full-colour layer is not matched even when its `data-color` equals the swatch; the click creates a laser layer as in AC2.2.
- *Edge:* a multi-selection across several layers moves as a whole, in one undo step, also after it has been rotated. Objects in a group move with the group.

### 3. Choose the layer for the next shape

Operate: clear the selection (Escape or click empty canvas), click a swatch.

- **AC3.1 Layer exists.** It becomes the current layer: highlighted in the Layers panel, shown in Parameter Settings, and the next shape drawn lands on it. The undo history gets no entry.
- **AC3.2 No layer has the colour.** A new layer is created exactly as "+" creates one, but with the swatch colour, and becomes current. One Undo removes it.
- **AC3.3 Locked or hidden.** A locked or hidden layer still becomes current, as it does when clicked in the Layers panel. With several matches the order of AC2.3 applies, then any match.

### 4. Read the document from the bar

- **AC4.1 Palette.** The bar shows the twenty palette colours in the fixed order of the table in Design, black first. Swatches are 20 × 20 px with 4 px corners, 28 px apart centre to centre, on one centre line.
- **AC4.2 In use and current.** A colour that at least one laser layer uses carries a dot in its centre. The colour of the current layer carries a 2 px ring. Neither mark moves or resizes any swatch.
- **AC4.3 Tooltips.** Hovering or focusing a swatch shows the colour name and what a click reaches: `Blue: Layer 2`; with several layers, their names from bottom to top separated by commas; `Red: new layer` when no layer has it.
- **AC4.4 Colours outside the palette.** A laser layer whose colour is not one of the twenty (an import, an older document, a custom pick) gets a swatch of its exact colour after a divider, in layer order from the bottom, once per colour, labelled with the hex value and the layer names. The swatch disappears when no layer has the colour any more.
- **AC4.5 Always current.** The marks, tooltips and extra swatches follow layer creation, deletion, recolouring, renaming, lock and visibility changes, a change of current layer, undo and redo, and opening another file, without reloading.
- **AC4.6 Narrow windows.** Swatches that do not fit move, from the end, into a "More colors" button that follows the last swatch on the bar; its popover shows them, eight to a row, with the same marks, tooltips and click behaviour, and closes when one is picked with the pointer. The button carries a dot when a swatch inside it is in use. Nothing wraps, scrolls or is clipped. At 1024 px and wider all twenty palette swatches are on the bar; an 800 px window shows fifteen and the button, a 768 px window fourteen and the button.
- *Edge:* an empty document shows one dot and the ring on black (Layer 1). With twenty layers in twenty colours every swatch has a dot.

### 5. Work without a mouse

- **AC5.1 One Tab stop.** Tab reaches the bar once and leaves it with the next Tab. Arrow Left and Right move between swatches and the More button and wrap around; Home and End jump to the ends. The focused swatch has a visible 2 px focus ring that differs from the current-layer ring.
- **AC5.2 Activation.** Enter or Space does what a click does. Focus stays on the swatch afterwards and the selection is kept, so a second colour can be tried at once; in the More popover the popover stays open for the same reason. A mouse click does not leave focus on the swatch: the keyboard goes back to the canvas, so Delete, the arrow keys and undo act on the selection right away.
- **AC5.3 No side effects.** Arrow keys pressed in the bar do not nudge the selected objects, and Enter or Space trigger no canvas shortcut.
- **AC5.4 Names.** The bar is a toolbar named "Layer Color Bar". Each swatch is a button named by colour and layers — `Blue: Layer 2`, `Red: new layer`, `#FF0000: Layer 3` — and the current one says so in its name, `Blue: Layer 2 (current layer)`, and is marked as current (`aria-current`). The More button is named "More colors" and reports whether it is open.
- *Edge:* the popover of the More button is reachable and operable by keyboard: Enter or Space on the button opens it with focus on its first swatch, the arrow keys, Home and End move inside it, and Escape closes it and returns focus to the button without clearing the selection.

### 6. Add layers the usual way

- **AC6.1 New document.** Layer 1 is `#333333`, as before. "+" then gives `#215CB6`, `#B53031`, `#3C9D6A` and so on in palette order.
- **AC6.2 First free colour.** A new layer without a given colour gets the first palette colour that no layer of the document uses; when all twenty are in use, the sequence continues from where it stopped and wraps. *Edge:* after opening a file that already uses black, blue and red, "+" gives green, not a second blue.
- **AC6.3 Picker presets.** The colour picker of a laser layer in the Layers panel offers the twenty palette colours as presets, in two rows of ten, above the free picker. Printing layers keep their ink presets; the fill and stroke pickers keep their nine presets.
- **AC6.4 Existing colours stay.** Opening a document made before this change shows every layer in its stored colour. Importing an SVG "by color" names and colours each layer by the file's exact colour, and a DXF layer keeps its own colour. Layers created with a fixed colour by a feature (pass-through guide marks, keychain, stamp, Print and Cut, material test) keep that colour.

## Must not change

Every shared file the design touches, with its callers and the behaviour each must keep.

**`app/constants/color-constants.ts`** — `randomLayerColors` takes the new palette.

- `helpers/randomColor.ts` — the only reader; still returns a `#RRGGBB` string and still starts with `#333333`.
- Every other export (`objectsColorPresets`, `PrintingColors`, `printingLayerColor`, `CMYK`, `DefaultColorConfigs`, the engrave and cut colours) — unchanged values.

**`helpers/randomColor.ts`** — `getColor()` skips palette colours the document already uses.

- `helpers/layer/layer-helper.ts:109` (`createLayer`) — still gets one valid colour per call; the colour is taken only when neither a hex name nor `hexCode` is given.
- `app/svgedit/svgcanvas.ts:1984` (`reset()` on clear) — the first layer of a new document is still `#333333`.

**`helpers/layer/layer-helper.ts`** — `getSelectionSourceLayers` becomes an export; no behaviour changes. Callers of `createLayer` and what each must keep:

- `app/svgedit/svgcanvas.ts:1989` — Layer 1 of a new document: `#333333`, and its `Create Layer` entry still does not mark the document as changed.
- `app/components/beambox/RightPanel/AddLayerButton.tsx:27` — "+" creates `Layer N` with default parameters, selects it; colour now from the palette.
- `app/svgedit/operations/import/appendUseElement.ts:79` — import by colour: layer named and coloured by the exact file colour; import by layer and image trace: named by the source, colour from the palette.
- `app/svgedit/operations/import/appendUseElement.ts:130`, `app/svgedit/operations/import/importSvg/utils/handleBitmapImport.ts:23` — single-layer and bitmap imports: one new layer, colour from the palette.
- `app/svgedit/operations/import/importDxf.ts:157` — DXF layer colour from `rgbCode`.
- `app/components/pass-through/sliceWorkarea.ts:58,138,215` — guide-mark layer keeps `#9745ff`; slice and reference layers get a palette colour.
- `app/components/dialogs/KeyChainGenerator/exportToCanvas.ts:29,94,131,150`, `app/components/dialogs/PrintAndCut/utils/generateCutLayer.ts:117`, `app/components/dialogs/StampGenerator/exportToCanvas.ts:26`, `app/components/dialogs/PuzzleGenerator/geometry/svgExport.ts:245`, `app/components/dialogs/MaterialTestGeneratorPanel/index.tsx:110,133`, `app/components/dialogs/MaterialTestGeneratorPanel/InnerEngraving/generate.ts:197` — fixed `hexCode` kept.
- `app/components/dialogs/MaterialTestGeneratorPanel/index.tsx:229`, `app/components/dialogs/MaterialTestGeneratorPanel/InnerEngraving/generate.ts:170`, `app/actions/beambox/svgeditor-function-wrapper.ts:179` — one new layer per call, colour from the palette, each distinct while free colours remain.
- Callers of `moveToOtherLayer` (`app/components/beambox/SvgEditor/Workarea.tsx`, `app/components/beambox/RightPanel/useSelectionLayer.ts`) — same move, same confirmation, same single history entry.

**`app/widgets/ColorPicker.tsx`, `ColorPicker.module.scss`** — a fourth preset set, `layer`, shown in two rows of ten through the new `.two-rows` class (234 px wide: ten 18 px blocks and nine 6 px gaps, the width of the picker panel).

- `app/components/beambox/RightPanel/LayerPanel/LayerList.tsx:204` — laser layers get `layer`; 4C printing layers keep `cmyk`, printer layers `cmykw`; the trigger button, its name, OK/Cancel and Escape behave as before.
- `app/components/beambox/RightPanel/ColorPanel.tsx`, `app/components/beambox/RightPanel/OptionsBlocks/MultiColorOptions.tsx`, `app/components/beambox/RightPanel/DragImage.tsx`, `app/components/dialogs/AddColorConfigModal.tsx` — they pass no `colorPresets` and keep the nine `objectsColorPresets` in one row; the new class is not applied to them, nor to the `cmyk` and `cmykw` sets.

**`app/components/beambox/SvgEditor/SvgEditor.tsx`, `SvgEditor.module.scss`, `DpiInfo.module.scss`** — the bar is mounted under `#workarea-container`; the overlays move up by the bar's height through a CSS variable that is `0px` without the bar.

- Editor without the bar (setting off, phones, Path Preview, inner engraving) — pills, resolution label, floating preview bar and banner exactly where they are today.
- `SvgEditor/useDpiClearance.ts` — still keeps the Estimate time pill off the resolution label; both move by the same amount.
- `helpers/menubar/view.ts:54-66` (zoom with window) — still refits the view when `#workarea-container` changes size, which now also happens when the bar is toggled.

**`app/widgets/dockable/ToolBarDrawerContainer.module.scss`** — the drawer container ends above the bar.

- Elements, AI Generate, Generators and Beamy drawers — same width, top edge and behaviour; full height when there is no bar.

**`interfaces/Preference.d.ts`, `app/stores/globalPreferenceStore.ts`, `src/__mocks__/@core/app/stores/globalPreferenceStore.ts`** — one optional key, `layer_color_bar`.

- Every existing key keeps its default and its write and receive path; `DEFAULT_PREFERENCE` in `app/actions/beambox/beambox-preference.ts` is not edited.
- Settings (`app/components/settings/shared/hooks/useSettingStore.ts`) — staged edits, Apply and Cancel as before.
- Tab sync — inbound changes update the store without writing or re-sending.

**`app/actions/beambox/menuActions.ts`, `app/components/beambox/TopBar/useMenuData.ts`, `apps/app/src/node/menu-manager.ts`, `apps/app/src/implementations/menu.ts`** — one more checkbox in View → Toolbars.

- Standard Toolbar and Arrange Buttons items — same ids, labels, check and enabled states.
- Every other menu item, id, accelerator and the phone menu (which has no Toolbars submenu) — unchanged.
- Native menu rebuild and tab focus — existing item states re-applied as before, plus the new check mark: `apps/app/src/implementations/menu.ts` subscribes to the new key and sets it in `updateToolbarMenu`, next to the two toolbar items that function already sets.

**`app/components/settings/categories/Editor/Workarea.tsx`** — one more switch (`#layer-color-bar-switch`) after the toolbar switches; the existing switches and their order above it stay. It is the fourth switch of the page, so `Editor/index.spec.tsx` addresses the later switches one index higher and its four snapshots gain the switch; nothing else in them changes.

**`interfaces/ILang.ts`, `app/lang/en.ts`, `app/lang/zh-tw.ts`** — one new block, `layer_color_bar`; no existing key changes. The block is optional in `ILang` and read through `getLayerColorBarLabels` (`app/lang/layerColorBarLabels.ts`, new), which falls back to English, so the other 21 language files compile and run unchanged until they are translated.

**Existing specs and snapshots** — edited alongside the files they test: `SvgEditor/SvgEditor.spec.tsx` (the bar is mocked; its two snapshots gain the mocked bar), `settings/categories/Editor/index.spec.tsx` (above), `RightPanel/LayerPanel/LayerList.spec.tsx`, `app/widgets/ColorPicker.spec.tsx`, `app/actions/beambox/menuActions.spec.ts`, `TopBar/Menu.spec.tsx`, `apps/app/src/node/menu-manager.spec.ts`. Existing assertions are kept, and extended only where they pin a list the new item joins (the native Toolbars submenu, the `getPreference` order and the switch indexes of the settings page).

**`apps/web/cypress/e2e/`** — five specs assert the colour of the second or third layer added with "+" and are updated to the new sequence: `top-bar/view.spec.ts:50,56`, `right-panel/layer-panel-basic.spec.ts:39`, `right-panel/move-element.spec.ts:51,80`, `right-panel/layer-panel-operations.spec.ts:122`, `right-panel/layer-panel-advanced.spec.ts:36,54`. The assertions on `#333333` (Layer 1) and on colours that come from an imported file (`canvas/upload-with-machine.spec.ts`, `right-panel/svg-pdf-ai.spec.ts`, `right-panel/svg-laser-layering.spec.ts`) must pass unchanged.

## Design

### Placement

The bar is the last row of the canvas column: a flex child of `#svg_editor` under `#workarea-container`, 32 px high, as wide as the canvas.

- It belongs to the canvas, like xTool's, rather than to the window. The right panel, which holds the layer list and the parameters, keeps its height; LightBurn's full-width palette would cost it 32 px where space is shortest.
- It follows the editor for free: hidden with it in Path Preview, absent on phones, and it stays under the canvas when the user floats or re-docks the side panels.
- The overlays keep their distance. The bar's stylesheet sets `--layer-color-bar-height: 32px` on the page while the bar is mounted; the pills (`SvgEditor.module.scss`), the resolution label (`DpiInfo.module.scss`) and the drawer container (`ToolBarDrawerContainer.module.scss`) add that variable to their bottom offset, with `0px` as the fallback. The canvas scrollbar lives inside `#workarea-container` and needs nothing.
- Background `#f8f8f8` (the panel background) with a 1 px `$panelBorderColor` line on top, drawn as an inset shadow so the row stays 32 px, and 8 px padding left and right.

Width budget: the canvas column is the window minus the 50 px tool column and the 260 px right panel (measured on the web build, 2026-12-11). Twenty swatches need 20 × 28 + 16 = 576 px, so all of them are on the bar from a window width of 886 px; the divider before extra colours takes 9 px.

| Window | Canvas column | Cells that fit | Result |
| --- | --- | --- | --- |
| 1440 | 1130 px | 39 | all twenty, and up to 19 extra colours |
| 1280 | 970 px | 34 | all twenty, and up to 13 extra colours |
| 1024 | 714 px | 24 | all twenty, and up to 4 extra colours |
| 800 | 490 px | 16 | 15 swatches and the More button |
| 768 (tablet) | 458 px | 15 | 14 swatches and the More button |

### Swatch

- Cell 28 × 28 px: the button and the hit target (WCAG 2.5.8 asks for 24 px). Swatch 20 × 20 px, 4 px radius, centred; the 8 px between swatches belongs to the cells, so there are no dead gaps.
- **In use:** a 6 px dot in the centre of the swatch, white on the palette (every palette colour is at least 3:1 against white) and `#1e1e1e` on an extra colour too light for white (below 3:1); such a swatch also gets a hairline edge, so a near-white layer colour still has an outline on the bar.
- **Current layer:** a 2 px `#1e1e1e` ring, 2 px away from the swatch — 28 px outside, exactly the cell. It is drawn with `box-shadow`, so nothing moves.
- **Keyboard focus:** a 2 px `#0074bf` outline around the cell, the colour the standard toolbar uses; it sits outside the current ring, so both read at once.
- **Hover:** the swatch gets the ring at 25 % strength. **Disabled:** the whole bar at 40 % opacity.
- A divider (1 × 16 px, `$panelBorderColor`) separates the palette from the document's extra colours.
- The More button is a 28 × 28 px cell with a three-dot glyph and, when it hides a colour in use, a 6 px dot in its corner. It follows the last swatch on the bar instead of sitting at the far right, so the row reads as one group.

Colour is never the only cue: the name is in the tooltip and in the accessible name, and the order is fixed.

### What a click does

Bar layers are laser layers: `laserModules.has(module)` and not full colour. Colours compare as upper-case `#RRGGBB`.

Target for a colour: the layers with that colour → prefer unlocked and visible → among those the current layer, else the top-most. If none is unlocked and visible, the same order over all matches gives a *blocked* target.

| | A usable layer has the colour | Only locked or hidden layers have it | No layer has it |
| --- | --- | --- | --- |
| **Objects selected** | Move the selection there (`moveToOtherLayer`): one `Move Elements to Layer` entry; it becomes current. No entry when everything is already there. | Warning message; nothing changes. | Create `Layer N` with the colour and default parameters, move the selection in, make it current — one `BatchCommand` (`Move Elements to New Layer`) holding the layer creation and the moves. |
| **Nothing selected** | Make it current (`layerManager.setSelectedLayers`); no history entry. | Make it current, as the Layers panel does. | Create the layer as "+" does (`createLayer`, entry `Create Layer`) and make it current. |

- The printing-to-laser confirmation of `moveToOtherLayer` is kept; for a new layer the same dialog is shown with the future name before anything is created.
- The move runs inside `keepFocusDuring` (`app/stores/selectedElementStore.ts:136`), which stops the selection change from blurring the swatch, and the new-layer path re-selects the moved elements with `selectionManager.multiSelect`, as `moveSelectedToLayer` does. After a pointer click the swatch then gives focus up itself, so the canvas shortcuts work at once; after Enter or Space it keeps it (`event.detail` tells the two apart).
- The target is resolved again from `layerManager` at the moment of the click, so a lock or visibility change that has not reached the marks yet cannot send objects to a locked or hidden layer.
- The warning of the blocked case is a message with a fixed key (`layer-color-bar-layer-unavailable`) and `role="alert"`: repeated clicks update one message, and screen readers announce it.
- The batch is not called `Create Layer`, so it always counts as a change of the document (`undoManager.ts:128`).
- Layer state is written only through `layerManager` and the existing helpers.

### What the bar shows

The bar derives its state from `useLayerStore` (`layers`, `currentLayerName`) and re-reads the layer attributes when `useHistoryStore`'s `version` changes, which covers recolouring, locking, hiding, module changes, undo and redo.

For each palette colour and each extra colour: the names of the laser layers that have it (bottom to top), whether one of them is the current layer, and the target. The More button receives the cells that do not fit: a `ResizeObserver` on the bar gives the width, and the number of visible cells is `floor((width − 16) / 28)`, less one for the button when something overflows (`utils/overflow.ts`, which also counts the divider). The popover lays the hidden swatches out in rows of eight.

### Keyboard and screen readers

`role="toolbar"`, one roving `tabindex` (the swatch focused last, else the current layer's, else the first), Arrow Left/Right with wrap-around, Home and End, as the standard toolbar does it; key events the bar handles do not reach the canvas shortcuts. Swatches are native buttons, so Enter and Space work without extra code. The popover of the More button holds the same buttons with the same arrow-key handling; Escape closes it and focus returns to the button.

### On and off

- Preference `layer_color_bar?: boolean` in `GlobalPreference`. The store resolves an unset value to `true`; the key is not added to `DEFAULT_PREFERENCE`, so it is stored only once the user makes a choice and the default can still be changed for everyone who has not.
- **Default: on.** A bar that is off until found in a submenu will not be found, and the three reference programs all show theirs. The cost is 32 px of canvas height, and hiding it takes one right-click.
- Controls: View → Toolbars → Layer Color Bar (`LAYER_COLOR_BAR`) in the web menu and the native menu, a switch in Preferences → Editor (staged and applied with the dialog, like its neighbours), and a checked item in the bar's context menu that turns it off. The store's existing tab sync carries the change to other tabs; `apps/app/src/implementations/menu.ts` updates the native check mark.

### Default layer colours

Method

1. **Families and order from LightBurn 00–16**, which also puts RDWorks' black, blue, red, green first and contains all eight xTool colours. Three more fill the largest hue gaps of those seventeen, taken from LightBurn 20, 25 and 27. Twenty is RDWorks' count and makes two rows of ten in the picker; LightBurn's 21–24, 28 and 29 are pastels far below 3:1 on white, and 17–19 and 26 sit close to colours already in the set.
2. **Black stays `#333333`**, the first default colour today, so Layer 1 of every existing document matches the first swatch.
3. **Each colour is placed in OKLCH** near the reference hue (moved by up to 19° where that separates neighbours), with chroma between 0.08 and 0.17 — LightBurn's 01–07 are between 0.14 and 0.32 — and below the sRGB limit for its lightness and hue (at most 91 % of it), so none is a fully saturated colour.
4. **Lightness is capped** so that every colour reaches 3:1 against the bar's `#f8f8f8`, which implies 3.19:1 against the white work area. This is why the yellow is an ochre: a light yellow cannot be seen as a thin line on white.
5. **Lightness is staggered between neighbours** (0.52 red, 0.63 green, 0.65 yellow, 0.58 orange; 0.37 dark red, 0.46 dark green, 0.56 olive, 0.45 brown), and the green leans slightly to blue, because lightness and the blue–yellow axis are what remain when red and green cannot be told apart.

Result

| # | Name | Hex | OKLCH (L, C, h) | Derived from | Contrast on `#ffffff` | Contrast on `#f8f8f8` |
| --- | --- | --- | --- | --- | --- | --- |
| 00 | Black | `#333333` | 0.32, 0.00, – | LightBurn 00 `#000000`; current first default | 12.63 | 11.90 |
| 01 | Blue | `#215CB6` | 0.49, 0.16, 259 | LightBurn 01 `#0000FF` | 6.42 | 6.05 |
| 02 | Red | `#B53031` | 0.52, 0.17, 25 | LightBurn 02 `#FF0000` | 6.12 | 5.76 |
| 03 | Green | `#3C9D6A` | 0.63, 0.12, 157 | LightBurn 03 `#00E000` | 3.37 | 3.18 |
| 04 | Yellow | `#AA8D27` | 0.65, 0.12, 92 | LightBurn 04 `#D0D000` | 3.21 | 3.02 |
| 05 | Orange | `#B75F21` | 0.58, 0.13, 51 | LightBurn 05 `#FF8000` | 4.49 | 4.23 |
| 06 | Cyan | `#3B9CA5` | 0.64, 0.09, 204 | LightBurn 06 `#00E0E0` | 3.24 | 3.05 |
| 07 | Magenta | `#9E3A93` | 0.52, 0.17, 332 | LightBurn 07 `#FF00FF` | 6.03 | 5.68 |
| 08 | Gray | `#838383` | 0.61, 0.00, – | LightBurn 08 `#B4B4B4` | 3.79 | 3.57 |
| 09 | Navy | `#213A7E` | 0.37, 0.12, 266 | LightBurn 09 `#0000A0` | 10.65 | 10.03 |
| 10 | Dark red | `#721C1C` | 0.37, 0.12, 25 | LightBurn 10 `#A00000` | 11.06 | 10.42 |
| 11 | Dark green | `#256637` | 0.46, 0.10, 150 | LightBurn 11 `#00A000` | 6.92 | 6.52 |
| 12 | Olive | `#7A7632` | 0.56, 0.09, 106 | LightBurn 12 `#A0A000` | 4.70 | 4.43 |
| 13 | Brown | `#7B461E` | 0.45, 0.09, 55 | LightBurn 13 `#C08000` | 7.67 | 7.22 |
| 14 | Sky blue | `#448DD4` | 0.63, 0.13, 250 | LightBurn 14 `#00A0FF` | 3.50 | 3.29 |
| 15 | Purple | `#672675` | 0.40, 0.14, 320 | LightBurn 15 `#A000A0` | 9.95 | 9.37 |
| 16 | Dark gray | `#555555` | 0.45, 0.00, – | LightBurn 16 `#808080` | 7.46 | 7.02 |
| 17 | Rose | `#CD6F87` | 0.66, 0.12, 5 | LightBurn 20 `#D33F6A` | 3.38 | 3.18 |
| 18 | Violet | `#7A58B7` | 0.54, 0.15, 298 | LightBurn 25 `#500A78` | 5.37 | 5.06 |
| 19 | Teal | `#267D81` | 0.54, 0.08, 200 | LightBurn 27 `#004754` | 4.85 | 4.56 |

Verification (script kept with the review material; distances are ΔE in OKLab × 100, where about 2 is a just-noticeable difference; colour-vision deficiencies are simulated as full dichromacy with the Machado, Oliveira and Fernandes 2009 matrices, the worst case of each type):

- **Contrast:** lowest 3.21:1 on `#ffffff` and 3.02:1 on `#f8f8f8` (yellow). All twenty pass 3:1 on both.
- **Any two colours, normal vision:** lowest 8.9 (green and cyan), more than four just-noticeable differences.
- **Neighbours on the bar** (the nineteen adjacent pairs), lowest distance per vision type:

| Vision | Lowest neighbour distance | Pair |
| --- | --- | --- |
| Normal | 11.6 | yellow – orange |
| Protanopia (red-blind) | 7.0 | green – yellow |
| Deuteranopia (green-blind) | 7.0 | yellow – orange |
| Tritanopia (blue-blind) | 9.5 | purple – dark gray |

For comparison, the lowest neighbour distances of LightBurn 00–16 are 9.5 (normal), 0.9 (protanopia, green `#00E000` – yellow `#D0D000`), 3.0 (deuteranopia) and 10.2 (tritanopia); those of Beam Studio's current seventeen are 13.3, 4.7 (`#FFC107` – `#8BC34A`), 7.9 and 7.0. The new palette gives up a little against today's in normal vision and deuteranopia, where today's set is helped by its very light yellows, and gains in protanopia and tritanopia.

- **Limit, stated plainly:** twenty colours cannot all be told apart pairwise without red–green vision. Non-neighbours such as red and olive (3.0 for deuteranopia) or gray and rose (1.3 for protanopia) are close in those simulations. The fixed order, the names in the tooltips and the layer names carry the difference there.

### Where the palette applies

| Place | Today | With this change |
| --- | --- | --- |
| Colour bar | — | the twenty colours, plus the document's other colours |
| Default colour of a new layer (`randomColor`) | next of 17 Material colours, by a counter | first of the twenty that the document does not use; a counter when all are used |
| Layer colour picker, laser layers | 9 Ant Design presets | the twenty colours as presets, two rows of ten; the free picker stays |
| Layer colour picker, printing layers | ink presets | unchanged |
| Fill and stroke pickers | 9 Ant Design presets | unchanged |
| Colours stored in documents | — | never rewritten |
| Import by colour, DXF | exact file colour | unchanged |
| Layer Color Config dialog (`DefaultColorConfigs`) | pure RGB list | unchanged |

## Data contracts

- **Preference:** `layer_color_bar?: boolean` in the global preference object (`beambox-preference` in storage). Absent means on. Sent between tabs as `TabEvents.GlobalPreferenceChanged` with the key and the value, like every global preference.
- **Menu action id:** `LAYER_COLOR_BAR`, a checkbox item in the web and native View → Toolbars submenu.
- **Palette:** `layerColorPalette` in `app/constants/layerColorPalette.ts`, an ordered `as const` list of `{ key, hex }` with upper-case `#RRGGBB`; `key` is the i18n key of the colour name. `randomLayerColors` is the list of its hex values.
- **Documents:** no new attribute and no format change. The bar reads `data-color`, `data-module`, `data-fullcolor`, `data-lock` and `display`, and writes only through `createLayer`, `moveElementsToLayer` and `layerManager`. Nothing to add to `sanitize.js`.
- **History:** one new batch text, `Move Elements to New Layer`, containing a `Create Layer` batch and a `Move Elements to Layer` batch.
- **i18n:** namespace `layer_color_bar`, 27 keys in `en.ts` and `zh-tw.ts`: `title`, `more`, `color_layers` (`%(color)s: %(layers)s`), `color_new_layer` (`%(color)s: new layer`), `current_layer` (`%s (current layer)`, wrapped around the accessible name), `separator` (between layer names: `, ` in English, `、` in Traditional Chinese), `layer_unavailable` (`%s` is the layer name) and `colors.<key>` for the twenty colour names. Layer names in tooltips are the document's own: in Traditional Chinese the first layer is 預設圖層 and added ones are 圖層 N, as in the Layers panel.

## Performance and packaging

No new dependency. The bar recomputes its state from the layer list on layer-store and history changes: one pass over the layers (documents have tens of layers at most) and a map lookup per swatch. One `ResizeObserver`; tooltips and the popover are rendered on demand by Ant Design. No effect on file size, export or task generation.

## Rollout

One branch (`r6/colorbar`), six commits: this PRD; the palette with the new-layer sequence and the picker presets; the bar with its preference and strings; the switch in the View menus and Preferences; the Cypress expectations; this PRD brought up to date with what was built. No migration: the preference is unset for everyone and resolves to on. The remaining 21 languages are translated before the release PR.

## Open decisions

1. ~~**Default on or off.** Recommended: on for everyone, stored only when the user changes it. Alternative: off for existing profiles and on for new ones, which needs a marker for "existing profile" and hides the feature from the people most likely to want it.~~ Built as recommended 2026-12-11; the product owner has not confirmed it yet.
2. ~~**Does the palette replace the default colours of new layers?** Recommended: yes — otherwise the second layer added with "+" has a colour that is not on the bar, and eight of today's seventeen defaults stay below 3:1 on white. Alternative: keep the Material sequence and add its colours to the bar as extra swatches.~~ Built as recommended 2026-12-11; the product owner has not confirmed it yet.
3. ~~**A click with a selection when only locked or hidden layers have the colour.** Recommended: do nothing and say why. Alternatives: move anyway (the objects become unselectable or invisible at once), or create a second layer of the same colour (two layers that look the same on the bar).~~ Built as recommended 2026-12-11; the product owner has not confirmed it yet.
4. ~~**Colours outside the palette.** Recommended: show them after a divider while a layer uses them, so imported files work with the bar. Alternative: palette only.~~ Built as recommended 2026-12-11; the product owner has not confirmed it yet.
5. ~~**Palette size.** Recommended: twenty. Alternative: all thirty LightBurn families, of which six are pastels that would have to become different colours to reach 3:1 on white.~~ Built as recommended 2026-12-11; the product owner has not confirmed it yet.
6. ~~**Placement.** Recommended: under the canvas, as wide as the canvas. Alternative: the full window width, under the panels too, as in LightBurn.~~ Built as recommended 2026-12-11; the product owner has not confirmed it yet.
7. ~~**Yellow.** Recommended: keep the 3:1 rule and accept an ochre (`#AA8D27`). Alternative: a light yellow, which reads as "yellow" on the bar and nearly disappears as a line on the work area.~~ Built as recommended 2026-12-11; the product owner has not confirmed it yet.

## Risks & follow-ups

- **Returning users see a new second colour.** A user who adds a layer gets `#215CB6` where `#3F51B5` used to be. Stored documents are unaffected; the release note should say it.
- **Five Cypress specs pin the old sequence** (listed in Must not change) and are updated in this change without a Cypress run in this environment; they need one run in CI.
- **Tablet touch targets** are 28 px, above the 24 px minimum and below the 44 px that Apple recommends. A taller bar for coarse pointers is a follow-up, to be done together with the standard toolbar's tablet variant.
- **Layer Color Config.** Import by colour applies saved per-colour parameters by layer name; a layer created from the bar does not. If users expect "red always cuts", the bar can look up the saved config by colour — a follow-up, because the dialog's own colours (`DefaultColorConfigs`) are pure RGB and not this palette.
- **Tool layers** (a colour that is shown but never sent to the machine) need a layer type of their own.
- **Transformed multi-selections:** ungrouping a rotated or scaled temporary group can add its own history entry before the move. Checked in the browser on 2026-12-11 with two rectangles rotated together by 30° and moved to a new layer: one Undo returned both and removed the layer, the next one undid the rotation. Scaled and nested selections were not tried; if one shows two undo steps, both move paths (the bar and the object panel's layer select) should fold the entry into their batch.
- **Native check mark.** `apps/app/src/implementations/menu.ts` has no spec in the repository; the new subscription is type-checked and follows the two toolbar items next to it, but the check mark in the macOS and Windows menu bar, and its sync between tabs, need one look on a desktop build.
- **The bar's right-click item only turns it off.** There is no bar to right-click once it is off; the View menu and Preferences bring it back. The standard toolbar's context menu works the same way.

## Test plan

Unit tests (Jest), mapped to the acceptance criteria:

| Spec | Covers |
| --- | --- |
| `app/constants/layerColorPalette.spec.ts` | Palette order and size, unique upper-case hex values, 3:1 contrast on `#ffffff` and `#f8f8f8` for every colour, neighbour distances for normal, protan, deutan and tritan vision at or above the documented minimums (AC4.1, AC6.1) |
| `helpers/randomColor.spec.ts` | First free colour, order on a new document, cycling when all are used, `reset()` (AC6.1, AC6.2) |
| `app/components/beambox/LayerColorBar/utils/barState.spec.ts` | Laser layers only, in-use and current flags, layer names bottom to top, extra colours and their order, target choice with shared colours, locked and hidden layers (AC2.3, AC2.5, AC2.7, AC3.3, AC4.2–AC4.5) |
| `app/components/beambox/LayerColorBar/utils/applySwatch.spec.ts` | Every cell of the click table: move, no-op without history, blocked message, single batch for create-and-move, selection kept, printing confirmation and Cancel, current layer without history, create without selection (AC2.1–AC2.7, AC3.1–AC3.3) |
| `app/components/beambox/LayerColorBar/utils/overflow.spec.ts` | Visible cell count per width, the More button's own cell, nothing hidden when everything fits (AC4.6) |
| `app/components/beambox/LayerColorBar/index.spec.tsx` | Rendering of marks, names and tooltips, `aria-current`, roving focus with arrows, Home and End, Enter and Space, focus kept after the keyboard and given up after a pointer click, events not propagated, disabled state, More popover (keyboard, Escape, closing after a pointer pick), context-menu item (AC1.2, AC1.4, AC4.1–AC4.6, AC5.1–AC5.4) |
| `app/components/beambox/LayerColorBar/useLayerColorBarVisible.spec.ts` | Shown when the setting is on or unset; hidden when off, on phones, in an inner-engraving document and with a work area without a laser module (AC1.1, AC1.4) |
| `app/components/beambox/SvgEditor/SvgEditor.spec.tsx` | The bar is the row after `#workarea-container`; absent when the hook says so and in Path Preview (AC1.1, AC1.4) |
| `app/stores/globalPreferenceStore.layerColorBar.spec.ts` | Unset resolves to on, a stored value wins, `set` persists and notifies, an inbound tab event updates without writing back (AC1.1, AC1.3) |
| `app/actions/beambox/menuActions.spec.ts`, `app/components/beambox/TopBar/Menu.spec.tsx`, `apps/app/src/node/menu-manager.spec.ts`, `app/components/settings/categories/Editor/index.spec.tsx` | The menu action toggles the preference (unset counts as on); the web and native menus list the checkbox with its state; the Preferences switch is on until the bar is turned off, and writes the setting (AC1.2) |
| `app/lang/layerColorBarLabels.spec.ts` | English and Traditional Chinese have the same keys and no empty string; a language without the block gets the English one (AC4.3, AC5.4) |
| `app/widgets/ColorPicker.spec.tsx`, `app/components/beambox/RightPanel/LayerPanel/LayerList.spec.tsx` | The `layer` presets are the palette in two rows; laser layers ask for them; printing layers and the default stay as they are, in one row (AC6.3) |

Browser checks (headless Chrome on the web build, device scale 2), at 1440, 1280 and 1024 px, in English and Traditional Chinese, with the standard toolbar on and off, with 1, 5 and 20 layers: the layout rules of AC1.5 and AC4.6 by measurement, the click table of sections 2 and 3 by operating the bar and reading the layer list and the undo stack, AC5 with the keyboard, and AC6.3 in the picker.

Results, 2026-12-11:

- **Layout, all 36 combinations:** the bar is 32 px high at the bottom of the canvas column and 1130, 970 and 714 px wide; twenty cells of 28 × 28 px on whole pixels and one centre line; the pills and the resolution label end 20 px above the bar; the page does not scroll; no More button.
- **Turning it off** (context menu, then the View menu to turn it on again): the canvas area grows by 32 px, the pills and the label move down by 32 px, and the drawing does not move on screen. The stored value survives a reload; a fresh profile shows the bar with nothing stored.
- **Clicks:** every cell of the click table; one Undo and one Redo for the move, for create-and-move and for a layer created with nothing selected; no history entry in the other cells; a two-layer and a rotated multi-selection; a locked target (message, document unchanged); drawing on the layer chosen with nothing selected.
- **Reading:** tooltips in both languages, an extra swatch for a custom `#FF6600` layer that goes away with Undo, and marks that follow every step.
- **Keyboard:** one Tab stop, arrows with wrap-around, End, Enter creating a layer with focus kept, the bar disabled during text editing and enabled again after Escape.
- **Narrow:** 800 px (fifteen swatches and the button) and 768 px (fourteen and the button); the popover by pointer and by keyboard; no bar at 600 px.
- **Picker and Preferences:** twenty presets in two rows of ten in the layer colour picker; the switch on the Editor page.

Not covered here: the native menu and tab sync on a desktop build (unit-tested and type-checked only), the printing-layer confirmation in the browser (unit-tested; the default work area has no printing module), and the Cypress specs listed under Must not change (updated, not run).
