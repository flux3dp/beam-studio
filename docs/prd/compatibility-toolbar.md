# Compatibility-mode standard toolbar (90-9)

| Field | Value |
| --- | --- |
| Status | Implemented and unit-tested on 2026-12-10. Native and browser visual acceptance pending. |
| Author | Beam Studio engineering |
| Created | 2026-12-10 |
| Target product | Electron on macOS and Windows, desktop-width web |
| Owner area | Editor chrome, selection commands and Preferences |
| Related code | `packages/core/src/web/app/components/beambox/TopBar/TopBar.tsx`, `packages/core/src/web/app/svgedit/svgcanvas.ts`, `apps/app/src/node/menu-manager.ts` |

## Summary

Give LightBurn and Silhouette Studio users an optional, familiar command row. Desktop adds 36 CSS pixels below the tabs. Web shares the existing dark row with the file name and machine controls. Go receives its own update for everyone. The design source is section 4.1–4.10 of *LightBurn 與 Silhouette 轉換痛點* and its accepted Codex design review. The artwork follows the variants selected by `gen.py`, `Toolbar.dc.html`, `Bar.dc.html`, `Workspace.dc.html` and `CommandMenu.dc.html`.

## Background & current state

Paths beginning with `app/`, `helpers/` or `interfaces/` in this document are relative to `packages/core/src/web/`. Background line references describe the verified starting checkout `5e5168a7e` on `r5/toolbar`.

- `app/pages/Beambox.tsx:76` mounts TopBar. Welcome renders its own tabs in `app/pages/Welcome.tsx:281`. `app/components/beambox/TopBar/TopBar.tsx:95` places Home and CommonTools to the left of the web file name. Its stylesheet at line 35 gives surplus width to both side columns.
- `app/stores/globalPreferenceStore.ts:17,89,113` initializes global settings, persists writes and receives changes. `app/actions/beambox/beambox-preference.ts:181` sends the key and value, and `apps/app/src/node/tabManager.ts:122` broadcasts to sibling views. `apps/app/src/implementations/menu.ts:39,103` rehydrates native state when the menu is rebuilt or focus changes.
- `app/svgedit/selection/SelectionManager.ts:161,221` gathers a 2D selection and adds temporary image outlines. Inner engraving keeps projections separate. `app/stores/selectedElementStore.ts:102` distinguishes real groups, multi-selection and STL. `app/actions/beambox/svgeditor-function-wrapper.ts:54` chooses the page or selection as the alignment reference.
- `app/actions/beambox/svg-editor.ts:271–293,309–345` fills the W/H fields from the local SVG geometry, including native `elem.getBBox()` for paths and groups and `getBBox(elem)` for text and uses. `app/svgedit/svgcanvas.ts:3393` applies a size from the bounding box origin. `app/components/beambox/RightPanel/DimensionPanel/DimensionPanel.tsx:197` batches ratio-linked changes.
- `app/constants/menuItems.ts:47,61–66` already defines Import, Open and alternate Redo. `apps/web/src/shortcuts.ts:8` registers these definitions. `helpers/file/export/handlers/save.ts:160` downloads an unlinked web document.
- `app/components/beambox/TopBar/GoButton.module.scss:54` introduces the wide text button. `GoButton.tsx:75` in that folder passes the reason to DisabledReasonTooltip.

## Goals & non-goals

Provide persistent controls, truthful platform shortcuts, keyboard access and one undoable same-size operation available in both menu systems and the object panel. Exclude first-run toolbar questions, telemetry and A/B tests, additional shortcut schemes, button text labels, first-open hints, the 44 px tablet variant, additions to the zoom menu, and a numeric-edit toolbar.

## Scenarios

1. An editor user enables the toolbar from View or Preferences, switches documents and returns after restarting.
2. A desktop user selects artwork, applies alignment, distributes three objects, matches sizes and undoes the edit.
3. A web user narrows the editor while working with a local or linked cloud document.
4. A keyboard user navigates the toolbar and its menus, then enters Path Preview.
5. A machine operator uses Go with either toolbar preference.

## Acceptance criteria

1. Saved toolbar choices take precedence. Without a saved choice, web enables Standard Toolbar above 1024 CSS pixels and on landscape tablets above 600 px. Portrait tablets and phones, including short landscape touchscreens, keep the compact layout. On desktop, a new profile starts with Standard Toolbar on when setup finishes in English with an en-US system locale. Other desktop profiles default to off. Arrange Buttons defaults to on and appears within the desktop Standard Toolbar. Both check marks follow changes in other desktop tabs. Disabling the parent preserves the child preference. Welcome and widths at or below 600 px show no compatibility row.
2. With the desktop row on, Open starts at x=25 (centre). File/edit and arrange groups stay at opposite ends even at 800 px. One object enables Align and Flip, a group enables Ungroup, two objects enable Group and Same Size, and three enable Distribute. Image selection outlines count as zero objects. In node editing Delete follows the existing node action. Outside Draw all row commands are disabled and the 36 px height persists.
3. Select objects from different layers, including a rotated shape, a locked-ratio shape and a group. Invoke Same Width or Same Height from each entry point. Each object's own top-left anchors the resize to the largest value on that axis. One Undo restores all dimensions and one Redo reapplies them. Selection and layer membership survive. STL projections never receive 2D resizing.
4. Resize web with a long file name and an active machine. Reserve 104 px for the name including its dirty mark. First collapse Copy, Cut, Paste and Delete into More, then collapse Open and Import into File. Save/Undo/Redo remain visible. Widen past the recovery margin to expand. Save names the actual web destination.
5. Tab enters once, arrows move among enabled commands, Enter/Space activate, Escape returns from a dropdown. Align lists three vertical and three horizontal actions and names the current reference. Unavailable menu entries remain visible.
6. At 1024 px and wider inspect Go with the setting on and off. Expect 92×30, yellow/near-black idle, lighter hover, darker press, a double focus ring and the grey disabled state with a reason. Narrow widths retain their existing play control.

## Must not change

| Existing shared file | Caller and regression contract |
| --- | --- |
| `interfaces/Preference.d.ts`, `app/stores/globalPreferenceStore.ts` | Settings and all existing global-preference consumers retain their keys, defaults and write/receive semantics. |
| `apps/app/src/implementations/menu.ts` | Main menu rebuilds and focused-tab refresh retain file, device, panel and other View states. |
| `interfaces/ISVGCanvas.ts`, `app/svgedit/svgcanvas.ts` | DimensionPanel's existing setSvgElemSize calls continue to use the first selection and optional history flag. |
| `app/components/beambox/RightPanel/ObjectPanel.tsx` | RightPanel retains single-object tools, existing boolean operations and dedicated 3D panels on desktop and mobile. |
| `app/components/beambox/TopBar/TopBar.tsx`, `TopBar.module.scss` | Beambox keeps its banner, hints, menu, tabs, machine controls and phone layout. |
| `app/components/beambox/TopBar/WelcomePageButton.tsx`, its stylesheet, `tabs/Tabs.module.scss`, `app/icons/top-bar/TopBarIcons.tsx` | Home preserves unsaved-file handling, tab switching and phone hit areas. |
| `app/components/beambox/TopBar/useMenuData.ts`, `app/actions/beambox/menuActions.ts`, `apps/app/src/node/menu-manager.ts` | Web Menu, DrawerMenu and native menus keep existing action IDs, availability and accelerators. |
| `helpers/menubar/menuItemStatus.ts`, `app/actions/beambox/beambox-global-interaction.ts` | Editor, Welcome and preview menu transitions preserve the existing selection and machine actions. |
| `app/components/settings/categories/Editor/Workarea.tsx` | Editor Preferences retain staged edits and Cancel/Apply semantics. |
| `app/constants/menuItems.ts` | Shortcut registration and auxiliary editors retain all existing bindings. |
| `interfaces/ILang.ts`, `app/lang/en.ts`, `app/lang/zh-tw.ts`, `app/lang/zh-cn.ts` | Existing translation keys and locale selection remain available to both renderers and the native menu. |
| `app/components/beambox/TopBar/GoButton.module.scss` | GoButton preserves F2, preview guards, reason tooltip and phone targets. |

The following callers share the modified implementation or a changed presentation. Paths in the first table for TopBar styles, tabs and snapshots are relative to `app/components/beambox/TopBar/`.

| Shared file or interface | Caller | Behaviour to retain |
| --- | --- | --- |
| `app/actions/beambox/beambox-preference.ts`, `interfaces/Preference.d.ts` | Global preference initialization | Missing keys get defaults without replacing saved user choices. |
| `app/stores/globalPreferenceStore.ts` | `components/settings/shared/hooks/useSettingStore.ts` | Apply persists staged changes and Cancel discards them. |
| Same store | Electron tab IPC receiver | Inbound messages update the view without writing them back to storage or rebroadcasting. |
| `app/svgedit/svgcanvas.ts`, `interfaces/ISVGCanvas.ts` | `app/components/beambox/RightPanel/DimensionPanel/DimensionPanel.tsx:183` | Set one selection size and return a command for the panel's ratio-aware history batch. |
| Same canvas API | `helpers/image-edit.ts:268` | Resize edited imagery to its source bounds. |
| Same canvas API | `helpers/image-trace-panel/trace-and-import-path.ts:47` | Apply trace-output dimensions. |
| Same canvas API | `app/components/dialogs/CodeGenerator/index.tsx:158` | Collect both axis commands into the generation history. |
| Same canvas API | `app/components/dialogs/autoFit/apply.ts:36` | Preserve Auto Fit's sizing and history ownership. |
| Same canvas API | `app/svgedit/operations/import/postImportElement.ts:25` | Preserve the post-import size adjustment. |
| Same canvas API | `app/svgedit/text/paramsLabel.ts:402` | Size generated parameter labels without separate history entries. |
| `app/svgedit/operations/clipboard/class/Clipboard.ts` | MemoryClipboard | Publish availability after a completed in-memory write. |
| Same clipboard base | NativeClipboard | Preserve serialization of references and 3D payloads. |
| `app/svgedit/operations/clipboard/singleton.ts` | `actions/copy.ts` in that folder | Copy through the current backend. |
| Same singleton | `actions/paste.ts` | Paste from the active backend, including layer and STL metadata. |
| Same singleton | `index.ts` | Query the active backend for paste eligibility. |
| `app/svgedit/operations/clipboard/useClipboardStore.ts` | NativeClipboard and its reset after a write | Reset the paste sequence for the new clipboard signature. |
| Same store | `actions/paste.ts` and its undo command | Undo/redo restores the counter and signature independently of write notifications. |
| `app/components/beambox/RightPanel/ObjectPanel.tsx` | `RightPanel/RightPanel.tsx:140` | Count actual artwork for selection operations and preserve tools available on each kind of artwork. |
| `app/components/beambox/TopBar/TopBarHints.module.scss` | TopBarHints | Place instructions below the active header. |
| `app/widgets/dockable/ToolBarDrawerContainer.module.scss` | ToolBarDrawerContainer in Beambox | Drawers start below the active header including the Windows title bar. |
| `SelectMachineButton.tsx`, `SelectMachineButton.module.scss` | TopBar | Keep the machine icon, connection status, progress, and full device menu available while the web name shortens. |
| `tabs/Tabs.tsx`, `tabs/Tabs.module.scss` | Welcome | Keep the home tab focusable, named and clickable. |
| Same tabs | Editor TopBar | Preserve tab selection, rename, close and status icons. |
| `WelcomePageButton.tsx`, `WelcomePageButton.module.scss` | Web editor | Continue the unsaved-changes confirmation and welcome navigation. Retain phone hit area. |
| `app/icons/object-panel/ObjectPanelIcons.tsx` | ObjectPanel and ObjectPanelItem | Keep existing action symbols. |
| Same icon registry | ActionsPanelStl, InkBlock, LayerList, LayerContextMenu, dockable Tab | Keep all existing exports and glyph geometry. |
| `app/icons/top-bar/TopBarIcons.tsx` | Tabs and WelcomePageButton | Use the same line Home glyph in both. |
| Same icon registry | CommonTools, CanvasTabBar, AutoFocusButton, DocumentButton, FrameButton, GoButton, ~~MaintenanceButton~~ (removed 2026-12-11, its entry is in the machine menu), PathPreviewButton, SelectMachineButton | Preserve previous tool glyphs and sizes outside the specified visual changes. |
| Same icon registry | FileName, UserAvatar, UserInfo, ZoomableTopBar, MaintenanceChecklist, ImageDisplay and BackButton | Retain existing document, account and navigation symbols. |
| `app/components/beambox/TopBar/useMenuData.ts` | Menu | Preserve previous menu order, checked states, accelerators and command IDs. |
| Same menu data | DrawerMenu | Preserve its nested View and Edit navigation and phone filtering. |
| `app/actions/beambox/menuActions.ts` | Native menu dispatch | Use the active editor for canvas commands and shared preferences for toggles. |
| Same action map | Web menu dispatch | Expose both size commands with the mode/selection guard at execution. |
| `helpers/menubar/menuItemStatus.ts`, `app/actions/beambox/beambox-global-interaction.ts` | Welcome | Start with editor-only document actions disabled. |
| Same menu availability | Beambox and `app/actions/canvas/canvasEvents.ts` | Update selection actions on select, blur and mode changes. |
| Same menu availability | Dockable layout utilities | Preserve the existing panel and preview menu lifecycle. |
| `app/constants/menuItems.ts` | `apps/web/src/shortcuts.ts:8` | Register each existing binding once. |
| Same shortcut definitions | Edit menu and auxiliary image/stamp history | Keep the existing primary menu representation and alternate redo shortcuts. |
| `GoButton.tsx`, `GoButton.module.scss`, `styles/_variables.scss` | TopBar | Preserve the existing background device selection, export trigger, F2 guard and disabled explanation. |
| `app/lang/en.ts`, `app/lang/zh-tw.ts`, `app/lang/zh-cn.ts`, `interfaces/ILang.ts` | GoButton | Read the action name from the existing translation key. |
| Same language interface | `app/components/dialogs/KeyboardShortcuts/shortcutList.ts:220` | Display the same localized F2 action name. |
| `packages/core/src/__mocks__/@core/app/stores/globalPreferenceStore.ts` | Unit-test consumers | Add the new defaults without changing fixture values for existing keys. |

Updated test fixtures cover the existing preference-default spec, ObjectPanel, Menu, TopBar and its regions, Tabs, GoButton, Editor Preferences, Welcome, menuItems, and the Electron MenuManager. Reviewed snapshots belong to ObjectPanel, Menu, GoButton, SelectMachineButton, WelcomePageButton, Tabs and Editor Preferences. Changes record new controls, the line Home icon, the machine-name measurement marker, and the Go label/icon wrapper.

## Design

Use the paths from the approved toolbar mockup, with 30-unit line icons and 22 px arrange glyphs. Desktop groups use 4 px internal gaps and a 1×20 divider with 8 px margins. Arrange follows the file and edit groups directly, behind the same divider (changed 2026-12-10 at the product owner's request; the first build right-aligned it with 24 px between clusters), and the row uses an inset lower rule. Dropdowns have a single 39×32 target, an 8 px rotating chevron and a right-aligned menu. Use native disabled buttons, a single toolbar tab stop and accessible names. Use measured space occupied by machine controls in the web row with 16 px recovery hysteresis. Share selection predicates and command entry points across presentations.

CSS and menu artwork follow the section 4 mockup. The web hook observes the bar and its right-hand controls. L0/L1/L2 require 471/357/319 px for the left group, including FLUX. It shortens the displayed machine name after reaching L2. File and More retain the commands' original order, shortcuts and disabled states. The toolbar context menu reuses the two persisted preferences.

Selection sizing snapshots every object before changing any of them. The canvas and command share `scaleFromPoint`, which applies the dimension panel's translation and scaling sequence. A locked ratio scales both axes, fitted text uses its text-sizing command, and circles use their single radius. A zero extent on the requested axis cannot acquire a positive size through scaling. Such elements keep their geometry and other selected elements can still be resized.

## Data contracts

Global boolean preferences belong to the existing `beambox-preference` object and use the existing `TabEvents.GlobalPreferenceChanged(key, value)` payload. The resize command emits one nonempty history batch and adds no attributes to the saved file.

The only new keys are `standard_toolbar` and `arrange_buttons`. The desktop renderer restores both native check marks on focus and menu rebuild. The active editor takes the same-size axis as `'width' | 'height'`. Existing file export code decides the save destination. `currentFileManager.ts:22,47` supplies its linked path and title change notification for the web label. New translations are grouped under `compatibility_toolbar` and fall back to English for pending locales.

## Rollout

Land settings and synchronization, command and selection logic, desktop chrome, responsive web chrome, menus and Preferences, shortcut verification, then the independently committable Go change. Keep the feature opt-in. Import and Open already have native accelerators in `apps/app/src/node/menu/fileMenu.ts:33,40`. Alternate Redo is already routed in `apps/app/src/node/menu-manager.ts` (search for `Ctrl+Y`). The implementation adds the toolbar's shortcut presentation only.

## Open decisions

1. For rotated objects, recommend the object's own W/H, as shown in the dimension panel. Product confirmation is pending. A rectangle rotated 90° keeps its original width for Same Width. The reference is `updateContextPanel` in `app/actions/beambox/svg-editor.ts:234`. It uses shape dimensions or local `elem.getBBox()` for shapes and groups, and the editor’s `getBBox(elem)` for text and symbols.
2. ~~Primary action styling and wording~~ Decided 2026-12-10. Use yellow and “Go” for all users. The Traditional Chinese label went back to 「開始工作」 the same day at the product owner's request, and the other 21 translations went back to their earlier “start work” wording with it.

## Risks & follow-ups

Translate the new toolbar keys for zh-CN and the remaining 20 locales. The Go label still needs ca, cs, da, de, el, es, fi, fr, id, it, ja, kr, ms, nl, no, pl, pt, se, th and vi. Verify actual platform menu interaction, OS scaling, screen-reader announcements and native browser shortcut interception. The excluded first-run, telemetry, tablet, shortcut schemes, labels, hints, zoom and numeric editing proposals remain separate work.

## Test plan

| Scenario | Verification on 2026-12-10 |
| --- | --- |
| 1. Preferences and entry points | `globalPreferenceStore.toolbar.spec.ts` exercises persistence, inbound tab IPC and no echo. Editor, Menu and Electron MenuManager specs cover switches and command structure. `Welcome.spec.tsx` and `TopBar.regions.spec.tsx` cover the route, setting and phone gate. |
| 2. Selection, geometry and history | `availability.spec.ts` covers empty, group, two, three, image outline, node edit, preview and 3D conditions. `makeSameSize.spec.ts` covers rotation, ratio lock, groups, both axes, real SelectionManager layer/sibling restoration, and one real UndoManager batch. ObjectPanel sends the same commands. |
| 3. Responsive web | `useWebToolbarLayout.spec.tsx` drives both measured widths and both hysteresis boundaries. StandardToolbar covers cloud/local labels and overflow entries. The development override and production, phone and preference gates were also checked in isolation. |
| 4. Keyboard access | `StandardToolbar.spec.tsx` covers one tab stop, disabled skipping, arrow wrap, menu opening, Escape focus return, and retaining focus during collapse. `menuItems.spec.ts` checks the displayed platform aliases. |
| 5. Go | `GoButton.spec.tsx` covers the accessible name, F2, the disabled reason and guarded action. The wide CSS states and play-icon crop were inspected in source. |

Full core Jest passed **765 suites, 6,015 tests and 608 snapshots**, in band. Full Electron Jest passed **6 suites and 62 tests**, in band. Changed-file ESLint passed. Workspace lint passed for all three projects with 34 warnings and zero errors. Web TypeScript reported **1,064 before and after**. Electron reported **947 before and after**. Sass compiled all nine touched stylesheets. All 11 added SVG paths and viewBoxes matched the mockup assets, using its `homeLine` variant for the new Home icon. Pixel output and assistive technology still require real-renderer acceptance.

### Coordinator verification

Enable Standard Toolbar in an editor wider than 600 CSS pixels. In a development web build run `sessionStorage.setItem('beam-studio.toolbar-layout', 'desktop')` and reload to inspect the separate row. Set the value to `web` for the single row, or remove the item and reload to return to platform detection. The setting and phone gate still apply. This changes the presentation only. Save continues to use the actual platform.

- On macOS and Windows, use two document tabs and the welcome tab. Toggle both preferences, switch tabs, reopen Preferences, and verify native menu check marks and Windows menu repaint.
- Resize a real browser through 1280, 1024, 800, 601 and 600 CSS pixels with short and long names, dirty documents and a running machine. Verify the focus ring, file-name ellipsis, disclosure alignment, machine-name shortening and the 16 px recovery margin.
- Check all five wide Go states, the disabled reason with a keyboard, the macOS title-bar drag area, and both operating systems at 125% and 150% scaling. Use a screen reader to check toolbar entry, the alignment reference and menu focus return.
- Resize a rotated rectangle, locked bitmap and group on separate layers and compare the W/H panel with the drawing through Undo and Redo. Automated geometry tests exercise real selection, layer restoration and batched history, with an SVG transform shim for jsdom.
