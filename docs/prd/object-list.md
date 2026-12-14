# Object list

| Field | Value |
|---|---|
| Status | Implemented 2026-12-11 on `simon-r2-objlist-prd` (PRs 1–5). Dense paths verified in production web on 2026-12-13. Pending visual, screen-reader and mixed-object Electron/Chromium checks, the other 21 dictionaries, and the multi-canvas scope once that feature lands |
| Author | Product design (Codex) |
| Created | 2026-12-11 |
| Target product | Beam Studio, Electron and web, 2D drawing workspace |
| Owner area | Canvas editing · left toolbar and object selection |
| Related code | [Drawing toolbar](../../packages/core/src/web/app/components/beambox/LeftPanel/components/DrawingToolButtonGroup.tsx) · [drawer host](../../packages/core/src/web/app/widgets/dockable/ToolBarDrawer.tsx) · [layer manager](../../packages/core/src/web/app/svgedit/layer/layerManager.ts) · [layer helpers](../../packages/core/src/web/helpers/layer/layer-helper.ts) · [selection manager](../../packages/core/src/web/app/svgedit/selection/SelectionManager.ts) · [element title](../../packages/core/src/web/app/components/beambox/SvgEditor/ElementTitle.tsx) |
| Design asset | [Object list SVG](../../packages/core/src/web/app/icons/left-panel/object-list.svg) · [LeftPanelIcons.ObjectList](../../packages/core/src/web/app/icons/left-panel/LeftPanelIcons.tsx) |
| Related PRD | `docs/prd/multi-canvas.md`, in parallel development. Its layer membership rule is covered under Data contracts. |
| Reference app | FLUX Go, local checkout at `~/Dev/flux-go`. No external repo change required. |

## Summary

Click **Object list** immediately above **FLUX 101** to find a piece of artwork, even when another object completely covers it. A floating panel beside the left toolbar lists layers and their objects frontmost first. Selecting a row selects the actual canvas object. The panel stays open while the user edits with the right-hand **Objects** inspector.

The first implementation PR delivers a usable desktop and tablet navigator, including search, keyboard access, multi-selection and a virtualised list. Naming and moving artwork ship separately because they edit the saved document. This draft includes the toolbar glyph and its export.

## Background & current state

Beam Studio source paths below are relative to `packages/core/src/web/` unless another root is given. FLUX Go paths are relative to `~/Dev/flux-go/`.

### What FLUX Go ships

| Interaction | Observed behaviour | FLUX Go source |
|---|---|---|
| Open and read | The editor toolbar and processing inspector open the same Object list sheet. With no entries it says “No objects yet”. Its scroll view maps all entries. | `app/editor/[id].tsx:780`, `:815`, `:857` · `src/editor-object-list.tsx:85` |
| Identify an object | A 20 px type glyph takes the representative object's layer colour. Text shows its contents, codes show “QR Code” or “Code 128”, ordinary shapes use a type name, and a group shows its member count. The second line gives the processing layer or “Multiple processing layers”. The sheet uses symbolic glyphs throughout. | `src/editor-object-list.tsx:96`, `:159`, `:178` |
| Read the stack | A single reversed project array puts the frontmost object first across all processing layers. A saved group contributes one entry at its frontmost member. | `src/element-order.ts:6` |
| Select | Tapping the row selects the object or group and closes the sheet. In tap-multi-select mode the same gesture toggles membership and closes it. The selected tint requires all group members to be selected. An eye-off indicator takes precedence over the check when a member's layer is hidden. | `app/editor/[id].tsx:857` · `src/editor-object-list.tsx:104`, `:143`, `:188` |
| Reorder | Drag the dedicated grip up to bring forward or down to send backward. The list scrolls at the edges. Release commits, interruption cancels, and accessibility actions offer one-step moves. A group moves together past the target group. All members keep their processing-layer IDs. | `src/editor-object-list.tsx:69`, `:218` · `src/element-order.ts:17` |
| Protect | The padlock toggles object or group transform lock. A hidden or locked processing layer anywhere in the group prevents row selection, dragging and changing its lock. The processing-layer inspector owns Show/Hide. | `src/editor-object-list.tsx:194` · `src/model.ts:286`, `:303` · `src/layer-inspector.tsx:139` |
| Other actions | Delete is on the canvas. Group and Ungroup are in the selection toolbar. There is no row rename, delete, group, ungroup, visibility toggle, search or artwork thumbnail. The editor menu's Rename edits the project name. | `src/editor-object-list.tsx:143` · `src/canvas.tsx:684` · `src/selection-toolbar.tsx:298` · `app/editor/[id].tsx:868` |

Keep Go's recognisable type glyphs, frontmost-first reading order, atomic groups and separate drag grip. Studio's SVG layers own both paint order and processing settings. Showing the layer name and colour once above its objects makes the destination of a move legible. Keeping the desktop panel open lets a user compare successive selections with the artwork and its properties.

### How the Studio editor works today

| Surface | Existing behaviour and implementation anchor |
|---|---|
| Left toolbar | `app/components/beambox/LeftPanel/index.tsx:30` routes drawing, curve engraving, path preview and autofocus to their rails. The drawing button wrapper clears selection by default. Elements opts out. AI Generate and Generators share the drawer toggle. A flexible separator precedes the FLUX 101 book, lesson count and Beamy. See `app/components/beambox/LeftPanel/components/DrawingToolButtonGroup.tsx:100`, `:201`, `:254`, `:287`. `LeftPanel/components/LeftPanelButton.tsx:44` exposes the accessible name and expanded state. `LeftPanel/components/LeftPanelButtonGroup.tsx:301` is the popover for alternate tools. |
| Panel placement | `app/components/beambox/SvgEditor/SvgEditor.tsx:201` mounts the desktop AI and generator drawers and separate phone surfaces. `app/stores/canvas/canvasStore.ts:36` has one drawer mode. `app/widgets/dockable/ToolBarDrawer.tsx:18` uses the dock-relative container only in Draw mode. `app/widgets/Drawer.tsx:30` defaults to a 400 px left drawer with no mask. `app/widgets/dockable/utils.ts:50` follows the toolbar's dock position. `app/widgets/dockable/ToolBarDrawerContainer.module.scss:3` clears the top controls and layer colour bar. |
| Guide and phone | `app/components/FirstProjectGuide/index.tsx:92` has a nonmodal rail, a collapsed Resume control and a separate phone sheet. Its lower-left anchor is in `app/components/FirstProjectGuide/FirstProjectGuide.module.scss:5`. `app/pages/Beambox.tsx:81` mounts the drawer container, mobile toolbar and independent guide. `app/components/mobile/CanvasTabBar.tsx:167` lists phone tools including Layers. |
| Contents and order | `app/stores/layer/layerStore.ts:13` orders layers bottom to top. The right layer list iterates backwards and reads visibility, lock, colour and full-colour state in `app/components/beambox/RightPanel/LayerPanel/LayerList.tsx:115`. `helpers/layer/layer-helper.ts:32` resolves an object's layer, including temporary-group membership, and `:63` maps layers to SVG groups. `app/svgedit/svgcanvas.ts:762` gets direct children with a bounding-box method in reverse order. `helpers/layer/checkContent.ts:7` checks visible processable descendants and can clear selection, so it is unsuitable for browsing a document. |
| Selection and inspector | `app/svgedit/selection/SelectionManager.ts:118` owns `selectOnly` and `multiSelect`. The canvas binds **selected** and **changed** to `updateContextPanel`, which reads the selection manager, publishes selection and refreshes the Objects inspector. See `app/actions/beambox/svg-editor.ts:236`, `:363`, `:369`, `app/actions/canvas/canvasEvents.ts:7` and the inspector's **UPDATE_OBJECT_PANEL** listener in `app/components/beambox/RightPanel/contexts/ObjectPanelContext.tsx:121`. `app/svgedit/svgcanvas.ts:887` holds only one binding per event. A second bind would displace the editor. `app/components/beambox/RightPanel/RightPanel.tsx:68` applies path editing, mobile and auto-switch preferences. |
| Titles and groups | `app/components/beambox/SvgEditor/ElementTitle.tsx:20` renders a layer breadcrumb and localised type. `app/stores/selectedElementStore.ts:55` distinguishes groups, text on path, fit text, images, SVG/DXF uses and temporary selections. A 2D multi-selection physically moves members into a temporary group directly under the SVG root, recording original layer and next sibling, and adds image borders. See `app/svgedit/selection/SelectionManager.ts:177`, `:208`, `:247`, `:368`. `app/svgedit/operations/import/appendUseElement.ts:51` links an imported instance to its symbol. |
| Edits and undo | `app/svgedit/svgcanvas.ts:2892` records a sibling move and emits **changed**. `helpers/layer/moveToLayer.ts:16` batches reparenting and updates element colour. `helpers/layer/layer-helper.ts:515` checks the printing boundary and asks once before moving. `helpers/layer/setLayerVisibility.ts:20` batches layer display and Print and Cut marker changes. `helpers/layer/layer-helper.ts:218` records layer lock in history. Undo/redo calls `layerManager.resync()` centrally in `app/svgedit/history/utils/index.ts:26`, `:48`. |

## Goals & non-goals

| In scope | Outside this release |
|---|---|
| Locate covered artwork, identify its layer, select one or several objects, and see the canvas selection reflected in the list. | Editing geometry, laser parameters, layer order or layer names inside the list. The right inspector and Layers panel own those operations. |
| Search a large document, give an object a saved name, and deliberately change its stacking position or processing layer. | Raster thumbnails, drilling into group members, new per-object hide/lock semantics, a second Delete or Group command, and 3D object management. |
| Desktop mouse and keyboard, coarse-pointer tablets, and a phone picker. | A new permanent Dockview pane, a global keyboard shortcut, changes to machine protocols or a new file format. |

## Scenarios

1. A label sits behind a photo. Select it by its text, then edit it in Objects while keeping the panel open.
2. A file has many similar paths in several layers. Search, range-select or toggle individual matches and check the same selection on the canvas.
3. A customer imports an SVG, groups two shapes, and hides or locks a processing layer. Recognise each logical object and understand which operations are available.
4. Give an image a meaningful name that survives reopening. Move it behind a label, then move it to another processing layer and undo each edit separately.
5. Use the panel in a short laptop window, during a guided project, on a phone, or after opening another file or switching canvas.

## Acceptance criteria

Start each check from the same two-layer 2D document. In **Cut** place a rectangle, then an oval. Above it create **Mark** with text “Front plate”, then an overlapping image. Give the layers different colours. Open the right Objects inspector for property checks.

| ID | Operate | Observable result and edge case |
|---|---|---|
| A1 · Open | Select the oval. Click the small rail button above FLUX 101, click it again, then open it using Tab and Enter. | The panel opens beside the rail, closes, and reopens. The oval keeps its grips. The trigger announces “Object list” and its expanded state. FLUX 101 still opens its lessons. A short rail scrolls both buttons into reach. |
| A2 · Identify | Expand Mark and Cut. Add a real group, multiline text, an image and two instances of the same imported SVG. Open a blank file as a second case. | Mark precedes Cut. Image precedes “Front plate”, oval precedes rectangle. Each layer has a labelled colour swatch and count. The group is one row. Each SVG instance has its own row. The text has one readable label. The blank file offers “No objects yet” and its empty layer has count zero. |
| A3 · Select | Click “Front plate” under the overlapping image. Click the oval on the canvas, then click empty canvas. Repeat with auto-switch on and off. | The first action puts grips around the text and makes Mark current. The right inspector follows the existing tab preference. Canvas clicks highlight the oval under Cut, then clear the highlight. The panel stays open, canvas zoom and pan stay put, and selection alone adds no undo entry. |
| A4 · Select several | With both layers expanded, select the image, Shift-click the oval, then Cmd-click the text on macOS or Ctrl-click it on Windows/Linux. Toggle away the last member. Repeat with a marquee across both layers, including an image or imported use, and open the panel after the marquee. | The range covers image, text and oval in displayed order. The toggle removes just the text. Empty selection clears the grips. A marquee highlights the individual member rows under their original layers, in their original positions. Counts never include the temporary group or its borders. |
| A5 · Search and protect | Collapse Mark, search for “plate”, clear the query, then search for an absent name. Lock Cut and hide Mark from Layers. Search again, attempt row actions, undo the layer changes. | Matching children appear with their layer headings. Clear restores the user's expansion state. “No matching objects” offers Clear search. Protected objects remain discoverable, announce the reason, and reject selection, rename and drops. Undo restores availability and canvas visibility together. |
| A6 · Keyboard and focus | Reach the panel by keyboard. Arrow through rows, collapse and expand a layer, use Space/Enter, Shift and the platform toggle modifier. Tab out. Press Escape from the panel and from an inline editor separately. | Moving focus alone leaves artwork in place. Activation selects, modified activation matches pointer selection. Focus stays visible through virtual scrolling and returns to the trigger on explicit close. Editing text consumes keystrokes. Escape cancels the innermost edit before closing the panel. |
| A7 · Rename | On a single image, double-click the name or choose Rename from the row menu, enter “Front artwork” and press Enter. Undo, redo, save a .beam file and reopen. Try the same with a text object, a group and one of the two SVG instances. | The name follows the individual object, survives reload and is searchable. Text artwork, geometry, the other instance and layer titles keep their values. Empty input restores the fallback label. Unchanged input or Escape leaves history untouched. |
| A8 · Reorder | Drag the image below the text inside Mark. Move it forward again via the keyboard. Undo/redo both moves. Drag to Cut, including above/below a named target and onto an empty layer header. Try a hidden destination, a filtered list and a printing boundary. | The canvas overlap matches the insertion line. A header drop makes the object frontmost in the destination. A cross-layer drop adopts its processing settings and follows Studio's printing conversion prompt. Cancel, Escape, an invalid or a no-op drop commits zero changes. Each successful drop takes one Undo to restore parent, position and layer appearance. |
| A9 · Surfaces | Switch from Object list to AI Generate, Generators, Elements and Beamy. Open the guide with the list open, collapse it, check Resume, then close the guide. Reopen the list, enter Path Preview, and return. On a phone open the Object list tool and tap a result. | Each left-side tool owns the same slot. The guide and Resume remain accessible. Returning to Draw leaves the list closed after a mode change. The phone sheet dismisses on successful selection and exposes the editor's usual mobile properties. Closing a sheet without a choice preserves selection. |
| A10 · Scale and scope | Open a 10,000-object fixture, scroll, search and select a late match. Replace it with another document reusing an SVG ID. When multi-canvas lands, switch between two canvases with identically named objects. | The list meets the Performance targets. The next file starts with its own rows, query, anchor and collapse state. Each canvas shows only its layers. A pending drag, rename or confirmation cannot affect a different document or canvas. |

## Must not change

The shared edit in this design delivery is the additive export in `app/icons/left-panel/LeftPanelIcons.tsx`. Its existing production callers have the following contracts. Paths starting with `components/` in this section are under `app/`.

| Caller of the icon index | Behaviour to preserve |
|---|---|
| `components/beambox/LeftPanel/components/DrawingToolButtonGroup.tsx` | Existing tools keep their glyphs, tooltips, open/active treatments and shortcuts. FLUX 101 keeps its badge and action. |
| `components/beambox/LeftPanel/index.tsx` | The preview and autofocus exit buttons still use Back. |
| `components/beambox/LeftPanel/components/CurveEngravingTool.tsx` | The curve rail keeps its Back, Cursor, Select, Preview and Delete buttons. |
| `components/beambox/SvgEditor/PreviewFloatingBar.tsx` | Preview controls retain their trace, live, height and delete glyphs. |
| `components/AiGenerate/components/InputField.upload.tsx` | The reference-image upload action keeps its image glyph. |
| `components/dialogs/camera/common/ExposureSlider.tsx` | The retake control keeps its camera glyph and click action. |
| `components/mobile/CanvasTabBar.tsx` | Existing mobile tool icons still render at their usual size. |
| `components/pass-through/PassThrough.tsx` | The dialog header keeps the Pass Through glyph. |
| `components/welcome/TabFlux101.tsx` | Lessons keep the book glyph. |
| `app/pages/Welcome.tsx` | The welcome entries keep their Book and Beamy icons. |

Planned shared integration points for the implementation PRs are below. Keep the projection, commands, keyboard handlers, styles and observers in the new Object list feature directory. Expand this table as implementation introduces another shared edit.

| Shared change | Caller | Regression contract |
|---|---|---|
| `components/beambox/LeftPanel/components/DrawingToolButtonGroup.tsx` | `components/beambox/LeftPanel/index.tsx` | Only the 2D drawing rail gains the button. Existing per-button selection clearing and 3D/mode gates still apply. |
| `components/beambox/SvgEditor/SvgEditor.tsx` via its existing index | `app/pages/Beambox.tsx` | The editor remains mounted across Dockview reparenting. Mobile, the right controls, guide, AI, Elements, Generators and chat retain their normal entry points. |
| `components/mobile/CanvasTabBar.tsx` | `app/pages/Beambox.tsx` | Phone Layers, camera, drawing tools, toolbar scrolling and keyboard activation keep their existing behaviour. |
| `app/stores/canvas/canvasStore.ts` · additive drawer mode | `DrawingToolButtonGroup.tsx` | The same button closes its drawer and the next drawer replaces it. Mouse tool state is independent. |
| Same drawer mode | `app/widgets/dockable/ToolBarDrawer.tsx` | AI, generator and chat drawers still open in Draw and close through the shared store. |
| Same drawer mode | `SvgEditor/SvgEditor.tsx` | Mobile and desktop keep their respective drawer hosts. |
| Same drawer mode | `SvgEditor/EmptyCanvasHint.tsx` | The hint requires an empty drawer slot. |
| Same drawer mode | `components/dialogs/ElementPanel/ElementPanel.tsx` | Elements and My Assets respond to their own mode and preserve their selection workflow. |
| Same drawer mode | `components/mobile/CanvasTabBar.tsx` | Existing tab actions still toggle their own tools. |
| Same drawer mode | `app/stores/canvas/utils/registerCanvasShortcuts.ts` | E toggles Elements. The right-panel L/O shortcuts in `app/actions/beambox/svg-editor.ts:822` retain their bindings. |
| Same drawer mode | `app/actions/beambox/menuActions.ts` | Menu actions can dismiss a drawer or open Beamy. |
| Same drawer mode | `components/Chat/MobileBeamy.tsx` | Closing mobile chat returns to the editor. |
| Same drawer mode | `components/Generators/index.tsx` | Choosing a generator or Close dismisses its drawer. |
| Same drawer mode | `components/Generators/mobile/MobileGenerators.tsx` | The phone launcher can dismiss itself. |
| Same drawer mode | `components/AiGenerate/index.tsx` | Pending reference, close and completion handling track AI Generate being open. |
| Same drawer mode | `components/AiGenerate/components/Header.tsx` | The AI drawer's close button dismisses it. |
| Same drawer mode | `components/AiGenerate/components/ImageCard.tsx` | Acting on an image can dismiss the AI drawer. |
| Same drawer mode | `components/AiGenerate/mobile/MobileAiGenerate.tsx` | Mobile Close dismisses AI Generate. |
| Same drawer mode | `components/AiGenerate/utils/addCanvasImageAsReference.ts` | The pending reference follows the AI drawer's open/leave cycle. |
| Same drawer mode | `components/AiGenerate/utils/handleImageGeneration.tsx` | Finishing generation with another drawer open still triggers background completion handling. |
| Same drawer mode | `components/AiGenerate/utils/notifyGenerationReady.tsx` | The ready notification can reopen AI Generate. |
| `interfaces/ILang.ts` and the locale dictionaries in `app/lang/` | `app/lang/index.ts` | Every registered pack satisfies the added keys. Existing lookup, language fallback and interpolation are preserved. |
| `packages/core/public/js/lib/svgeditor/sanitize.js` · object-name allowance only | `app/svgedit/operations/import/setSvgContent.ts` via `svgCanvas.prepareSvg` | Old .beam documents reopen, new names round-trip, existing tag and attribute restrictions apply. |
| Same allowlist | `app/svgedit/operations/import/importSvgString.ts` via `prepareSvg` | Ordinary SVG imports retain their artwork, references and sanitisation. |
| Same allowlist | `app/svgedit/operations/import/importStl/importSvgFile.ts` via `prepareSvg` | The existing 3D SVG import path keeps its geometry and sanitisation. |
| `helpers/layer/layer-helper.ts` · share the printing-boundary decision from `moveToOtherLayer` (done 2026-12-11: `confirmPrintingBoundary(sourceLayers, destLayer, onConfirm)`) | `components/beambox/RightPanel/useSelectionLayer.ts` | The Layers and Objects selectors still move the whole selection, append at destination and prompt only at the existing printing boundary. |
| Same move helper | `components/beambox/SvgEditor/Workarea.tsx` | The context-menu move keeps its destination, selection and history behaviour. |
| Same move helper | `components/beambox/RightPanel/ConfigPanel/ConfigPanel.tsx` | Confirmed moves still run the supplied save-and-close callback. Cancel skips it. |
| Same move helper | `components/beambox/LayerColorBar/utils/applySwatch.ts` | Existing-layer swatches retain their guarded move and focus. New-layer creation remains one undo step. |
| `app/svgedit/autoAlign/index.ts` · snap collection | `components/ObjectList/selection.ts` | Before a synchronous list selection returns, refresh once using the final selection, including temporary groups and deselection. |
| Same snap collection | `app/svgedit/selection/SelectionManager.ts` | Outside a list selection, clear and add refresh immediately, excluding selected objects. |
| Same snap collection | `app/svgedit/canvases/canvasManager.ts` | Canvas changes collect only visible layers on that canvas. |
| Same snap collection | `app/svgedit/history/undoManager.ts` | Committed edits refresh the snap geometry. |
| Same snap collection | `app/svgedit/history/utils/index.ts` | Undo and redo across canvases refresh the visible targets. |
| Same snap collection | `AutoAlignManager.init` | A boundary change includes the new workarea points. |

## Design

### Entry and placement

Use one `LeftPanelButton` after the flexible separator and immediately before the book. Give it `id="left-ObjectList"`, `keepSelection`, `touchTarget`, a localised “Object list” / “物件清單” tooltip and `expanded`. The glyph pairs an outlined rounded square and circle with two short name strokes. It uses the book's 32-unit viewBox, 2-unit rounded stroke and inherited colour. The desktop hit area is 36 × 32 px and the coarse-pointer tablet target is 44 × 44 px. The open treatment comes from the button. See `app/icons/left-panel/book.svg:1` and `app/components/beambox/LeftPanel/components/LeftPanelButton.module.scss:18`, `:42`, `:64`.

Use a new `object-list` value in the existing drawer mode. Mount a labelled, nonmodal section from SvgEditor in the **same container returned by `getDrawerContainer()`**. A feature-local surface allows a compact 288 px panel and unrestricted Tab navigation. The generic Drawer reserves at least 360 px. Inset the surface 8 px from the container's top and left, cap its height at 480 px or the available height minus 16 px, and give only the rows vertical scrolling. Clamp width to the available canvas region. Only the surface receives pointer events. Keep the canvas, colour bar, rail and right inspector usable. Pin the title, Close and search above the scrolling rows.

The button toggles the panel. Keyboard opening focuses the first selected row, or the current layer heading when selection is empty. A canvas click keeps it open. Another drawer takes over the slot. If the First Project Guide is open, including its Resume state, close the Object list and disable its trigger with the reason. The user can reopen it after the guide ends. A FLUX 101 lesson dialog takes normal modal focus. Entering Path Preview, autofocus, curve engraving, camera preview or inner engraving closes the list. Gate the trigger during these modes and during an active drawing gesture. Simply opening the list preserves the current tool. Activating a row completes the normal transition to Select using `app/actions/canvas/clickSelect.ts:13`, respecting tutorial restrictions and ongoing text/path edits.

### What each row means

| Row | Appearance and behaviour |
|---|---|
| Layer | Disclosure, swatch, actual layer name and count of direct artwork objects. Use the existing full-colour marker on a printing layer. Hidden and locked status each have an icon and accessible text. Disclosure only changes the view. Start with the selected object layers and current layer expanded. Keep other layers collapsed, including empty ones. |
| Object | Indented 32 px row (44 px on coarse pointers), neutral type glyph, one-line label, selection tint and check. Full label, type and layer are available on focus or hover and to assistive technology. The name leads. For equal labels within a layer, add the shortest distinct SVG ID suffix, or a session-only number for missing or duplicate IDs. |
| Text, images and imports | Prefer an explicit object name, then an existing direct object title, then a text excerpt for text, then the localised type. Read the visible text lines from tspans or textPath, collapse whitespace for display and fall back to type for empty text. Fit Text and Text on Path use their specialised types. Images use an image glyph. Each `use` is one instance with SVG, DXF or Imported Object type. |
| Group | One row for the outermost real group, including when it contains other groups. The selection outline encloses that whole group. Show the localised Group type and direct artwork member count. Text-path and pass-through groups keep their specialised labels. Disassemble or Ungroup in the existing inspector to expose the resulting objects. |
| Protected artwork | Layer badges explain “Layer hidden” or “Layer locked”. Children remain discoverable and focusable for reading, with selection and editing disabled. A directly hidden artwork instance likewise remains read-only. A visible, unlocked layer with repeat zero remains editable. |

Object visibility and lock remain layer-level controls in this release. Studio picking and marquee check layer display and lock (`app/svgedit/interaction/mouse/index.ts:248`, `:1094`). Layer hiding participates in output and Print and Cut history (`helpers/layer/checkContent.ts:7`, `helpers/layer/setLayerVisibility.ts:31`). An independent eye or padlock on one row would require agreed behaviour for picking, export, group transforms and file reload. A user who needs protection or exclusion can place the piece on a separate layer and use Layers. Layer hide/show continues to be one existing undoable action. Selection, expansion and searching are session UI.

### Selection, filtering and keyboard

- Plain click replaces the selection. Cmd-click on macOS or Ctrl-click elsewhere toggles one object. Shift-click replaces it with the inclusive range from the last plain/toggle anchor in **visible list order**, spanning expanded layers and skipping protected rows. Cmd/Ctrl+Shift adds that range. An anchor removed or hidden by search, collapse or document replacement resets to the next activated object. Toggling the last member calls `clearSelection()`.
- A single canvas pick reveals its layer and scrolls the row just into view. A marquee highlights all members and reveals the first selected row in list order. Manual collapse lasts until a new canvas selection needs revealing. Respect an active query. If it hides selected objects, report the count and offer Clear search. Keep focus where the user put it during canvas-originated updates.
- Filter by case-insensitive substring of object name, visible text, localised type, SVG ID or layer name. A matching layer name includes its children. Retain headings for results, show matched/total counts, expand matches temporarily, and restore disclosure and scroll position when cleared. Filtering never changes the selected set. Search and naming accept IME input.
- Give the virtual hierarchy one keyboard tab stop using a labelled multiselect tree. Up/Down, Home/End move focus, Left/Right close/open a layer or move between parent and child, Enter/Space activates. Shift+Up/Down extends selection, Cmd/Ctrl+Space toggles the focused object. Keep the active descendant mounted before announcing it, and expose level, position, set size, expanded, selected and disabled states. Distinguish the focus ring from the selected tint. Tab leaves the panel freely.
- Open a focused row's actions menu with Shift+F10 or its menu button. Double-clicking the name also starts Rename. The editor reserves F2 for Start Job (`app/components/beambox/TopBar/GoButton.tsx:36`). Escape cancels a drag, name edit or menu first. Otherwise it closes the panel while focus is inside it. Close returns focus to the invoking button, or the canvas if that button disappeared. Suppress corresponding canvas shortcuts only while the panel handles those keys. In search and rename, text editing, clipboard and IME own the keys. Accommodate the focus-blur subscriber with `keepFocusDuring` for list-originated selection. See `app/stores/selectedElementStore.ts:136` and `helpers/shortcuts.ts:102`.

### Change the document

**Rename.** Enable for a single editable row. Open an inline input with the existing name selected. Enter commits trimmed plain text, Escape cancels, and leaving the input cancels any uncommitted edit. A blank value clears the custom name. Duplicate names are valid. One Undo restores the previous value or its absence. Renaming a text object changes only its list name.

**Reorder.** Enable a dedicated grip and equivalent “Move forward”, “Move backward” and “Move to layer…” actions for a single editable object or real group. Disable grips while several objects are selected. With zero or one selected, dragging a grip selects its row. Show the destination layer name and an insertion line. Above a row means immediately in front, below means immediately behind. Dropping on a layer header means frontmost, including in an empty or collapsed layer. The move picker offers the same destination and position choices without a drag. Disable position changes while filtering. Edge scrolling must work beyond the mounted rows.

During drag, preview only the insertion line. On drop, validate both layers, object, anchor and scope again. For an inter-layer move show “Move to [layer]” at the destination. Use the existing directional confirmation when crossing between printing and non-printing layers. A normal transfer inherits the destination process and colour rules. Keep the object selected after a successful move. Cancelled, stale and same-position drops produce no document command. The order describes SVG painting. Laser path planning remains the responsibility of the existing exporter.

**Phone.** Add Object list beside Layers in the mobile tool strip in the phone PR. Use the same projection and search in a bottom sheet with 44 px rows. A successful single tap selects and dismisses, matching FLUX Go. Swiping the list scrolls. Phone v1 exposes browsing and single selection. Desktop and tablet retain the persistent panel. Reuse the existing phone breakpoint (`app/stores/screenStore.ts:38`) and handle this action before the generic phone tool switch if necessary to preserve selection on open.

## Data contracts

**Read model.** Subscribe to `useLayerStore(s => s.layers)` in React. Use `layerManager` for imperative reads and all layer-state writes. For the active scope, reverse a copy of its bottom-to-top layers. Read each `Layer.getGroup()`, name, colour, full-colour state and `isVisible()`. Enumerate direct artwork children from last to first. Count objects before collapsing or filtering. An object's stacking key is its position among artwork siblings. The UI's top edge corresponds to the **last** SVG child, including when moving between layers.

Use `CanvasElements.visibleElems` as the starting vocabulary. Include supported legacy graphics such as circle and polyline with readable type fallbacks. Normalise a selectable link wrapper to its editor selection target. Keep a real group, text-path group, image or imported use atomic. Exclude layer titles, defs, symbols and their subtrees, tspans, selector furniture, image borders, temporary groups, preview overlays and 3D projection placeholders. Internal image/symbol definitions never become rows through a reference. Use `getDerivedData(element).nodeType` with the `topbar.tag_names` dictionary, guarding imported tags outside the dictionary. Reuse `app/svgedit/text/textedit/getters.ts:94` for tspan content and fall back to direct rendered text for older imports. Browsing must require neither a bounding-box measurement nor a thumbnail.

| Record | Identity and lifetime | Contents |
|---|---|---|
| Scope | Document generation, live SVG root and active canvas key. Per editor tab. | Ordered layer references and an index of object keys to current element, logical parent and stack position. Invalidate on replacement even when the root node survives File → New. Document generation/replacement signals exist in `helpers/browserCopies/signals.ts:35`, `:54` and `app/svgedit/currentFileManager.ts:101`. |
| Layer row | Live layer group in that scope. Layer titles may change. | Name, colour/full-colour, effective hidden/locked state, total and matching counts, disclosure. Use the group identity across a resync that replaces Layer wrappers. |
| Object row | Live artwork element in scope. Use its SVG ID for lookup/display and a session-local key when an ID is missing or duplicated. Never assign an SVG ID while browsing. | Logical layer, type, display label, protection state, searchable text and focus key. Resolve the element and recheck its ownership before executing an action. Support identical display names. |
| View state | Feature-local, per editor document and canvas. | Query, explicit disclosure, focus, scroll and range anchor. Keep these through close/reopen in the same scope. Release DOM references and subscriptions when the list closes, and clear view state on document replacement. The selection comes from the editor. |

**2D temporary groups.** Read a multi-selection through `getArrangeSelection` (`app/svgedit/operations/arrangeSelection.ts:2`) and the selected-element store. The members may be missing from every physical layer group. Merge them exactly once into their logical layers using `getObjectLayer` and `data-original-layer`. Preserve their pre-selection order. When opening mid-selection, reconstruct each layer from direct siblings and the temporary group's members in the same reverse restoration order used by `ungroupTempGroup`, inserting before the recorded `data-next-sibling` or at the end. Use a per-layer ID index for anchors, including anchors which are themselves selected. Merely reading the list must never call `getSelectedElements(true)`, dismantle the group or write back a repaired order.

**Selection bridge.** For a single editable object, call `selectionManager.selectOnly([element], true)` and match canvas behaviour by calling `layerManager.setSelectedLayers([ownerName])` if needed. A multi-pick passes the resolved editable members to `selectionManager.multiSelect(elements)` and lets the manager handle its temporary group and owning layers. For the empty set call `clearSelection()` so the editor emits deselection. Subscribe to the result, including possible bounding-box rejection. Never set the selected-element store from the panel. Coalesce intermediate selection notifications, recognise temporary membership by the DOM marker, and avoid a second selection action on the echo. The right Objects tab, selection announcement and canvas use the same result.

**Names.** PR 2 adds one optional string, `data-object-name`, on the individual artwork element, including the instance of a `use`. Store only a nonempty custom name, as plain text, up to 128 Unicode code points. Count before commit and show an inline limit message for overlong input. Display imported longer names safely with ellipsis. Clearing removes the attribute. Preserve the SVG ID, href, title children, text content, layer settings and geometry. Add the attribute to the per-tag allowlists in `packages/core/public/js/lib/svgeditor/sanitize.js:31` for every renameable tag (including `g`, `use`, `text`, `image` and the supported path/shape tags). Only enable Rename for tested round-trip tags. The absence of a name is valid in every old file. Duplicate/copy retains the label on the new object. Save, reopen and undo must work with XML characters and CJK text.

**Command boundary.** Rename uses `changeAttribute` and a single history entry for an actual change (`app/svgedit/history/changeAttribute.ts:6`). Same-layer reorder captures the old parent and next sibling, inserts at the final DOM anchor, then constructs one `MoveElementCommand` (`app/svgedit/history/history.ts:74`). Keep the layer title and metadata in place. A drop **above** a row inserts after its target in DOM order. A drop **below** inserts before it.

For inter-layer placement, share the printing confirmation decision in `helpers/layer/layer-helper.ts:515`. Its existing callers keep the same default move. The new caller captures the intended object, destination and anchor, then revalidates them after confirmation. Compose the batch returned by `moveElementsToLayer` (`helpers/layer/moveToLayer.ts:9`) with the destination sibling placement inside **one** undo entry. Calling the already-committing `moveSelectedToLayer` followed by a second reorder would create two undo steps. Resolve all anchors before mutation, roll back a partial operation on failure, use the normal changed notification, and sync the selected/current layer through the manager. If the destination is already current, refresh its derived vector and gradient flags when content changes (`app/svgedit/layer/layerManager.ts:223`, `:239`, `:250`). Follow the existing history handler's selection clearing and colour refresh on Undo/Redo (`app/svgedit/svgcanvas.ts:407`). No additional `resync` or `identifyLayers` from the view. A same-layer move, rename or inspection must never alter output settings.

**Future multi-canvas.** Accept a scoped layer provider at the projection boundary. Today it yields the document's layers. When multi-canvas lands, use its active canvas and membership resolver. The parallel draft specifies a flat SVG with `data-canvas-id` on the layer and assigns untagged layers to the first canvas (`docs/prd/multi-canvas.md:17` in the parallel worktree). Filter layers **before** taking counts, selection ranges, indexing text or building drop targets. A temporary member inherits its original layer's canvas. A switch discards pending edits, drags and reveal requests and follows the new canvas's actual selection. A stale confirmation must fail the scope check even if both canvases have matching names. Object list never writes canvas membership or moves objects between canvases.

## Performance

**Dense path regression (A10).** Put 1,000, 3,000 and 10,000 individually identified paths in one expanded layer. Traverse the entire scrollbar in five seconds and again in two seconds. The last path must be reachable without a blank list or React error. Keep the focused row and any open menu or inline edit mounted. Build the dropdown only for the open menu. From deep in the layer, search for one path, then clear. Repeat with no results. Restore the original pixel offset after the full row set returns. Click alternating paths near the end and confirm both the highlight and the canvas grips. Measure this separately from canvas-originated selection.

Use one flattened virtual list of visible headers and rows. ~~`rc-virtual-list` is already a core dependency (`packages/core/package.json:51`) used by `app/components/beambox/RightPanel/OptionsBlocks/TextOptions/components/GoogleFontsPanel.tsx:410`.~~ Decided 2026-12-11: a small fixed-height window in `ObjectList/ObjectTree.tsx` instead, because every row has one height: native scrolling and scroll bar (rc-virtual-list draws its own and translates wheel events), arithmetic positions for keyboard paging and drag edge-scroll, and the focused active descendant pinned in the DOM. Use constant height per input density, measured viewport height, stable keys and a small overscan. Calculate insertion targets against the logical row sequence, including the offscreen neighbours. Scrolling and pointer movement must cost work proportional to the visible window.

Index direct artwork and search text once on open. Patch changed layer membership, labels and layer flags using scoped DOM mutation records while open. Coalesce bursts from import, temporary reparenting and Undo/Redo into one post-commit update. Observe structural changes plus the attributes/text that determine rows. Ignore pan, zoom, transforms and continuous pointer motion. Use layer subscriptions and history revision (`app/svgedit/history/historyStore.ts:6`) to reconcile after a committed edit. Rebuild after document replacement or bulk import. Release observers, cached row references and queued work on close. Avoid scanning group geometry, expanding a use's symbol, decoding images or binding another handler to the canvas events.

**Measured 2026-12-11 (jsdom, Jest, 20 layers × 500 direct objects of rect/text/group/image/use):** cold projection 24 ms, rebuild after an edit with the per-opening row cache 6 ms, flattening all 10,020 rows 0.3 ms, a search over them 0.7 ms (`ObjectList/projection.spec.ts`, “scale”). At most 15 visible + 2 × 4 overscan rows (plus the focused row) are mounted at the 480 px cap. jsdom is slower than Chromium for DOM reads; the Electron/Chromium trials below are still to run.

**Measured 2026-12-13 on Apple M2, production web, headless Chrome 159, 1280 × 800.** Insert synthetic closed SVG paths directly into one layer before opening the panel. Measure 20 trials per action with animation-frame sampling. Opening ends when the first path appears, search when only the requested ID remains, and list selection when the clicked row becomes selected. Alternate the last two paths. All times below are milliseconds. Import, tracing, and canvas-originated reveal latency are outside this measurement.

| Paths | Open p95, before → after | Search p95, after | List selection median, before → after | List selection p95, before → after | Five-second scroll frame p95, after |
|---|---|---|---|---|---|
| 1,000 | 48.9 → 33.1 | 18.4 | 20.0 → 17.6 | 21.4 → 33.5 | 16.8 |
| 3,000 | 49.9 → 33.2 | 16.8 | 33.9 → 21.4 | 36.7 → 27.1 | 16.7 |
| 10,000 | 50.2 → 51.1 | 17.9 | 100.2 → 45.3 | 116.3 → 55.9 | 16.8 |

The 1,000-path selection p95 varied across runs. Repeating 100 alternating selections on each build gave a median of 19.5 → 16.8 ms and a p95 of 21.1 → 18.9 ms. The slowest click took 68.0 → 80.9 ms.

Before the change, a two-second traversal hit React error #185 at 3,000 and 10,000 paths. At 10,000 it also failed the five-second run. Both speeds now reach the last row at every size, with at most 23 tree items mounted and no sampled frame missing its visible row. In a second run with 200 vertices per path, the two-second traversal held a 16.7 ms frame p95 at both 3,000 and 10,000 paths. List selection p95 was 28.8 and 70.1 ms respectively. A separate canvas click revealed the last row in full at both sizes.

`apps/web/cypress/e2e/left-panel/object-list.spec.ts` exercises 3,000 paths, fast scroll, searches with one and zero results, rename, Shift selection across the whole layer and return to one path. `app/svgedit/autoAlign/index.spec.ts` covers the synchronous snap refresh and scope exclusions. In the 3,000-path drawing, replacing one selected path with another reduced native `getBBox()` calls from 6,004 to 3,004.

**Mixed-object release targets, pending measurement.** Profile a production Electron build and the web build in Chromium on the same recorded reference laptop. Use 20 layers × 500 direct objects, including text, groups, images and uses. After document load, run 20 open/search/reveal trials at a 1280 × 800 viewport.

| Measure | Pass condition |
|---|---|
| Click to first usable rows, including cold index creation | p95 ≤ 250 ms. Close/reopen still picks up edits made while closed. |
| Final keystroke to filtered rows, including debounce | p95 ≤ 150 ms. Earlier queries never replace later results. |
| Panel reaction to a completed single canvas selection | p95 ≤ 100 ms to highlight or report a filtered-out member. Record editor selection cost separately. |
| Steady scroll and memory | At most 50 mounted tree rows at the test viewport, p95 frame time ≤ 32 ms during a five-second scroll. After 20 open/close and file-swap cycles, zero list observers or detached artwork references retained by the closed list. |

## Rollout

| PR | Independently shippable outcome | Exit criteria | Status |
|---|---|---|---|
| 1 · Find and select | Wire the supplied icon above FLUX 101. Ship the desktop/tablet panel, layer projection, temporary-group handling, status, search, virtualisation, keyboard and two-way single/multi-selection. Include guide/mode arbitration, empty states and translations. A user can already select a covered label and edit it in Objects. | A1–A6, desktop portion of A9, A10 for current documents and the scale targets. | Landed 2026-12-11. Feature code in `app/components/ObjectList/`; en + zh-TW strings, other dictionaries pending. Visual and screen-reader passes not yet run. |
| 2 · Name objects | Add single-row Rename, metadata whitelist, undo and save/load. Names immediately participate in search. | A7, A5 search, old/new .beam, copy/paste and output parity. | Landed 2026-12-11. `data-object-name` allowlisted on circle, ellipse, g, image, line, path, polygon, polyline, rect, text and use (a spec checks the allowlist against `RENAMEABLE_TAGS`). Rename from a double-click on the name or the row menu (⋯, right-click, Shift+F10). Save/reopen and Path Preview parity still to check in the app. |
| 3 · Reorder inside a layer | Add single-object/group grip, keyboard placement, virtual edge scroll, insertion line, history and cancel. Foreign layers reject drops until PR 4. | A8 within one layer, including blocked rows, no-op, hidden metadata and undo/redo. | Landed 2026-12-11. Pointer grip in the chevron column (no grips while searching or with several objects selected), insertion line named after its layer, edge scrolling, Escape/cancel; Bring Forward and Send Backward in the row menu and on Alt+↑/↓ (the app's existing wording, `topbar.menu` context menu). One `MoveElementCommand` per move. |
| 4 · Move between layers | Enable existing-layer destinations, named position or header placement, printing-boundary confirmation, colour/selection refresh and one-step history. | A8 across layers, cancellation after scope change, and existing callers of the printing move helper. | Landed 2026-12-11. Drops beside a row or on a heading in another layer, and Move to Layer in the row menu (lands frontmost; hidden and locked layers are not offered). The printing question is `confirmPrintingBoundary`, now shared with `moveToOtherLayer` (its callers' specs unchanged and green); the move is re-planned after the answer and dropped if the document changed. `moveElementsToLayer`'s batch plus the placement is one undo step. |
| 5 · Phone picker | Expose the compact sheet from CanvasTabBar, with search, protected states, accessible dismissal and single selection. | Phone portion of A2, A3, A5, A6 and A9. | Landed 2026-12-11. Object list sits after Layers in `CanvasTabBar`; the sheet reuses the phone `FloatingPanel` (60 % then full height) with search, protected rows and 44 px rows. A tap picks one object (modifiers ignored) and closes the sheet; closing it without a pick keeps the selection. No menus or grips on phones. |

Complete each PR's user-facing strings in every registered dictionary before opening that PR. Add real active-canvas integration and the two-canvas portion of A10 when the companion feature provides its scope API. The present single-canvas release has no dependency on that work.

## Open decisions

1. **Would content thumbnails help with image-heavy jobs?** Ship type glyphs. After PR 1, ask users to locate one of several similar photos and record time and mistaken picks. Revisit visible-row image thumbnails only if naming and selection feedback prove insufficient.
2. **Do users need to inspect children of a real group without ungrouping?** Ship one atomic group row. Collect examples where the user needs a child while preserving the group. A later proposal needs a canvas editing contract for those children.
3. **Is object-level protection worth a separate editor feature?** Keep layer-owned visibility and lock for this rollout. Gather cases where moving to a separate layer would change the intended job. Resolve picking, grouping, preview, output and serialization together before adding controls.

## Risks & follow-ups

| Risk | Mitigation and evidence to collect |
|---|---|
| Rows disappear or move when selecting across layers. | Verify selection formed before and after opening, including adjacent selected siblings and generated image borders. Compare row order before selecting, while selected and after deselecting. |
| A move quietly changes how a part is processed. | Show the destination by name at drop time, reuse the printing conversion flow, test layer settings and output preview against the existing Move to layer operation. |
| A recycled virtual row takes focus or acts on a different object. | Bind actions to scope and object identity. Scroll the focused row into the window and revalidate targets before commit. Test deletion, undo, file replacement and duplicate labels during interaction. |
| An extra icon or a large panel crowds a small workspace. | Check a short rail, a redocked rail, coarse-pointer tablet, colour bar and guide Resume. Measure available canvas space for the compact panel and exercise the phone picker separately. |

## Test plan

| Coverage | Tests and evidence |
|---|---|
| A1, A6, A9 · Entry, coexistence and accessibility | Component tests for button adjacency, accessible name/expanded state, preserved selection and one open slot. In Electron and web, use keyboard only and a screen reader to traverse layers, expose disabled reasons, select a virtualised row, Tab to canvas, switch drawers and return focus. Check guide open/collapsed, special modes, coarse-pointer targets and the short rail. |
| A2–A5 · Enumeration and selection | Unit-test logical projection from real SVG fixtures, including nested groups, text on path, text boxes, plain legacy text, two uses of one symbol, helper nodes, empty/hidden/locked/full-colour layers and duplicate labels. Exercise `data-original-layer` with an anchor in the group. E2E the acceptance fixture both directions with auto-switch on/off, mixed-layer selection, final deselect and grouping/ungrouping through the existing inspector. |
| A5, A6, A10 · Search, live changes and scope | Filter during canvas selection, including an unmatched selected row. Switch locale, clear search, rename a layer with “&”, change its colour or lock, insert/delete/import, undo/redo and reopen. Repeat with a new document reusing IDs and two editor tabs. Test the scoped provider with two canvas IDs and an untagged first-canvas layer before the live integration exists. |
| A7 · Naming | Test same-name objects, empty/unchanged input, 128-code-point boundary, IME, Escape and blur. Save/reopen every supported tag, including an imported use and rotated group. Inspect the SVG ID, href, geometry and visible text on rename/undo/redo. Compare Path Preview before and after a metadata-only rename. |
| A8 · Moves and output | With overlapping filled artwork, verify front/back placement at both edges, empty and collapsed layers, and keyboard/pointer parity. Cross laser and printing layers both ways, confirm and cancel, then undo/redo from the canvas. Compare layer membership, colours and processing parameters, preserve group internals and the order of bystanders, and inspect save/reopen and Path Preview. Attempt protected, filtered, multi-selected, stale and no-op moves. |
| A9 · Phone | In a phone-size web viewport, use touch and screen-reader activation to find two identically named objects on different layers. Select one, return to its properties, reopen and dismiss without a selection change. Rotate the device with the sheet open. |
| A10 · Load and packaging | Capture profiler traces and mounted row counts for the Performance fixture on both targets. Open a second file during a search and a pending move. Check the closed-list baseline, existing undo depth and clean/dirty indicator. Run targeted Jest suites with `--runInBand`, then the relevant web editor E2E flows. |

### Desktop inspector, 2026-12-14

Above Layer, show a matching row for a single renameable object. Use the same custom name, default label, 128 Unicode code point limit and undo command as the list. Enter or blur saves, Escape cancels and a blank name restores the default. IME confirmation must not end the edit. A temporary selection group must never receive a persistent name. Check list-to-inspector changes and undo in both directions.
