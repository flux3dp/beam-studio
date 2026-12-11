# Layer color bar (91-3)

| Field | Value |
| --- | --- |
| Status | First built 2026-12-11 as a full-width row under the canvas (branch simon); redesigned the same day as a mini pill at the bottom left of the canvas (branch `simon-r2-colorbar`) — awaiting product-owner review |
| Author | Beam Studio engineering |
| Created | 2026-12-10 |
| Target product | Beam Studio desktop (Electron, macOS and Windows) and web, phones included since the redesign |
| Owner area | Editor chrome, layers, Preferences and the View menu |
| Related code | `packages/core/src/web/app/components/beambox/LayerColorBar/` (new), `packages/core/src/web/app/constants/layerColorPalette.ts` (new), `packages/core/src/web/helpers/randomColor.ts`, `packages/core/src/web/helpers/layer/layer-helper.ts`, `packages/core/src/web/helpers/layer/deleteLayer.ts`, `packages/core/src/web/app/components/beambox/SvgEditor/SvgEditor.tsx`, `packages/core/src/web/app/components/beambox/SvgEditor/useOverlayClearance.ts` (replaces `useDpiClearance.ts`), `packages/core/src/web/app/widgets/ColorPicker.tsx`, `packages/core/src/web/app/lang/layerColorBarLabels.ts` (new), `packages/core/src/web/app/actions/beambox/menuActions.ts`, `packages/core/src/web/app/components/beambox/TopBar/useMenuData.ts`, `packages/core/src/web/app/components/settings/categories/Editor/Workarea.tsx`, `apps/app/src/node/menu-manager.ts`, `apps/app/src/implementations/menu.ts` |

## Summary

A small dark pill at the bottom left of the canvas, in the same glass as the Estimate time and zoom pills, shows the layer colours the document uses — black 1 in a new document — each as a swatch with its number in the palette (1–20). With nothing selected, a click on a colour makes its layer the current layer; with objects selected, it moves them to that colour's layer. A "Move to…" button at the end of the pill opens all twenty colours; picking one no layer has yet creates that layer, starting from the parameters of the layer the objects came from (or of the current layer), and moves the selection into it. A move that leaves a layer without objects deletes that layer, and the whole action is one undo step. The pill takes the place of the resolution read-out, which is gone; the resolution stays in the layer parameters and Document Settings. The pill can be turned off from the View menu, from Preferences and from its own right-click menu.

The bar comes with a new set of twenty default layer colours: the families and the order of LightBurn's palette, with the saturation taken down and every colour dark enough to be read as a thin line on the white work area. The same twenty colours become the default colour sequence of new layers and the presets of the layer colour picker, so the pill, the "+" button and the picker agree. Colours already stored in a document are never changed, and import by colour keeps the file's exact colours.

The first build (2026-12-10/11) was a full-width row of all twenty swatches under the canvas, LightBurn-style. The product owner replaced it with the mini pill on 2026-12-11 (decisions 8–16); the sections below describe the pill, and what the row did is kept only where a decision records it.

## Background & current state

Paths beginning with `app/`, `helpers/` or `interfaces/` are relative to `packages/core/src/web/`. Line references describe the starting checkout `403803cf5` on `r6/colorbar`; those of the redesign describe `fac2bab75` (before it) and branch `simon-r2-colorbar` (after it).

### The request

The product owner asked on 2026-12-10 (translated from Traditional Chinese): "LightBurn's colour bar (other laser software very often has one too), usually in the bottom row. If the colour chosen is not among the current layers, create a new layer. The default layer colours can follow LightBurn / xTool / RDWorks (rdlaser), but tune the colours a little so the saturation is not so strong — a bit more harmonious. The feature can be turned on and off through the menu."

After seeing the full-width row, the product owner asked on 2026-12-11 (verbatim): 「Color Bar: 解析度在左下角的顯示可以收掉，我們改成迷你版的 Color Bar 在黑色的 Pill 裡面。預設只顯示 黑色 1 方塊，但是有用到的圖層顏色再顯示出來就好。如果無選取物時，點擊 Color Button 應該要選取該 Button 的顏色圖層。另外有一個 "移動到" 的小 ICON BUTTON 按下後跳出 color 清單，user 選了之前沒用過的顏色就開新圖層。透過 Color Bar 切換圖層的，如果導致某個圖層沒有物件了，就刪除那個圖層。同時，透過 Color Bar 產生新圖層的，可以複製原圖層的參數。另外每個顏色要顯示 1-20 的編號。」

Translated: drop the resolution read-out at the bottom left and put a mini colour bar there, inside a black pill. By default show only the black 1 square, plus the layer colours that are in use. With nothing selected, a colour button should select that colour's layer. A small "Move to" icon button opens the colour list; a colour not used before opens a new layer. When switching layers through the colour bar leaves a layer without objects, delete that layer. A layer created through the colour bar can copy the parameters of the original layer. Every colour shows its number, 1–20.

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

### Before the redesign (checkout `fac2bab75`, 2026-12-11)

- **The row.** `app/components/beambox/LayerColorBar/index.tsx` drew all twenty palette swatches and the document's other colours as a 32 px row, the last flex child of `#svg_editor` in `SvgEditor.tsx`; `utils/overflow.ts` moved what did not fit into a More button. The drawers kept their distance through `--layer-color-bar-height` (`app/widgets/dockable/ToolBarDrawerContainer.module.scss:5`).
- **The resolution read-out.** `app/components/beambox/SvgEditor/DpiInfo.tsx` printed `Resolution: N DPI` for the layers selected in the panel (`useConfigPanelStore`, laser layers only, not in inner engraving) from the string `resolution.readout`. It sat in `.dpi-wrapper`, a `data-canvas-obstacle` at the left of `.readouts` in `.bottom-right`, and `app/components/beambox/SvgEditor/useDpiClearance.ts` centred it against the zoom control's row (`--dpi-bottom`) and scrolled a selected object back into view when the overlays grew. The resolution is also in the layer parameters (`app/components/beambox/RightPanel/ConfigPanel/DpiBlock.tsx`) and Document Settings. Path Preview shows its own resolution and is not part of this change.
- **The pills.** `app/components/beambox/SvgEditor/TimeEstimationButton.module.scss` and `CanvasControl.module.scss` next to it: `rgba(0, 0, 0, 0.6)`, `box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 1px 3px rgba(0, 0, 0, 0.14)`, white text, 40 px high, 44 px for a coarse pointer, a window or a canvas 600 px or narrower, fully rounded. Controls inside answer the pointer with a `rgba(#fff, 0.16)` wash and take focus as a 2 px `$focus-edge-color` outline outside a 2 px white band (`app/components/common/ZoomBlock.module.scss:78-107`); the divider is 1 × 16 px `rgba(255, 255, 255, 0.3)`.
- **Moves.** A swatch moved the selection to an existing layer through `moveToOtherLayer` (`helpers/layer/layer-helper.ts`), which records its own entry, and to a new layer through a `Move Elements to New Layer` batch. A new layer took the default parameters. No layer was ever deleted.
- **Helpers the redesign reuses.** `cloneLayerConfig` (`helpers/layer/layer-config-helper.ts:720`) copies every readable parameter of one layer to another, `data-color` included; "Duplicate layer" (`cloneLayer`) uses it. `deleteLayerByName` (`helpers/layer/deleteLayer.ts:15`) removes one layer into a parent command and keeps inner-engraving objects in step.

## Goals & non-goals

Goals

1. A mini colour bar in a dark pill at the bottom left of the canvas, in the place of the resolution read-out and in the visual language of the Estimate time and zoom pills, on desktop, web and phones.
2. The pill shows the colours the laser layers use — black 1 in a new document — each with its palette number, marks the current layer's colour, and names colour, number and layers in tooltips and to screen readers.
3. With nothing selected a colour makes its layer the current layer; with a selection it moves the objects there.
4. A Move to list with all twenty colours; a colour no layer has yet creates its layer, with the parameters of the layer the objects came from (or of the current layer).
5. A move that leaves a layer without objects deletes that layer; creating, moving and deleting are one undo step.
6. On and off from the View menu (web and native), Preferences and the pill itself; the choice is remembered and follows across tabs.
7. Twenty default layer colours derived from LightBurn's families and order, less saturated, each at least 3:1 against white, used by the bar, by new layers and by the layer colour picker.
8. Documents keep their stored colours; import by colour keeps exact colours.

Non-goals

- ~~Phones (600 px and narrower).~~ Superseded 2026-12-11 (decision 11): the pill is no taller than the zoom control, so phones show it.
- Swatches on the pill for colours no layer uses. They are one click away in the Move to list.
- A resolution read-out on the canvas.
- Tool layers (LightBurn T1/T2). Beam Studio has no layer type that is kept out of the job; that is a feature of its own.
- Matching imported colours to the nearest palette colour (LightBurn, xTool). Import by colour keeps exact colours here, by requirement.
- Selecting all objects of a layer by clicking its colour (xTool). The Layers panel already has "Select all in layer".
- Docking the bar on another edge, reordering or editing the palette, per-document palettes.
- Swatches for printing, full-colour, UV ink and inner-engraving layers.
- Applying saved Layer Color Config parameters to layers created from the bar; they copy the source layer's parameters instead (see Risks & follow-ups).
- A message when an emptied layer is deleted (decision 12).
- Translations other than English and Traditional Chinese in this change; the other 21 languages follow before release.

## Scenarios

1. **Turn the pill on and off.** A user who does not want the pill hides it from the View menu, and finds it hidden again after a restart and in the other tabs.
2. **Sort a drawing into layers.** A user draws on Layer 1 (black 1), selects the outline of a part, opens Move to and picks red 3: a red layer with Layer 1's speed and power takes the outline. They select the text and pick blue 2: Layer 1 is now empty and goes away. The pill shows blue 2 and red 3.
3. **Choose the layer before drawing.** With nothing selected, a user clicks red 3 on the pill and draws a rectangle; it lands on the red layer.
4. **Read the document from the pill.** A user opens a file and sees at a glance which colours it uses, by number, which layer is current, and what each layer is called.
5. **Take it back.** After scenario 2, one Undo brings Layer 1 back with the text on it and takes the blue layer away; a second Undo does the same for the outline.
6. **Work without a mouse.** A keyboard or screen-reader user reaches the pill with Tab, moves along it with the arrow keys, opens Move to with Enter and picks a colour with the arrow keys and Enter.
7. **Add layers the usual way.** A user clicks "+" in the Layers panel several times, or changes a layer's colour with the picker, and gets colours from the same palette.

## Acceptance criteria

Unless a criterion says otherwise: open the editor (`#/studio/beambox`) with a laser work area (the default), in normal editing mode, on a new document (one layer, Layer 1, black).

### 1. The pill, its place, on and off

- **AC1.1 Default.** On a profile that never used the setting, the bottom left of the canvas shows a dark pill, 40 px high: one black swatch numbered 1 with a white ring (the current layer), a thin divider, and the Move to button. Its bottom edge lines up with the Estimate time and zoom pills on the right, 20 px above the bottom of the canvas, and it starts 31 px from the left edge of the canvas (25 px at 600 px and narrower). There is no resolution read-out on the canvas, and no colour row under it. *Edge:* a profile from an earlier version behaves the same; nothing is written to storage until the user changes the setting.
- **AC1.2 Controls.** All of these act on the same setting and show the same state: View → Toolbars → Layer Color Bar in the web menu and the same item in the native menu on desktop (both toggle, with a check mark while the pill is on); the Layer Color Bar switch in Preferences → Editor, applied with the dialog's Apply button; right-click on the pill → Layer Color Bar, which is checked and turns the pill off. *Edge:* a pill that is off has no context menu; it comes back from the View menu or Preferences.
- **AC1.3 Remembered and shared.** The choice survives a restart. On desktop, a second tab shows or hides the pill when the first one changes it, without reloading, and its native menu check mark follows.
- **AC1.4 Where it does not appear.** No pill, whatever the setting: in Path Preview; in an inner-engraving document; with a work area that has no laser module (`fuv1`). Phones show it. *Edge:* the pill is shown but disabled (contents at 40 % opacity, not focusable, no tooltips, the list closed) while the canvas is not in normal editing: camera preview, curve-engraving and autofocus modes, path editing and text editing.
- **AC1.5 Layout.** The pill is exactly as high as the pills beside it: 40 px, and 44 px with a coarse pointer, in a window 600 px or narrower, or on a canvas 600 px or narrower. When the pill and the Estimate time and zoom pills do not fit on one line, the pill takes a line of its own above them (4 px apart); when it is wider than the canvas allows, its swatches wrap onto a second row and it becomes a rounded box with the Move to button centred on the right. Fit to window keeps the drawing clear of the pill as of the other pills. When the pill moves onto its own line while an object is selected, the canvas scrolls just enough to keep the object in view. Drawers (Elements, AI Generate, Generators, Beamy) reach the bottom of the window, and the canvas has its full height.

### 2. Move the selection to a colour's layer

Operate: select one or more objects; click a swatch on the pill, or click Move to… and a colour in the list.

- **AC2.1 Layer exists.** The objects move to the laser layer whose colour it is and are drawn in it (with View → Use Layer Color on). That layer becomes the current layer; the objects stay selected. One Undo puts every object back on its former layer in its former stacking order and brings back any layer AC2.8 deleted; Redo does it all again.
- **AC2.2 No layer has the colour** (a colour picked in the list, or black 1 when no laser layer exists). A new layer is created on top with that colour and the next free name `Layer N` (as "+" names it), with the parameters of the layer the objects came from: the current layer when it holds some of them, otherwise the top-most layer that does. Printing and full-colour layers never lend their parameters; when only they held the objects, the new layer has the default parameters of a new layer. The selection moves into it and it becomes the current layer. One Undo removes the new layer, returns the objects and brings back any layer AC2.8 deleted; Redo brings it all back.
- **AC2.3 Several layers share the colour.** The target is the current layer when it has the colour; otherwise the top-most one that is neither locked nor hidden.
- **AC2.4 Already there.** When every selected object is already on the target, nothing moves, nothing is deleted and the undo history gets no entry; the target becomes the current layer.
- **AC2.5 Only locked or hidden layers have the colour.** Nothing moves and no layer is created or deleted. A warning names the layer: `Layer “…” is locked or hidden. Unlock and show it to move objects to it.` Clicking again replaces the message instead of stacking a second one.
- **AC2.6 Printing layers in the selection.** When a selected object sits on a printing layer, the existing confirmation ("Move selected element to … and convert it into laser element?") is shown first, with the target's name. Cancel leaves everything as it was — no layer is created, nothing moves, nothing is deleted.
- **AC2.7 Printing layers are never targets.** A printing or full-colour layer is not matched even when its `data-color` equals the colour; the pick creates a laser layer as in AC2.2.
- **AC2.8 Emptied layers are deleted.** Every layer that held some of the selected objects and holds no object after the move (its title and filters aside) is deleted, in the same undo step as the move. Never deleted: the destination; a layer that still holds other objects; a layer that held none of the selection, even when it is empty; the last remaining layer of the document. *Edge:* a selection from three layers, two of which it empties, deletes those two; one Undo brings both back in their places with their names, parameters and objects.
- *Edge:* a multi-selection across several layers moves as a whole, in one undo step, also after it has been rotated. Objects in a group move with the group.

### 3. Choose the layer for the next shape

Operate: clear the selection (Escape or click empty canvas); click a swatch on the pill, or Move to… and a colour in the list.

- **AC3.1 Layer exists.** It becomes the current layer: highlighted in the Layers panel, shown in Parameter Settings, and the next shape drawn lands on it. The undo history gets no entry, and no layer is deleted, the previous current layer included, even when it is empty.
- **AC3.2 No layer has the colour.** A new layer is created with that colour, named as "+" names it, with the parameters of the current layer (the defaults when the current layer is a printing or full-colour layer), and becomes current. One Undo removes it.
- **AC3.3 Locked or hidden.** A locked or hidden layer still becomes current, as it does when clicked in the Layers panel. With several matches the order of AC2.3 applies, then any match.

### 4. Read the document from the pill

- **AC4.1 Colours in use.** The pill has one swatch for each colour at least one laser layer has: palette colours in palette order (whatever the order of the layers), then colours outside the palette in layer order from the bottom. A palette colour no laser layer has is not on the pill. With no laser layer at all, the pill shows black 1.
- **AC4.2 Numbers.** Each palette swatch carries its palette number, 1–20 (the order of the table in Design), centred, in 11 px semibold tabular figures (12 px on touch): white on the darker colours, and a deep shade of the colour itself (black at 78 % over it) on green 4, yellow 5, cyan 7, gray 9, sky blue 15 and rose 18, where white would read worse. A colour outside the palette has no number.
- **AC4.3 Current.** The swatch of the current layer's colour has a 2 px white ring 2 px outside it. The ring moves nothing.
- **AC4.4 Names.** Hovering or focusing a swatch shows the colour name, its number and what a click reaches: `Blue 2: Layer 2`; with several layers, their names from bottom to top separated by commas; `Red 3: new layer` when no layer has it; `#FF6600: Imported` for a colour outside the palette. In Traditional Chinese: `藍色 2：圖層 2`, `紅色 3：新增圖層`.
- **AC4.5 Always current.** The swatches, marks and names follow layer creation, deletion, recolouring, renaming, lock and visibility changes, a change of current layer, undo and redo, and opening another file, without reloading.
- **AC4.6 The Move to list.** The button at the end of the pill is called "Move to…" (移動到…) while objects are selected and "All colors…" (所有顏色…) otherwise, in its tooltip and its accessible name. A click opens a popover above it with the twenty palette colours, numbered, in two rows of ten; a 4 px dark dot under each colour a laser layer has; a dark ring around the current layer's colour; tooltips as in AC4.4. A pick closes the popover; so does a second click on the button, a click elsewhere or Escape.
- *Edge:* twenty layers in twenty colours: twenty numbered swatches, wrapping as AC1.5 says when the canvas is narrow; every colour in the list has a dot.

### 5. Work without a mouse

- **AC5.1 One Tab stop.** Tab reaches the pill once (on the current layer's swatch, or the item focused last) and leaves it with the next Tab. Arrow Left and Right move between the swatches and the Move to button and wrap around; Home and End jump to the ends. The focused item has a 2 px blue ring outside a 2 px white band, which reads differently from the white current-layer ring.
- **AC5.2 Activation.** Enter or Space does what a click does. Focus stays on the swatch afterwards and the selection is kept, so a second colour can be tried at once. A mouse click does not leave focus on the swatch: the keyboard goes back to the canvas, so Delete, the arrow keys and undo act on the selection right away.
- **AC5.3 No side effects.** Arrow keys pressed in the pill or its list do not nudge the selected objects, and Enter or Space trigger no canvas shortcut.
- **AC5.4 Names.** The pill is a toolbar named "Layer Color Bar". Each swatch is a button named as in AC4.4; the current one says so, `Blue 2: Layer 2 (current layer)`, and is marked as current (`aria-current`). The Move to button reports whether its list is open (`aria-expanded`) and which element it controls.
- **AC5.5 The list by keyboard.** Enter or Space on Move to opens the list with focus on the current layer's colour (else on 1). Arrow Left and Right move through all twenty and wrap; Arrow Up and Down move between the rows and stay put at the edge; Home and End jump to 1 and 20. Enter or Space picks, closes the list and returns focus to Move to. Escape closes it, returns focus to Move to and does not clear the selection.

### 6. Add layers the usual way

- **AC6.1 New document.** Layer 1 is `#333333`, as before. "+" then gives `#215CB6`, `#B53031`, `#3C9D6A` and so on in palette order.
- **AC6.2 First free colour.** A new layer without a given colour gets the first palette colour that no layer of the document uses; when all twenty are in use, the sequence continues from where it stopped and wraps. *Edge:* after opening a file that already uses black, blue and red, "+" gives green, not a second blue.
- **AC6.3 Picker presets.** The colour picker of a laser layer in the Layers panel offers the twenty palette colours as presets, in two rows of ten, above the free picker. Printing layers keep their ink presets; the fill and stroke pickers keep their nine presets.
- **AC6.4 Existing colours stay.** Opening a document made before this change shows every layer in its stored colour. Importing an SVG "by color" names and colours each layer by the file's exact colour, and a DXF layer keeps its own colour. Layers created with a fixed colour by a feature (pass-through guide marks, keychain, stamp, Print and Cut, material test) keep that colour.

## Must not change

Every shared file the design touches, with its callers and the behaviour each must keep. The redesign (2026-12-11) added the first four entries and changed the SvgEditor, drawer and language entries; the palette entries are from the first build and still hold.

**`helpers/layer/layer-helper.ts`** — `createLayer` takes an optional `configFrom` element: the new layer clones that layer's parameters through `cloneLayerConfig` instead of `initLayerConfig`, and its colour is still set afterwards (from a hex name, `hexCode` or the palette). The colour bar is its only user. `getSelectionSourceLayers`, `getObjectLayer` and `getLayerName` are read, not changed. Callers of `createLayer` (none passes `configFrom`) and what each must keep:

- `app/svgedit/svgcanvas.ts:1989` — Layer 1 of a new document: `#333333`, default parameters, and its `Create Layer` entry still does not mark the document as changed.
- `app/components/beambox/RightPanel/AddLayerButton.tsx:27` — "+" creates `Layer N` with default parameters, selects it; colour from the palette.
- `app/svgedit/operations/import/appendUseElement.ts:79` — import by colour: layer named and coloured by the exact file colour; import by layer and image trace: named by the source, colour from the palette.
- `app/svgedit/operations/import/appendUseElement.ts:130`, `app/svgedit/operations/import/importSvg/utils/handleBitmapImport.ts:23` — single-layer and bitmap imports: one new layer, colour from the palette.
- `app/svgedit/operations/import/importDxf.ts:157` — DXF layer colour from `rgbCode`.
- `app/components/pass-through/sliceWorkarea.ts:58,138,215` — guide-mark layer keeps `#9745ff`; slice and reference layers get a palette colour.
- `app/components/dialogs/KeyChainGenerator/exportToCanvas.ts:29,94,131,150`, `app/components/dialogs/PrintAndCut/utils/generateCutLayer.ts:117`, `app/components/dialogs/StampGenerator/exportToCanvas.ts:26`, `app/components/dialogs/PuzzleGenerator/geometry/svgExport.ts:245`, `app/components/dialogs/MaterialTestGeneratorPanel/index.tsx:110,133`, `app/components/dialogs/MaterialTestGeneratorPanel/InnerEngraving/generate.ts:197` — fixed `hexCode` kept.
- `app/components/dialogs/MaterialTestGeneratorPanel/index.tsx:229`, `app/components/dialogs/MaterialTestGeneratorPanel/InnerEngraving/generate.ts:170`, `app/actions/beambox/svgeditor-function-wrapper.ts:179` — one new layer per call, colour from the palette, each distinct while free colours remain.
- Callers of `moveToOtherLayer` (`app/components/beambox/SvgEditor/Workarea.tsx:236`, `app/components/beambox/RightPanel/useSelectionLayer.ts:76`, `app/components/beambox/RightPanel/ConfigPanel/ConfigPanel.tsx:574`) — same move, same confirmation, same single history entry, no layer deleted. The colour bar no longer calls it: it builds its own batch so that the deletions share the move's undo step.

**`helpers/layer/deleteLayer.ts`** — read, not changed. The pill deletes an emptied layer with `deleteLayerByName(name, { parentCmd })`; `deleteLayers` (Layers panel, with its default-layer fallback) and `removeDefaultLayerIfEmpty` (imports) behave as before.

**`helpers/layer/layer-config-helper.ts`** — read, not changed: `cloneLayerConfig` copies parameters for `createLayer({ configFrom })` as it does for "Duplicate layer".

**`app/components/beambox/SvgEditor/SvgEditor.tsx`, `SvgEditor.module.scss`; `SvgEditor/DpiInfo.tsx`, `DpiInfo.module.scss`, `useDpiClearance.ts` (removed); `SvgEditor/useOverlayClearance.ts` (new)** — the resolution read-out and the colour row are gone; the pill sits in the read-out's slot (`.layer-colors`, formerly `.dpi-wrapper`, still a `data-canvas-obstacle`, `display: none` while empty) at the left of `.readouts`. `useDpiClearance` becomes `useOverlayClearance`, which keeps only the selection clearance; the vertical centring of the read-out (`--dpi-bottom`) is gone, since the pill is as high as the zoom control's row.

- Estimate time and zoom pills (`.controls`) — same place (20 px from the bottom and right of the canvas), size, wrapping and behaviour; still a `data-canvas-obstacle`.
- `app/components/common/ZoomBlock.tsx:173` (zoom menu anchor, `closest('[data-canvas-obstacle]')`) — still finds the controls group.
- `app/svgedit/workarea.ts:136` (`getCanvasViewport`, Fit and the selection clearance) — the visible area still ends above the highest obstacle; an empty slot has no size and is ignored.
- Selection clearance — when the overlays grow (the pill taking a line of its own, the preview photo caption) while an object is selected, the canvas still scrolls just enough to keep it visible.
- Phones — `PreviewFloatingBar` under the readouts as before.
- Path Preview — the readouts block is still not rendered; PathPreview's own resolution display is untouched.
- Inner engraving — no pill, as there was no read-out.
- Banner, guidance strip, rulers, the canvas — unchanged; the canvas regains the 32 px the row took.
- `helpers/menubar/view.ts:54-66` (zoom with window) — still refits the view when `#workarea-container` changes size; turning the pill on or off no longer changes that size.

**`app/widgets/dockable/ToolBarDrawerContainer.module.scss`** — `bottom: 0` again, as before 91-3.

- Elements, AI Generate, Generators and Beamy drawers — same width, top edge and behaviour, full height.

**`interfaces/ILang.ts`, `app/lang/*.ts` (all 23)** — `resolution.readout` removed (only `DpiInfo` read it; `resolution.title` and `resolution.values` stay for `RightPanel/ConfigPanel/DpiBlock.tsx` and Preferences → Engraving); `layer_color_bar.more` removed (the More button is gone); `layer_color_bar.all_colors`, `move_to` and `numbered_color` added in `en.ts` and `zh-tw.ts`. No other key changes. The other 21 files lack the three new keys until they are translated, and the type check says so; they must be filled before release (a language with the block but without a key would show no Move to name).

**`app/constants/layerColorPalette.ts`** — comment of `layerColorBarBackground` only; values and order unchanged.

**`app/constants/color-constants.ts`** — `randomLayerColors` takes the new palette.

- `helpers/randomColor.ts` — the only reader; still returns a `#RRGGBB` string and still starts with `#333333`.
- Every other export (`objectsColorPresets`, `PrintingColors`, `printingLayerColor`, `CMYK`, `DefaultColorConfigs`, the engrave and cut colours) — unchanged values.

**`helpers/randomColor.ts`** — `getColor()` skips palette colours the document already uses.

- `helpers/layer/layer-helper.ts` (`createLayer`) — still gets one valid colour per call; the colour is taken only when neither a hex name nor `hexCode` is given.
- `app/svgedit/svgcanvas.ts:1984` (`reset()` on clear) — the first layer of a new document is still `#333333`.

**`app/widgets/ColorPicker.tsx`, `ColorPicker.module.scss`** — a fourth preset set, `layer`, shown in two rows of ten through the new `.two-rows` class (234 px wide: ten 18 px blocks and nine 6 px gaps, the width of the picker panel).

- `app/components/beambox/RightPanel/LayerPanel/LayerList.tsx:204` — laser layers get `layer`; 4C printing layers keep `cmyk`, printer layers `cmykw`; the trigger button, its name, OK/Cancel and Escape behave as before.
- `app/components/beambox/RightPanel/ColorPanel.tsx`, `app/components/beambox/RightPanel/OptionsBlocks/MultiColorOptions.tsx`, `app/components/beambox/RightPanel/DragImage.tsx`, `app/components/dialogs/AddColorConfigModal.tsx` — they pass no `colorPresets` and keep the nine `objectsColorPresets` in one row; the new class is not applied to them, nor to the `cmyk` and `cmykw` sets.

**`interfaces/Preference.d.ts`, `app/stores/globalPreferenceStore.ts`, `src/__mocks__/@core/app/stores/globalPreferenceStore.ts`** — one optional key, `layer_color_bar`.

- Every existing key keeps its default and its write and receive path; `DEFAULT_PREFERENCE` in `app/actions/beambox/beambox-preference.ts` is not edited.
- Settings (`app/components/settings/shared/hooks/useSettingStore.ts`) — staged edits, Apply and Cancel as before.
- Tab sync — inbound changes update the store without writing or re-sending.

**`app/actions/beambox/menuActions.ts`, `app/components/beambox/TopBar/useMenuData.ts`, `apps/app/src/node/menu-manager.ts`, `apps/app/src/implementations/menu.ts`** — one more checkbox in View → Toolbars.

- Standard Toolbar and Arrange Buttons items — same ids, labels, check and enabled states.
- Every other menu item, id, accelerator and the phone menu (which has no Toolbars submenu) — unchanged.
- Native menu rebuild and tab focus — existing item states re-applied as before, plus the new check mark: `apps/app/src/implementations/menu.ts` subscribes to the new key and sets it in `updateToolbarMenu`, next to the two toolbar items that function already sets.

**`app/components/settings/categories/Editor/Workarea.tsx`** — one more switch (`#layer-color-bar-switch`) after the toolbar switches; the existing switches and their order above it stay. It is the fourth switch of the page, so `Editor/index.spec.tsx` addresses the later switches one index higher and its four snapshots gain the switch; nothing else in them changes.

**Existing specs and snapshots** — edited alongside the files they test. Redesign: `SvgEditor/SvgEditor.spec.tsx` (its two snapshots change `dpi-wrapper`/`MockDpiInfo` into `layer-colors`/`MockLayerColorBar` and lose the row), `helpers/layer/layer-helper.spec.ts` (two `createLayer` cases added), `app/lang/layerColorBarLabels.spec.ts` (the new placeholder); `SvgEditor/DpiInfo.spec.tsx` with its snapshot and `SvgEditor/useDpiClearance.spec.ts` go with their files. First build: `settings/categories/Editor/index.spec.tsx` (above), `RightPanel/LayerPanel/LayerList.spec.tsx`, `app/widgets/ColorPicker.spec.tsx`, `app/actions/beambox/menuActions.spec.ts`, `TopBar/Menu.spec.tsx`, `apps/app/src/node/menu-manager.spec.ts`. Existing assertions are kept, and extended only where they pin a list the new item joins.

**`apps/web/cypress/e2e/`** — no spec selects `#layer-color-bar`, the resolution read-out or `.dpi-wrapper` (checked 2026-12-11); `top-bar/path-preview-ghost.spec.ts:146` finds Estimate time under `[class*="bottom-right"]`, which still holds. Five specs assert the colour of the second or third layer added with "+" and were updated to the new sequence in the first build: `top-bar/view.spec.ts:50,56`, `right-panel/layer-panel-basic.spec.ts:39`, `right-panel/move-element.spec.ts:51,80`, `right-panel/layer-panel-operations.spec.ts:122`, `right-panel/layer-panel-advanced.spec.ts:36,54`. The assertions on `#333333` (Layer 1) and on colours that come from an imported file (`canvas/upload-with-machine.spec.ts`, `right-panel/svg-pdf-ai.spec.ts`, `right-panel/svg-laser-layering.spec.ts`) must pass unchanged.

## Design

`LayerColorBar/` and `SvgEditor/` below are `app/components/beambox/LayerColorBar/` and `app/components/beambox/SvgEditor/`; `utils/` is `LayerColorBar/utils/`.

### Placement

The pill (`LayerColorBar/index.tsx`) is the left item of the canvas's bottom overlay row (`.readouts`, `SvgEditor/SvgEditor.tsx:171`), in the slot the resolution read-out had (`.layer-colors`, `SvgEditor/SvgEditor.tsx:173`, a `data-canvas-obstacle`); the Estimate time and zoom pills stay on the right of the same row (`.controls`). The row's own rules place it: 20 px above the bottom of the canvas, 31 px from its left edge (25 px at 600 px and narrower), bottoms aligned, and, when the two groups do not fit side by side, the pill on a line of its own above the pills (`flex-wrap`, 4 px row gap).

- It belongs to the canvas, like the zoom pill: hidden with the overlays in Path Preview, absent in inner engraving, and it does not take canvas height, so the 32 px row of the first build and its CSS variable are gone; the drawers reach the window bottom again.
- It replaces the resolution read-out, which the product owner dropped. The resolution of the selected layers is in Parameter Settings (`DpiBlock`) and the default in Document Settings.
- The overlay block's height still drives the selection clearance: `useOverlayClearance` (`SvgEditor/useOverlayClearance.ts`) observes the canvas and the overlay block and, when the visible area shrinks while an object is selected, scrolls just enough to keep it in view (the part of `useDpiClearance` that still applies).

### The pill

The same glass as `TimeEstimationButton` and `CanvasControl`, and the same height in every case they change height (`LayerColorBar/LayerColorBar.module.scss`). Sizes are on the 4 px scale.

| Part | Fine pointer | Coarse pointer, window or canvas ≤ 600 px |
| --- | --- | --- |
| Pill | min-height 40 px, radius 20 px (a pill on one row, a rounded box when wrapped), padding 0 4 px; `rgba(0, 0, 0, 0.6)`; `box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 1px 3px rgba(0, 0, 0, 0.14)` | min-height 44 px, radius 22 px, padding 0 2 px |
| Cell (the button and hit target) | 32 × 32 px, radius 8 px, 4 px above and below | 40 × 40 px, 2 px above and below |
| Swatch | 24 × 24 px, radius 6 px, the layer colour, a 1 px inner edge `rgba(255, 255, 255, 0.16)` so black and navy stay apart from the glass | 28 × 28 px, radius 8 px |
| Number | centred, 11 px, weight 600, tabular figures; white, or `rgba(0, 0, 0, 0.78)` where that contrasts more (green, yellow, cyan, gray, sky blue, rose) | 12 px |
| Current layer | `outline: 2px solid #fff`, offset 2 px: a ring 32 px across, exactly the cell | 36 px across |
| Hover / pressed | the cell takes a `rgba(255, 255, 255, 0.16)` / `0.24` wash, 0.12 s, no transition with reduced motion — as the zoom control's buttons | same |
| Keyboard focus | 2 px `$focus-edge-color` outline 2 px outside the cell over a 2 px white band, as the zoom control | same |
| Divider | 1 × 16 px `rgba(255, 255, 255, 0.3)`, 4 px each side, as in `CanvasControl` | same |
| Move to | a cell with a 20 px white icon: an arrow entering a box (1.6 px stroke, round caps) | 40 × 40 px cell |
| Disabled | the contents at 40 % opacity | same |

- The first swatch and the Move to button sit concentric with the pill's round ends: their cells' centres are 20 px (22 px) from the ends, the pill's radius.
- Width: 49 + 32 × n px for n colours (81 px for one, 145 px for three, 689 px for twenty); 53 + 40 × n px on touch.
- **Numbers on the swatch**, as LightBurn draws its palette numbers: no extra width per colour, and the number is read with the colour. The ink is chosen per colour (`takesDarkNumber`, `LayerColorBar/index.tsx:56`) by WCAG contrast against white and against `#1e1e1e` (equal at a relative luminance of about 0.21); the dark ink is translucent black, so it is a deep shade of the swatch's own colour rather than a grey.
- A colour outside the palette has an unnumbered swatch.
- Colour is never the only cue: the number, the tooltip and the accessible name carry it too.

### The Move to list

An Ant Design popover (no arrow, `placement="topLeft"`, 8 px padding, white) anchored on the Move to button. A grid of ten 32 px columns and 4 px row gap: two rows, 336 × 100 px overall. Each cell is 32 × 40 px: the 24 px numbered swatch at the top (4 px down), and, when a laser layer has the colour, a 4 × 4 px `#1e1e1e` dot 4 px from the bottom — under the swatch, where a dock marks a running app. The current layer's colour has a 2 px `#1e1e1e` ring 2 px out; hover is a `rgba(0, 0, 0, 0.06)` wash, focus a 2 px blue ring at the cell's edge. The list keeps 32 px cells on touch screens so that ten fit across a 360 px phone.

The button is named for what a pick does: "Move to…" while objects are selected (`useSelectedElementStore`), "All colors…" otherwise, when a pick chooses or creates a layer and moves nothing.

### What a click does

Bar layers are laser layers: `laserModules.has(module)` and not full colour (`isBarLayer`, `utils/barState.ts:40`). Colours compare as upper-case `#RRGGBB`. A swatch on the pill and a colour in the list do the same (`applySwatch`, `utils/applySwatch.ts:116`).

Target for a colour: the layers with that colour → prefer unlocked and visible → among those the current layer, else the top-most. If none is unlocked and visible, the same order over all matches gives a *blocked* target.

| | A usable layer has the colour | Only locked or hidden layers have it | No layer has it |
| --- | --- | --- | --- |
| **Objects selected** | Move the selection there and delete the layers it empties: one `Move Elements to Layer` batch; it becomes current. No entry when everything is already there. | Warning message; nothing changes. | Create `Layer N` with the colour and the source layer's parameters, move the selection in, delete the layers it empties — one `Move Elements to New Layer` batch; it becomes current. |
| **Nothing selected** | Make it current (`layerManager.setSelectedLayers`); no history entry. | Make it current, as the Layers panel does. | Create the layer with the current layer's parameters (`createLayer`, entry `Create Layer`) and make it current. |

"No layer has it" is reached from the list for any unused colour, and from the pill only through black 1 when no laser layer exists.

- **The move** (`moveSelection`, `utils/applySwatch.ts:69`). The elements are taken with `getSelectedElements(true)`, which ungroups a multi-selection, before anything is created (creating a layer clears the selection); the source layers are the layers they sit in at that moment. The batch then holds, in order: the new layer (`createLayer(name, { configFrom, hexCode, initConfig, parentCmd })`), the move (`moveElementsToLayer`), and one `deleteLayerByName(name, { parentCmd })` per emptied layer. It is added to the history once; `layerManager.setSelectedLayers([destination])` and `selectionManager.multiSelect(elements)` follow, inside `keepFocusDuring` so that the selection change does not take keyboard focus.
- **Which layers are deleted.** After the move, each source layer other than the destination whose element children are only `title` and `filter` (`CanvasElements.defElems`) is deleted, never while the document has a single layer. A layer that held none of the selection is never a source, so a layer that was empty before is never touched. `deleteLayerByName` also keeps inner-engraving objects in step. Undo unapplies the batch in reverse — the deleted groups go back in their places before the elements return to them, then the new layer goes — and `layerManager.resync()` runs centrally.
- **Which parameters a new layer takes** (`getConfigSource`, `utils/applySwatch.ts:42`). Among the source layers that are bar layers: the current layer if it is one of them, else the top-most in document order. With nothing selected, the current layer if it is a bar layer. None → the defaults (`initLayerConfig`). The copy is `cloneLayerConfig` through `createLayer({ configFrom })`: every readable parameter (preset name, speed, power, repeat, the pass-through reference flag…), after which the new colour is set.
- The printing-to-laser confirmation is shown before anything is created, moved or deleted, with the target's name (the future name for a new layer) and the dialog `moveToOtherLayer` uses.
- After a pointer click the swatch gives focus up itself, so the canvas shortcuts work at once; after Enter or Space it keeps it (`event.detail` tells the two apart).
- The target is resolved again from `layerManager` at the moment of the click, so a lock or visibility change that has not reached the pill yet cannot send objects to a locked or hidden layer.
- The warning of the blocked case is a message with a fixed key (`layer-color-bar-layer-unavailable`) and `role="alert"`: repeated clicks update one message, and screen readers announce it.
- Neither batch is called `Create Layer`, so both always count as a change of the document (`undoManager.ts:128`).
- Layer state is written only through `layerManager` and the existing helpers.

### What the pill shows

The pill derives its state from `useLayerStore` (`layers`, `currentLayerName`) and re-reads the layer attributes when `useHistoryStore`'s `version` changes, which covers recolouring, locking, hiding, module changes, undo and redo. `buildSwatches` (`utils/barState.ts:104`) gives, for the twenty palette colours (numbered 1–20) and for each other colour of a bar layer, the names of its layers (bottom to top), whether one of them is the current layer, and the target. `getPillSwatches` (`utils/barState.ts:122`) keeps those a layer uses — palette colours first in palette order, then the others in layer order — and falls back to black 1 when there are none. The list always shows the twenty palette colours.

### Keyboard and screen readers

`role="toolbar"`, one roving `tabindex` over the swatches and the Move to button (the item focused last, else the current layer's swatch, else the first), Arrow Left/Right with wrap-around, Home and End; key events the pill handles do not reach the canvas shortcuts. Swatches are native buttons, so Enter and Space work without extra code. The list is a `role="group"` named like the button, which points to it with `aria-controls` while open; it adds Arrow Up/Down by a row of ten; Escape closes it and focus returns to the button. A pick closes the list: with the pointer the keyboard goes back to the canvas, with Enter or Space focus returns to the button.

### On and off

- Preference `layer_color_bar?: boolean` in `GlobalPreference`. The store resolves an unset value to `true`; the key is not added to `DEFAULT_PREFERENCE`, so it is stored only once the user makes a choice and the default can still be changed for everyone who has not.
- **Default: on.** A bar that is off until found in a submenu will not be found, and the three reference programs all show theirs. The pill takes no canvas height of its own (the row of the first build took 32 px), and hiding it takes one right-click.
- Controls: View → Toolbars → Layer Color Bar (`LAYER_COLOR_BAR`) in the web menu and the native menu, a switch in Preferences → Editor (staged and applied with the dialog, like its neighbours), and a checked item in the pill's context menu that turns it off. The store's existing tab sync carries the change to other tabs; `apps/app/src/implementations/menu.ts` updates the native check mark.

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
| Colour bar | — | the pill: the colours in use, numbered, plus the document's other colours; the Move to list: all twenty |
| Default colour of a new layer (`randomColor`) | next of 17 Material colours, by a counter | first of the twenty that the document does not use; a counter when all are used |
| Layer colour picker, laser layers | 9 Ant Design presets | the twenty colours as presets, two rows of ten; the free picker stays |
| Layer colour picker, printing layers | ink presets | unchanged |
| Fill and stroke pickers | 9 Ant Design presets | unchanged |
| Colours stored in documents | — | never rewritten |
| Import by colour, DXF | exact file colour | unchanged |
| Layer Color Config dialog (`DefaultColorConfigs`) | pure RGB list | unchanged |

## Data contracts

- **Preference:** `layer_color_bar?: boolean` in the global preference object (`beambox-preference` in storage). Absent means on. Sent between tabs as `TabEvents.GlobalPreferenceChanged` with the key and the value, like every global preference. The redesign keeps the key: it now turns the pill on and off.
- **Menu action id:** `LAYER_COLOR_BAR`, a checkbox item in the web and native View → Toolbars submenu.
- **Palette:** `layerColorPalette` in `app/constants/layerColorPalette.ts`, an ordered `as const` list of `{ key, hex }` with upper-case `#RRGGBB`; `key` is the i18n key of the colour name, and the position + 1 is the number shown on the swatch. `randomLayerColors` is the list of its hex values.
- **Documents:** no new attribute and no format change. The pill reads `data-color`, `data-module`, `data-fullcolor`, `data-lock` and `display`, and writes only through `createLayer`, `cloneLayerConfig` (via `configFrom`), `moveElementsToLayer`, `deleteLayerByName` and `layerManager`. Nothing to add to `sanitize.js`.
- **History:** `Move Elements to Layer` — a batch holding the move batch (same text) and one removal per emptied layer; `Move Elements to New Layer` — a batch holding a `Create Layer` batch, the move batch and the removals. With nothing selected, a new layer is a plain `Create Layer` entry; choosing an existing layer records nothing.
- **i18n:** namespace `layer_color_bar` in `en.ts` and `zh-tw.ts`: `title`, `all_colors` (`All colors…` / `所有顏色…`), `move_to` (`Move to…` / `移動到…`), `numbered_color` (`%(color)s %(number)d`, giving `Blue 2` / `藍色 2`), `color_layers` (`%(color)s: %(layers)s`), `color_new_layer` (`%(color)s: new layer`), `current_layer` (`%s (current layer)`, wrapped around the accessible name), `separator` (between layer names: `, ` in English, `、` in Traditional Chinese), `layer_unavailable` (`%s` is the layer name) and `colors.<key>` for the twenty colour names. `more` (the first build's More button) and `resolution.readout` (the read-out) are removed from every language. Layer names in tooltips are the document's own: in Traditional Chinese the first layer is 預設圖層 and added ones are 圖層 N, as in the Layers panel.

## Performance and packaging

No new dependency. The pill recomputes its state from the layer list on layer-store and history changes: one pass over the layers (documents have tens of layers at most) and a map lookup per swatch. The first build's `ResizeObserver` on the row is gone; `useOverlayClearance` observes two elements, where `useDpiClearance` observed up to six. Tooltips and the list are rendered on demand by Ant Design. A move by colour adds at most one `deleteLayerByName` per source layer. No effect on file size, export or task generation.

## Rollout

First build: one branch (`r6/colorbar`), six commits: this PRD; the palette with the new-layer sequence and the picker presets; the bar with its preference and strings; the switch in the View menus and Preferences; the Cypress expectations; this PRD brought up to date with what was built. No migration: the preference is unset for everyone and resolves to on.

Redesign (2026-12-11, branch `simon-r2-colorbar`), four commits: `createLayer` learns `configFrom`; the move deletes the layers it empties in the same undo step and copies parameters into a new layer, and the bar state numbers the palette and picks the pill's colours; the pill replaces the row and the resolution read-out, with its strings; this PRD. The three new strings of `layer_color_bar` are translated into the remaining 21 languages before the release PR.

## Open decisions

1. ~~**Default on or off.** Recommended: on for everyone, stored only when the user changes it. Alternative: off for existing profiles and on for new ones, which needs a marker for "existing profile" and hides the feature from the people most likely to want it.~~ Built as recommended 2026-12-11; the product owner has not confirmed it yet.
2. ~~**Does the palette replace the default colours of new layers?** Recommended: yes — otherwise the second layer added with "+" has a colour that is not on the bar, and eight of today's seventeen defaults stay below 3:1 on white. Alternative: keep the Material sequence and add its colours to the bar as extra swatches.~~ Built as recommended 2026-12-11; the product owner has not confirmed it yet.
3. ~~**A click with a selection when only locked or hidden layers have the colour.** Recommended: do nothing and say why. Alternatives: move anyway (the objects become unselectable or invisible at once), or create a second layer of the same colour (two layers that look the same on the bar).~~ Built as recommended 2026-12-11; the product owner has not confirmed it yet.
4. ~~**Colours outside the palette.** Recommended: show them after a divider while a layer uses them, so imported files work with the bar. Alternative: palette only.~~ Built as recommended 2026-12-11. Redesign 2026-12-11: still shown while a layer uses them, after the palette colours, without a number and without a divider (the missing number sets them apart); they are not in the Move to list.
5. ~~**Palette size.** Recommended: twenty. Alternative: all thirty LightBurn families, of which six are pastels that would have to become different colours to reach 3:1 on white.~~ Built as recommended 2026-12-11; the product owner's numbering request (1–20) confirms twenty.
6. ~~**Placement.** Recommended: under the canvas, as wide as the canvas. Alternative: the full window width, under the panels too, as in LightBurn.~~ Built as recommended 2026-12-11, then superseded the same day by decision 8.
7. ~~**Yellow.** Recommended: keep the 3:1 rule and accept an ochre (`#AA8D27`). Alternative: a light yellow, which reads as "yellow" on the bar and nearly disappears as a line on the work area.~~ Built as recommended 2026-12-11; the product owner has not confirmed it yet.
8. ~~**Full-width row or mini pill.**~~ Decided by the product owner 2026-12-11: a mini colour bar in a dark pill at the bottom left of the canvas, in place of the resolution read-out, which is removed. The 32 px row, its More button and its CSS variable are gone.
9. ~~**Black 1 always on the pill, or only while a layer uses it.**~~ 2026-12-11: only while a layer uses it, so that the pill mirrors the layers (after the user's first sort, Layer 1 is often emptied and deleted, and black leaves the pill); black 1 is shown when no laser layer exists, so the pill always has a swatch. Showing black 1 always is a one-line change in `getPillSwatches`. The product owner has not confirmed it yet.
10. ~~**Whose parameters a new layer copies when the selection spans several layers.**~~ 2026-12-11: the current layer when it holds some of the objects, else the top-most layer that does — the order the target already uses; printing and full-colour layers never (they would make the new layer a printing layer), and the defaults when none is left.
11. ~~**Phones.**~~ 2026-12-11: shown, 44 px high like the pills beside it; supersedes the non-goal of the first build, which was about a 32 px row taking canvas height.
12. ~~**Say so when an emptied layer is deleted.**~~ 2026-12-11: no message — LightBurn drops unused colours silently, a message on every sort would be noise, and one Undo restores the layer. Revisit if users lose layers they kept on purpose.
13. ~~**Unused palette colours on the pill.**~~ 2026-12-11: not on the pill (the request: show the colours in use); all twenty are in the Move to list.
14. ~~**Where the number goes.**~~ 2026-12-11: on the swatch, as LightBurn numbers its palette, with the ink picked per colour for contrast. Beside the swatch would read on the dark glass whatever the colour, but costs about 16 px per colour.
15. ~~**What a pick in the list does to the list.**~~ 2026-12-11: closes it, by pointer and by keyboard (focus returns to Move to); the first build's More popover stayed open after a keyboard pick, but Move to is a one-shot choice.
16. ~~**The Move to button's name without a selection.**~~ 2026-12-11: "All colors…" — without a selection a pick chooses or creates a layer and moves nothing, so "Move to…" would promise the wrong thing.
17. ~~**Does the pill always keep a colour?**~~ Settled 2026-12-11 by the product owner ("保留至少最後一個圖層色"): yes. A colour move never deletes the last layer of the canvas being edited — a new colour's layer is created before the emptied one goes, and the emptied-layer deletion counts the active canvas's layers (`layerManager.getNumLayers()`), not the document's; when no laser layer is left (all printing or full colour) the pill shows black 1. A new canvas starts like a new document, with one black 1 layer. Covered by `app/svgedit/canvases/colorBar.spec.tsx`.
18. ~~**What the pill shows in a document with several canvases** (`docs/prd/multi-canvas.md`).~~ Settled 2026-12-11. The pill and the Move to list are about the canvas being edited: (a) the pill shows only that canvas's laser-layer colours, and switching canvases changes it at once; (b) a number is the colour's place in the palette, so a colour has the same number on every canvas; (c) a colour that only another canvas has counts as unused here: a click creates a new layer of that colour on this canvas (with the objects when some are selected) and never moves objects across canvases or makes another canvas's layer current; (d) the Move to list marks only the colours in use on this canvas; (e) a new layer starts from the parameters of its source layer on this canvas (decision 10), and its name is unique in the whole document; (f) Undo and Redo of a colour move show the canvas it was made on, with its pill. Nothing in the pill's own code had to change: it reads the layer store, which holds the active canvas's layers. Covered by `app/svgedit/canvases/colorBar.spec.tsx`.

## Risks & follow-ups

- **A deleted layer takes its parameters with it.** Emptying a layer by colour deletes it; a user who tuned a layer and moves its last object out loses those settings until Undo. The common case keeps them, since a layer created by the pill copies the source layer's parameters. Decision 12 records why there is no message.
- **Not seen in a browser.** The redesign was built and unit-tested without running the app; the pill's alignment with the zoom pill (40/44 px), the wrap onto its own line, the wrap onto a second row of swatches, the list's position and the numbers on the light swatches need one look at 1440, 1024 and 768 px and on a phone.
- **Untranslated strings.** `all_colors`, `move_to` and `numbered_color` are in English and Traditional Chinese only; the other 21 language files fail the type check until they are added, and must be filled before release.
- **Returning users see a new second colour.** A user who adds a layer gets `#215CB6` where `#3F51B5` used to be. Stored documents are unaffected; the release note should say it.
- **Five Cypress specs pin the old sequence** (listed in Must not change) and were updated in the first build without a Cypress run in this environment; they need one run in CI.
- **Touch targets** are 40 px on coarse pointers (the pill is 44 px), above the 24 px minimum and below the 44 px Apple recommends; the list keeps 32 px cells so that it fits a phone.
- **Many colours on a narrow canvas.** Twenty colours need 689 px; below that the swatches wrap into a second row and the pill becomes a 72 px rounded box above the zoom pill. Rare (twenty layers in use), but the box then covers more canvas.
- **Layer Color Config.** Import by colour applies saved per-colour parameters by layer name; a layer created from the pill copies its source layer instead. If users expect "red always cuts", the pill can look up the saved config by colour — a follow-up, because the dialog's own colours (`DefaultColorConfigs`) are pure RGB and not this palette.
- **Tool layers** (a colour that is shown but never sent to the machine) need a layer type of their own.
- **Transformed multi-selections:** ungrouping a rotated or scaled temporary group can add its own history entry before the move. Checked in the browser on 2026-12-11 (first build) with two rectangles rotated together by 30° and moved to a new layer: one Undo returned both and removed the layer, the next one undid the rotation. Scaled and nested selections were not tried; if one shows two undo steps, both move paths (the pill and the object panel's layer select) should fold the entry into their batch.
- **Native check mark.** `apps/app/src/implementations/menu.ts` has no spec in the repository; the subscription is type-checked and follows the two toolbar items next to it, but the check mark in the macOS and Windows menu bar, and its sync between tabs, need one look on a desktop build.
- **The pill's right-click item only turns it off.** There is no pill to right-click once it is off; the View menu and Preferences bring it back. The standard toolbar's context menu works the same way.

## Test plan

Unit tests (Jest), mapped to the acceptance criteria:

| Spec | Covers |
| --- | --- |
| `app/constants/layerColorPalette.spec.ts` | Palette order and size, unique upper-case hex values, 3:1 contrast on `#ffffff` and `#f8f8f8` for every colour, neighbour distances for normal, protan, deutan and tritan vision at or above the documented minimums (AC4.2, AC6.1) |
| `helpers/randomColor.spec.ts` | First free colour, order on a new document, cycling when all are used, `reset()` (AC6.1, AC6.2) |
| `app/components/beambox/LayerColorBar/utils/barState.spec.ts` | Laser layers only (`isBarLayer`), in-use and current flags, numbers 1–20, layer names bottom to top, extra colours and their order, target choice with shared colours, locked and hidden layers; the pill's colours: in use only, palette order then extras, black 1 by default, gone when unused, back when no laser layer exists (AC2.3, AC2.5, AC2.7, AC3.3, AC4.1–AC4.3) |
| `app/components/beambox/LayerColorBar/utils/applySwatch.spec.ts` | On a real layer DOM: every cell of the click table; the move as one batch; emptied layers deleted inside it (one source, several, title and filter only); never the destination, a layer that held none of the selection, or the last layer; nothing when everything is there; a new layer with the source's parameters (current among the sources, else top-most in document order, printing sources excluded, defaults) as one create-move-delete batch; elements read before the layer is created; blocked message; printing confirmation and Cancel for new and existing targets; with nothing selected: choose, create with the current layer's parameters, printing current layer → defaults (AC2.1–AC2.8, AC3.1–AC3.3) |
| `app/components/beambox/LayerColorBar/index.spec.tsx` | The pill's swatches, numbers, ink, current ring and names; extra colours; a printing-only document; clicks hand the colour and a freshly resolved target to `applySwatch`; focus after pointer and keyboard; the Move to button's name with and without a selection; the list's twenty numbered colours, in-use dots, current ring, opening focus, pointer and keyboard picks closing it, grid arrows, Escape; one Tab stop and arrow keys including Move to; keys kept from the editor; disabled modes; context-menu item (AC1.2, AC1.4, AC4.1–AC4.6, AC5.1–AC5.5) |
| `app/components/beambox/LayerColorBar/useLayerColorBarVisible.spec.ts` | Shown when the setting is on or unset, also at phone width; hidden when off, in an inner-engraving document and with a work area without a laser module (AC1.1, AC1.4) |
| `app/components/beambox/SvgEditor/SvgEditor.spec.tsx` | The pill in the overlay row's left slot, an obstacle, before Estimate time and the zoom control; no row under the canvas; no resolution read-out; an empty slot when off; absent in Path Preview (AC1.1, AC1.4, AC1.5) |
| `app/components/beambox/SvgEditor/useOverlayClearance.spec.ts` | How far the canvas scrolls to keep a selection in view (AC1.5) |
| `helpers/layer/layer-helper.spec.ts` | `createLayer`: defaults with `initConfig`; another layer's parameters with `configFrom`, keeping its own colour (AC2.2, AC3.2) |
| `app/stores/globalPreferenceStore.layerColorBar.spec.ts` | Unset resolves to on, a stored value wins, `set` persists and notifies, an inbound tab event updates without writing back (AC1.1, AC1.3) |
| `app/actions/beambox/menuActions.spec.ts`, `app/components/beambox/TopBar/Menu.spec.tsx`, `apps/app/src/node/menu-manager.spec.ts`, `app/components/settings/categories/Editor/index.spec.tsx` | The menu action toggles the preference (unset counts as on); the web and native menus list the checkbox with its state; the Preferences switch is on until the pill is turned off, and writes the setting (AC1.2) |
| `app/lang/layerColorBarLabels.spec.ts` | English and Traditional Chinese have the same keys and no empty string; the placeholders, `numbered_color` included; a language without the block gets the English one (AC4.4, AC5.4) |
| `app/widgets/ColorPicker.spec.tsx`, `app/components/beambox/RightPanel/LayerPanel/LayerList.spec.tsx` | The `layer` presets are the palette in two rows; laser layers ask for them; printing layers and the default stay as they are, in one row (AC6.3) |

Browser checks for the redesign (web build, headless Chrome, device scale 2; not run in the redesign lane, which had no browser): at 1440, 1024 and 768 px and at 390 px (phone), in English and Traditional Chinese — AC1.1 and AC1.5 by measurement (the pill's height against the zoom pill's, its bottom against theirs, 20 px from the bottom, the wrap onto its own line and onto two rows with twenty colours); the click tables of sections 2 and 3 with the Layers panel and the undo stack in view, including scenario 2 and its Undo (scenario 5); the list by pointer and keyboard (AC4.6, AC5.5); the numbers on yellow 5, cyan 7 and rose 18 next to blue 2 and black 1.

Results of the first build (the 32 px row), 2026-12-11, kept for what still applies (palette, picker, Preferences, clicks on existing layers, keyboard order): the layout of the row at 1440, 970 and 714 px canvas widths; turning it off and on from the context menu and the View menu; every cell of the first build's click table with one Undo and Redo; tooltips in both languages; an extra swatch for a custom `#FF6600` layer that goes away with Undo; one Tab stop, arrows, Enter creating a layer with focus kept; the bar disabled during text editing; twenty presets in two rows in the layer colour picker; the switch on the Editor page. Not covered then: the native menu and tab sync on a desktop build, the printing-layer confirmation in the browser, and the Cypress specs listed under Must not change.
