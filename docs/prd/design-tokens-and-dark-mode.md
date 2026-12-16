# Design tokens and dark appearance

| Field | Value |
| --- | --- |
| Status | Partly implemented on branch simon, 2026-12-11 — rollout step 1 (parity tokens) complete; the appearance machinery of steps 3–4 built behind the development setting (localStorage `appearance-dev` = `true`), defaulting to today's light appearance; no surface migrated (steps 2 and 3 migration not started); public Appearance switch not enabled. Awaiting product-owner review. Hand-over in §10.1. |
| Author | Product design (Codex, UI/UX designer role) |
| Created | 2026-12-10 |
| Target product | Beam Studio desktop (macOS, Windows, Linux), web and mobile web |
| Owner area | Design system, editor shell, Preferences and Electron window integration |
| Related code | `packages/core/src/web/styles/_variables.scss`, `packages/core/src/web/app/router.tsx`, `packages/core/src/web/app/constants/antd-config.ts`, `packages/core/src/web/app/components/settings/`, `packages/core/src/web/app/components/beambox/SvgEditor/`, `packages/core/src/web/app/svgedit/canvasBackground.ts`, `apps/app/src/main.ts`, `apps/app/src/node/electron-main.ts`, `apps/app/src/node/tabManager.ts`. Built: `packages/core/src/web/helpers/designTokens/` (manifest, lookups, generators, literal check), `packages/core/src/web/styles/_tokens.scss` (generated), `packages/core/src/web/helpers/appearance/` (resolution, document, Ant theme, startup), `packages/core/src/web/app/stores/appearanceStore.ts`, `packages/core/src/web/app/components/settings/categories/AppearanceSetting.tsx`, `apps/app/src/node/appearance.ts`, `apps/web/src/index.html` (`#appearance-bootstrap`) |
| Source findings | [71-9 and dependencies 71-1, 71-5, 71-6](../../uiux_analytics/71-visual-design-system.md), [audit disposition and landed commits](../../uiux_analytics/00-all-findings.md) |
| External repos | None required. Native chrome uses the Electron version shipped with the desktop app. Embedded third-party content retains its publisher's appearance. |

## 1. Summary

Give the application shell a choice of **System, Light or Dark** in Preferences → General. A designer inspecting a red cut path on white stock should see the same path, stock, camera image and output preview in either appearance. The surrounding tools, settings, menus and messages should respond together.

First ship a colour token foundation with **zero visible changes**. Migrate the shell by role, measure contrast in both palettes, then expose the preference. A global colour substitution cannot distinguish a blue button from a blue line in someone's project.

## 2. Background & current state

Code baseline `5e5168a7e`. Paths starting `app/`, `styles/`, `helpers/` and `interfaces/` below are relative to `packages/core/src/web/`. Audit 71-9 is P2, confidence 55, estimated L. The audit measured the web app on `658e08fc0`. User demand, desktop rendering and in-use contrast have not been measured for this PRD.

### Inventory measured on this branch

Each row counts tracked source files in the named scope. “Hits” counts lexical hex occurrences, including comments and repeated colours. “Spellings” ignores case but keeps short and long forms distinct. Rows overlap. These counts describe review effort, not the number of colours a user sees.

| Scope | Files scanned | Files with hex | Hits | Spellings |
| --- | ---: | ---: | ---: | ---: |
| All core web SCSS, Sass and CSS | 353 | 206 | 827 | 158 |
| Core web `*.module.scss` | 341 | 197 | 784 | 151 |
| Core web production `*.tsx` | 697 | 46 | 119 | 40 |
| `styles/` (two SCSS partials) | 2 | 1 | 15 | 15 |
| `app/constants/antd-config.ts` | 1 | 1 | 15 | 6 |
| `app/icons/**/*.svg` | 632 | 19 | 86 | 16 |
| `app/svgedit/**/*.ts` | 148 | 20 | 48 | 14 |
| `app/components/beambox/SvgEditor/` SCSS and TSX | 35 | 11 | 27 | 13 |
| `apps/web/src/assets/scss/` SCSS | 48 | 25 | 217 | 71 |
| `apps/app/public/sass/` SCSS | 36 | 21 | 150 | 60 |

To reproduce, start with `git ls-files` in each scope, omit names containing `.spec.`, `.test.`, `/__mocks__/` or `/__snapshots__/`. Match `#(?:[0-9A-Fa-f]{8}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{4}|[0-9A-Fa-f]{3})\b` with an ASCII word boundary. Count matches, files with a match and distinct lower-case matches. Example for the icon hits: `rg -o --no-filename '#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b' packages/core/src/web/app/icons -g '*.svg' | wc -l`. The audit's 698 occurrences in 321 style files used a different snapshot. Named colours, rgba, gradients, inherited SVG paint and colours supplied by libraries require a separate visual pass.

| Source of appearance | What exists and why it matters |
| --- | --- |
| Sass and globals | `styles/_variables.scss` mixes geometry, printing ink, blues, three text greys, focus, reward and status. On this branch it has 14 hex-valued declarations and a hex reference in a comment; its 15th colour, `$focus-edge-color`, has read `tokens.$field-focus` from the generated `styles/_tokens.scss` since rollout step 1. `app/components/settings/shared/styles/_variables.scss` adds its own background and blue. Both apps load their own global base rules, including focus rings in `apps/{web/src/assets/scss,app/public/sass}/base/_global.scss`. |
| Ant Design | `app/router.tsx` selects locale and CJK button spacing; since this work its root theme comes from `helpers/appearance/antdTheme.ts:getRootAntdTheme`, which for Light is the previous object exactly (defaultAlgorithm, font, responsive tokens, high message z-index; checked by `antdTheme.spec.tsx`). There is no root primary-colour override in Light. On top of that object Light now carries three small additions made by the 2026-12-11 design polish: a pale blue wash behind a hovered or pressed secondary button (`secondary-button-hover-bg`, `secondary-button-pressed-bg`), a 6 px tooltip radius and `lineWidthFocus: 2`. The same pass had also given Light a navy primary (#0958d9) and darker field borders for contrast; the product owner rejected that as heavy and hard (finding 91-5), so `getAppearanceTokens('light')` returns no colour tokens again. There are 52 literal opening ConfigProvider tags in the production core TSX scope above (not re-counted). `app/constants/antd-config.ts` sets field focus (since step 1 from the manifest's `field-focus` entry), button ink, slider rails and scoped modal colours. A root algorithm alone leaves those overrides in place. |
| Local CSS/TSX and mobile | `beambox/TopBar/TopBar.module.scss` sets white on #333333. `components/common/ThemedButton.tsx` sets brand yellow and outline button colours. `dialogs/MaintenanceChecklist/components/Header.tsx:44` passed literal progress colours from TSX; since step 1 it reads the `status-normal` and `primary-blue` compatibility entries through `getCompatColor`, same values. `mobile/CanvasTabBar.module.scss:96` consumes an antd-mobile colour variable. `RightPanel/ObjectPanelItem.module.scss:18,25` already sets a **local** --border-color. There is no common light/dark role table in the two core style partials. |
| SVG assets | 177 of the 632 icon files contain currentColor, 19 specify literal hex fill/stroke, and none of those 19 contain currentColor. The remaining files need inspection for implicit black, named paint, inherited paint and art. `app/icons/config-panel/filter.svg` uses currentColor. `apps/web/webpack.config.js:158` and `apps/app/webpack.config.js:105` import SVG components through SVGR. Raw and URL assets take separate paths. |
| Canvas and overlays | `app/svgedit/canvasBackground.ts:38–67` inserts a white, black-edged bed and preview SVG before document content. The same file manages camera images and masks. `app/svgedit/selector.ts:103–162` draws a blue selection outline and white grips. `SvgEditor/SvgEditor.module.scss` sets the grey surround. `Ruler.tsx:77` draws text on a 2D canvas over `Ruler.module.scss`'s light surface. `CanvasControl.module.scss` has a translucent black pill. `FileDropOverlay.tsx` already reads an Ant token. These surfaces have different owners. |
| Windows and the OS | `apps/app/src/node/electron-main.ts:223–239` creates BaseWindow with a frameless Windows window, hidden macOS title bar and positioned traffic lights. Linux uses the default frame. `apps/app/src/main.ts:47–65` creates a Windows-only custom-electron-titlebar with #333. `apps/app/src/node/tabManager.ts:126,210–247` broadcasts storage changes to sibling views and loads one WebContentsView per tab. `beambox/TopBar/tabs/Tabs.module.scss` separately colours the HTML tabs. Before this work no nativeTheme.themeSource assignment existed in `apps/app/src`; `apps/app/src/node/appearance.ts` now sets it only for a saved choice or a renderer report, both of which need the development setting. |
| Launch and exceptions | `apps/web/src/index.html` declares a fixed #333333 theme-color and loads a separate loading stylesheet; it now also carries the guarded pre-paint script `#appearance-bootstrap`, inert without the development setting. `apps/app/public/index.html` starts with a spinner before the renderer mounts. `app/components/Chat/index.module.scss` has nine prefers-color-scheme rules. `app/components/Chat/index.tsx` also hosts a remote iframe. Today the local chat shell can follow a different palette from its host. |

Short component paths resolve under `app/components/`. Editor panel paths resolve under `app/components/beambox/`, and `ConfigPanel/` is inside its `RightPanel/`.

The tracker leaves 71-9 unbuilt pending tokens. On this branch 71-1's `b1d6d15da` shares the Welcome/Elements themed button implementation through a wrapper. 71-5's `5e1cbb041` uses readable grey for several hints and labels, visible in `ConfigPanel/ParameterTitle.module.scss`. 71-6's `7c1deba81` redraws selected icons. Preserve these improvements. Typography, spacing, corner radii and a new icon family have their own audit findings.

## 3. Goals & non-goals

- Give component authors one checked set of colour roles for CSS, Ant components, JS paint and native integration. Prove that the infrastructure can ship separately from a visual change.
- Honour the user's saved choice across sessions and open documents on the same installation or web origin. Make form controls, overlays, error messages, native chrome where supported and mobile shell legible together.
- Preserve the work surface as a stable visual reference. Keep artwork, machine data, layer swatches, camera pixels, print/3D/path preview content, branding in supplied assets and exported files outside the palette.
- Scope is colour. Layout, file format, account settings, machine communication, automatic time-of-day schedules, user-defined palettes and a dark document bed are outside this release.

## 4. Scenarios

| ID | Person and task |
| --- | --- |
| D1 | A beamo teacher opens the same lesson plan after the token-only update. Their projected demonstration must look exactly as it did before. |
| D2 | A Beambox II operator keeps two unsaved jobs open in Electron. They choose a dark interface in one tab, then return to the job in the other. |
| D3 | A tablet user follows system appearance. A phone user explicitly chooses Light on a dark OS. Both need menus, settings and messages offline in an already loaded app. |
| D4 | A user moving artwork from another editor inspects a red line, a pale fill and a photograph on the bed, then opens a camera or path preview. Appearance must not change what the job looks like. |
| D5 | A keyboard or screen-reader user changes appearance, abandons a draft, then retries a failed settings save. |

## 5. Acceptance criteria

1. **D1 · Parity milestone.** On the pre-migration and PR1 builds, use the same OS appearance, viewport, locale, fonts and fixture. Visit setup, Welcome, editor, Preferences, a modal with an open select, and a maintenance header. Compare at rest, focus, disabled and hover. Identical computed colours, geometry, loading background and screen captures on each fixed platform. No Appearance setting appears, even on a dark OS. The pre-existing Chat media behaviour also compares like for like.
2. **D2 · Explicit override.** On a light OS open two desktop jobs. From Preferences → General select Dark and Apply. Both views, including a menu opened afterwards, use dark chrome. Switch tabs and create a third. Reopen the app and see Dark selected. Changing OS appearance has no effect until System is applied. The active tab, tool, zoom, selection, unsaved state and window controls still work. On Windows try dragging, maximising and restoring the window. On macOS try traffic lights/full screen. On Linux verify the app-owned tab strip and system-managed frame independently.
3. **D3 · System and small viewports.** On a fresh public-release profile, select System, then switch OS light/dark while a popup is open. The surface and popup change in place. On a 375 px phone choose Light while the OS is dark. Reopen General after a reload and after a device rotation. Light stays selected and the row and both footer buttons fit. Repeat at 768 px, signed out with no machine. With the app already loaded, going offline does not disable the control. A missing system signal resolves to Light.
4. **D4 · Canvas boundary.** Open a saved fixture with a coloured vector, pale fill, text and image. Toggle the preference in an otherwise untouched project. Compare bed, grid, guides, selection grips, ruler values, camera fixture, colour swatches and preview legend to Light. They retain their meaning and image colours. The readouts and floating toolbar remain legible over white and over a dark photo. No dirty marker, new history entry or new machine request. Compare exported SVG paint and preview pixel values from matching fixtures. Ignore only previously identified time/metadata differences in container files.
5. **D5 · Drafts and errors.** Tab to Appearance, open it, arrow to a choice and press Enter. The setting is staged. Escape from a reopened list closes just the list. Footer Cancel discards. With another staged change, window Close or Escape asks whether to discard. On a simulated failed appearance write, the old palette remains active, the failure is announced and the new selection remains staged. Restore storage and Apply once to commit. Screen-reader output distinguishes the saved choice “System” from its currently effective palette.

## 6. Must not change

Use additive roles. In particular, existing Sass colour variables remain valid Sass colours for callers that mix/alpha-adjust them. Migrate those callers one at a time. Do not replace a shared Sass colour definition with an unevaluable CSS variable. The contracts below name the integration points to be changed and the consumers at risk. Record each additional migrated stylesheet/asset and its caller here as the rollout diff grows.

| Shared integration → caller | Behaviour that must survive the migration |
| --- | --- |
| `app/router.tsx` → `apps/web/src/index.tsx:62` | Same root, routes, error boundary, language direction/labels and screen breakpoints. A theme flip preserves the mounted route and open portal. |
| `app/router.tsx` → `apps/app/src/main.ts:92` | Same router per tab. Keep message stacking over Windows title bar, React 19 compatibility, dialog order and CJK button spacing. |
| `styles/_variables.scss:$focus-edge-color` → `app/widgets/UnitInput.module.scss` | The border and inset shadow still combine into one 2 px edge across the value and its unit. |
| Same Sass alias → `RightPanel/OptionsBlocks/VariableTextBlock.module.scss` | Preserve focus on the variable text control without moving its label or suffix. |
| Same Sass alias → `RightPanel/OptionsBlocks/TextOptions/index.module.scss` | Preserve the focused font select's single inset edge. |
| `settings/categories/General.tsx` → `settings/modal/SettingsContent.tsx` | Desktop and mobile still show the platform-appropriate language, update, notification and banner controls. |
| Existing `settings/shared/hooks/useSettingStore.ts` API → `settings/modal/SettingsModal.tsx` | Reuse staged writes, per-key retry, IP/field validation and cancel/discard behaviour, including other edits when the palette write succeeds or fails. |
| Same store → `app/router.tsx` | Initial default reads retain their behaviour for older keys. Resolve a missing appearance key in the new appearance reader, outside DEFAULT_CONFIG, to avoid a startup write. |
| `interfaces/IStorage.d.ts` / `app/constants/storageConstants.ts` → `apps/web/src/implementations/storage.ts:getStore` | Include the new JSON string in the web key inventory. Keep old keys, parse fallback and reset-with-IP behaviour. |
| `interfaces/IStorage.d.ts` → `apps/app/src/implementations/storage.ts` | Keep the Electron store and inter-tab notifications. Never use a browser cache as the authoritative desktop setting. |
| `apps/web/src/index.html` → web entry `apps/web/src/index.tsx` | The startup placeholder remains legible before React and disappears on mount. Existing manifest, language, resource loading and offline behaviour persist. |
| `apps/web/src/assets/styles/loading.css` → `apps/web/src/index.html` | The pre-React indicator remains visible and uses the same animation cadence. |
| `apps/app/public/index.html` → `tabManager.ts` view creation | A new renderer starts with the correct background before the first document. Retain existing launch and backend-ready behaviour. |
| `electron-main.ts:createMainWindow` → app ready/activate | Window dimensions, macOS traffic lights, Windows frame choice, native menu and close handling retain their platform behaviour. |
| `tabManager.ts` storage event → sibling WebContentsViews | Broadcast the existing key/value once. Preserve tab ordering, per-tab selected device, background work, focus and unsaved-close prompts. |
| `apps/app/src/main.ts:menuBar` → Windows renderer startup | Preserve 30 px menu reservation, draggable region, icon, menu commands, window buttons and focus/blur. Recolour the existing title bar in place. |
| Web global base styles → `apps/web/src/assets/scss/main.scss` | Keep normal document flow, text sizing, outlines, focus offsets and all editor hit targets. |
| Desktop global base styles → `apps/app/public/sass/main.scss` | Keep legacy dialog styles and Windows drag-region rules. Colours alone change in the visual phases. |
| `TopBar/TopBar.module.scss` → `TopBar/TopBar.tsx` | Same controls, filename truncation, drag strip and inset focus ring at each breakpoint. |
| `TopBar/tabs/Tabs.module.scss` → `TopBar/tabs/Tabs.tsx` | Active tab, unsaved indicator, close/add/drag and inverse variant remain distinguishable in a crowded tab strip. |
| `RightPanel/LayerPanel.module.scss` → `RightPanel/LayerPanel.tsx` | Preserve selection, colour swatches, panel resizing and scrolling. |
| `RightPanel/ObjectPanel.module.scss` → `RightPanel/ObjectPanel.tsx` | Same object actions, panel switching, field focus and modal entry points. |
| `RightPanel/ObjectPanelItem.module.scss` → `RightPanel/ObjectPanelItem.tsx` | Mobile actions, active item, mixed values and disabled reasons remain distinguishable and tappable. |
| `LeftPanel/index.module.scss` → `LeftPanel/index.tsx` | Keep toolbar placement, tool order and phone behaviour. |
| Same module → `LeftPanel/components/ToolbarRail.tsx` | Preserve scroll position and the cues for tools below the fold. |
| Same module → `LeftPanel/components/DrawingToolButtonGroup.tsx` | The active drawing tool remains distinguishable and the flyout stays anchored. |
| `LeftPanelButton.module.scss` → `LeftPanel/components/LeftPanelButton.tsx` | Preserve icon sizing inside badges and accessible hit areas. |
| Same module → `LeftPanel/components/LeftPanelButtonGroup.tsx` | Preserve group activation and the visible selected tool. |
| `mobile/CanvasTabBar.module.scss` → `mobile/CanvasTabBar.tsx` | Preserve active section, captions, disabled actions, hit targets and Settings entry. |
| `settings/modal/SettingsModal.module.scss` → `SettingsModal.tsx` | Apply/Cancel, discard and failure notice remain visible and stacked correctly. |
| Same module → `SettingsContent.tsx` | Labels, selected category and scrolling persist while applying the new colours. |
| Same module → `desktop/SettingsSidebar.tsx` | Active category stays distinguishable with keyboard focus. |
| `mobile/MobileSettingsModal.module.scss` → `MobileSettingsModal.tsx` | Footer actions stay visible above the safe area. |
| Same module → `MobileCategoryTabs.tsx` | Selected category scrolls into view on the existing strip. |
| `settings/shared/components/SettingsCard.module.scss` → `SettingsCard.tsx` | The entire settings card, including the space around its select, follows the panel palette. |
| `app/pages/Home.module.scss` → `app/pages/Home.tsx` | The language selector and FLUX logo retain legibility and keyboard operation. |
| `app/pages/InitializeMachine/Components/SetupPageLayout.module.scss` → `SetupPageLayout.tsx` | Preserve step navigation, keyboard focus and return/skip actions. |
| `app/pages/Welcome.module.scss` → `app/pages/Welcome.tsx` | Preserve card focus, tab navigation and separate signed-in/out actions. |
| `common/ThemedButton.tsx` → `welcome/ThemedButton.tsx` | Preserve wrapper-specific focus treatment and outline/primary button type. |
| Same button → `dialogs/ElementPanel/MainContent.tsx` | Preserve click, disabled and loading behaviour and label legibility. |
| `dialogs/MaintenanceChecklist/components/Header.tsx` → `dialogs/MaintenanceChecklist/index.tsx` | Keep the essential-health numerator, denominator, empty state and completion cue. PR1 must use exactly the two present stroke values. |
| `components/Chat/index.module.scss` → `components/Chat/index.tsx` | Local chrome follows Appearance. Keep the embedded conversation mounted and offline/retry/external actions functional. |
| `SvgEditor/CanvasControl.module.scss` → `SvgEditor/CanvasControl.tsx` | Same zoom gesture/commands, anchor, contrast over camera imagery and pointer handling. |
| `SvgEditor/FileDropOverlay.module.scss` → `SvgEditor/FileDropOverlay.tsx` | Show and announce the same single/multiple-file messages. Overlay cannot intercept canvas input. |
| `SvgEditor/DpiInfo.module.scss` → `DpiInfo.tsx` | Preserve DPI and placement relative to the bottom controls. |
| `SvgEditor/TimeEstimationButton.module.scss` → `TimeEstimationButton.tsx` | Preserve estimate value, updating state and click target. |
| `SvgEditor/PreviewFloatingBar.module.scss` → `PreviewFloatingBar.tsx` | Keep camera mode and capture controls on their existing layer above the image. |
| `SvgEditor/EmptyCanvasHint.module.scss` → `EmptyCanvasHint.tsx` | The hint still clears rulers and disappears on the same condition. |
| `PathPreview/PathPreview.module.scss` → `PathPreview.tsx` | Chrome follows the palette while task coordinates and playback viewport stay fixed. |
| Same module → `PathPreview/PlayControls.tsx` | Preserve seek, playback and speed controls. |
| `PathPreview/SidePanel.module.scss` → `SidePanel.tsx` | Text follows UI contrast, legend samples still correspond to the rendered paths. |
| `dialogs/Alert.module.scss` → `Alert.tsx` | Keep alert title, severity, primary action, Esc and focus semantics. |
| `dialogs/AlertAndProgress.module.scss` → `NonStopProgress.tsx` | Progress remains visible above the current task with its existing animated feedback. |
| `dialogs/Progress.module.scss` → `Progress.tsx` | Keep progress values, action availability and stacking. |
| `monitor/Monitor.module.scss` → `Monitor.tsx` | Preserve selected machine, active task and tabs when an OS change occurs. |
| `monitor/MonitorTask.module.scss` → `MonitorTask.tsx` | Preserve controls, task preview pixels, progress and distinct status cues. |
| `monitor/MonitorFilelist.module.scss` → `MonitorFilelist.tsx` | Preserve current path, selection and file operations. |
| `monitor/MonitorCamera.module.scss` → `MonitorCamera.tsx` | Palette changes recolour the surrounding controls without requesting a new capture. |
| `interfaces/ILang.ts` and `app/lang/*.ts` → `settings/categories/General.tsx` | Add complete translated labels while keeping all existing preference keys and messages. |
| `styles/_variables.scss` (now `@use 'tokens'`) → every module that does `@use '@core/styles/variables'` | Each keeps its exact compiled CSS: a one-off compile of the 354 core `*.scss` files against the pre-token and token-backed partial gave identical output (one file failed to compile in the comparison harness for both and compiles with the app's importer). `$focus-edge-color` and every other legacy colour stays a Sass colour, so `rgba()` and colour maths keep working (`designTokens/parity.spec.ts`). |
| `app/constants/antd-config.ts` (`fieldFocusColor` from the manifest) → the callers listed in the table below | Every exported theme is deep-equal to its pre-token value (`parity.spec.ts` snapshot recorded before the change). |
| `dialogs/MaintenanceChecklist/components/Header.tsx` (ring colour through `getCompatColor`) → `MaintenanceChecklist/index.tsx` | #4fbb30 when every essential task is up to date, #1890ff otherwise (`Header.spec.tsx`). |
| `app/constants/ipcEvents.ts` (new `MiscEvents.SetAppearance` = `set-appearance`) → every IPC sender and handler | Existing event names and values unchanged; the new event is sent by `helpers/appearance/applyAppearance.ts` and handled only by `apps/app/src/node/appearance.ts`. On web the communicator shim has no listener for it. |
| `app/router.tsx` → both app entries (rows above) | Additionally: `initAppearance()` runs once before `createRoot`; without the development setting it only sends `set-appearance` null and leaves the document alone, and the root theme object is the previous one. |
| `settings/categories/General.tsx` → `SettingsContent.tsx` (desktop and mobile) | Without the development setting nothing is rendered for Appearance; `General.spec.tsx` snapshots are unchanged. |
| `apps/app/src/node/tabManager.ts:createTab` → `addNewTab`, preloaded tabs | `setBackgroundColor` is called only when a native appearance was applied (`tabManager.spec.ts`); otherwise views are created as before. |
| `apps/app/src/node/electron-main.ts:createMainWindow` and `init` → app ready/activate | The BaseWindow options gain `backgroundColor` only for a saved choice; `init` reads it and registers the appearance IPC before the menu and window, nothing else moves. |
| `apps/app/src/main.ts:menuBar` → Windows renderer startup | The title bar is recoloured in place only while the development setting is on; #333 otherwise. |
| `app/lang/en.ts`, `app/lang/zh-tw.ts`, `interfaces/ILang.ts` (merge repair) → every spec and build that loads strings | The `first_project_guide` block lost its closing brace in the r6 merge base; only the brace was restored, no string changed. Its keys still sort after `find_in_beam_studio` in ILang (an existing perfectionist error, left for the merge owner). |

The scoped exports in `app/constants/antd-config.ts` have these production consumers. Preserve their geometry, defaults, transparent fills and focused/disabled affordances during colour migration. Paths in this table are relative to `app/components/beambox/RightPanel/` unless qualified.

| Caller of antd-config | Behaviour |
| --- | --- |
| ActionsPanel.tsx | Keep the 30 px action buttons and their disabled state. |
| ActionsPanelStl.tsx | Keep availability and target size for 3D actions. |
| PathEditPanel.tsx | Path commands keep text-button sizing and activation. |
| ObjectPanel.tsx | Icon buttons retain focus, size and enablement. |
| DimensionPanel/DimensionPanel.tsx | 2D dimension icons keep the same controls and arrangement. |
| DimensionPanel/DimensionPanelStl.tsx | 3D dimension controls preserve axis handling. |
| DimensionPanel/DimensionPanelStlMulti.tsx | Multi-object transform controls retain their per-action availability. |
| DimensionPanel/PositionInput.tsx | Position fields keep their units, width and single focus edge. |
| DimensionPanel/Rotation.tsx | Angle entry keeps its width and focus treatment. |
| DimensionPanel/SizeInput.tsx | Dimensions keep numeric editing and units. |
| OptionsBlocks/ImageOptions/ThresholdBlock.tsx | The threshold slider keeps its track geometry and value. |
| OptionsBlocks/InFillBlock.tsx | Fill controls retain button size and selected state. |
| OptionsBlocks/TextOptions/index.tsx | Font controls preserve icon sizes and transparent selects. |
| OptionsBlocks/TextOptions/components/FitTextAlignBlock.tsx | Alignment actions keep their hit targets and state. |
| OptionsBlocks/VariableTextBlock.tsx | Select/input editing and focus remain in place. |
| ConfigPanel/Input.tsx | Parameter fields preserve width, units and the single 2 px focus edge. |
| ConfigPanel/AdvancedPowerPanel.tsx | Advanced sliders and numeric input metrics persist. |
| ConfigPanel/ColorRatioModal.tsx | Channel tracks, handles and selected values stay distinct from semantic UI states. |
| ConfigPanel/ColorAdvancedSetting/index.tsx | Advanced colour controls keep transparent tracks and actual channel colours. |
| `app/components/dialogs/PreviewHeight.tsx` | The underlined height input retains range, unit and focus. |

## 7. Design

### 7.1 Where the user chooses

Use **Preferences → General**, immediately below Language. Appearance applies to every document in this installation. The existing General category is available through the desktop Preferences menu, web Welcome settings button, editor Preferences command and mobile Settings entry (`app/actions/beambox/menuActions.ts:209`, `app/pages/Welcome.tsx:289–302`, `components/mobile/CanvasTabBar.tsx:135`). The menu calls it Preferences, while the dialog title is Settings. Use the existing accessible SettingSelect pattern. Its desktop field is 240 px wide and its phone field stacks below its label (`settings/shared/components/SettingSelect.tsx`).

```text
Settings                                            [Close]
General     | Language              [English             v]
            | Appearance            [System              v]
            |                       Uses your device appearance.
            |                       Currently dark.
            | ...
                                       [Cancel]     [Apply]

Appearance  [System v]       open choices
             ✓ System
               Light
               Dark
```

```text
Settings                         [Close]
[General] [Connection] [Editor]  ...
Language
[繁體中文                              v]
Appearance
[Dark                                v]
The canvas stays light.
                       [Cancel]  [Apply]
```

1. Open General. Show the stored choice. For saved System show the effective shade in the description, also when the system changes with the list open. For an explicit choice show the canvas note. When switching from an explicit choice to System, use “Follows your device when you select Apply.” until the save succeeds. That avoids reporting the shade of an Electron window still pinned to an override.
2. Choosing an option changes the field and description. The rest of the app adopts it on Apply. Reuse the existing footer and close rules.
3. On success return focus to the Preferences launcher where available. A theme change initiated by a different tab or by the OS must not steal focus. On phone the menu opens above the footer if necessary, and at 200% zoom both label and description wrap.

### 7.2 The light work surface

```text
Tab strip / file / machine / job controls        shell palette
Tools  | mm   0       10       20      | Layers  shell palette
       |    +---------------------+    | ■ Outline (red swatch)
       |    | photo + red outline |    | Power        45 %
       |    | white bed, grid     |    | Speed      5 mm/s
       |    +---------------------+    |
       | DPI             [− 100% +]    |   floating UI
```

Keep the **bed white, the immediate pasteboard light grey, and the rulers, grid, path strokes, guides, handles and non-exported geometry marks in their existing on-light treatment**. This keeps transparent artwork, imported bitmaps and positioning against a camera capture comparable across displays. Preserve the existing background photo or mask when present. Put floating zoom/DPI/time/camera controls, drop hints and empty-state text on their own bounded UI surfaces. Use an opaque label plate over imagery so readability is independent of the photograph. Layer swatches keep the saved colour with a contrasting outer keyline when needed.

Theme preview controls, status text and legend **labels**. Preserve preview pixels, path type colours, 3D lighting and material swatches, including the legend sample that identifies each path. `PathPreview/SidePanel.tsx:101–149` and `PathPreview/pathLegend.ts` distinguish path content from controls. No page-wide filter, inherited SVG fill rule, alteration of artwork CSS, camera recapture, WebGL scene rebuild, or theme attribute inside a saved document. Print and export use their present output surfaces.

### 7.3 Palette and contrast

These are the **target** UI values for the visual migration. PR1 uses compatibility aliases with each consumer's exact present value. A source swatch is not a rule to substitute every occurrence of that colour. Prefix CSS properties with `--bs-`. The following suffixes are the public semantic names.

| Role | Light | Dark | Use |
| --- | --- | --- | --- |
| surface-app | #F0F0F0 | #181B20 | App background and loading shell |
| surface-panel | #F8F8F8 | #252A30 | Tool and settings panels |
| surface-raised | #FFFFFF | #30353E | Menus, dialogs, tooltip/overlay plates and fields |
| surface-hover | #E9EDF1 | #39414B | Neutral row under pointer |
| surface-selected | #E6F0FC | #263E58 | Selected row with check, marker or explicit state |
| chrome / on-chrome | #333333 / #FFFFFF | #171A1E / #F1F3F5 | Inverse top/title bar and controls |
| text / text-secondary | #1E1E1E / #595F66 | #F1F3F5 / #BAC2CC | Titles/body and readable hints, units, placeholders |
| text-disabled | #636970 | #A8B0BA | Inactive label, paired with disabled semantics, no extra low opacity |
| divider / control-border | #D6DADE / #747C85 | #424A54 / #8593A3 | Decorative division / functional input boundary |
| action / on-action | #005BB5 / #FFFFFF | #8CBFFF / #122031 | Solid primary controls |
| action-hover / action-pressed | #004E9C / #003E7D | #A5CDFF / #78AFE8 | Primary states with the same on-action ink |
| link / focus | #005BB5 / #005BB5 | #99C8FF / #99C8FF | Links and 2 px visible focus edge. Use on-chrome for inverse bar focus. |
| brand / on-brand | #F8D464 / #161A1E | #F8D464 / #161A1E | FLUX brand CTA, independent of warning |
| success / warning / danger | #236432 / #804800 / #A32132 | #93DCA2 / #FFC578 / #FF9DA6 | Status icon and text on surfaces, always with a label or shape |
| scrim | rgba(0,0,0,.45) | rgba(0,0,0,.60) | Modal backdrop only |
| canvas-bed / canvas-surround | #FFFFFF / #F0F0F0 | #FFFFFF / #F0F0F0 | Fixed reference at the boundary between tools and the drawing |

Normal text, hints and units target ≥4.5:1 against their actual plate. Large text and essential controls, icon strokes, input outlines and focus target ≥3:1. Decorative dividers may be subtler. Sample sRGB luminance ratios **calculated from this table**: secondary text/panel 6.08:1 light and 8.04:1 dark, on-action/action 6.64:1 and 8.63:1, control-border/panel 3.98:1 and 4.61:1 (reproduced by `helpers/designTokens/manifest.spec.ts`, which also checks the 4.5:1 and 3:1 gates for every role on every surface). Check hover, pressed, selected and disabled combinations in context. On a primary action use a separated focus outline with the contrasting surface gap. Respect system forced colours and leave focus and selection indicators visible there.

### 7.4 States, accessibility and copy

| State | Required experience |
| --- | --- |
| Empty workspace or new profile | At the public launch resolve missing choice to System. Apply the same palette to setup and Welcome before the first document opens. |
| Loading | Use the effective surface for the initial window and web placeholder. Spinner and text use readable foreground. Loading the palette requires no request or progress dialog. |
| Offline, signed out, no machine | Preference and all local surfaces work normally. Keep the existing disconnected/loading/error wording of the feature the person is using. A remote iframe may have its own palette. |
| OS changes | Update open pages, portalled menus, dialogs and mobile popups in place when saved choice is System. Explicit choices are stable. A staged choice in another tab survives a broadcast until Cancel or Apply. |
| Storage read fails, is empty, or contains an unknown value | Fall back to System and then Light if a system signal is unavailable. Do not repair storage while drawing. A write failure stays in the existing settings retry UI. |
| Loading/error route, permission prompt, alert | Local alert/progress UI inherits the shell even above a modal. OS dialogs and browser controls use native styling where supported. Preserve native symbols and user high-contrast settings. |

Keyboard: Tab reaches the labelled combobox and footer, arrows navigate, Enter selects, Escape closes an expanded menu first. Keep focus visible on the opening control and on the selected item. An associated description supplies the effective System shade in words. A polite announcement updates that description only while the setting is in use. No animation between palettes. Selection has a checkmark and accessibility state in addition to colour.

```text
Settings · General                 Settings · General
Appearance    [Dark   v]           Discard unapplied changes?
Couldn’t save all settings.        [Discard] [Keep editing]
Select Apply to retry the
remaining changes.
             [Cancel] [Apply]
```

| English | Traditional Chinese |
| --- | --- |
| Preferences / Settings / General / Language | 偏好設定 / 設定 / 一般 / 語言 |
| Appearance / System / Light / Dark | 外觀 / 跟隨系統 / 淺色 / 深色 |
| Uses your device appearance. Currently light. | 使用裝置的外觀設定，目前為淺色。 |
| Uses your device appearance. Currently dark. | 使用裝置的外觀設定，目前為深色。 |
| Follows your device when you select Apply. | 選取「套用」後，外觀會跟隨裝置設定。 |
| The canvas stays light. | 畫布會維持淺色。 |
| Apply / Cancel / Close | 套用 / 取消 / 關閉 |
| Discard unapplied changes? / Discard / Keep editing | 要放棄尚未套用的變更嗎？ / 放棄 / 繼續編輯 |
| Couldn’t save all settings. Select Apply to retry the remaining changes. | 部分設定未能儲存。請再按一次「套用」以儲存剩餘的變更。 |

## 8. Data contracts

- **Source of truth.** Ship one typed, two-palette manifest of concrete colours, with generated CSS custom properties, a Sass partial of compatibility literals, and JS/native lookups from the same data. For example, feed the existing Sass field-focus alias and Ant field-focus shadow from the same #0091FF compatibility entry in PR1. Migrate their consumers to the effective focus colour in the visual phase. Scope root variables and the resolved colour-scheme to the HTML document so body portals inherit them. Bind antd-mobile's text, background, primary and border variables to those roles. Keep legacy Sass colour math valid until each consumer moves.
- **Ant mapping.** Use defaultAlgorithm for Light, darkAlgorithm for Dark, then explicitly map colorBgLayout/Container/Elevated, colorText/Secondary/Disabled, colorBorder, colorPrimary/Hover/Active, colorTextLightSolid, colorLink, colorSuccess/Warning/Error and focus outlines to resolved values. Supply concrete colours to APIs that derive shades in JS. Rebuild scoped theme configs on effective shade changes, preserving non-colour tokens. Audit nested providers and static/out-of-tree messages separately from React children.
- **As built.** Manifest `helpers/designTokens/manifest.ts` (`colorRoles` light/dark, `compatColors`); lookups `getRoleColor`, `getPalette`, `cssVariable`, `getCompatColor` in `helpers/designTokens/index.ts`; generated `styles/_tokens.scss` (compatibility literals plus `tokens.role(<name>)`, which returns `var(--bs-<name>, <light value>)` and stops the build on an unknown role) and the runtime stylesheet `renderTokenStylesheet()` (light roles on `:root`, dark roles, antd-mobile and legacy-global bindings under `:root[data-appearance='dark']`). Regenerate the partial with `UPDATE_DESIGN_TOKENS=1 npx jest -c packages/core/jest.config.ts --runInBand packages/core/src/web/helpers/designTokens/generated.spec.ts`.
- **Development setting.** localStorage `appearance-dev` = `true`, read once per page load (`helpers/appearance/system.ts:isAppearanceDevEnabled`). Off: effective Light whatever is saved, document untouched, Appearance row hidden, `set-appearance` null to the desktop main process. This is the switch to remove (or replace with the public gate) in rollout step 4.
- **Native seam.** Renderer → main `set-appearance` with `{ choice, effective }` or null. Main (`apps/app/src/node/appearance.ts`) mirrors it into `nativeTheme.themeSource` and the window background, reads a saved choice from electron-store before the first window, and gives new tab views the surface colour while they load.
- **Storage.** Key `appearance` (built) has values `system | light | dark`. Persist the choice, never the derived shade. Web uses the existing JSON localStorage format and key whitelist. Desktop uses electron-store. Default is System for new and upgraded profiles at public launch. Treat a reset as an absent key. Keep this setting local to the installation/origin.
- **Lifecycle.** Read the saved choice before the loading surface is painted. Guard the web pre-paint read if storage is unavailable. In Electron main, initialise nativeTheme.themeSource before creating a visible window and give the window/view an effective background while loading. Synchronise the custom Windows title bar, app tabs and renderer. Use the existing StorageValueChanged event on successful saves. Detect OS changes through nativeTheme in main and prefers-color-scheme on web. Preserve System as the source when receiving a derived-shade update.
- **Multiple views.** Same-tab storage writes and same-origin web storage events update subscribers once. Sibling Electron views consume the broadcast without echoing another write. The most recent successful Apply wins. Cancel resumes the latest saved choice. A pending draft never publishes native, cross-tab or document changes. Use root `data-appearance="light|dark"` for the effective shade and set the web theme-color meta for supporting browser chrome. Linux compositor decorations may remain OS-controlled.

## 9. Performance / packaging

Bundle both palettes, the bootstrap values and localised strings with both apps. Avoid an extra stylesheet fetch on toggle. Change the root and theme context once per effective transition, without remounting the router, editor, tabs or running task. Verification target: the correct background on the first visible app frame and all local chrome updated together by the next painted interaction frame on the reference machine. Record first-paint video and compare a large document's layer/selection identity before and after. No external services, theme packs or new bitmap icon set.

## 10. Rollout (PR plan)

1. **Parity tokens.** Add the manifest and compatibility bindings. Move the exact existing 2 px field focus colour and one JS status swatch to shared named values. Keep current Ant algorithm, component states, Chat media rules and all legacy values. No public switch, auto-dark detection or changed colour in this PR. Deliver parity fixtures and a check on new UI literals with explicit allowances for document, brand art and legacy code.
2. **Light roles by surface.** Review the intentional light changes separately: align action/link states, readable secondary ink and boundaries. Migrate editor top bar, tabs, side panels, Preference forms and their scoped Ant consumers in small reviewable patches. Keep the existing Welcome branded hierarchy and distinct status meanings. Match each mono glyph against both background palettes before changing its fill/stroke to currentColor. Preserve negative-space holes, opacity, geometry and multicolour artwork.
3. **Dark coverage behind a development setting.** Wire algorithm, legacy globals, mobile variables, popup roots and effective-shade handling. Migrate launch/setup, Welcome/Chat host, full editor, generators, job/dashboard, preview chrome, alerts, empty/loading/error states and user settings. Inventory remaining literals by owner at each patch. A route with an unreadable modal or a bright app-owned panel fails the public release gate. Log asset/preview exceptions with the reason.
4. **Public preference and native integration.** Add General row, persistence and guarded startup to both apps. Verify window chrome/light bed and accessibility across platforms before enabling System as the default. If a blocker appears, gate the switch and pin the previous supported light theme while retaining the saved choice for the fixed version.

Status on branch simon, 2026-12-11: step 1 **done**. Step 2 **not started**. Step 3: the machinery (algorithm, legacy globals, antd-mobile variables, popup roots, effective-shade handling) **done behind the development setting**; the per-surface migration **not started**. Step 4: General row, persistence, guarded web startup and the Electron native seam **built behind the same setting**; the public switch is **not enabled** and nothing in step 4's platform verification has been done.

### 10.1 Hand-over

**Turning it on.** Web: in the browser console of the app's origin run `localStorage.setItem('appearance-dev', 'true')` and reload; Preferences → General shows Appearance below Language. To pick without the row: `localStorage.setItem('appearance', '"dark"')` (or `"light"`, `"system"`) and reload. Off: `localStorage.removeItem('appearance-dev')` and reload. Desktop: the same `appearance-dev` key in the renderer's devtools console (localStorage is shared by the tabs), then reload the tab; the choice itself lives in electron-store under `appearance`. A choice saved while the setting was on stays in electron-store after it is turned off: at each launch main applies it before the first tab exists, the first tab then reports the setting off and main returns the native theme to Electron's default, but the window's own background keeps the saved surface until the window closes (the tab views paint over it). Preferences → Reset, which removes the key, restores the launch exactly.

**What a developer sees with it on, today.** The root Ant theme, static notifications, antd-mobile popups, the body background, ink, links and the global focus ring follow the palette. Every app-owned SCSS module still paints its light literals, so most panels stay bright in Dark: that is the step 3 migration still to do, and it fails the public release gate by design.

**Surfaces migrated to roles:** none. The only consumers moved are the two named in step 1, with their exact present values: the field focus edge (`$focus-edge-color`, `fieldFocusColor`) and the maintenance health ring (`Header.tsx`).

**Outstanding as of 2026-12-11 (step 2 light review, then step 3 dark):** every row of §6 from `TopBar/TopBar.module.scss` to `monitor/MonitorCamera.module.scss`, the scoped themes of `app/constants/antd-config.ts` with their 21 callers (they keep #494949 / #cecece / #333333 inks, unreadable in Dark until each gets a role), `components/common/ThemedButton.tsx`, `settings/shared/styles/_variables.scss`, `components/Chat/index.module.scss` (its 9 prefers-color-scheme rules still follow the OS, not Appearance), the Electron renderer's pre-React spinner in `apps/app/public/index.html` (only the view background is themed), and icons with literal paint. Light role values in the manifest are the targets of step 2; adopting them changes light pixels and needs open decision 2.

**2026-12-13 update.** Chat, generator and path preview controls now use shared colours for surfaces, text and status. Chat no longer has its own OS media rules. Light and dark visual review is still pending.

**Literal inventory by owner** (hex colours the check allows today, from `helpers/designTokens/colourLiteralAllowances.json`; lexical counts as in §2, URL fragments and `&#…;` entities excluded, language files out of scope). As of 2026-12-16, 66 category rules (5 unlimited for the manifest, generated Sass, optical figures, icon SVGs and illustration SVGs) and 463 per-file allowances cover 168 files / 570 literals of **document** paint, 12 / 158 of **brand art**, 2 / 10 of **tokens** mirrors and 281 / 1325 of **legacy** UI. Counts include the PCB board illustration, layer colours, preview and export. The black path fill in Swiftray tracing belongs to artwork. Generator cut strokes and legend samples match the preview artwork. Model finishes, print colours and thumbnail illustrations remain independent of the active appearance. Each new exception retains a per-file cap.

| Owner | Files | Literals |
| --- | ---: | ---: |
| Web app global styles and entry (`apps/web/src`) | 25 | 218 |
| Dialogs (`components/dialogs`) | 70 | 233 |
| Right panels: layers, objects, parameters (`beambox/RightPanel`) | 34 | 101 |
| Desktop legacy global styles (`apps/app/public/sass`) | 21 | 151 |
| Pages: setup, Home, Welcome (`app/pages`) | 14 | 107 |
| Other components (Generators, AiGenerate, common, …) | 33 | 152 |
| Editor top bar and tabs (`beambox/TopBar`) | 7 | 20 |
| Widgets (`app/widgets`) | 17 | 48 |
| Welcome page (`components/welcome`) | 8 | 43 |
| Preferences (`components/settings`) | 10 | 36 |
| Core actions, constants, contexts and icons (`app/*`) | 9 | 76 |
| Canvas chrome: zoom, DPI, time, rulers (`beambox/SvgEditor`) | 9 | 26 |
| Path preview chrome (`beambox/PathPreview`) | 2 | 15 |
| Chat host (`components/Chat`) | 0 | 0 |
| Core helpers (`helpers/*`) | 6 | 16 |
| Core Sass partial (`styles/_variables.scss`) | 1 | 9 |
| Machine dashboard (`components/monitor`) | 9 | 55 |
| Mobile shell (`components/mobile`) | 2 | 7 |
| Left toolbar (`beambox/LeftPanel`) | 2 | 9 |
| Desktop renderer and main (`apps/app/src`) | 2 | 3 |

**The literal check.** `packages/core/src/web/helpers/designTokens/colourLiterals.spec.ts` runs with the core suite and fails when a UI file has more hex colours than its allowance. After a deliberate change (for example after merging the visual-polish pass, or when a migrated file loses literals) run `UPDATE_COLOUR_ALLOWANCES=1 npx jest -c packages/core/jest.config.ts --runInBand packages/core/src/web/helpers/designTokens/colourLiterals.spec.ts` and review the JSON diff; a new document or artwork path gets a category rule with a reason. Re-run it at each migration patch and refresh the table above.

**Fallbacks and controls.** When appearance switching is off, the base styles publish only a subset of the roles. The generated light fallback keeps the Symbols drawer, its shared handle (`app/widgets/Drawer.module.scss`) and the Material Browser opaque. The dark stylesheet also overrides the close button colours in both apps’ global modal styles, including nested editors.

**Next patches, in order.** (1) Step 2 per surface, after the polish pass lands: swap literals for `tokens.role()` / `var(--bs-*)`, light values reviewed, and give `getAppearanceTokens('light')` its mapping once decision 2 is settled. (2) Step 3 per surface: dark comes for free once a surface uses roles; add dark variants for the scoped antd-config themes (rebuild them from the effective shade). (3) Step 4: remove the development setting from `isAppearanceDevEnabled`, the bootstrap script and `General.tsx`, decide the default (decision 1), add a selected-item checkmark to the Appearance list (single antd Select shows none), and do the platform verification of D2.

## 11. Open decisions

1. **Upgrade default.** Options are System for everyone or Light for existing installations and System for new ones. Recommend System for both after coverage passes. The choice is reversible in General and avoids inferring install age. Deciding after release creates ambiguity between users who chose Light and users assigned Light. *Still open (2026-12-11): with the development setting on, an absent key reads as System (`readAppearanceChoice`), which is the recommended behaviour; with it off every profile is Light. Nothing public depends on the decision yet.*
2. **Brand approval for the accessible action blue.** Approve the proposed #005BB5 light action and its dark counterpart, or supply a different brand-approved pair meeting the same contrast gates. Recommend the proposed pair and retaining yellow for branded actions. A late change requires rerunning contrast and state comparisons across controls, glyphs and native chrome. *Still open (2026-12-11): the manifest carries the proposed pair as the `action`/`link`/`focus` targets and `manifest.spec.ts` checks the §7.3 contrast gates (the quoted sample ratios reproduce exactly); no light pixel uses them yet, and the dark pair is used only behind the development setting. A different pair is a manifest edit plus a re-run of that spec.* *Product-owner feedback (2026-12-11, finding 91-5): a darker light-mode primary was tried by the design polish pass (#0958d9, 6.16:1 under white text) and rejected as heavy; Light stays on the bright blue #1677ff (4.10:1 under white text, 2.99:1 in its lighter hover state) with #d9d9d9 field borders (1.41:1). Any accessible action blue therefore needs the owner's visual approval as well as the contrast gates before it reaches a light pixel; the decision stays open.*

## 12. Risks & follow-ups

The measurable risk is changing the meaning of colour where UI and artwork meet. Keep a small reference file with near-white paint, transparency, a camera fixture and coloured layer swatches in test fixtures. The user preference for a darker bed, native decoration behaviour under each Linux compositor, real-screen contrast, first paint, assistive technology and demand have not been verified. Revisit bed customisation separately if the fixed light work surface remains uncomfortable in use.

## 13. Test plan

| Acceptance | Verification |
| --- | --- |
| D1 | Capture like-for-like screenshots and computed values before/after PR1 on web and Electron. Use deterministic content, settled fonts and paused animations. Compare per-platform with zero colour/geometry differences. Include light OS/dark OS Chat and the field focus underline. |
| D2 | Test cold/warm launch, background views, two open jobs, new tab, focused/unfocused title bar, native menus, file dialog, drag, maximise, close and full screen on Windows/macOS/Linux. Inspect first visible frame and sibling tab activation for flashes. |
| D3 | Test 375, 768 and 1440 px, both locales, 200% zoom, System/Light/Dark permutations, same-origin browser tabs and OS changes with a menu, toast, modal and mobile popup open. Repeat offline in a loaded app and with system signal unavailable. |
| D4 | Compare rendered bed/preview fixtures, swatch values, grid, guides, selection, camera mask, print sample and path legend in both modes. Compare exported colours, generated task content and document dirty/history state. Test translucent overlays on black, white and busy imagery. |
| D5 | Exercise keyboard-only flow, high contrast/forced colours, VoiceOver and NVDA, focus return, staged-change races and partial-write retry. Compute composited contrast for each role/state on its real surface. Include a disabled action, an error next to a warning and a brand button. |

Unit coverage on branch simon (2026-12-11). Screenshots, platform runs, assistive technology and the per-surface checks above are not done; nothing was run in a browser or in Electron.

| Acceptance | Spec (paths under `packages/core/src/web/` unless qualified) | What it proves |
| --- | --- | --- |
| D1 parity | `helpers/designTokens/parity.spec.ts`, `helpers/appearance/antdTheme.spec.tsx`, `dialogs/MaintenanceChecklist/components/Header.spec.tsx`, `settings/categories/General.spec.tsx`, `helpers/appearance/initAppearance.spec.ts`, `helpers/appearance/bootstrap.spec.ts` | Legacy Sass colours, scoped Ant themes, root theme, ring colours and General are as before; without the development setting no Appearance row, no document change, no pre-paint change |
| Tokens | `helpers/designTokens/manifest.spec.ts`, `generated.spec.ts`, `colourLiterals.spec.ts` | Two complete palettes, §7.3 contrast gates, generated partial in step, new UI literals need an allowance |
| D2 (seam only) | `helpers/appearance/initAppearance.spec.ts`, `applyAppearance.spec.ts`, `apps/app/src/node/appearance.spec.ts`, `apps/app/src/node/tabManager.spec.ts` | Apply and sibling-tab broadcasts apply once; main mirrors themeSource and backgrounds; a saved choice is read before the first window |
| D3 (logic only) | `helpers/appearance/resolveAppearance.spec.ts`, `system.spec.ts`, `initAppearance.spec.ts`, `staticTheme.spec.tsx`, `bootstrap.spec.ts` | System follows OS changes in place, a missing signal is Light, other web tabs update, static popups follow live, pre-paint read matches the app |
| D5 (row only) | `settings/categories/AppearanceSetting.spec.tsx` | Labelled field, keyboard staging, description per §7.1, polite announcement; a draft does not change the app |
