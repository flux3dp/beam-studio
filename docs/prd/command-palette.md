# PRD: Find a command, setting or help article

| | |
|---|---|
| **Status** | Implemented on branch simon, 2026-12-10 — awaiting product-owner review. Real-device QA (OS and browser chord delivery, non-US layouts, IME, screen readers, p95 timing on the reference tablet) not done yet. |
| **Author** | Product design (Codex, UI/UX designer role) |
| **Created** | 2026-12-10 |
| **Target product** | Beam Studio Electron and web editor, including mobile web |
| **Owner area** | Editor navigation, native and web menus, Preferences and Help |
| **Related code** | Feature: `packages/core/src/web/app/components/dialogs/FindInBeamStudio/` (palette, catalogs, search, web opener), `apps/app/src/node/menu/findMenuSnapshot.ts` (native projection). Existing: `packages/core/src/web/app/constants/menuItems.ts`, `apps/app/src/node/menu-manager.ts`, `apps/app/src/node/menu/fileMenu.ts`, `packages/core/src/web/app/components/beambox/TopBar/useMenuData.ts`, `packages/core/src/web/helpers/shortcuts.ts`, `packages/core/src/web/app/components/settings/modal/SettingsModal.tsx`, `packages/core/src/web/app/components/welcome/TabHelpCenter.tsx` |
| **Source finding(s)** | [52-9, menu search](../../uiux_analytics/52-machine-menu-and-maintenance.md), [52-1 and 52-9 dispositions](../../uiux_analytics/00-all-findings.md). Related: [60-7, finding a preference](../../uiux_analytics/60-preferences.md). |
| **External repos** | No fluxghost, Swiftray, firmware, cloud search or Help Center API changes. Opening a published help article uses the existing external website. |

## 1. Summary

A person who remembers “calibration,” “韌體” or “log” should be able to find the actual menu entry for the machine in front of them. Add one keyboard- and touch-accessible **Find in Beam Studio** palette to the editor. Show each result's name, kind and destination. Execute supported commands through their current entry points, open a setting at its control, or open a named help article. Where an action deserves the context of its menu, show the full path.

## 2. Background & current state

Paths beginning with `app/`, `helpers/` and `interfaces/` below are relative to `packages/core/src/web/`.

- Audit 52-9 (P3, confidence 55, M) describes navigation four levels deep and suggests ⌘K. The register leaves the cross-platform index, machine items and shortcuts for a PRD. Sibling 52-1 **already landed** in `c76321960` and `6db7fe801`: common machine actions come first, logs/manual board updates sit under Advanced and the selected machine is marked. Use today's breadcrumbs.
- `app/constants/menuItems.ts:36–72` describes a **subset** of actions with shortcuts, including `PREFERENCE` on `Fnkey+k`. `apps/web/src/shortcuts.ts` registers that table on the renderer event bus, excluding paste. A shortcut-only index would miss calibration, firmware and most of Help.
- `app/components/beambox/TopBar/useMenuData.ts:30–73,136–330,745–800` builds the localized web tree, including explicit disabled leaves, model/firmware gates, nested device nodes and URLs. The hook registers discovery as `top-bar-menu`; it compared only concatenated device names on refresh, so a same-name replacement or firmware-only change did not refresh the rows. It now compares name, uuid, source, serial, model and firmware version (`getDeviceMenuKey`). `TopBar/Menu.tsx` opens links or emits a menu click. `TopBar/DrawerMenu.tsx` defers action dispatch until close and tracks machine submenus by serial.
- `app/components/beambox/TopBar/TopBar.tsx:89–121` mounts these menus on web, using the drawer through tablet width. `app/stores/screenStore.ts` sets mobile to ≤600 px and tablet to 601–1024 px. Discovery and keyboard shortcuts have different availability from a touch-only interface.
- `apps/app/src/node/menu-manager.ts:96–145,300–327,348–372,802–857` constructs the real native menu, including platform roles and main-process callbacks. Machine menu parents use source plus UUID; many children reuse the same action ID on different machines. `apps/app/src/node/menu/fileMenu.ts` supplies File. `apps/app/src/implementations/menu.ts` applies enabled/visible/checked changes, batched, to the native tree. The web tree cannot stand in for it.
- `apps/app/src/node/electron-main.ts:466–488` sends ordinary native menu clicks to the focused renderer and special-cases standard-field editing. `helpers/menubar/AbstractMenu.ts:40–99` routes shared and platform actions, resolves devices by serial or UUID, and treats unmatched actions as example files. Several native links have their own callbacks. Sending an arbitrary typed ID through this route would give incorrect results.
- The shortcut engine in `helpers/shortcuts.ts:27–50,102–152,173–231` maps Fnkey to Meta/Control, consults only the current scope, skips inputs/textareas/sliders, can prevent browser defaults, and skips registration at mobile width. Native accelerators do not go through that stack. Desktop Preferences uses ⌘, in the Mac app menu and Ctrl+, in File elsewhere (`menu-manager.ts:33`, `menu/fileMenu.ts:236`). The in-app shortcut reference landed in `90c0bf49d`; its platform bindings are in `app/components/dialogs/KeyboardShortcuts/shortcutList.ts`. It displays shortcuts rather than running commands.
- Preferences has a category sidebar or mobile tabs, with no text-search field found in `app/components/settings/modal/SettingsModal.tsx` or its sidebar. `showSettingsModal(category, scrollToId, onClosed, { focusId })` already scrolls and focuses without toggling. The export speed-limit warning gained a deep link in `51ec3a090` (60-7). `modal/constants.tsx` hides Auto Save on web and Experimental outside dev mode.
- `app/components/welcome/TabHelpCenter.tsx:96–113` already offers **website** search at a locale-specific URL with an encoded query. `app/components/dialogs/Flux101/catalog.ts` contains existing article IDs and `helpArticleUrl`. Neither is an index of editor actions. Live article availability and OS/browser delivery of shortcut events were not verified.

## 3. Goals & non-goals

Deliver useful results for three distinct intentions: “do this,” “take me to this preference,” and “how do I do this?” Put the real path beside the result so the user also learns where it lives. A highlighted row, typed text or changing discovery list must never run anything.

The initial index covers visible app menu leaves, a small verified set of Preferences controls and a curated article set. Recent filenames, email addresses, user designs, operating-system services, developer tools, hidden features and search inside documents are out of scope. No key remapping, full Help Center crawl, fuzzy AI search, command macros or new Preferences UI.

## 4. Scenarios

| ID | Situation |
|---|---|
| S1 | A LightBurn user at a Beambox II remembers “camera calibration,” but not which submenu holds it. Two machines in the room share a name. |
| S2 | A studio owner working in Traditional Chinese remembers the English term “preview speed.” They want to inspect a preference before deciding whether to change it. |
| S3 | A signed-out tablet user wants to find a help article about materials. At school the tablet sometimes has LAN access but no internet. |
| S4 | A keyboard user swaps between macOS desktop and web. Another uses Windows with a Traditional Chinese IME and an unsaved canvas text edit. |
| S5 | A technician wants a network log or firmware menu location. Discovery may reorder or drop the machine while the results are visible. |

## 5. Acceptance criteria

- **AC1 (S1).** Open the editor, select one of two same-name Beambox II machines and type `calibrate camera` or `校正`. Results include **Calibrate Camera**, the current full menu path, and a distinguishing machine identity for each. The selected machine wins a tie only. Activate the specific row for B and see the ordinary B calibration flow and all its current checks. With no machine, no runnable device result appears.
- **AC2 (S2).** With zh-TW active search `preview speed`, then `相機預覽移動速度`. Choose the Setting row. Open Preferences → Camera, scroll to and focus that control, with its value unchanged. Use Cancel and verify the previous setting. Repeat with Language in General. Search for an Auto Save setting on web and verify the absent category has no setting results. Do not disturb a dirty Preferences dialog via an opener shortcut.
- **AC3 (S3).** From the editor menu on a 768 px tablet, search `材料`. Select **Materials & Compatibility**, labeled as a help article that opens externally. The correct localized article opens once. Typing and exploring results sends no query. For an unmatched query, the separate Search Help Center action uses that exact query only when chosen. Offline shows an explanation, while local settings remain available. On a 375 px phone repeat using touch with the keyboard visible.
- **AC4 (S4).** On a focused desktop editor press ⌘K on macOS or Ctrl+K on Windows/Linux. On web use ⌘/ on macOS or Ctrl+/ on Windows/Linux. Each opens exactly one palette. Web ⌘/Ctrl+K still opens Preferences; desktop ⌘/Ctrl+, still opens Preferences. With an input, text edit, modal or IME candidate active, the palette opener must not interrupt it. Use a menu fallback when the OS, browser or keyboard layout consumes the chord.
- **AC5 (S5).** Type `log network` or `日誌 網路`. Choose B's Network result and get the ordinary log download/save flow for B. Type `韌體`: find Check for Firmware Updates and, where the menu provides them, the exact paths for manual board updates. A path-only result shows directions and never opens an upload. Disconnect B immediately before activation, or replace it with another same-name device. Keep the query, announce unavailability and send nothing to the replacement.
- **AC6 (S1–S5).** Escape after typing, without choosing a result. Return focus to the opener/canvas with the document and machine unchanged. Reopen with a clean query. Verify hidden descendants never surface, disabled ancestors cannot be bypassed, and language/model changes refresh the list. Arrow keys, an IME commit, Enter auto-repeat and a double tap never execute two commands. Ordinary menus continue to work.

## 6. Must not change

Proposed edits are bounded below. Keep catalog data and search UI in new feature files. The platform adapters expose the **effective** menus; building the feature must not require rebuilding the app's entire menu system.

| Shared file/function | Caller — regression contract |
|---|---|
| `app/components/beambox/TopBar/TopBar.tsx` (web menu host; now also registers the web opener with `useFindShortcut(isWeb)`) | `app/pages/Beambox.tsx` — native tabs on desktop and desktop-width web menu/tablet-or-phone drawer keep their existing layout and breakpoints. Still one web menu-data owner; the desktop app registers no renderer opener. |
| `TopBar/useMenuData.ts` (Find root entry + divider first, tree published to the palette, identity refresh) | `TopBar/Menu.tsx` — current labels, URL markers, disabled/checked state, contextual visibility and shortcut hints stay intact; the only new rows are Find in Beam Studio… (with ⌘/ or Ctrl+/, none at phone width) and a divider above File. |
| Same hook | `TopBar/DrawerMenu.tsx` — selected ordering, lost-machine back navigation and disabled phone calibration persist through discovery updates; a same-name replacement or firmware change now refreshes the rows. |
| `TopBar/Menu.tsx` (unchanged) | `TopBar/TopBar.tsx` — ordinary clicks retain link versus event dispatch; existing menu focus and dismissal continue to work. |
| `TopBar/DrawerMenu.tsx` (unchanged) | `TopBar/TopBar.tsx` — the drawer closes before Find opens (its deferred dispatch). Ordinary external links still originate in the user's click. |
| `apps/app/src/node/menu-manager.ts` (Help gets Find in Beam Studio… first, then a separator; `getFindSnapshot` / `activateFindEntry`) | `apps/app/src/node/electron-main.ts::init` — File, Help, device menus, checked state, roles, platform accelerators and localized labels are built as before. ⌘K / Ctrl+K is the only K accelerator. |
| `apps/app/src/node/electron-main.ts` (two `ipcMain.handle` channels, focused tab only) | Focused editor renderer — reads only its own current menu; another tab's request gets no snapshot, and activation refuses tokens of another tab or snapshot. |
| Same file's existing menu-click listener (unchanged) | `MenuManager.onMenuClick` — standard input Undo/Redo/Select All, the focused-view payload and ordinary clicks are untouched; activation clicks the native item, so it takes this route. |
| `app/constants/ipcEvents.ts::MenuEvents` (`FindMenuActivate`, `FindMenuSnapshot`, additive) | Main-process menu service — existing event names and payloads keep their meanings. |
| Same group | App renderer communicator and web top-bar emitter — existing menu-click, update and recent-file events retain their behavior. |
| `app/actions/beambox/menuActions.ts` (`FIND_IN_BEAM_STUDIO`, `FIND_IN_BEAM_STUDIO_SHORTCUT`) | `helpers/menubar/AbstractMenu.ts::initMenuEvents` — existing commands, device resolution and example fallback still dispatch once. Both Find ids are explicit actions, never the example fallback. |
| `helpers/menubar/menuItemStatus.ts` (`FIND_IN_BEAM_STUDIO` in `MENU_ITEMS`) | `helpers/menubar/AbstractMenu.ts::attach/detach` — page changes retain their allowlists; Find is enabled by the editor's `attach()` and disabled on Welcome and other pages. |
| Same registry | `app/stores/menuItemStatusStore.ts` — previous items keep their initial state; Find also starts disabled. |
| `helpers/menubar/AbstractMenu.ts` (dispatch guard while Find is open; no-op `flushPendingChanges`) | `apps/web/src/implementations/menu.ts` — web menu enable/disable and normal action routing unchanged outside the palette. |
| Same guard | `apps/app/src/implementations/menu.ts` — renderer actions, native focus gating, the shortcut-reference guard and platform actions unchanged; while Find is open only Find itself runs. |
| `apps/app/src/implementations/menu.ts` (`flushPendingChanges` applies the batched native changes now) | Find in Beam Studio (renderer) — called before a snapshot or an activation; the ordinary 100 ms batching is unchanged otherwise. |
| `app/components/dialogs/KeyboardShortcuts/shortcutList.ts` (new File row `find`: desktop ⌘K / Ctrl+K, web ⌘/ / Ctrl+/) | `KeyboardShortcuts/index.tsx` — shows the actual platform opener alongside existing bindings; phone Help still opens its reference article. `apps/app/src/node/keyboardShortcuts.native.spec.ts` checks the row against the native accelerator. |
| `interfaces/ILang.ts` and `app/lang/en.ts`, `zh-tw.ts` (one new `find_in_beam_studio` block) | `app/lang/index.ts` — typed coverage; the other 21 locales are translated in a later pass. |
| Same resources | Electron menu manager and web top-bar consumers — both use `find_in_beam_studio.menu_item` for the entry. |

Use `menuItems.ts`, `shortcuts.ts`, the Settings modal/deep-link API, course links and machine action handlers **as dependencies**. Register the web opener once from the editor host with explicit eligibility checks, outside the general `apps/web/src/shortcuts.ts` loop. Existing shortcuts and their platform representations remain authoritative.

## 7. Design

### Opening and choosing

1. Web: put **Find in Beam Studio…** first at the root of the existing menu/drawer, above File. Desktop: put it first in the native Help menu with the platform accelerator. An editor-only command avoids a dead end on Welcome, in setup or in another application. On touch the text entry is the primary access route.
2. Open a centered dialog with focus in its empty search field. Show up to three available starting points in order: Preferences, Keyboard shortcuts, Help Center. No prior searches or recently used machines appear. Desktop width is about 560 px. At phone width use a full-height sheet with pinned input and scrollable results above the software keyboard.
3. Update as the user types. Each row shows a name, its kind, real breadcrumb and existing shortcut if applicable. Device results include the machine identity. Display the matching leaf when the search term names a parent such as **Export Machine Logs**. Clicking the label or pressing Enter acts on just that result.
4. A runnable row closes the palette, revalidates context and invokes the ordinary action. A setting opens its category and focuses a control. A named article opens externally, with the localized destination disclosed. A path-only row opens a **Menu location** view in the palette; Back restores the query and active row.

```text
Help
  Find in Beam Studio…                             ⌘K
  …

Find in Beam Studio                            [Close]
[ Search commands, settings and help articles       ]
Preferences                         Command · Beam Studio
Keyboard shortcuts                  Command · Help
Help Center                         Help · Opens externally

Find in Beam Studio                            [Close]
[ 校正                                           × ]
Calibrate Camera                             Command
  Machines › Studio › Calibration        Beambox II · 192.0.2.12
  Selected machine
Calibrate Camera                             Command
  Machines › Studio › Calibration        Beambox II · 192.0.2.18

Find in Beam Studio                            [Close]
[ preview speed                                  × ]
Preview Movement Speed                       Setting
  Preferences › Camera

Menu location                                   [Back]
Machines › Studio › Advanced › Manually Update Mainboard Firmware…
Use the Machines menu to open this command.
```

The first view shows macOS desktop. Use the actual menu or category labels for the current platform and language. The example query in Chinese is shown in an English UI. Device names and documentation IPs are illustrative. For the external Help Center **home** row use its Help breadcrumb and disclose the external navigation. Reserve **Help article** for individual articles.

### Shortcuts and conflicts

| Surface | Open Find | Existing behavior to verify |
|---|---|---|
| Native macOS | ⌘K | Preferences remains ⌘,. App-level accelerator applies only in the focused editor. |
| Native Windows/Linux | Ctrl+K | Preferences remains Ctrl+,. No global OS registration. |
| macOS browser | ⌘/ | ⌘K remains the app's Preferences binding when the browser delivers it. |
| Windows/Linux browser | Ctrl+/ | Ctrl+K remains Preferences in the editor. Browser chrome retains its own shortcuts. |
| Tablet with hardware keyboard (>600 px) | Web chord for its detected modifier platform | Menu remains reachable with touch. Test the actual slash layout and OS event delivery. |
| Phone (≤600 px), touch or hardware keyboard | Menu → Find in Beam Studio… | No advertised global chord at this width. Input keyboard navigation still works after opening. |

No conflicting app binding for the proposed openers was found in the platform-specific paths above (re-checked 2026-12-10 against every `shortcuts.on` registration, `apps/web/src/shortcuts.ts`, `actions/global.ts`, `registerCanvasShortcuts.ts`, the `svg-editor.ts` key handlers and the native accelerators of `menu-manager.ts` and `menu/fileMenu.ts` on macOS and Windows/Linux; `menu-manager.spec.ts` asserts ⌘K / Ctrl+K is the only K accelerator). On a keyboard where typing “/” requires a different modifier combination, do not bind a US physical key that produces another character. Provide the visible menu entry. Browser/OS reservations, IME and accessibility overrides vary and require real-device QA. Avoid claiming a chord works outside the app.

In the renderer require normal editor focus, base shortcut scope, an eligible editor surface, no composition, no menu/dialog already taking input, no editable element (including contenteditable and SVG text editing), and no repeated keydown. Apply `preventDefault` only if the opener actually accepts the event. Native activation rechecks the same conditions in the focused view. Prevent background menu accelerators from modifying the document while Find is open; retain standard search-field editing and system window controls.

### Search and availability

- Search active-language names, EN canonical names, localized breadcrumbs, qualified machine names and small reviewed aliases. Required aliases include `calibrate/calibration/校正/相機校正`, `firmware/韌體`, `log/logs/日誌/紀錄`, `network/網路` for the Network log, and `preview speed/預覽速度`. Normalize case, width and whitespace. Match CJK substrings without spaces and require every whitespace-separated token somewhere on a row. Do not transliterate machine names or autocorrect toward another device.
- Rank exact leaf label, label prefix, words/substring in label, alias, then path. Use eligible before unavailable within a match tier, then the selected machine among equivalent device actions, then stable menu order. Show the best twelve initially with **Show more results** in batches of twelve. Give total count across kinds. An explicit article title can outrank a command. No destructive or machine action is a default suggestion.
- In the first release allow direct execution of Preferences, Keyboard shortcuts, Interface Tour when visible, **Machine Info**, **Maintenance Checklist**, ordinary **Calibrate Camera**, **Check for Firmware Updates** and ordinary exported log files after parity testing. Genuine menu links to Help Center may open directly. For other visible application leaves provide a breadcrumb and **Menu location**. Keep manual board updates, reset, destructive edits and direct machine operations location-only. New unknown commands default to location-only. Strip personal Recent/Account content, native OS roles, developer items and hidden nodes before indexing.
- Propagate hidden/disabled flags from **all ancestors**. Hidden items have no result. A visible disabled result stays readable with its current reason (e.g. computer only). If no specific reason exists, say **Unavailable in this view**. Checked menu items show the menu's actual state; reading a result never toggles it.
- Pick the machine by its actual source/UUID and validate serial when present. Show nickname plus model and address/USB using `helpers/device/deviceIdentity.ts`. Add serial or a distinguishing suffix for otherwise identical visible labels. If the normal dispatcher's serial-first lookup could resolve to a different live target, show location only, even if the palette itself can distinguish the two transports. No action follows list position or just the display name. If the selected result disappears during commit, retain a disabled row with explanation until the operator moves selection or changes query.
- First settings catalog: **Language** (`GENERAL/select-lang`), **Preview Movement Speed** (`CAMERA/set-camera-preview-speed-level`), **Keep Preview Result** (`CAMERA/set-keep-preview-result`), **Share Beam Studio Analytics** (`PRIVACY/set-sentry`), and desktop **Auto Save** switch (`AUTOSAVE/set-auto-save`, use its actual control label). Each supplies the visible label and row/control IDs used in `app/components/settings/categories/{General,Camera,Privacy,AutoSave}.tsx`. Reuse visibility rules. Open the control with its `-label` row and `focusId`. Opening a result never toggles, applies, discards or resets a preference.
- First article catalog: **Materials & Compatibility** (FLUX 101 lesson 1-3), **Safety Consideration** (1-2, only for models with an article), and the selected model's maintenance guide (`app/constants/maintenance/meta.ts::getMaintenanceHelpUrl`). Use reviewed localized titles and existing IDs. Include **Search Help Center for “%(query)s”** below local results for broader coverage. Encode only the user-entered text on this explicit external action. No remote suggestions and no login requirement.

### States, copy and accessibility

```text
Find in Beam Studio                            [Close]
[ unfamiliar term                                × ]
No results for “unfamiliar term”.
Try a command name, setting or machine name.
[Search Help Center for “unfamiliar term” ↗]

Find in Beam Studio                            [Close]
[ log                                            × ]
No machine connected. Machine commands appear when a machine is available.
```

| English | Traditional Chinese |
|---|---|
| Find in Beam Studio… / Find in Beam Studio | 在 Beam Studio 中搜尋⋯／在 Beam Studio 中搜尋 |
| Search commands, settings and help articles | 搜尋指令、設定與說明文章 |
| Command / Setting / Help article / Help Center / Menu location | 指令／設定／說明文章／說明中心／選單位置 |
| Selected machine / On / Off | 已選擇的機器／開啟／關閉 |
| %(count)d results / Show more results | 共 %(count)d 筆結果／顯示更多結果 |
| No results for “%(query)s”. / Try a command name, setting or machine name. | 找不到「%(query)s」。／請試試指令名稱、設定或機器名稱。 |
| No machine connected. Machine commands appear when a machine is available. | 尚未連線機器。找到可用的機器後，即會顯示機器指令。 |
| Unavailable in this view / Available on a computer | 目前畫面無法使用／請在電腦上使用 |
| This machine is no longer available. Choose a result again. | 這台機器目前無法使用，請重新選擇結果。 |
| This command is no longer available. | 這個指令目前無法使用。 |
| Use the %(menu)s menu to open this command. | 請從「%(menu)s」選單開啟這個指令。 |
| Opens externally / Search Help Center for “%(query)s” | 在外部開啟／前往說明中心搜尋「%(query)s」 |
| Help articles need an internet connection. | 閱讀說明文章需要網際網路連線。 |
| Loading menu commands… / Couldn’t load menu commands. / Retry | 正在載入選單指令⋯／無法載入選單指令。／重試 |
| Close / Clear search / Back | 關閉／清除搜尋／返回 |
| Materials & Compatibility / Safety Consideration / %(model)s maintenance guide | 材料與相容性／安全注意事項／%(model)s 維護指南 |

Empty query shows starting points. While a native snapshot is pending, local settings and articles are already searchable. On failure keep them usable and offer Retry. A signed-out user gets the same public results with account-only actions gated by the live menu. With no discovered machine, show the machine hint once for a machine-related query. Offline keeps the local index usable, with external actions disabled when offline is known. A network loss after navigation is handled by the destination browser. Escape or Close always works.

Use a labeled modal dialog containing a combobox with a labeled listbox, stable option IDs and `aria-activedescendant`. Keep focus in the input while Arrow Up/Down move the active row. Home/End edit the query in the input. Enter activates once; IME composition including its committing Enter completes text only. Announce count politely after composition/debounce. Read kind, destination, target identity, shortcut, unavailable reason and external-link status. A disabled row may be inspected but never invoked. Show more, Clear and Close are separate tab stops. Restore focus on cancel; a chosen action owns destination focus. On a touch sheet show enough path and identity to disambiguate without hover.

### As built (2026-12-10)

- **Sources.** Web reads the very `MenuNode[]` the mounted top bar menu renders: `useMenuData` publishes it to `FindInBeamStudio/menuSnapshotStore.ts`, no second discovery listener. The desktop app asks the main process for a projection of the application menu (`MenuEvents.FindMenuSnapshot`) when the palette opens, when the menu is rebuilt (`UpdateMenu`) and when the tab is focused again; while it loads, settings and articles are already searchable, and a failure offers Retry.
- **Running a command.** Web: the entry is checked against the current tree and the live discovery list (source, uuid, serial; no second listing with the same serial), the palette closes, the entry is checked again and the usual `top-bar-menu` MenuClick payload is emitted. Desktop: the main process resolves a one-use token against its current menu (every ancestor visible and enabled, machine row still the same uuid/source/serial) and clicks the native item itself; batched renderer changes are flushed first. A refusal keeps the query, shows the row disabled with its reason, or reopens the palette with the query and reason when it happens after closing.
- **Openers.** Web ⌘/ / Ctrl+/ is registered by `useFindShortcut` from `TopBar.tsx`, outside the `apps/web/src/shortcuts.ts` loop, and only prevents the browser default when it takes the key. The desktop Help item sends `FIND_IN_BEAM_STUDIO_SHORTCUT` when its accelerator fired and `FIND_IN_BEAM_STUDIO` when clicked; only the former runs the focus checks (`canOpenFindNow`), so the menu stays a fallback while a field has the focus. While Find is open, `AbstractMenu` runs no other menu command, and its search field is the app's standard `Input` widget, so native Undo/Select All edit the field.
- **Search.** English names and paths come from the language files (the label's position in the active language file, read in `en.ts`), so zh-TW users can type English and vice versa. Articles carry three extra reviewed aliases each (material/材料, safety/安全, maintenance/維護/保養) and use the document's model. Search Help Center is always the last row once something is typed.
- **Copy.** zh-TW uses 已選取的機器 (the menu's existing 已選取) and … (the file's ellipsis) instead of 已選擇的機器 and ⋯.

## 8. Data contracts

1. Proposed local result record: stable ID, kind, localized label, EN search label, localized path segments, aliases, optional shortcut and machine ref, enabled/checked state, optional reason, and activation type (`menu`, `location`, `setting`, `article`). Display strings and user text never become executable commands. Deduplicate by kind, action and target, not by label.
2. Web consumes the exact resolved `MenuNode[]` used by its mounted menu. Lift ownership or expose the same snapshot to both consumers; do not register a second discovery listener under the same ID. Activation checks current device identity, model/version, page, ancestors and action eligibility again before the normal dispatch.
3. Native main process projects one compact, serializable snapshot from the actual focused view's application menu. Include effective ancestors, native accelerator, target ref and opaque entry token tied to that build/view. Resolve leaf paths for current native labels. Requery on open, menu changes and tab focus; invalidate on tab loss. On activation main resolves the token against the **current** tree and rejects removed, disabled, hidden or mismatched entries. Route approved ordinary callbacks via their normal focused-view path. No arbitrary IDs, paths, URLs, Electron objects or function references accepted from the query. Pending batched menu changes must settle or be checked before invocation.
4. Capture the intended result before dismissing the palette. Only dispatch after focus/overlay cleanup, with fresh validation and a one-use activation token. If validation fails, restore the query and announce why. Leave known external URLs as direct user-gesture opens on web to avoid popup blockers. Native roles that bypass the editor dispatcher are excluded from direct execution.
5. Settings metadata carries category, row ID, focus ID and availability. Help metadata carries reviewed label and a locale-aware URL builder. Use existing English fallback for article locales beyond zh-TW where the source builder does so. Keep queries, results and device identifiers in memory only.

## 9. Performance / packaging

Use local, deterministic matching. Build per menu revision/language and filter on keystrokes. No per-keystroke IPC, discovery request, website fetch or DOM walk of unmounted settings. Proposed QA budget: first result list within 150 ms of typing on the reference tablet with eight discovered machines; record device, row count and p95 over 30 queries. The budget is a target, not a measurement. Cache labels separately from live enabled state.

## 10. Rollout

1. Ship a web editor palette with visible menu entry, web shortcut, current commands/paths and machine disambiguation. Include desktop-width web, drawer and phone. Users can already find calibration and logs. **Built 2026-12-10.**
2. Ship native menu projection, accelerator, focus guards and shortcut-reference row after parity tests on each supported OS. Validate selected machine and tab changes in the packaged app. **Built 2026-12-10 (after step 3); the parity tests on each OS and the packaged-app check are still to do.**
3. Add the five setting anchors, curated articles and explicit Help Center search across platforms. Review the small catalog with support and localization. Disable a broken result individually without altering its source menu. **Built 2026-12-10; the support and localization review of the catalog is still to do.** A broken entry is removed from `SETTING_ANCHORS` or `getArticleResults` without touching its source menu.

## 11. Open decisions

1. ~~**Help coverage.** Begin with the named local article set and explicit website search, or commission a synchronized support index. Recommend the local set. A later full index requires a publishing owner, language fallback, cache expiry and an external data agreement.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet.
2. ~~**Direct execution coverage.** Expand the reviewed list to more commands at launch, or observe the limited list first. Recommend shipping the named actions and path lookup for the rest. Delaying expansion costs an extra menu visit for some actions; adding direct execution later requires checking platform and device guards per action.~~ Built as recommended 2026-12-10 (`DIRECT_EXECUTION_IDS` in `FindInBeamStudio/constants.ts`); the product owner has not confirmed it yet.

## 12. Risks & follow-ups

Similar labels, stale native state and duplicate machine names can send someone to the wrong place. The current menu owner resolves activation a second time. An alias such as “log” may be ambiguous; show the parent action and destination before activation. Monitor demand through moderated tasks first. Search terms may contain customer or machine names and should not be logged. Live shortcuts, article availability, accessibility and search timing are unverified until exercised.

## 13. Test plan

| Coverage | Verification |
|---|---|
| AC1, AC5 | Two identical names, different sources/UUIDs, discovery churn, firmware-only change, selected machine reorder, disappeared parent, rejected activation, same physical identity on multiple transports. Compare actual menu and result before and after the change. |
| AC2, AC6 | Verify all five setting anchors, unchanged before/after value, Apply/Cancel, locale change, dirty dialog and desktop-only category. Test hidden ancestors and a disabled visible item. |
| AC3 | EN and zh-TW article IDs/locale paths, unavailable model article, exact query encoding including spaces and ampersands, no network requests while typing. Signed out, no internet, LAN only, phone keyboard and external-link announcement. |
| AC4, AC6 | Physical macOS, Windows and supported Linux desktop/browser combinations; US and non-US layouts, Chinese IME, canvas text, controls and slider, another dialog, focused Welcome tab and native field Undo. Confirm fallback tap and ordinary Preferences binding. |
| AC1–AC6 | Keyboard-only and screen-reader pass, 200% zoom, phone/tablet widths, native snapshot error/retry and p95 timing. Reopen normal menus after cancel and verify Help, examples, calibration, file save and machine log destination. |

Unit coverage (2026-12-10), all in `packages/core/src/web/app/components/dialogs/FindInBeamStudio/` unless noted: `utils/menuEntries.spec.ts` and `utils/commandResults.spec.ts` (hidden and disabled ancestors, computer-only reason, identity and serial suffix, serial ambiguity, allowlist, aliases, English paths), `utils/search.spec.ts` (tiers, selected machine on a tie, CJK), `utils/validate.spec.ts` (removed, replaced, re-sourced and disabled entries), `utils/articleResults.spec.ts` (articles per model, settings per platform, query encoding), `FindInBeamStudio.spec.tsx` (AC1–AC6 in the palette), `useFindShortcut.spec.ts` (opener conditions), `useMenuEntries.spec.ts` and `index.spec.tsx` (desktop snapshot and activation client), `TopBar/useMenuData.findMenu.spec.tsx`, `helpers/menubar/AbstractMenu.spec.ts`, `actions/beambox/menuActions.spec.ts`, `KeyboardShortcuts/shortcutList.spec.ts`, and in `apps/app/src/node/`: `menu/findMenuSnapshot.spec.ts`, `menu-manager.spec.ts`, `keyboardShortcuts.native.spec.ts`. The rows above that need real devices, layouts, IMEs or screen readers are still manual.
