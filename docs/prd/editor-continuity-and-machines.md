# Editor continuity and the Machines tab

| Field | Value |
| --- | --- |
| Status | Implemented and verified locally on macOS, pending physical device and Windows checks |
| Author | Codex |
| Created | 2026-12-12 |
| Target product | Beam Studio desktop and web |
| Owner area | Editor, Home and Electron tabs |
| Related code | `apps/app/src/node/tabManager.ts`, `packages/core/src/web/app/router.tsx`, `packages/core/src/web/app/svgedit/svgcanvas.ts`, `packages/core/src/web/app/svgedit/warp/scene.ts` |

## Summary
Preserve editing state across background captures and transform comparisons. Give the machine roster its own desktop tab. Keep the current theme and the canvas as the editing surface.

## Background and current state
Paths below are relative to `packages/core/src/web` unless a workspace path is given.
`helpers/browserCopies/draftWriter.ts` requests keepEditing and suppresses thumbnails. Before this change, `app/svgedit/svgcanvas.ts` moved definitions and ran cleanupElement on the live tree for a single selection. `app/svgedit/warp/scene.ts` split dashed contours before mapping them. This prevented calcPathClosed in svgcanvas.ts from recognizing the closed outline. `app/components/beambox/RightPanel/DimensionPanel/ShapeTransform/CanvasWarpEditor.tsx` cleared controls on mode change. The desktop shell in `apps/app/src/node/tabManager.ts` preloads an editor after Home. The menu in `app/components/beambox/TopBar/SelectMachineButton.tsx` requires a live selection. `app/components/dialogs/DeviceSelector.tsx` offers the same list entry when no machine is selected.

## Goals and non-goals
Keep captures observational, make transforms comparable and retain an editable dash pattern. Support machine discovery without replacing a project. No backend, file schema, new connection protocol or document font changes.

## Scenarios and acceptance criteria
1. Enable browser copies and edit text or nodes, move a selection, draw a pen path or drag a mesh through a timer tick and a visibility change. Editing can continue with the same selection. Timed saves wait through drawing. Restore contains artwork without selection helpers or a mesh overlay.
2. Enable dashes on a closed path, set a custom offset, Deform and apply. The dash controls remain editable. Infill fills the outline and clears the pattern. Undo restores it. An open path stays open. A job copy expands the dashes.
3. From the shape icon try Warp, move one point, try Deform, move another, then switch back. Both positions survive. Reset affects only the active mode. Cancel discards both, Apply commits the active one once. Invalid grids show the error and disable Apply. Check narrow panels and keyboard controls.
4. On Home with multiple banners operate both arrows. Controls overlay the image and do not intercept its centre. Check tool glyphs, long path option labels, and web UI typography with Latin and Chinese text.
5. Open Machines from the dashboard or machine picker/menu. Repeated requests focus one closable desktop tab, including at six open documents. Check discovery, progress, known offline devices and no machines. Try connection help, maintenance, dashboard and setup. Go back to the original project with its selection and history unchanged.

## Must not change
- `app/svgedit/svgcanvas.ts` — manual save and export keep their tool completion and job preparation paths.
- `app/svgedit/selection/tempGroupFreeScene.ts` — CanvasesPanel thumbnails retain the no-selection fast path and member order.
- `app/svgedit/dashes/display.ts` — zoom changes in the editor keep dash lengths consistent inside and outside the preview.
- `helpers/browserCopies/localFiles.ts` — importing a local file keeps the browser copy in Beam format.
- `apps/app/src/node/helpers/initStore.ts` — normal tabs keep their initial routes and settings migration.
- `helpers/file/export/utils/beam.ts` — save and recovery keep source blocks and thumbnail options.
- `app/svgedit/warp/scene.ts` — grip shear and numeric shear preserve paint, layer ownership and undo.
- `app/components/beambox/RightPanel/DimensionPanel/ShapeTransform/` — mobile and desktop use the same geometry, bitmap cancellation and shortcut rules.
- `app/components/beambox/RightPanel/OptionsPanel.{tsx,module.scss}` — photo, text and 3D options retain their layout.
- `app/components/beambox/RightPanel/OptionsBlocks/` — multi-selection and mobile switches retain units, mixed states and keyboard access.
- `app/components/beambox/LeftPanel/{components/DrawingToolButtonGroup.tsx,index.module.scss}` — LeftPanel keeps shortcuts, popovers and hit targets.
- `app/icons/left-panel/{camera,cursor,photo,text,text-box,rect,oval,polygon,line,draw,ai-generate,object-list,book,beamy}.svg` via LeftPanelIcons — DrawingToolButtonGroup uses the same centred 32 px view box.
- CurveEngravingTool — cursor retains selection meaning and inherits colour.
- CanvasTabBar — AI and object list retain mobile hit targets.
- Welcome — Book and Beamy retain their help shortcuts.
- TabFlux101 — Book retains the course link.
- BeamyAvatar — Beamy keeps its silhouette and colour inheritance.
- ExposureSlider — camera remains identifiable at small sizes.
- `app/components/welcome/Banners.module.scss` — Welcome preserves rotation, reduced motion and keyboard focus.
- `apps/web/src/assets/scss/{abstracts/_fonts,base/_global,base/_modal}.scss` — web retains icon fonts and canvas font choices.
- `helpers/appearance/antdTheme.ts` — root and static providers retain appearance tokens and desktop font stack.
- `apps/app/src/node/tabManager.ts` — normal new and preloaded tabs preserve focus, file imports, title state and closing.
- `app/constants/ipcEvents.ts`, `interfaces/Tab.d.ts` — main/renderer tab messages remain compatible with existing documents.
- `app/actions/tabController.ts` — startup and update prompts still belong to the first editor.
- `app/components/beambox/TopBar/tabs/Tabs.tsx` — Home stays pinned, projects retain rename, reorder and close.
- `helpers/fileImportHelper.ts` — imports check the same six-document capacity.
- `helpers/projectTemplates/launch.ts` — template launch observes the same capacity.
- `app/router.tsx` — editor, Welcome and setup routes remain accessible.
- `app/components/beambox/TopBar/{SelectMachineButton.tsx,machineMenuIcons.ts}` — picker and device actions keep their selection checks.
- `app/components/dialogs/DeviceSelector.{tsx,module.scss}` — leaving the picker never selects a fallback machine.
- `app/components/JobHistory/DashboardJobActions.tsx` — Monitor keeps status, resend and close visible when space is limited.
- `app/components/monitor/Monitor.tsx` — MonitorFrame retains the current pane on tab changes. Pause the camera in a background view and resume on focus.
- `app/lang/*.ts`, `interfaces/ILang.ts` — existing keys, formatting arguments and locale coverage remain intact.

## Design
Use reference screens 08 and 13 with Beam Studio colours. Save control points per mode within one mounted selection. Offer a visible reset, a short comparison hint and keyboard instructions. Separate corner parameters from fill and dash switches. Keep the physical dash length and offset along the resulting outline. Use the existing machine status labels and model icons. Show saved maintenance records separately from discovery status. Keep setup and care actions within reach even when discovery is empty.

## Data contracts
The optional `Tab.machines` object contains the invoking project’s selected device reference or null. `TabEvents.OpenMachines` takes no route or payload. The main process derives the selection from the sending view and reuses the same page on subsequent requests. Its route is fixed in Electron. Only discovered entries provide live status and dashboard actions. Match by serial with UUID fallback. No new persisted SVG attributes. Save stroke-dasharray and stroke-dashoffset as normal SVG.

## Performance and packaging
Clone the scene once per background save. Keep controls and the last valid outline per mode for the current selection. Recompute bitmap pixels only for the active mesh. Share the existing discovery feed. After six seconds of empty discovery, replace the spinner with help and keep listening. Reconnect opens connection choices for the recorded model. Serve Plus Jakarta Sans locally as four variable WOFF2 subsets with the OFL. Keep system fallbacks for Chinese and leave document typography unchanged.

## Rollout
Capture isolation, contour preservation, comparison controls and the desktop route are implemented together on `simon`. Verify Windows chrome and a hardware dashboard before release.

## Open decisions
1. ~~Charge Machines against the document limit?~~ 2026-12-12. Home and six documents remain available alongside the one utility tab.

## Risks and follow-ups
Older files that already contain detached dash fragments have no recoverable contour metadata. Large scene cloning costs memory. A live machine can disappear during discovery. Test the hardware-specific dashboard separately.

## Test plan
Map 1 to browser copies and SVG selection tests, 2 to scene, dash and fill tests, 3 to ShapeTransform tests, 4 to browser inspection and component tests, 5 to Electron tab lifecycle, roster and top-bar tests. Verify types for both targets.


## Local verification on 2026-12-12

- 768 core tests across 74 suites and 38 Electron tab manager tests passed in band. The final tab, picker and roster checks also passed after polishing the SVG glyphs. Desktop webpack and web development compilation passed. TypeScript diagnostics for both targets were compared with the same checkout using the original tracked sources. No new diagnostic was found. Existing project errors remain. The edited files have no ESLint errors. Full lint still reports 15 formatting errors in six untouched stylesheets.
- Chrome verified the English and Traditional Chinese editor. A closed dashed rectangle stayed closed after a 16-point edit. Infill cleared the pattern and Undo restored it. Switching meshes retained both edits. The pen could accept another point after a background capture.
- Additional browser checks kept the caret within a text object, three objects selected, and node-editing grips active through idle saves. A press held past the idle interval delayed the timed save. A simulated hidden-document event during a drag triggered a checkpoint without changing the live tree, and the drag could finish.
- Two test banners changed both ways. The North American JPEG and Taiwan PNG decoded at their source widths of 2560 and 5334 pixels. Both arrows and the dot strip were within the image bounds. The default 15 tool glyphs were checked at 1× and 2× with regular and short windows.
- An isolated Electron 43 test with the compiled TabManager and renderer created and reused one Machines view, returned from setup twice, closed that view and resumed the same editor renderer. The test used temporary preferences, disabled backend connections and no physical device. The desktop renderer showed simulated discovery results side by side with a saved offline record in card and list views, including at 824 px. Clicks in the dashboard and the selected machine menu opened the Machines tab. The selection dialog offered the same entry. Chrome verified the offline reconnect route.

## Desktop and template refinement

| Field | Value |
| --- | --- |
| Status | Implemented locally, 2026-12-12 |
| Related code | `app/components/beambox/TopBar/tabs/Tabs.tsx`, `app/pages/Machines/index.tsx`, `app/components/ProjectTemplates/{TemplateBrowser,TemplateDetail}.tsx`, `app/pages/Welcome.tsx` |
| Related design | Beam Studio UIUX redesign, template detail screen 04 and Machines screen 13 |

### Goals and acceptance criteria
- On macOS open Home, two documents and Machines. Switch between them. The selected tab meets the page below it with matching colour and no gap or shadow. Both lower corners curve out into the page. Icons and titles stay at the same height when switching. Close, rename, reorder, horizontal overflow, window controls and the document limit remain available. A long filename must not move the controls off screen.
- Open Machines from a project. Scan machine name, status, address and job progress, then open the appropriate dashboard, maintenance or connection action. Verify zero, one and several devices and a narrow window. A saved offline record must never appear live.
- Select a template from Welcome, its recent-files recommendations or the Elements drawer. A centred preview opens over the current location with artwork, material, dimensions, operations and a primary project action. A small screen must keep the action reachable. Close with Escape or the close button. The same list, model, expanded groups and scroll position remain. The project opens only on explicit action. Keep launch failures visible inside the preview.

### Must not change
- `app/components/beambox/TopBar/tabs/Tabs.{tsx,module.scss}` — TopBar, Welcome and Machines keep their native drag regions and per-tab actions. The toolbar width allocator must count the full icon gap.
- `app/components/beambox/TopBar/StandardToolbar/useWebToolbarLayout.ts` — TopBar reserves room for both curved corners on desktop and keeps the web title and control measurements unchanged.
- `app/pages/Welcome.module.scss` — Welcome keeps the existing dark header colour and banner layout.
- `app/pages/Machines/{index.tsx,Machines.module.scss}` — Machines keeps its themed page colour, actions, discovery state and selected view.
- `app/lang/*.ts`, `interfaces/ILang.ts` — both display modes have translated accessible names and leave the existing picker labels unchanged.
- `app/pages/Welcome.tsx` — recent files, banners, account navigation and template entry points keep existing page state. When the service returns no promotions the North American shop banner must use the bundled desktop and mobile JPEGs.
- `app/components/ProjectTemplates/{TemplateBrowser,TemplateList,WelcomeTemplates}.tsx` — EditorTemplates and WelcomeTemplates filter by browsing model without changing the current project.
- `app/components/ProjectTemplates/TemplateCard.tsx` — TemplateList and MachineTemplates retain the trigger, list position and accessible project description.
- `app/icons/machine-menu/MachineMenuIcons.tsx` — the new list glyph keeps the 30-unit grid of the existing menu icons. The dashboard and checklist actions retain their icons.
- `app/components/ProjectTemplates/TemplateDetail.tsx` and `ProjectTemplates.module.scss` — catalog entries and machine examples preserve material information, accessible names, separate project launches, tab-limit feedback and keyboard navigation.
- `app/components/welcome/MachineTemplates.tsx` — machine recommendations and Show all still use the preferred model.

### Design and rollout
Keep the existing Electron chrome colours and 40 px strip. Use a small machine glyph and a stable space before the translated title. Offer card and compact list views in this page. Switching layout must keep identical device selection, controls and status without restarting discovery. Retain the live discovery feed and the setup flow. Keep the template list mounted while showing the preview in a dialog. No new persisted state or backend changes. Test both Electron and web before shipping. Risks include short windows, long labels and competing Escape handlers in the Elements drawer. No additional open decisions.

### Preview checks
In macOS Electron, the selected tab spans y=4 through the bottom of the 40 px strip. Across the join, the six sampled rows matched the Machines surface (#f8f8f8), Home header (#484848) and document surface (#f0f0f0) respectively. Constraining the tab container to 252 px scrolled the active machine tab into view with 8 px remaining at the right edge. This used simulated machine discovery. All 207 checks in the 17 related tab, toolbar, page and generator suites passed.

In Chrome, preview a card in the Elements drawer, move focus through eight Tab presses and use Escape. The drawer retains its scroll offset and the card regains focus. Close a recommended template from Recent Files and verify that the remembered tab is still Recent Files. A 375 × 640 px viewport keeps the project action visible. The macOS Electron preview also closed and returned focus to the invoking template. Windows, physical machine communication and the OS title-bar controls remain manual checks.

## Generator illustrations

| Field | Value |
| --- | --- |
| Status | Implemented and verified locally, 2026-12-12 |
| Owner area | Editor and mobile generator menus |
| Related code | `app/components/Generators/generators.config.tsx`, `app/components/Generators/index.tsx`, `app/components/Generators/mobile/MobileGenerators.tsx` |

### Summary and goals
Show a miniature of the finished object next to each generator name. The menus previously used the monochrome controls from `app/icons/generator/GeneratorIcons.tsx`. Keep the main toolbar glyph monochrome, and use the new art where the user chooses a specific result. Product research is separate from implementation. No new generator is enabled by the artwork.

### Scenarios and acceptance criteria
1. Open Generators on desktop. Identify eight different finished objects beside the existing titles. Use Space on one, then try another with Enter. Each closes the drawer and launches the intended dialog once.
2. Open the sheet on a narrow phone. Seven entries remain available. Text wraps without pushing art off the screen. Inner engraving continues to offer only the existing gated material test.
3. Disable requests for a thumbnail. Its existing SVG takes its place. Text is always available as the accessible name and description. Dragging an illustration must never import it to the canvas.

### Must not change
- `app/components/Generators/generators.config.tsx` — desktop Generators, MobileGenerators, TopBar/useMenuData and beambox/menuActions preserve IDs, ordering, model and mobile gates and callbacks.
- `app/components/Generators/{Generators.module.scss,mobile/MobileGenerators.module.scss}` — each list keeps the labels, scroll behavior, visible focus, hover and keyboard operation.
- `app/components/beambox/RightPanel/ConfigPanel/ConfigPanel.tsx` and its styles — the material test shortcut remains available only for supported layers and restores focus on return.

### Design and packaging
Use transparent WebP assets in `assets/img/generators`, already copied into core-img by both webpack targets. Share the layout box and a consistent studio light. Alternate warm wood, cool acrylics and jewel tones. Keep these illustrations out of SVG documents, exports and the data model. Previewing the code generator must not invite scanning an external destination.

### Rollout, risks and checks
Ship the assets and their shared fallback together. Verify asset coverage, fallback, both list variants and the material shortcut in Jest. Inspect a regular and short desktop and a phone in Chrome. Check the real desktop bundle. Long localized labels and missing assets remain the main regression risks. No open decisions.

Eight 192 × 192 WebP files total 73,412 bytes. All 123 tests across 15 related suites passed. Chrome displayed aligned 48 × 48 thumbnails at widths of 1,380, 1,120, 390 and 375 px. The macOS Electron build loaded all eight local images and opened the QR code dialog from the menu. Windows remains a manual check.
