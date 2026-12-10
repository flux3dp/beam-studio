# PRD: Add a machine from the editor

| | |
|---|---|
| **Status** | Partly implemented on branch simon, 2026-12-10 — awaiting product-owner review. Built: rollout steps 1–2 (network and USB models on desktop and web, every editor entry). Not built: step 3, the Promark steps inside the dialog (a Promark chosen in the dialog continues in the full-page setup). Not yet verified on hardware: the switch with real machines, two web tabs on two endpoints. |
| **Author** | Product design (Codex, UI/UX designer role) |
| **Created** | 2026-12-10 |
| **Target product** | Beam Studio Electron, web and mobile web. Promark setup follows the desktop product gate. |
| **Owner area** | Editor Machines menu, machine picker, connection setup and discovery |
| **Related code** | `packages/core/src/web/app/actions/beambox/menuActions.ts`, `packages/core/src/web/app/components/dialogs/DeviceSelector.tsx`, `packages/core/src/web/app/pages/InitializeMachine/` (new: `EditorSetup/`, `flow/SetupFlowContext.ts`), `packages/core/src/web/helpers/webBackendEndpoint.ts` (new), `packages/core/src/web/helpers/api/probeMachine.ts` (new), `packages/core/src/web/helpers/handleAutoConnect.ts`, `packages/core/src/web/helpers/api/discover.ts`, `packages/core/src/web/helpers/device/get-device.ts` |
| **Source finding** | [06-7, First-run flow](../../uiux_analytics/06-first-run-flow-overall.md#06-7-日後新增機器會離開編輯器並重新載入整頁), [disposition](../../uiux_analytics/00-all-findings.md) |
| **External repos** | Existing machine discovery/control through fluxghost and desktop Promark through Swiftray. No protocol or firmware change proposed. |

## 1. Summary

A teacher halfway through a drawing can choose **Machines → Add Machine…**, connect the classroom laser and continue at the same point in the same drawing. The final button names the machine that will become this tab’s target. Adding a machine never grants permission to resize a drawing, start a job or resume the command that opened the picker.

## 2. Background & current state

Paths below are relative to `packages/core/src/web/`. Setup page names are relative to `app/pages/InitializeMachine/`. Paths beginning with `apps/` start at the repository root.

- The native Machines item in `apps/app/src/node/menu-manager.ts:695`, web item in `app/components/beambox/TopBar/useMenuData.ts:688` and keyboard mapping in `app/constants/menuItems.ts:53` dispatch `ADD_NEW_MACHINE`. In `app/actions/beambox/menuActions.ts:120` it waited for the unsaved-change dialog, then set the setup hash (before this feature; it now calls `EditorSetup/openMachineSetup.ts`). On a dirty editor, `helpers/file/export/utils/common.ts:30–58` offers Save, Don’t Save or Cancel. Leaving without preserving the edits is possible. Setup and editor are sibling routes in `app/router.tsx:162–177`.
- The picker footer and timed empty-list alert also navigate there (`app/components/dialogs/DeviceSelector.tsx:66–79,128–136`). Editor prompts in `helpers/web-need-connection-helper.ts`, `app/actions/beambox/font-funcs.ts:846–860` and the disconnected tutorial branch in `app/actions/beambox/tutorials.ts:64–73` reach the route independently.
- The reload happens on **leaving** setup. Both Cancel and successful completion reach `leaveSetup` in `app/pages/InitializeMachine/utils/exitSetup.ts`, which changes the hash and calls `app/actions/windowLocation.ts`. First-run completion distinguishes web canvas and desktop home plus one-shot editor tab. Individual guide Back actions also change route, but do not each reload the page.
- Even with an overlay, reusing `ConnectMachineIp/utils/finishWithDevice.ts:15–64` as-is would change the live document. It sets global model and document work area, writes the selected UUID, remembered IPs and onboarding flags, and for Promark also writes annotations and safety-door state. QR auto-connect calls this helper too (`helpers/handleAutoConnect.ts:198`).
- `SelectMachineModel.tsx` has a flat model list and a desktop **first-run-only** discovered list. `ConnectMachineIp/index.tsx` can test a picked address. The four guide pages write hashes, and `utils/setupProgress.ts` saves first-run resume points. Promark’s source page writes document dimensions, its lens page saves and applies settings, and its camera wrapper routes on completion (`Promark/{SelectPromarkLaserSource,PromarkSettings,InitCameraCalibration}.tsx`).
- `ConnectMachineIp/hooks/useConnectionTest.ts` temporarily sets the web backend host/port during a test and forgets its rollback address when the machine answers. `helpers/websocket.ts` reads those defaults. In contrast, the QR probe in `helpers/handleAutoConnect.ts:64–131` already opens a discover socket to a named host. Discovering a candidate and adopting its endpoint are separate operations.
- Branch changes include shared Back/exit and setup progress (06-3, `ad9581eb0`, `85696b941`), desktop discovered rows (06-6, `20acb7720`), inline validation, Stop Test and address rollback (05-3/5/9, `f5230123c`, `9d510fd75`). The 06-7 row has no implementation commit. The audit’s observed interruption still has a code path. Its prevalence in multi-machine shops is unverified.

## 3. Goals & non-goals

- Complete or cancel setup without changing editor route, tab, file identity, saved/dirty state, undo/redo, layer, selection, zoom, pan or document settings.
- Keep a single set of model choices, connection guides and validation rules for first-run and returning users. Entry context determines navigation and the scope of the final write.
- Deliver **Add Machine…** in the current Machines menu and picker. Device naming, removal, saved-device inventory and fleet management need a different workflow. First-run onboarding and unattended QR launch keep their existing contracts.

## 4. Scenarios

1. **Classroom.** A teacher on Electron has an untitled beamo project with unsaved text and two shapes. They want to use the Beambox II in the next room and continue drawing before deciding whether to change work area.
2. **Tablet.** A signed-out maker tries a mistyped address, stops a slow test, and then connects the intended machine. Another tab is already using the original endpoint.
3. **Interrupted command.** A maker invokes a command that needs a machine. No device is listed. They follow Add Machine from the picker, then decide to continue editing.
4. **Promark bench.** A desktop operator has a different design open and wants to configure a second Promark. The lens and camera choices must belong to the machine on the bench.

### 4.1 Acceptance criteria

| ID | Operate it | Observable pass condition and edge cases |
|---|---|---|
| A1 | In the teacher’s drawing, edit text, select a shape, zoom and pan. Note the tab, work area and undo sequence. Choose Machines → Add Machine…, pick a discovered Beambox II and finish with **Use Classroom B**. | One overlay closes. The top bar names Classroom B. Same file, selection, view, dimensions, layers and unsaved indicator. Undo reverses the previous drawing edit, redo restores it. Saving still targets the same file, or offers Save As for the untitled one. The first subsequent Start applies normal compatibility checks. |
| A2 | Repeat A1 with a saved, clean drawing. Back through two guide steps, Cancel, then reopen by shortcut. Try again with the already selected machine. | Clean stays clean. Cancel keeps the former target. A new attempt starts at the chooser. Confirming an already-known machine leaves one discovery row and one remembered address. Another Electron tab retains its own drawing and target. |
| A3 | On a 375 px web editor signed out, open setup. Enter spaces or a malformed IP, then a valid unreachable IP. Stop while waiting. Retry a reachable address and Cancel after it answers. Repeat and explicitly use the machine. | Inline format feedback, actionable retry and visible Stop Test. No account wall. The old host serves ordinary commands until the explicit switch succeeds. Cancel/error/late response cannot redirect either tab. After success, this tab uses the new machine without a reload. Reconnect in the other tab still uses its own target. |
| A4 | From the picker’s footer and its no-machine alert, enter setup once from Select Machine and once from an operation waiting on the picker. Finish, or dismiss with Esc. Also try the editor’s disconnected font, web tool and tutorial prompts. | All editor entries use the same overlay. The waiting operation resolves as exited. There is no implicit export, conversion, import, preview, laser start or tutorial advance to the send step. The user may invoke the original operation again. |
| A5 | In a non-Promark project on desktop, choose Promark Safe+, USB, a laser source and work area. Back out before applying. Repeat, apply to the verified serial, then skip camera calibration. Repeat with calibration and with two same-model candidates. | Before Apply there are no lens/document writes. The review names the target serial. Only the confirmed machine receives parameters. A failed apply offers retry on that serial. Skipping or finishing camera calibration returns to the same editor. Current project, safety-door setting, lens dimensions and undo history survive. An ambiguous USB match requires picking a serial. |
| A6 | Try while a foreground operation owns the machine, during a lost connection and while offline with no devices. Tab through setup with an external keyboard and open a child password prompt. | Guides and exit remain usable. Any step needing the occupied connection explains what to finish, and sends no abort/kick. A disappearing row cannot select its neighbour. Focus stays in the topmost dialog, returns to the inviting control, and F1/F2 never operate the covered canvas. |

## 5. Must not change

The following caller contracts define the review boundary. The wizard lives under `InitializeMachine/`. Keep page defaults as adapters for the existing routed flow.

| Caller | Contract at the shared integration point |
|---|---|
| Electron native Machines menu → `menuActions.ADD_NEW_MACHINE` | Same action ID, accelerator and active-tab dispatch. Welcome and startup can still open routed setup. |
| Web/mobile `useMenuData` → same action | Present with zero devices. Other Machines entries still dispatch to their specific device. |
| `menuItems.ts` → same action | Alt+M binding and localized shortcut list remain aligned with the native menu. |
| `DeviceSelector` footer → `dialog-caller.selectDevice` | Resolve the waiting selection exactly once with the existing picker-exited semantics. Ordinary row picks still return the picked identity. |
| `DeviceSelector` timeout alert → same picker caller | Cancel returns no device. macOS local-network help and its Settings link still work. |
| `get-device.ts` → picker | A real user selection retains background-task yield, cancel rollback, link prompt, mismatch/resize choice and Promark initialization. Wizard completion has its own document-preserving path. |
| `dialog-caller.selectDevice` → `webNeedConnectionWrapper` | An offline pick returns no selected device. |
| `handleImportFile.ts` → same wrapper | An import requiring a connection ends cleanly, a connected import runs its callback once. |
| `SvgEditor/TimeEstimationButton.tsx` → same wrapper | Connected estimate works, disconnected estimate does not restart behind the dialog. |
| `components/dialogs/image/index.tsx` → same wrapper | Connected image controls open normally. |
| Text conversion → disconnected alert in `font-funcs.ts` | Preserve the existing conversion return status and font fallback. Only its setup action changes. |
| `beambox-init.ts` → `tutorials.startNewUserTutorial` | Completing, skipping or retrying resolves the onboarding continuation once. |
| Help menu in `menuActions.ts` → same tutorial | A manual tutorial stays user-initiated. |
| First-run `Home.tsx` → routed model picker | Resume, Set Up Later, new-user flags and desktop/web completion destinations continue to work. |
| Welcome `StartSection.tsx` → setup route | Welcome can configure a machine before opening an editor. |
| `FluxIdLogin.tsx` → setup route | Existing post-login routing remains valid. |
| Routed `ConnectMachineIp` → `useConnectionTest` / `finishWithDevice` | Existing timeouts, optional slow camera check and first-run writes still apply. The new options (`explicitHost`, `failOnOtherMachine`) are off unless the editor dialog passes them. Leaving the page mid-check now voids that check, so a late answer can no longer write the backend address after the page is gone. |
| Connection Issue Guide `steps/StepVerify.tsx` → same hook | Keeps its own discovery subscription and test-only result. Troubleshooting never completes onboarding. |
| `handleAutoConnect.ts` → named-host probe / `finishWithDevice` | QR entry still validates its parameters, picks the first answering address, cleans the launch URL and follows its own selection behavior. (File untouched: the editor uses its own copy of the probe pattern, `helpers/api/probeMachine.ts`.) |
| `PromarkSettings.tsx` → `showSetupPageLayoutDialog` | Each existing one-screen ask closes before its callback. Give the multi-step wizard its own dialog ID and lifetime. |
| `InitCameraCalibration.tsx` → `PromarkCalibration` | Back and successful calibration act on the device passed to it. Other calibration callers keep their normal wrapper and persistence. |
| `TopBar.tsx` → discovery | Default UUID resolution, current target identity and live status still work. |
| `GoButton.tsx` → selected-device context | Background tasks follow the explicitly selected machine. Mere discovery never arms the new machine as a target. |
| `SelectMachineButton.tsx` → picker/menu | Existing live-device Dashboard, Machine Info, Select Machine, preview exit and offline indications remain available. |
| Web socket clients → `helpers/websocket.ts` defaults | Pin the endpoint of existing editor sessions. New tabs can use the remembered default. Explicit-host calls retain precedence. Electron master/slave discovery continues broadcasting live devices. Built in `helpers/webBackendEndpoint.ts`: a tab reads the remembered address (localStorage) as before until another tab moves it (storage event) or it switches explicitly; its own writes (the setup test) make it follow the remembered address again. Desktop, which stores no host, is unaffected. |
| Connection Issue Guide → `SetupPageLayout` | Its own Back/Close callbacks, focus trap and test-only results keep precedence over page defaults. |
| First-run `Home.tsx` → `SetupPageLayout` | Full-page frame, window drag bar and "Set Up Later" unchanged: the dialog mode applies only to pages rendered inside `SetupFlowContext`. |
| Routed setup pages → `utils/setupProgress.useSaveSetupProgress`, `utils/navigation.ts` | First-run resume points are saved and Back routes are taken by hash as before; inside the editor dialog nothing is saved and the dialog's `navigate` is passed instead. |
| `ConnectMachineIp` → `settings/categories/Connection/TestInfo.tsx` | Without props it still reads model and USB from the setup URL; the page now passes the same values as props. |
| Native menu fallback → `topbar.menu.add_new_machine` | Fallback and translated command match. |
| `DeviceSelector.tsx` → same string | Footer and no-machine alert name the same action. |
| `KeyboardShortcuts/shortcutList.ts` → same string | Shortcut list names the action actually bound. |
| `GoButton.tsx` → same string | No-machine hint still identifies where to connect. |
| `PathPreviewButton.tsx` → same string | Disabled preview explains the connection entry, including on a narrow toolbar. |
| `GoButton.tsx`, `PathPreviewButton.tsx` → `topbar.no_machine_for_action` | Same key and placeholder; the English text quotes the action name now that it ends in an ellipsis. |

The proposed web endpoint change in `helpers/websocket.ts` also reaches the following socket constructors. Keep the endpoint stable for each operation. Defer a switch until active foreground work releases the old host.

| Caller under `helpers/api/` | Existing behaviour to exercise after cancel and after an explicit switch |
|---|---|
| `discover.ts` | The device list receives updates from the active endpoint. Desktop master/slave forwarding still works. The new `reconnect()` is called only by the web editor's explicit switch (and its rollback). |
| `control.ts` | Authenticated control commands address the selected UUID. |
| `camera.ts` | Camera and temporary control connections belong to the same device. |
| `camera-calibration.ts` | An in-flight calibration stays on the machine where it began. |
| `camera-transform.ts` | Transform replies return to the preview that requested them. |
| `svg-laser-parser.ts` | Scene upload and conversion use one parser session through completion. |
| `open-cv.ts` | Image-processing calls retain their response channel. |
| `utils-ws.ts` | Existing utility requests can finish and reject through their original callbacks. |
| `ai-extension.ts` | The push-studio connection does not switch to a candidate during its test. |
| `touch.ts` | Device authentication/touch work stays bound to its initiating endpoint. |
| `apps/app/src/main.ts` → `setCurrentVersion` | Desktop backend startup/error timing retains its existing defaults. |

The first-run route adapters retain one consumer contract per step. These are also fixtures for parity tests of the shared page bodies.

| Existing caller in `app/pages/InitializeMachine/` | Preserve when extracting the step |
|---|---|
| `SelectMachineModel.tsx` | Card annotation, platform gate and found-device shortcut. Editor mode does not clear first-run resume state. |
| `SelectConnectionType.tsx` | Offer only transports supported by the chosen model and handle an invalid deep link. |
| `ConnectWiFi.tsx` | Model-specific panel copy, help and wireless test path. |
| `ConnectWired.tsx` | Router/network instructions and wired test path. |
| `ConnectEthernet.tsx` | Direct-to-computer instructions and OS-specific sharing help. |
| `ConnectUsb.tsx` | Model-specific USB steps and automatic USB test. |
| `ConnectMachineIp/index.tsx` | Restore guide context on Back, validate selected identity and allow a verified connection to finish during a slow camera check. |
| `Promark/SelectPromarkLaserSource.tsx` | Routed setup can still set the chosen source and default dimensions. Editor values remain a draft for a named serial. |
| `Promark/PromarkSettings.tsx` | Retain lens-profile validation, existing QC instructions and explicit warnings before Apply. |
| `Promark/InitCameraCalibration.tsx` | Preserve the existing calibration sequence and Back path. |

## 6. Design

**Entry and exit.** Rename the existing action **Add Machine…**. Keep it in Machines and at the foot of Select Machine, where someone looking for a missing device already is. All editor links dispatch the same command. Only one wizard per editor. Pressing the shortcut again focuses the current step. A single dialog overlays the still-mounted canvas. The final action **Use %s** explicitly switches the target. A mismatch is identified before confirmation. Changing document size is a separate editor action.

**Choose and connect.** Show available desktop network machines above the model grid as rows arrive. A row starts an identity-bound test. Manual model cards are immediately available, including when there are no rows. Web starts with the model choices and IP path. Restrict models, transports and help to the same platform/model rules as routed setup.

```text
Add Machine…                                          [Cancel]
Select Machine  >  Connect  >  Done
Found on your network
[Classroom B · Beambox II · 192.168.1.34]
Select Your Machine Type
[beamo]  [Beambox II]  [HEXA]  …
```

```text
How do you wish to connect?                 Connect
[USB Connection]  [Wi-Fi]  [Wired Network]  [Direct Connection]
[Back]                                      [Cancel]

Connecting to Wi-Fi                         Connect
<existing numbered instructions for the selected model>
[Troubleshooting]                 [Back] [Cancel] [Next]
```

The same guide frame hosts Wi-Fi, wired network, direct Ethernet and USB. Preserve the model-specific steps, diagram and help links. Back returns to the actual predecessor (directly to the chooser on the discovered path). Previously typed IP survives Back within the attempt. Promark skips transport choice.

```text
Test Connection
Machine IP   [192.168.1.34         ]     [Test Connection]
Checking machine connection                         [Stop Test]
<failed check and existing troubleshooting options>
[Back]                                      [Cancel] [Retry]

Use Classroom B?
Beambox II · 192.168.1.34
This document uses the beamo work area.
[Back]                              [Cancel] [Use Classroom B]
```

A reachable IP alone cannot pass. Require a compatible FLUX discovery response, matching the picked UUID when known. Show the **detected** model even if the user chose a different guide. Wrong picked identity requires a new choice. A password cancel returns to the test. A blank address keeps Test Connection unavailable; a malformed address gets an inline error without changing the button to Retry. Camera failure or slowness is identified separately and permits finishing a verified connection. No machine, offline or unsupported firmware leaves instructions, Retry and Cancel accessible. For a busy target, leave it alone and offer Retry once it is available. If camera or control cannot be isolated from an active operation, defer that check until the operation releases the connection.

```text
Select Your Promark     [Laser source ▾]     [Work Area ▾]
[Back]                                          [Cancel] [Next]

Promark Settings                          Serial PM-1042
Lens profile / field / red dot / lens correction
[Back]                              [Cancel] [Apply to PM-1042]

Settings saved for PM-1042.
[Calibrate Camera]                          [Use Workshop Mark]
```

Promark adds the existing source and lens steps. The working values belong to the candidate serial, including Safe+ and dimensions. Applying hardware settings is an explicit commit. If a later step closes, retain already-applied settings and show the saved confirmation. After an uncertain write, read back or retry on the same serial before claiming success. Optional calibration uses the existing calibration screens inside the wizard with their existing instructions. Back returns to the saved settings step. Never infer the candidate serial from the underlying drawing. Optional account linking and cloud lens data retain their separate consent/availability. Signed-out users can finish locally.

**Layout and input.** Desktop/tablet use a bounded dialog with a scrollable body. At phone width it fills the viewport, stacks the choices and keeps Back/Cancel/primary above the software keyboard. Preserve IP punctuation in numeric input. Images supplement the text. On open and forward/back, focus the step heading. On close restore the menu trigger, Select Machine button or original tool, whichever opened setup. If that control disappeared, focus the editor’s machine selector. Announce the step, machine name and change in test outcome once in a polite live region. Keep countdown ticks silent. Native buttons support Space/Enter. Enter in the IP field tests once. Esc dismisses the innermost alert first, then cancels the wizard. Mask clicks do nothing. While setup is open, browser Back goes back one internal step, or cancels at step one, staying in the editor. Use same-URL history state scoped to the wizard if needed. Balance it on dismissal. Explicit browser reload or tab close uses the ordinary unsaved-document protection.

**Copy.** Reuse localized `initialize.*`, model, transport, camera, guide, Stop Test, Back and Cancel strings. Wireframes abbreviate guide content. The following are the editor-specific additions or replacements. Interpolate device names as plain text.

| English | Traditional Chinese (zh-TW) |
|---|---|
| Add Machine… | 新增機器… |
| Use %s? | 要使用「%s」嗎？ |
| Use %s | 使用「%s」 |
| This document uses the %s work area. | 此文件使用 %s 的工作範圍。 |
| Connected to %s | 已連上 %s |
| The machine at this address has changed. Choose the machine again. | 此位址的機器已變更。請重新選擇機器。 |
| Finish the current machine operation, then retry. | 請先完成目前的機器操作，再重試。 |
| The connection changed. Test it again. | 連線已變更，請重新測試。 |
| Choose the serial number on your machine. | 請選擇機器上的序號。 |
| Apply to %s | 套用至 %s |
| Settings saved for %s. | 已儲存 %s 的設定。 |
| Couldn’t confirm the settings on %s. Check the connection and retry. | 無法確認 %s 的設定。請檢查連線後重試。 |
| Calibrate Camera | 校正相機 |
| Found on your network / Select Your Machine Type | 在網路上找到的機器／請選擇您的機器型號 |
| Test Connection / Stop Test / Retry | 測試連線／停止測試／重試 |

*Built 2026-12-10:* the new lines live under `add_machine.*` (en, zh-TW); "Add Machine…" replaces the value of `topbar.menu.add_new_machine`, and "Connected to %s", the found-machines heading and the test buttons reuse their `initialize.*` keys. The Promark lines (Apply to, Settings saved, Couldn't confirm, Choose the serial number, Calibrate Camera) wait for rollout step 3.

## 7. Data contracts

- New transient setup session = entry (`editor` or existing `firstRun` route adapter), invoking control/tab, step stack, model annotation, method, typed address, picked UUID/serial, attempt ID, verified candidate, optional serial-scoped Promark draft. No SVG, document snapshot or persistent resume token for an editor session.
- Child pages receive navigation, cancel, candidate and finish callbacks. Editor Back/Next never set the setup hash, clear onboarding progress or call `exitSetup`, `completeSetup` or `finishWithDevice` in first-run mode. A disposed attempt invalidates callbacks, timers, password/camera results and listeners. Revalidate identity and availability on final commit.
- Use an explicit-host discover probe on web during the test, along the QR probe pattern. At commit, connect the new backend for this tab, replace/rebind its discovery and stale per-host clients, then update the live editor selection and remembered host/port, UUID and bounded poke list. Other open tabs keep a tab-scoped endpoint for future reconnects. Publish the verified identity through the normal discovery path. Do not persist the device object (it can carry credentials).
- On desktop use live discovery and the existing control path with foreground ownership. Stage before publishing. On failed selection/authentication restore the prior target and reconnectable endpoint, retain the draft and offer Retry. If the old device is now offline, show it offline. Concurrent discovery is allowed to remember addresses independently. Multiple tabs finishing choose their own live target; the last successful explicit choice may set the default for a new tab.
- No writes from editor setup to document model, dimensions, annotation, safety-door, file path, undo, global default work area or first-run flags. Device-specific records and explicit hardware/calibration commits are permitted. Never ask for an unsaved-file decision merely to open or leave the overlay.

## 8. Performance / packaging

Load setup screens and camera calibration on demand. Reuse discovered rows and update changed identities only. During transitions keep the same editor instance and one active test. Teardown closes candidate sockets and releases callbacks even when the test finishes after dismissal. There is no background scan of address ranges.

## 9. Rollout (PR plan)

1. Ship the complete desktop discovered-network path in the editor, as a **Test connection…** action for a discovered machine in the picker. Its review ends with **Use %s**. This ships the cancel, verified commit and undo-preservation contract before the full wizard replaces the menu entry. Localize the action as **測試連線…**.
   *Built 2026-12-10 together with step 2, on one branch:* the discovered rows sit at the top of the dialog's chooser (desktop) and each starts a test bound to that machine, ending with **Use %s** (`EditorSetup/`, commit `43cb00d22`). No separate per-row action was added to the Select Machine picker, since step 2 replaces the interim entry in the same release; its footer opens the dialog.
2. Share the four guide bodies, test presentation and navigation with the routed adapters. Connect every editor entry. Add explicit-host web adoption and exercise two simultaneous browser tabs. Enable the new Machines command for network models when all those paths pass.
   *Built 2026-12-10* (commits `563abfeb0`, `43cb00d22`, `c71041f10`). The routed pages themselves are the shared bodies: `flow/SetupFlowContext.ts` makes them move through the dialog's step stack instead of the hash. Every editor entry is connected and the command is enabled. Two-tab isolation and the explicit switch are covered by unit tests only; the two-endpoint browser check of §11 is still open.
3. Enable desktop Promark after serial-scoped draft, apply/read-back, optional calibration and second-device tests. Keep the full wizard behind its model/platform gate until each advertised choice is usable.
   *Not built.* The gate: choosing a Promark card in the dialog closes it and continues in the full-page setup at the USB guide, exactly as the menu did before (unsaved-changes question, then the route). The serial-scoped draft, Apply/read-back and the in-dialog calibration need hardware to verify.

## 10. Open decisions

1. ~~**Selection after setup.** Explicitly select the named machine, or only add it for a later picker visit. Recommend **Use %s**, as specified, which makes the result visible without changing geometry. Deciding after release changes the final copy and what the next Start targets.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet.
2. ~~**Machine management.** Add rename/remove to this release or retain a single Add Machine entry. Recommend the single entry. Revisiting later adds a separate inventory design and permissions for device-side edits, without migrating the editor flow.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet.

Choices made while building (2026-12-10), where the design was silent or met the code; the product owner has not confirmed them yet:

3. **Camera check over the editor.** The routed test checks the camera after the machine answers; that check selects the machine (`deviceMaster.select`), which would move the tab's target before **Use %s**. The dialog's test verifies the discovery identity only; the camera is used as usual after the switch.
4. **What "busy" means at Use.** The switch is refused with "Finish the current machine operation, then retry." while the editor itself uses the machine (camera preview or its start, curve measuring, auto focus), or when a background task on the machine is not to be stopped (`backgroundTasks.yieldTo`, as the picker does). No abort or kick is sent.
5. **After Use.** No resize question (the review names a different work area beforehand; Start keeps its normal compatibility checks). Device-specific records that the picker also writes stay: the HEXA RF delay table, the remembered machine (`selected-device`) and the bounded poke list; `done-first-cali` and the first-run flags are not written.
6. **Focus on close.** As for the app's other dialogs, focus returns to the control that opened the dialog for keyboard users only (`getKeyboardOpener`); when that control is gone (the picker's footer, a menu item), the top bar's machine button takes it. Mouse users keep today's behaviour.
7. **The tutorial's "Set Connection".** It settles the onboarding tutorial once as not started (the same callback as Skip, without the skip message) and opens the dialog; the tutorial stays in Help.

## 11. Risks & follow-ups

- The QR probe demonstrates explicit-host discovery. Hot replacement of all already-open web clients and isolation across real browser tabs are unverified. Verify with two physical endpoints before enabling web completion. *Status 2026-12-10:* web completion is enabled with unit-test coverage only (`webBackendEndpoint.spec.ts`, `commitEditorMachine.spec.ts`, `useConnectionTest.spec.ts`). After a switch, discovery reopens at the new address and new sockets use it; sockets of operations already running keep their connection, and long-lived clients move when they next reconnect. The two-endpoint check is still to be done.
- Verify Promark field application, read-back, camera cancellation and restoration of the previous control session on actual hardware. No assumption about reversing completed physical writes is required.
- Validate the named-target wording with operators moving between work areas. An explicit setup success should be distinguishable from approval to use a different work area in the drawing.

## 12. Test plan

| Coverage | Verification |
|---|---|
| A1–A2 | Electron dirty/clean, untitled/saved and second tab. Compare editor mount identity, navigation entries, tab count, document store, undo/redo and persisted preferences before/after every exit. Repeat with duplicate UUID. *Unit:* `EditorSetup/EditorMachineSetup.spec.tsx` (steps, Back, Cancel, page never left), `commitEditorMachine.spec.ts` (connect before publish, no document/preference/first-run writes, one remembered address), `ReviewMachine.spec.tsx`, `stepStack.spec.ts`. |
| A3 | Web with two endpoints/tabs, private browsing and signed out. Inject malformed IP, interrupted probe, wrong UUID, auth cancel, delayed camera and storage failure. Confirm the next connection in each tab goes to the named endpoint. *Unit:* `useConnectionTest.spec.ts` (probe, Stop, leaving, replaced machine), `helpers/webBackendEndpoint.spec.ts`, `helpers/websocket.spec.ts`, `helpers/api/probeMachine.spec.ts`, `helpers/api/discover.spec.ts`, `commitEditorMachine.spec.ts` (switch and rollback). Hardware: two endpoints, two tabs. |
| A4 | Exercise every menu, shortcut, picker footer, timeout and disconnected-tool entry. Spy on the originating command; only a new explicit invocation may run it. Re-run first-run complete/skip/resume, QR and troubleshooting tests. *Unit:* `openMachineSetup.spec.ts`, `menuActions.spec.ts`, `DeviceSelector.spec.tsx`, `web-need-connection-helper.spec.ts`, `tutorials.spec.ts`, plus the unchanged routed page specs. *E2E:* `apps/web/cypress/e2e/machine/machine-setup-screens.spec.ts` walks the dialog from the menu. |
| A5 | Desktop Promark and Safe+, two serials, source/width changes, failed Apply, Skip and camera Back/Done. Compare both serial stores and the open document. Verify parameters with hardware before rollout. *Not built (rollout step 3);* `SelectMachineModel.spec.tsx` covers the hand-off to the full-page setup. |
| A6 | Offline/busy/disappearing device, repeated open/close, browser Back, 375 px and 200% zoom. Keyboard and screen reader in English and zh-TW, including a nested password prompt and restored editor focus. *Unit:* `SetupPageLayout.spec.tsx` (dialog, Escape, focus), `EditorMachineSetup.spec.tsx` (browser Back, shortcuts off), `showEditorMachineSetup.spec.tsx` (one dialog, focus on close), `commitEditorMachine.spec.ts` (busy). |
