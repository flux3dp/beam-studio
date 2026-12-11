# PRD: Getting started with a machine

| | |
|---|---|
| **Status** | Implemented on branch simon, 2026-12-11 — awaiting product-owner review. Rollout steps 1–3 are built (step 3, the first project guide handoff, on 2026-12-11). **Revised 2026-12-11 after the product owner tested beamo II** (branch `simon-guide-polish`, decision 3 below): the engraving task comes first and is called Engrave your first piece, and its row has one action into the guide (Engrave the example on an approved model, View steps on the others, both opening the guide); the View steps reading panel is gone. The beamo II pack is enabled for the owner's test only, see the [first engraving PRD](first-engraving-onboarding.md) Status. |
| **Author** | Product design (Codex, UI/UX designer role) |
| **Created** | 2026-12-10 |
| **Target product** | Beam Studio editor on Electron, web and mobile web |
| **Owner area** | Machine selection, onboarding, first editor visit |
| **Related code** | Feature: `packages/core/src/web/helpers/machineChecklist/` (identity, applicability, local progress), `packages/core/src/web/app/components/dialogs/MachineChecklist/` (dialog), `packages/core/src/web/app/components/beambox/StartupNotices/` (first-editor link and inline first-visit notices). Touched: `packages/core/src/web/app/components/beambox/TopBar/SelectMachineButton.tsx`, `packages/core/src/web/app/actions/beambox/beambox-init.ts`, `apps/app/src/implementations/beamboxInit.ts`, `packages/core/src/web/app/components/dialogs/MaintenanceChecklist/showMaintenanceChecklist.tsx`, `packages/core/src/web/app/pages/InitializeMachine/Promark/{PromarkSettings,InitCameraCalibration}.tsx`. Consumed: `packages/core/src/web/app/components/dialogs/camera/index.tsx`, `packages/core/src/web/app/components/FirstProjectGuide/openFirstProjectGuide.ts` (`openFirstProjectGuide`, `canMakeFirstProject`; called from `MachineChecklist/actions.ts`). Removed: `packages/core/src/web/helpers/initialization/showFirstCalibrationDialog.ts` |
| **Source finding(s)** | [52-2, machine menu and maintenance](../../uiux_analytics/52-machine-menu-and-maintenance.md), [20-2, first editor visit](../../uiux_analytics/20-editor-layout-and-topbar.md), [62-1, startup prompts](../../uiux_analytics/62-alerts-errors-and-feedback.md), [disposition and commits](../../uiux_analytics/00-all-findings.md) |
| **Companion PRD** | [First project guide](first-project-guide.md) owns making a piece. [Maintenance checklist](maintenance-checklist.md) owns service history and due dates. |
| **External repos** | No changes required in fluxghost, Swiftray, firmware or FLUX ID. |

## 1. Summary

Give each physical machine a short, revisitable list. An operator can engrave a first piece, calibrate its camera, and learn where to find its maintenance checklist. They can do these in any order or skip an item. A teacher who has already set up a classroom machine can record that fact without running a calibration again.

The list lives with the selected machine. The first connected editor visit gets one quiet link. After setup, the only discretionary interruption allowed before the canvas is usable is the existing unanswered data-sharing question. This PRD owns that startup decision for both onboarding features.

## 2. Background & current state

Paths starting with `app/`, `helpers/` or `interfaces/` below are relative to `packages/core/src/web/`. Current-state claims here are based on source inspection.

- Audit 52-2 (P1, confidence 72, cost M) records a first-visit calibration question between other dialogs and a missing submenu in its directions. Commit `29f2e254e` added the Calibration level in **23 locale strings**. The actual path is **Machines → [machine] → Calibration → Calibrate Camera** in `app/components/beambox/TopBar/useMenuData.ts:146` and `apps/app/src/node/menu-manager.ts:139`. The English prompt (`tutorial.suggest_calibrate_camera_first` in `app/lang/en.ts`) still uses singular “Machine”. That commit added no tracking. *(Implemented: the prompt is no longer shown, see §7 Startup contract; the string stays in the language files.)*
- `helpers/initialization/showFirstCalibrationDialog.ts:49` (removed by this feature) read a single alert preference, waits briefly for discovery on web, and writes `done-first-cali` on answering, even on No. Commit `92193637d` removed the desktop new-user override. Setup sets the flag for Ador and Promark and clears it for beamo in `app/pages/InitializeMachine/ConnectMachineIp/utils/finishWithDevice.ts`. It cannot establish successful calibration of a named machine.
- There is a second, earlier place to account for on Promark. After saving lens settings, `app/pages/InitializeMachine/Promark/PromarkSettings.tsx:68–94` opens a full-page Skip/Next calibration question. `app/pages/InitializeMachine/Promark/InitCameraCalibration.tsx` completes setup on success and returns on cancel. Counting only editor modals would miss that question.
- On entering the editor, `app/pages/Beambox.tsx:46` calls `showStartUpDialogs`. In `app/actions/beambox/beambox-init.ts:95–145` the sequence includes consent, touch-web gestures, calibration, non-phone tutorial and course offers, conditional changelog, path-engine handling, defaults and announcements. `69ed78d4b` removed the tutorial invitation's discovery race. `d00b46b79` already suppresses changelog without a previous version. A fixed four-dialog count would misdescribe this branch.
- `helpers/initialization/askAndInitSentry.ts` specifically checks for a null preference and requires a button answer. `app/components/settings/categories/Privacy.tsx` also has a **separate** error-report upload preference. Moving either consent into onboarding is a privacy decision in audit 62-1.
- `app/components/beambox/TopBar/SelectMachineButton.tsx:39–50,232–258` already gives a live selected machine a menu in drawing mode. Other states open the picker. `TopBar/TopBar.tsx:60–73` can restore a remembered selection on discovery. Neither a document workarea nor being the only machine on the network establishes ownership.
- `helpers/maintenance/useHasOverdueEssential.ts` computes the red badge on the top bar's machine button (until 2026-12-11 the dot of a separate `TopBar/MaintenanceButton.tsx`) from overdue essential tasks. `helpers/maintenance/dueStatus.ts` returns `never` when there is no record. That red dot cannot serve as onboarding progress. `app/constants/maintenance/index.ts` can return no schedule for a model.

## 3. Goals & non-goals

Give a newcomer a next action and a dependable way back. Preserve the distinction between an operator's acknowledgment, an action Beam Studio observed and work still to do. Keep the record local to the installation/browser profile and usable signed out.

Service reminders, multi-operator attribution, fleet setup, first-job artwork and a new camera-calibration procedure belong to their respective products. There is no countdown, completion deadline or claim about how long a calibration takes. The checklist never gates ordinary editing or machine operation.

## 4. Scenarios

| ID | Situation |
|---|---|
| S1 | A teacher finishes setup for a beamo named Lab A, declines sharing and wants to draw now. Later she wants the calibration workflow again. |
| S2 | A shop sets up two Beambox II machines with the same display name. An operator calibrated one yesterday and has already run a sample. |
| S3 | A tablet owner without a FLUX ID wants to understand setup before connecting. Later they open the list from a phone while the machine is offline. |
| S4 | A returning Ador or Promark owner updates Beam Studio. A previous setup flag is present. A failed or abandoned calibration must not become a success. |

## 5. Acceptance criteria

- **AC1 (S1), first visit.** From a fresh profile finish connection setup and choose the existing start-creating action. Reach a usable editor after at most the existing unanswered consent prompt. Answer No, start drawing and wait through discovery and startup. No gesture, tutorial, course, changelog, announcement or calibration invitation takes focus. If consent was already answered there are zero onboarding dialogs. A passive link names Lab A. Close the link, reopen the editor and find the same checklist under the machine menu and Help.
- **AC2 (S1), action and recovery.** Open Lab A's list, choose Calibrate Camera, then cancel in calibration. Reopen the list and see To do. Complete the supported basic workflow for Lab A and see Done. Cancel a retry, get a device-busy response, or disconnect during launch and see no new completion. Previously completed rows stay completed when revisited.
- **AC3 (S2), identity and closure.** Choose machine A by its identity. Mark the first piece already done (Engrave your first piece → Already done), mark calibration already done, skip maintenance. See “2 done · 1 skipped” with the list collapsed. Reopen, undo Skip, open the maintenance checklist for A, return and explicitly acknowledge review. See three done and no new maintenance service record. Switch to B and see B's own progress. Rename A and reopen by the same serial. Its entries persist.
- **AC4 (S3), no machine and offline.** With no selected or known machine open Help → Machine checklist. See Select a machine, no rows credited and no sign-in request. With a previously opened list, disconnect internet and machine, reopen via Help and inspect its saved rows. A hardware launch is unavailable and says why. On a phone, a connected machine still cannot start computer-only calibration. Other devices' online state never enables the offline machine's action.
- **AC5 (S4), migration and interruption.** Upgrade a profile with only `done-first-cali`, a tutorial dismissal and existing maintenance records. No introduction opens. On explicit entry the rows are unassessed. A user may acknowledge earlier work. Switch machines while an async action is pending and verify the result cannot mark the new machine. Ordinary version-change notes remain available to returning users.
- **AC6 (S1–S4), persistence.** Change two different items from separate editor tabs, reload both, and see both decisions. Restore a skipped item using only the keyboard. Simulate a denied local write, close/reopen, and verify the UI distinguished session-only progress. A second school computer starts a separate list even under the same FLUX ID.
- **AC7 (S4), first Promark.** From a fresh supported desktop profile, configure a Promark source and lens and finish with the primary button. Go directly to the editor with at most the unanswered consent question. Repeat using the explicit calibration action instead. Cancel it and return to the saved settings, or finish it and reach the editor without a repeat calibration invitation.

## 6. Must not change

Planned integration seams and their production consumers are below. New storage and UI belong to the feature. Camera, maintenance, discovery, setup routes and consent APIs are dependencies consumed through existing entry points.

| Shared seam | Caller — regression contract |
|---|---|
| `app/components/beambox/TopBar/SelectMachineButton.tsx` | `TopBar/TopBar.tsx` — Dashboard remains first for keyboard focus, Machine Info, Maintenance Checklist (added to this menu 2026-12-11, [maintenance D13](maintenance-checklist.md)) and switching still target the captured machine. No selection, offline, preview and other canvas modes still open the picker directly. |
| `app/pages/Beambox.tsx` (mount the optional inline link under its CanvasProvider) | Editor route — desktop dock layout, phone canvas, normal focus, native tab attachment, web back navigation and existing file openings remain usable. |
| `app/actions/beambox/beambox-init.ts::showStartUpDialogs` | `app/pages/Beambox.tsx` — initialize an editor once per mount, preserve preferences, version bookkeeping and all non-dialog initialization. |
| Same method | `apps/app/src/implementations/beamboxInit.ts::showStartUpDialogs` — desktop still checks OS compatibility after core initialization. Show a necessary compatibility warning on first entry as persistent inline information with its existing wording and dismissal, without a second prompt. |
| `apps/app/src/implementations/beamboxInit.ts` | Desktop editor via `@core/implementations/beamboxInit` — previously dismissed OS warnings stay dismissed, returning users retain the existing warning path. |
| `app/pages/InitializeMachine/Promark/PromarkSettings.tsx` | Promark settings route in `app/router.tsx` — both explicit exits validate/save the same lens and source parameters, including the existing lens warnings. The calibration branch still visits the existing route. Repeat machine setup retains its existing choices. |
| `app/pages/InitializeMachine/Promark/InitCameraCalibration.tsx` | Setup calibration route in `app/router.tsx` — true completion still finishes setup, cancel still goes back. A failure writing checklist progress must never strand setup. |
| `app/components/beambox/TopBar/useMenuData.ts` | `TopBar/Menu.tsx` — existing Help items retain actions, external links, gating and labels. |
| Same hook | `TopBar/DrawerMenu.tsx` — drill-down, back navigation, close-before-action and trigger focus return still work. |
| `apps/app/src/node/menu-manager.ts` Help construction | `apps/app/src/node/electron-main.ts::init` — native Help remains localized and routes one action to the focused view. Checklist is editor-only, including after switching back to Welcome. |
| `helpers/menubar/menuItemStatus.ts` (register the editor-only action) | `helpers/menubar/AbstractMenu.ts` — attach/detach still enables the editor and restricts Welcome to its existing set. |
| Same registry | `app/stores/menuItemStatusStore.ts` — initial disabled status is preserved for all existing entries. |
| `app/actions/beambox/menuActions.ts` (new Help action) | `helpers/menubar/AbstractMenu.ts::initMenuEvents` — existing Help actions continue to launch the tour, course, gestures and maintenance through their current handlers. |
| `interfaces/ILang.ts` and `app/lang/*.ts` (additive namespace) | `app/lang/index.ts` — every shipped locale still satisfies the contract, including the calibration path corrected in 29f2e254e. *2026-12-11: the guide handoff adds no key; it reuses `first_project_guide.make_example` / `title_read` and `machine_checklist.view_steps`. The owner's round of 2026-12-11 renames `machine_checklist.tasks.test_engraving` and removes `machine_checklist.i_made_test_engraving` and `test_engraving_steps` with the reading panel.* |
| Same resources | Native menu and both editor menu renderers — localized native and renderer labels agree. |
| `app/components/FirstProjectGuide/openFirstProjectGuide.ts` (consumed; only its doc comment changed, 2026-12-11) | `app/pages/Beambox.tsx` host `<FirstProjectGuide />` — still renders nothing until opened; the guide opens only from this checklist. `FirstProjectGuide/*.spec.*` — unchanged and passing. |
| `helpers/machineChecklist/types.ts::CHECKLIST_TASKS` (order engraving → camera → maintenance, 2026-12-11) | `helpers/machineChecklist/applicability.ts` and `progress.ts` — the same three task ids, so stored decisions, totals and the collapse after the last open row are unchanged; only the list order differs. |
| `app/components/dialogs/MaintenanceChecklist/showMaintenanceChecklist.tsx` (optional `onClosed`, exported dialog id) | The machine menu in `TopBar/SelectMachineButton.tsx` (replaced `TopBar/MaintenanceButton.tsx` on 2026-12-11) — opens on the live selected machine's key. |
| Same helper | `app/actions/beambox/menuDeviceActions.tsx::DEVICE_MAINTENANCE_CHECKLIST` and `menuActions.ts::MAINTENANCE_CHECKLIST` — open on that machine / without a key; a second open while it is open still does nothing. |
| `interfaces/IStorage.d.ts`, `app/constants/storageConstants.ts` (new optional `machine-onboarding` key) | `app/stores/storageStore.ts` start-up load and web `LocalStorage.getStore` — every existing key loads as before. |
| `helpers/initialization/index.ts` (drops `showFirstCalibrationDialog`) | `beambox-init.ts` — `askAndInitSentry`, `initializeDefaultFont` and `showUpdatePathEngineDialog` unchanged. |

Do not repurpose `maintenance-records`, the maintenance badge or `did_gesture_tutorial`. Help-launched tutorials retain their own completion, skip and recovery paths. In particular, a canceled checklist item must not answer a consent question or dismiss another tutorial.

## 7. Design

### Entry and handoff

1. On the first connected **fresh** editor after first-run setup, show a text link in normal document flow, below the editor header. Read `app/svgedit/freshDocumentStore.ts`, which also drives the passive drawing hint in `app/components/beambox/SvgEditor/EmptyCanvasHint.tsx`. Do not autofocus, overlay artwork or replay the link on discovery churn. Consume the one-time introduction on display or dismissal. Direct opens of existing documents and upgrades get the permanent entries only.
2. Place **Machine checklist** after Machine Info in the selected-machine menu. Put the same label in editor Help for offline recovery and the no-machine path. Help opens the selected identity, otherwise the last checklist opened on this profile. With neither, offer selection, never auto-pick from a list of nearby machines.
3. The panel lists applicable rows. A row opens an existing workflow on request, with that machine's name visible. Put the checklist away while a modal destination owns focus. On return restore the row if the same editor and identity still exist. Leaving the editor simply saves decisions already made.
4. After all applicable rows are done or skipped, collapse the rows, show totals and retain **Show steps**. Reopening a completed list permits correction. Skip is reversible and visually distinct from Done.

```text
First editor visit
Getting started with Lab A          [Machine checklist] [Dismiss]

Lab A ▾
  Dashboard
  Machine Info
  Machine checklist
  ──────────────
  Select a machine

Machine checklist                                         [Close]
Lab A · beamo                                      [Change machine]
0 done · 0 skipped
Engrave your first piece                 To do
  [Engrave the example] [Already done] [Skip]     (View steps on other models)
Calibrate Camera                         To do
  [Calibrate Camera] [Already done] [Skip]
Review the Maintenance Checklist         To do
  [Open checklist] [Already done] [Skip]

Machine checklist                                         [Close]
Lab A · beamo                       2 done · 1 skipped  [Show steps]
```

**Calibration.** Launch the ordinary basic `calibrateCamera(device)` and credit only its positive completion for the captured identity. `app/actions/beambox/menuDeviceActions.tsx:189` discards the boolean, while `app/components/dialogs/camera/index.tsx` exposes it. Reuse the latter with the menu's editor/platform guards. A false result or an independently opened advanced fallback leaves the row available for self-attestation. Never require repeating a calibration completed in setup or outside this panel.

**Engrave your first piece.** *(Revised 2026-12-11 after the product owner tested beamo II; this paragraph first described a View steps reading panel beside Make your first project.)* The row is the list's first and has **one** action, which always opens the [first project guide](first-project-guide.md) for the row's machine. Where `canMakeFirstProject(model)` holds (an approved pack for that exact model, not a phone) it reads **Engrave the example** and asks for the physical edition. The guide itself still opens the reading edition, saying how to unlock the example, when the machine is not the editor's selected, live target. Everywhere else it reads **View steps** and opens the guide's reading edition for that machine, whose focus page shows that model's own focus film and directions. There is no second reading link and no reading panel in the checklist. **Already done** covers a piece made outside the guide; **Skip** stays. The no-machine state keeps **Read the first project guide**. Reading records nothing; only the physical edition's I made this piece sets the row, once, for the machine it was opened for, and the row's large check lands once the next time the list is shown.

**Maintenance.** Use `getScheduleForModel` and `showMaintenanceChecklist(machineKeyOf(device))`. Verify the requested physical machine is selectable before handing off, particularly offline. A bare-model reading entry in maintenance cannot earn credit on a physical machine. On return offer **I've reviewed the checklist**. Opening, switching away, or closing it never logs a maintenance task.

**Machine selection.** Change machine switches the checklist being read, without resizing the open document or changing the job destination. List explicitly selected/live and locally remembered identities with name, model and distinguishing address or serial suffix. If the project guide needs a different editor target, let the operator use the normal machine picker first. Do not seed maintenance with a placeholder or a key shared by two list entries.

| Row (in list order since 2026-12-11) | Version-one applicability |
|---|---|
| Engrave your first piece | The same recognized laser models on supported platforms. Opening the guide to read and Already done work without an approved starter pack. Engrave the example additionally requires an approved exact configuration, and the guide's physical edition the same current editor target. |
| Calibrate Camera | Standard basic camera path for beamo, beamo II, Beambox/Pro, Beambox II, HEXA, HEXA RF, Ador and desktop-supported Promark. Oblique, second-camera, module and advanced calibration do not create additional tasks. On first-run Promark setup a positive completion returned for the identified serial also credits this row. |
| Review the Maintenance Checklist | Only models with a published schedule from `getScheduleForModel`. Previously saved records for a temporarily inapplicable row stay readable again when its model is supported. |

```text
Machine checklist                                           [Close]
Select a machine to see its checklist.           [Select a machine]
                                       [Read the first project guide]
```

### States and wording

Existing destination buttons and device errors retain their localized text. These are the new labels and messages. Use the current locale's plural forms and named substitutions. Machine names are plain text.

| English | Traditional Chinese |
|---|---|
| Getting started with %(machine)s | 開始使用「%(machine)s」 |
| Machine checklist / Change machine / Dismiss | 機器入門清單／更換機器／關閉提示 |
| Promark Settings / Start Creating! | Promark 設定／開始創作 |
| Engrave your first piece / Calibrate Camera / Review the Maintenance Checklist (Engrave your first piece renamed 2026-12-11, was Focus and make a test engraving / 對焦並試雕) | 雕刻第一件作品／校正相機／查看維護檢查表 |
| To do / Done / Skipped | 待完成／已完成／已略過 |
| %(done)d done · %(skipped)d skipped | 已完成 %(done)d 項 · 已略過 %(skipped)d 項 |
| Already done / Skip / Mark as to do | 我已完成／略過／標為待完成 |
| Show steps / Hide steps / View steps | 顯示步驟／收合步驟／查看步驟 |
| Engrave the example / Read the first project guide | 雕刻範例圖／閱讀首件作品指南 |
| Open checklist / I've reviewed the checklist | 開啟檢查表／我已查看檢查表 |
| Close / Back to checklist | 關閉／返回入門清單 |
| Select a machine to see its checklist. / Select a machine | 選擇機器即可查看入門清單。／選擇機器 |
| Looking for %(machine)s… | 正在尋找「%(machine)s」⋯ |
| %(machine)s is offline. Reconnect to use this action. | 「%(machine)s」已離線。請重新連線後再操作。 |
| Open Beam Studio on a computer to calibrate the camera. | 請在電腦上開啟 Beam Studio 以校正相機。 |
| Reconnect this machine to open its maintenance checklist. | 請重新連線這台機器，以開啟維護檢查表。 |
| Progress could not be saved on this device. / Try again | 無法在此裝置儲存進度。／重試 |
| No steps are available for this model yet. | 此機型目前沒有入門步驟。 |

At desktop and tablet widths use a single-column dialog with the machine selector above the list. At phone width use a full-height sheet with its own scroll, title and Close pinned. Wrap the actions under each row. Suppress unsupported rows by model, keep a supported but temporarily unavailable step visible with its reason. On phones permit reading, acknowledging and skipping. For unknown models show the empty state. Signed-out and offline users get the same locally stored progress. Discovery can change availability while the panel is open. Never replace a named machine with the first live result.

**Keyboard and assistive technology.** Label the dialog by its title, describe it with machine identity and totals. Focus the heading on open. Use ordinary buttons and a disclosure with `aria-expanded`; expose the state as text beside each task. Tab cycles within the dialog, Escape closes the topmost panel, and focus returns to its opener. Announce user-caused status changes once, politely. When the last row collapses move focus to Show steps. Changing machines announces the new name before the new count.

### Implementation notes (2026-12-10)

Readings taken where this design left room; each is covered by the specs named in §13.

- **Entries.** Selected-machine menu: after Machine Info (`SelectMachineButton.tsx`). Help: in the Learning group after Interface Tour, on web (`useMenuData.ts`) and native (`menu-manager.ts`); on phones, where the tutorials are hidden, it leads that group. It is editor-only (`MENU_ITEMS`, `enabled: false` in the native template), so Welcome keeps it disabled.
- **Help without a selection.** A selected machine that is offline is found through the UUID alias this profile stored for it (`keyForUuid`), then the last opened list, then the empty state.
- **Availability.** A machine missing from discovery reads “Looking for …” for 5 s after the list opens (`LOOKING_FOR_MS`), then offline. Only a live device with the same identity enables Calibrate Camera.
- **Rows.** Done and Skipped rows keep their own action (for example a repeat calibration) and offer Mark as to do. Escape closes the dialog (it left the reading panel first until that panel was removed on 2026-12-11); Close always closes.
- **Maintenance handoff.** Allowed when the machine is live, or offline but already known to the maintenance checklist, under its serial (or the UUID of a live machine reporting no serial at all). A placeholder-serial machine is never handed off.
- **First-editor link.** Pending when the editor starts with `new-user` set (after setup, with or without a machine); shown in the first editor whose document is untouched and whose selected machine is live; used up when shown, kept on screen in that editor until Dismiss.
- **First visit.** `new-user` or no `last-installed-version`. The path-engine helper is called with “first visit”, so such a profile gets the new-user default without the question.
- **Promark setup credit.** A completed setup calibration credits the serial's row in repeat setup too, not only the first one: it is the same evidence.
- **First project guide (built 2026-12-11, revised the same day; `MachineChecklist/actions.ts::makeFirstProject` / `readFirstProjectGuide`).** The test-engraving row is first (`CHECKLIST_TASKS`) and its one action opens the guide. `canMakeFirstProject(model)` (an approved starter for that exact model, not a phone) gives **Engrave the example** → `makeFirstProject` (intent make; the guide reads instead when the machine is not the editor's selected, live target); otherwise **View steps** → `readFirstProjectGuide` (intent read) for the row's machine. `TestEngravingSteps` and the checklist's `test-steps` view were removed. The no-machine state offers **Read the first project guide** below Select a machine; it reads with the guide's example machine. The checklist is closed while the guide is open, as for calibration and maintenance (one dialog at a time). The guide's **Back to checklist** reopens it on the same machine with focus on the test-engraving row, or in the no-machine state on its reading button, and on Show steps when the row is hidden in a collapsed list. End guide or Close leaves the editor as it is. Only Engrave the example gives the guide a completion: `completeTestEngraving` for the key captured when the row was pressed, whichever list is open by then. It also sets the store's `landing`, so the row's (or the collapsed summary's) large check lands once with a short pop when that machine's list is next shown (`CheckMedallion land`, static with reduced motion). The reading entries give no completion, so reading never records. Labels: `first_project_guide.make_example`, `machine_checklist.view_steps`, `first_project_guide.title_read`.

### Startup contract shared with the project guide

- Keep the existing explicit consent question at its present editor-entry boundary when unanswered. No preselection, implicit consent, account substitution or change to Preferences → Privacy. Known Yes/No is respected across routes. Neither setup nor the project guide asks again.
- Only the first focused editor owns an outstanding consent prompt. A second tab reads the decision made in that profile. If the owner closes without answering, leave consent undecided and offer it once at the next eligible entry.
- Retire the **automatic** calibration question, tutorial invitation, touch lesson and FLUX 101 nudge. Keep manual access under the existing Help and machine entries. Do not synthesize dismissal flags. Removing automatic offers for later visits as well prevents the chain from reappearing on the second editor open.
- First visit means first-run setup or no recorded installed version, including a signed-in user on a fresh origin. Suppress first-entry promotional announcements and upgrade questions there. Preserve new-user default initialization and version recording. Later upgrades keep their actual version-change flows. Do not delay an automatic prompt until after the user begins drawing. Device errors resulting from an explicit operation stay with that operation.
- On first Promark setup put **Start Creating** (primary) and **Calibrate Camera** (secondary) on the existing lens settings page. Both save settings through its current validation. The primary finishes setup directly. The secondary enters the current calibration route by choice. This removes the intervening Skip/Next question. Use the existing translated action labels. Ordinary connection, lens validation, asked-for authentication and machine errors remain in the user-initiated workflow.
- **Start Creating** goes to the editor through `app/pages/InitializeMachine/utils/exitSetup.ts` and the desktop one-shot consumer in `app/pages/Welcome.tsx:151`. No new onboarding screen goes between them.

```text
Promark Settings
[existing lens settings]
[Calibrate Camera]                                 [Start Creating!]
```

## 8. Data contracts

- ~~Proposed local record address: `machine-onboarding/v1/<encoded physical key>/<task>`.~~ *Built with the app's existing storage helper (`@core/implementations/storage`, typed in `interfaces/IStorage.d.ts`) as one key, `machine-onboarding`, holding `{ v: 1, machines: { <key>: { identity: { name, model }, tasks: { camera-basic | test-engraving | maintenance-review: decision } } }, aliases, lastOpened, firstLink }` (`helpers/machineChecklist/types.ts`). Keys are `serial:<serial>` or `uuid:<uuid>`. Writes are still per item: each one merges a single task into the freshly read stored value (`helpers/machineChecklist/progress.ts::commit`), so items written by other tabs or windows survive.* A small identity entry stores last known display name and model for offline reading. Store a separate last-opened pointer and first-link state (`pending` after first-run setup, `consumed` once shown). No IP, login, document contents or machine parameters are stored.
- Prefer a meaningful serial, otherwise namespace a genuine UUID separately. Reject missing and placeholder identities (the top bar already excludes serial `XXXXXXXXXX` when counting devices). If a device has only a placeholder and no reliable UUID, show the empty picker state. Never match on name, model or address. Promote UUID-only rows when the same live UUID later supplies a valid serial, fill missing serial rows only, and retain the alias so late writes resolve consistently.
- A missing item means To do. A decision stores status `done | skipped | todo`, source `operator | calibration-result | first-project`, the time and a per-task revision `rev` that every write bumps. Resetting to To do writes an explicit decision. Reads ignore malformed or unknown-version values. Unsupported rows are excluded from totals and retain their data. A previously unknown supported machine starts fresh.
- Use local per-item writes in the shared renderer profile (Web Storage is sufficient for storage). Subscribe to changes from sibling tabs and update the writing view immediately. Independent task writes survive concurrency. For the same item the last explicit choice wins. Serialize an automatic result with explicit edits for its task, checking the revision captured at launch (`getTaskRevision` / `recordTaskResult`). A later Skip/Undo wins over a stale calibration result. If a write fails, retain the edit in this tab with a persistent save-error label, a per-row “Not saved” and Retry (`retryUnsavedProgress`). Electron tabs receive each other's writes through `TabEvents.StorageValueChanged`; other browser windows of a web profile through the `storage` event. The existing local reset in `app/components/settings/modal/SettingsModal.tsx` (`storage.clearAllExceptIP()`) already clears the key; no change was needed there. Verify Electron tab sharing in packaging QA.
- The guide calls a feature-owned idempotent completion API with the original physical key and an operator-confirmed result: `completeTestEngraving(key)` in `helpers/machineChecklist/progress.ts` (source `first-project`; returns false while the write could not be saved, and `retryUnsavedProgress` retries it). *As built:* it reaches the guide as `onComplete` from `MachineChecklist/actions.ts::makeFirstProject`, which throws when the call returns false, so the guide shows its save error and Retry calls it again; the row shows Not saved meanwhile. Normal maintenance and FLUX 101 records are independent. Legacy calibration, new-user and skipped-tutorial flags provide **zero** evidence of completion. This design does not migrate those values.

## 9. Performance / packaging

Read one machine's small records when opened. Reuse the editor's discovery state and camera start-up checks; add no discovery loop, calibration-data probe, download or startup service. Include both language packs during development and all shipped locales before release.

## 10. Rollout

1. Ship the manual machine-menu and Help entries, local state, three rows and the short test-engraving panel. This gives someone who dismissed the existing prompt a way back immediately. *Built 2026-12-10 (commit “Add a per-machine getting started checklist…”).*
2. Ship the passive first-editor link and the coordinated startup change after product/privacy review. Release the one-prompt promise with this step. Validate a clean installation, a fresh browser for an existing account, a real upgrade and a second editor tab. *Built 2026-12-10 with the consent question unchanged (decision 1), including the Promark settings page; the listed validations still need a browser and packaging pass.*
3. Enable the guide handoff for each approved model. ~~Keep the short reading panel for the others.~~ A rollback of guide content does not erase any decision. *Built 2026-12-11 (§7 Implementation notes, “First project guide”): the row follows `canMakeFirstProject`, so approving a pack in the guide's `STARTER_PACKS` turns that model's action into Engrave the example and withdrawing it restores View steps; neither touches stored decisions. Revised 2026-12-11 (decision 3): every model's single action opens the guide, whose reading edition replaced the checklist's reading panel.*

## 11. Open decisions

1. ~~**Consent placement (product and privacy).** Keep the existing explicit question at editor entry, or move it into setup with a separate privacy review. Recommend keeping it. Deferring this decision holds PR 2; PR 1 can ship independently.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet. `askAndInitSentry` and every consent prompt are untouched.
2. ~~**Who shares progress?** Use this local profile across FLUX IDs, or commission account/fleet sync. Recommend local machine records for this release and describe their scope in support material. Adding sync later requires ownership, merge and shared-school privacy decisions.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet. Progress is stored per machine in this profile only, signed in or not.
3. ~~**Order, name and entry of the engraving task.**~~ **Decided 2026-12-11 by the product owner** after testing beamo II. The engraving task comes first, then Calibrate Camera, then maintenance. It is renamed **Engrave your first piece** / 「雕刻第一件作品」, keeping the task id `test-engraving` so stored progress survives. Engrave the example and Read the first project guide were “basically the same thing”, so the row has one action into the guide: Engrave the example on an approved model, View steps elsewhere, both opening the guide, which decides the edition. The View steps reading panel (`TestEngravingSteps`, with its I made a test engraving and instruction sentence) is removed; Already done records a piece made outside the guide. See the [first engraving PRD](first-engraving-onboarding.md) decisions 11, 12 and 17.

## 12. Risks & follow-ups

A self-reported task may be wrong. Undo is available per item, and these records never attest machine readiness. The audit did not measure setup completion rates. In moderated tests ask people to find a dismissed item and distinguish Skipped from Done. Real calibration outcomes, cross-platform storage behavior and first-session interruption counts have not been exercised for this design.

## 13. Test plan

| Coverage | Verification |
|---|---|
| AC1, AC5 | Fresh and upgrading Electron/web profiles, touch and pointer, signed in/out, absent/stored consent, slow discovery, second tab and pending announcement. Count dialogs from setup exit through idle editor. Verify error-sharing settings and version/default writes. |
| AC2, AC5 | Basic calibration true, false, error, offline, mobile, switching to advanced and late return after switching machine. Verify the row and ordinary Machine → Calibration launch independently. Hardware QA confirms one end-to-end success. |
| AC3, AC6 | Two same-name machines, rename, stable serial with new UUID, UUID fallback, repeated completion, skip/restore, concurrent edits, reload and local reset. Compare maintenance history before and after acknowledgment. |
| AC4, AC6 | 375 px phone, 768 px tablet and desktop. Exercise empty, stale discovery, offline and denied storage. Use keyboard and a screen reader to return from a child dialog, collapse the last item and reopen without focus loss. |
| AC7 | First-run and repeat Promark setup, lens validation failure, skip calibration, explicit calibration cancel/success. Count discretionary prompts across both setup and editor. Verify saved lens data and that an ordinary setup skip grants no calibration credit. |

Unit coverage on this branch (no machine was available; machine steps use the existing mocks):

| AC | Spec |
|---|---|
| AC1 | `app/actions/beambox/beambox-init.spec.ts` (only consent before the canvas, no gesture/calibration/tutorial/course/announcement), `app/components/beambox/StartupNotices/index.spec.tsx` (link once, no focus, not on a used document), `TopBar/SelectMachineButton.spec.tsx`, `TopBar/useMenuData.helpMenu.spec.tsx`, `apps/app/src/node/menu-manager.spec.ts`, `app/actions/beambox/menuActions.spec.ts` |
| AC2 | `app/components/dialogs/MachineChecklist/index.spec.tsx` (cancel, success, failure, switch during launch, Skip during launch) |
| AC3 | Same spec (two done + one skipped, Show steps, undo Skip, maintenance handoff without a service record, same-name machines), `helpers/machineChecklist/progress.spec.ts` (rename, UUID promotion and alias), `helpers/machineChecklist/applicability.spec.ts` (list order, 2026-12-11), `MachineChecklist/components/TaskRow.spec.tsx` (one entry action) |
| AC4 | Same dialog spec (no machine, offline, another machine online, phone, unknown model), `helpers/machineChecklist/applicability.spec.ts`, `identity.spec.ts` |
| AC5 | `beambox-init.spec.ts` (upgrade: no introduction, change log kept), dialog spec (result after switching machines) |
| AC6 | `progress.spec.ts` (concurrent writes, Electron tab sync, malformed values, denied write and retry), dialog spec (Not saved + Try again) |
| AC7 | `app/pages/InitializeMachine/Promark/PromarkSettings.spec.tsx`, `InitCameraCalibration.spec.tsx` |
| Rollout 3 (guide handoff) | `MachineChecklist/index.spec.tsx`, “first project guide” (revised 2026-12-11: the engraving row first and renamed, one action that reads the guide without an approved project and engraves the example with one, no second reading link, an offline approved model keeps the same action, the large check lands once after the guide saved the piece; checklist put away and Back to checklist on the same machine and row, completion only for the machine it was opened for, a failed save rejects, Already done still available, no-machine reading records nothing, focus on return) and `MachineChecklist/actions.spec.ts` (with the guide's real store: the reading edition can never mark a row, the physical edition marks the opening machine, save error and Retry, a phone only reads, UUID-only binding), `helpers/machineChecklist/identity.spec.ts` (`uuidOfKey`) |
