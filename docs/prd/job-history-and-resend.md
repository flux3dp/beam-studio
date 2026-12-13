# PRD: Job history and resend

| | |
|---|---|
| **Status** | Partly implemented on branch simon, 2026-12-10 — rollouts 1a and 1b built (local history, preview-first resend, retention); J6/J7 (the later queue phases) not built; awaiting product-owner review. 2026-12-11: the Dashboard's job history moved from a header button into a **History** tab (decision 9). 2026-12-13 added shared launch locks and connection checks for staged jobs. |
| **Author** | Product design (Codex, UI/UX designer role) |
| **Created** | 2026-12-10 |
| **Target product** | Beam Studio Electron, web and mobile web. Scope is one desktop app profile or one browser profile and origin. |
| **Owner area** | Prepare Job File, Dashboard, File menu, Preferences and shared local storage |
| **Related code** | Built: `packages/core/src/web/helpers/job-history/` (store, capture, observer, resend), `packages/core/src/web/app/components/JobHistory/` (Work Manager, resend preview, entry points, retention setting; `JobHistoryPanel.tsx` is the list shared by the Work Manager and the Dashboard's History tab, `DashboardHistoryTab.tsx` loads it into the tab). Existing: `packages/core/src/web/app/components/beambox/TopBar/GoButton.tsx`, `packages/core/src/web/app/actions/beambox/export/GoButton/`, `packages/core/src/web/app/actions/beambox/export-funcs.ts`, `packages/core/src/web/app/contexts/MonitorContext.tsx`, `packages/core/src/web/app/components/monitor/`, `packages/core/src/web/helpers/device-master.ts`, `packages/core/src/web/helpers/api/beam-easy-api.ts` |
| **Source findings** | [51-13, Machine dashboard](../../uiux_analytics/51-machine-dashboard.md) · [81-5, Missing features and opportunities](../../uiux_analytics/81-missing-features-and-opportunities.md) · [Audit dispositions](../../uiux_analytics/00-all-findings.md) |
| **Companion PRD** | [Work Manager](work-manager.md) — parent software specification. [Machine Task Queue](machine-task-queue-firmware.md) owns the later machine-side contract. |
| **External repos** | Local capture, history, resend and the later app-held queue use existing single-job transports. Only a machine-held queue needs new firmware plus fluxghost/device-client support, or equivalent support in a participating Swiftray transport. |

## 1. Summary

A shop owner closes yesterday's coaster design. The next morning, **Resend last job…** opens its saved preview and identifies the original Beambox II. The operator checks the material and position and presses **Start Job**. History now has two runs, each with its own time and outcome.

Deliver the last-job shortcut first and the browsable list next. Both use one local Work Manager store. The parent defines the full manager. This slice answers three earlier questions: which bytes represent the actual send, what to tell someone when its outcome is unknown, and what happens between choosing a saved job and starting the machine.

## 2. Background & current state

Code paths start at `packages/core/src/web/` unless prefixed with `apps/`. Parent references name sections of **Work Manager**.

| Boundary | What can be verified here |
|---|---|
| Preparation | `app/components/beambox/TopBar/GoButton.tsx` binds F2 and the Promark button. `app/actions/beambox/export/GoButton/handleExportClick.ts:40–108` guards against duplicate preparation, obtains a machine, runs blockers, alerts and device checks, then calls `exportTask`. Its inputs include the open canvas. Branch change 53-3 (`7eff48c57`) renamed the top-bar control **Prepare Job File**; 91-1 (`159e7cad5`) put the label back to `tutorial.newInterface.start_work` (English **Go**, zh-TW **開始工作**). "Prepare Job File" in this PRD means that control. |
| Preview versus send | `app/actions/beambox/export-funcs.ts:548–576,718–782` names a preview from the current document and fills the in-memory Promark cache by serial before the operator presses Start. `app/actions/beambox/menuDeviceActions.tsx:328–357` can open that cached preview with a lens decision. A cancelled preview can therefore exist in the cache. |
| Bytes at Start | `app/contexts/MonitorContext.tsx:237–260,1056–1157` can concatenate freshly generated variable text and base job bytes, run a Z-speed test, attach a lens and advance variable text after sending. The same function starts a bound machine file, restarts a terminal job or resumes a pause. All can reach the existing JobStarted event. `helpers/device-master.ts:66–76,870–905` uploads then starts, checks a negative response specifically for lens-bound starts, and normally returns null from `go`. |
| Other origins | Both remaining-path routes in `app/components/beambox/PathPreview/PathPreview.tsx:1659–1714` supply their own blob, thumbnail and time. `MonitorContext.tsx:1027–1044` binds a machine file by serial/path/name and receives a start response, without local file bytes. `helpers/api/beam-easy-api.ts:57–72,185–216` sends a calculated blob and signals DONE separately. Calibration and adjustment also call low-level `go`, e.g. `device-master.ts:1074–1087,2118–2133`. |
| Outcome evidence | `helpers/device/jobRunInfo.ts` holds file name/start in memory by UUID for notifications. `device-master.ts:116–174` clears it on a known finish. Monitor polls in `MonitorContext.tsx:389–460`. The report has status, progress and optional session in `interfaces/IDevice.d.ts:36–47`. No durable local send ID passes through those interfaces. |
| Local data | `apps/app/src/implementations/storage.ts` uses electron-store and broadcasts key/value updates. `apps/web/src/implementations/storage.ts` serializes to localStorage. Desktop File recents in `apps/app/src/node/menu/fileMenu.ts:253–296` open source files. None of these paths retains an index of sends with replayable payloads. Since 2026-12-10 the IndexedDB database `beam-studio-job-history` (`helpers/job-history/backend.ts`) does, in both builds. |
| Audit and subsequent work | 51-13 observed four recent files on its test beamo II and suggested 50 local receipts. Its P3/confidence 50 is distinct from 81-5's P1 and 76/62/45 for resend/history/queue. Both index rows have blank Commit cells. Bound file starts (51-8, `7c7843959`, `3517e67ff`), confirmed paused Stop (51-1, `4bee4a6e2`), top-bar Dashboard access (51-12, `348795e90`) and notification improvements (81-8(a), `7821dd178`, `2a3ea8756`, `64a987a71`) already landed. See `app/contexts/MonitorContext.tsx`, `app/components/monitor/MonitorControl.tsx`, `app/components/beambox/TopBar/SelectMachineButton.tsx` and `app/components/monitor/NotificationOffer.tsx`. |

The audit's “every repeat requires reconversion” has an exception: Monitor already called restart on a completed/aborted job at audit revision `658e08fc0`. It still does in `MonitorContext.tsx:1135–1148`. That shortcut follows the current machine job. History adds a durable way to identify and repeat a particular earlier run after changing documents or restarting Beam Studio.

## 3. Goals & non-goals

- Find the last local send to a specific physical machine and repeat the captured output without reopening artwork, reconverting it or modifying the canvas.
- Let operators distinguish repeated names, see the observed outcome and control which records and job files are kept on a shared computer.
- Start on existing firmware and work offline for browsing. Keep time estimates, confirmed elapsed time and incomplete observations distinct.
- Leave device queueing, stored framing, live controls in the list, editable tags/rename, FCode export and fleet/cost reporting to the parent or later work. This release has no cloud dependency, operator identity or source-design reconstruction.

## 4. Scenarios

1. **Repeat a batch.** A Beambox II owner needs yesterday's coaster after opening another design. A second machine has the same nickname. One saved job includes variable text.
2. **Trace a class session.** A teacher sends two layer variants of “Class badge” to a beamo, stops one, then loses the connection on a third run. The next day someone wants to know which one finished.
3. **Share a tablet.** A signed-out operator wants the newest job, needs to know why a machine file cannot repeat, and wants to remove local records before handing over the tablet.
4. **Later boundary.** A shop would like the next job to wait for someone to clear the bed. Some machines may eventually support starting that job from the panel while the computer is closed.

## 5. Acceptance criteria

| ID / scenario | Entry and steps | Observable result and edges |
|---|---|---|
| J1 · Repeat | Send Coaster to Bench B, then prepare a different file and cancel its preview. Restart the app on a blank/unrelated canvas. Use Prepare Job File ▾ → Resend last job… for Bench B. Cancel once, reopen from the Dashboard header's Resend last job… (or Resend… on a row of its History tab) and press Start Job twice quickly. | Both routes preview Coaster with original name, machine and sent time. Cancel leaves the machine idle. One explicit Start sends one copy with identical output, creates one new linked run and leaves the artwork/undo state intact. Started from that machine's Dashboard, the Dashboard stays open and its Job tab comes forward with the run. |
| J2 · Repeat | Disconnect Bench B, connect a namesake, then try the original while busy and with an incompatible lens/firmware. Reopen a captured variable-text run after advancing the current counter. | Each block names the target or reason. No substitution, abort or automatic replay. With the original ready and its setup verified, the saved job repeats with its baked values and the current counter stays put. Missing evidence leaves Details readable. |
| J3 · Trace | Send two Class badge variants from the same source, one Engrave and one Outline. Finish one, stop the other, disconnect during a third. Open the Dashboard and select its **History** tab (after Job, File and Camera), then File → Work Manager… in another tab with the machine offline. | The History tab lists the same records as the global view filtered to that machine, with no machine picker or column; its Work Manager… link opens the global view. While a run progresses, History stays selected; the Job tab shows that run when selected again. Expand the group to distinguish the runs by named layers and times. Details shows Completed, Stopped or Outcome unknown, with observed times or Unknown. A later unrelated IDLE or completion cannot resolve the third. |
| J4 · Trace | Cancel a preview, export only, resume a pause, start a machine file, start a remaining path, then simulate an upload rejection and a lost start reply. | Preview/export/resume create zero new receipts. The machine-file row explains missing bytes. The partial job is labeled Remaining path only. A known pre-acceptance rejection creates no sent row. An ambiguous dispatch is retained as Outcome unknown. Retry checks the original machine again and requires Start. |
| J5 · Share | At 375 px, signed out, open File → Work Manager… on a fresh profile, then one with saved sends but no machine. Delete one row, cancel a reduction, apply a lower cap, then zero. Repeat with quota refusal and two concurrent tab finishes. | Empty, offline, unavailable and disabled states are distinguishable. The user can inspect/delete by touch or keyboard. Cancel preserves the prior setting and records. Confirmed zero purges finished names, images and bytes and disables future finished history. Active work and the actual machine result survive a local error. Both tabs converge. |
| J6 · Later, Tier 1 | Compatibility test for the next phase: on existing firmware queue two jobs for Bench B, edit the artwork, close/reopen the app, reorder, then explicitly release one while idle. | Original payload and order survive. Advancing needs an open app and operator action. Only one tab dispatches the chosen job. No run starts on idle or reconnect. Parent §7.1 **Where the queue lives** and §7.2 **Advance = manual (v1)** own this later flow. |
| J7 · Later, Tier 2 | Contract test for the external phase: mix a legacy machine with a capable one, enqueue identical names under two IDs, close the PC, start from the panel and reconnect. Interrupt a push and overflow the history ring. | Reconcile by ID on the capable device. The legacy device retains Tier 1. A lost response cannot create a second start. A missing result stays unknown, a full queue retains local pending work, and another host's entries are read-only. |

### Pending Dashboard actions

- Start SD/A.fc and delay history storage. Open B.fc or click Start again before storage finishes. Exactly A starts once and its receipt, thumbnail and notifications belong to A. Close the Dashboard or replace the selected UUID, serial or control connection before start and no start command or accepted receipt follows.
- Delay the preview for A.fc. Open B.fc, browse elsewhere or change tabs. Only the latest preview can take the Job tab. A delayed working preview cannot replace the restored idle preview. Uploading over an existing machine file asks for confirmation.
- While a restart is waiting for history or for a command ahead of it, close the Dashboard or change the terminal session. No restart is issued. A new busy report during an idle launch also cancels that launch.
- Cancel variable-text conversion at Start, return an empty result or reject the launch lock. No static-only job is sent and no receipt or counter advance follows. Retry with valid text to send the combined bytes once. Auto-start stays bound to the prepared preview if the operator opens another file.
- Close a Dashboard or select another machine while a status poll is pending. Its reply cannot count toward a run, trigger a reconnect or take down the replacement control. A live Dashboard still reconnects after a failed poll.
- Replay the cached discovery list from before Start, then deliver a completion from another session. Neither proves completion. When a second start supersedes an unfinished run, the earlier outcome remains unknown and only the second run can earn the next completion.
- Prepare a rotary Promark job, switch documents and rerun the cached job. History still blocks replay. A cached job with missing source information also remains unavailable.
- Upload an empty or unreadable file or reject the transfer. Loading ends with an error. Only a completed directory upload reports success. Leave Camera during connection and return immediately. Late completion cannot release the new stream.

### Dispatch during asynchronous work

- Call `selectMachine` before discovery and again while connecting. Discovery waits up to three seconds. A superseded selection cannot take control. An already started connection finishes before the next selection begins. Once another machine owns the shared connection, an old Easy client must refuse to control it.
- Load and calculate a known job. Fail the next import, upload or calculation. Start must reject the previous result. Repeat with overlapping calculations and a delayed reply. Only the current calculation emits CALCULATED. Select another model after preparing a file and recalculate to upload for that model. A silent parser without a response or fatal event can still leave the call pending.

- Start Easy API task A and delay the history write while calculating B. The accepted run and upload both contain A. Starting from B's synchronous CALCULATED listener sends B. A replacement selection or control socket before upload cancels the start and discards the private record.
- During resend, change the selected serial, UUID, model, firmware or lens on connection. Retry with a replacement control or a busy report after digest verification or history staging. The old attempt sends nothing, publishes no receipt and leaves the original record available. A timeout checking status before upload is a cancelled attempt. A lost start reply still leaves Outcome unknown.
- Start through the Dashboard, Easy API and resend concurrently for the same machine. Only one launch can proceed. A different machine remains available. Change the control during an upload and verify no start follows on either control.

## 6. Must not change

These are caller boundaries for this slice. The read-only views consume new local storage. Keep tracking at attributable production entry points so calibration, framing and background operations keep their existing contracts.

Implementation 2026-12-10: each row whose shared file the build changed says **Touched** and how; a row without that note names a file the build left alone. Shared files touched in all: `TopBar.tsx`, `monitor/Monitor.tsx`, `contexts/MonitorContext.tsx`, `actions/beambox/export-funcs.ts`, `PathPreview/PathPreview.tsx`, `helpers/api/beam-easy-api.ts`, `settings/categories/General.tsx`, `settings/modal/SettingsModal.tsx`, `TopBar/useMenuData.ts`, `actions/beambox/menuActions.ts`, `apps/app/src/node/menu/fileMenu.ts`, `stores/globalPreferenceStore.ts`, `actions/beambox/beambox-preference.ts`, `interfaces/Preference.d.ts`, `interfaces/ILang.ts`, `lang/en.ts`, `lang/zh-tw.ts` (plus the `globalPreferenceStore` Jest mock and the specs of these files).

History tab, 2026-12-11: shared files touched `monitor/Monitor.tsx`, `monitor/Monitor.module.scss`, `monitor/MaintenanceReminder.tsx`, `contexts/MonitorContext.tsx`, `constants/monitor-constants.ts`, `interfaces/ILang.ts`, `lang/en.ts`, `lang/zh-tw.ts` (and the specs `Monitor.spec.tsx`, `MonitorFrame.spec.tsx`, `MaintenanceReminder.spec.tsx`, `MonitorContext.spec.tsx`). Inside the feature folder: `DashboardJobActions.tsx` lost its Job history button, `JobHistoryDialog.tsx` became a frame around the new `JobHistoryPanel.tsx`, `open.ts` registers the open Dashboard (`setOpenDashboard`, replacing `setOpenDashboardMachine`).

| Existing caller → shared boundary | Behaviour to preserve |
|---|---|
| `TopBar.tsx` → `TopBar/GoButton.tsx` | Primary preparation retains its discovery/mode gates, explanations and throttle. The adjacent disclosure is independently reachable on a blank canvas. **Touched** `TopBar.tsx`: mounts `JobHistory/JobActionsButton` right after `GoButton` (hidden on phones); `GoButton.tsx` unchanged. Its Job history item still opens the Work Manager filtered to the selected machine (2026-12-11: or that machine's Dashboard History tab, if that Dashboard is open). |
| F2 in `GoButton.tsx` → `handleExportClick` | Prepares once when allowed. Dashboard and its child dialogs retain their shortcut guards. |
| Promark button handler → `handleExportClick(byHandler)` | Preserve hardware-specific preparation/auto-start, lens and busy guards. A hardware press cannot confirm a saved preview. |
| `handleExportClick` → blockers, alerts, status, calibration, `exportTask` | Ordinary preparation keeps its existing ordering and progress guard. Replay uses captured job requirements, so generic status checks for camera, framing and calibration need no new abort/kick behaviour. |
| `exportTask.ts` → `export-funcs.uploadFcode` | Preserve variable-text preparation, cancellation, per-serial cache and Go's autoStart argument. **Touched** `export-funcs.ts`: `openTaskInDeviceMonitor` adds `jobSource` (layers, source key, rotary) to the PreviewTask; `uploadFcode` shares the same source snapshot with the Promark cache. |
| Path Preview at timeline start → `uploadFcode` | Continues preparing the full design as today. |
| `uploadFcode` → `openTaskInDeviceMonitor` | A prepared preview can be cancelled without recording a send. |
| Path Preview converted remaining path → same opener | Bind that generated blob, preview and time. **Touched** `PathPreview.tsx`: both remaining-path calls pass `{ jobKind: 'remaining-path' }`; blob, image and time unchanged. |
| Path Preview sliced FCode → same opener | Bind the sliced bytes and remaining-path image. File-only export never enters history. |
| `openTaskInDeviceMonitor` → `app/actions/monitor-controller.tsx` | Preserve ordinary filename fallback, variable-text handler, time and caller-selected autoStart. (`monitor-controller.tsx` not touched; `showMonitor(device, Mode.WORKING)` also opens the Dashboard of a resent run.) |
| `menuDeviceActions.DASHBOARD` → `showMonitor` / Promark cache | Keep its machine selection, File/Working defaults and cached lens decision, including at retention zero. |
| `MonitorContext.componentDidMount` → Promark cache | An already-running device can display its current task even if it has no local history. |
| `MonitorControl` → `MonitorContext.onPlay` | Fresh preview, bound machine file, restart and resume remain distinct. Quietly paused Stop retains confirmation and active Stop stays immediately accessible. |
| `MonitorContext.componentDidUpdate` → auto-start | The opted-in ordinary caller runs once on IDLE. A saved preview always starts with auto-start off. |
| `MonitorContext.processReport` → retry/resume | Preserve hardware/user-operation recovery. Resume stays on its run. A real restart has a new ID. **Touched**: every report is also passed to `job-history/observer.observe`. 2026-12-11: with `mode === HISTORY` a report never switches the tab — a run that starts (machine idle at the last report) is loaded behind it with `enterWorkingMode(undefined, { keepTab: true })`, and a busy → IDLE change calls `exitWorkingMode`, which keeps History (as it keeps Camera). The Job, Preview, File and Camera transitions are unchanged. |
| `processReport` / `menuDeviceActions` / `export-funcs` → `enterWorkingMode` / `exitWorkingMode` | Without `keepTab`, `enterWorkingMode` still loads the job and selects Working; `exitWorkingMode` still keeps Camera and otherwise returns to File preview, Preview or File. **Touched** 2026-12-11: optional `keepTab`; `exitWorkingMode` keeps History like Camera; new context method `showCurrentJob` (= `enterWorkingMode()`) for a resend started from this Dashboard. |
| `MonitorControl` / `MonitorTask` / `MonitorTabExtraContent` → `Mode` (`constants/monitor-constants.ts`) | Their mode checks keep their meaning: History is neither Preview nor Working, so behind it they render as behind File or Camera. **Touched** 2026-12-11: `Mode.HISTORY` added; no existing value changed. |
| `MaintenanceReminder.tsx` → its one card a day | The card is claimed only while the Job pane shows. **Touched** 2026-12-11: History hides the Job pane like File and Camera, so it does not claim it. |
| `MonitorContext.onPlay` → `DeviceMaster.go` | Ordinary sending retains Z-speed check, lens, upload progress, variable-text advancement and error feedback. Replay uses a separate final-blob path. **Touched**: stages the exact uploaded bytes before `go` and accepts/fails the handle after it; the same around `goFromFile` (receipt only) and `restart`; `PreviewTask` gains optional `jobSource`. Replay is `job-history/resend.ts`, which calls `DeviceMaster.go` itself. |
| `MonitorContext.startFilePreviewTarget` → `goFromFile` | Start the bound serial/path/file. Navigating elsewhere in Files cannot change it. **Touched**: holds the original selection and checks the session again inside the queued select and start operation. |
| FileItem and useOpenItem → MonitorContext.onSelectFile | Browsing remains available during a staged start. |
| MonitorFilelist and showUploadDialog → MonitorContext.uploadFile | Refresh the file list after a successful transfer. Monitor renders progress independently of the result. |
| MonitorContext → DeviceMaster.restart | Guard the queued restart against a stale Dashboard. Preserve the lens, start response and error path. |
| MonitorControl, MonitorTabExtraContent and DeleteFileModal → MonitorContext | Commands belong to the displayed machine. A different active selection cannot receive the old Dashboard's pause, stop, download or deletion. |
| MonitorContext → applyLensProfile and beginMaintenanceRun | Keep both lens writes on the chosen target. Once a start is accepted, notifications and usage still belong to its original machine. |
| MonitorContext, BeamPreviewManager and DeviceMaster.getControl → DeviceMaster.reconnect | A live selection can reconnect. Replacing it during shutdown cancels the old attempt. |
| DeviceMaster.selectDeviceWithGhost, selectDeviceWithSwiftray and preview-mode-controller → setDeviceControlDefaultCloseListener | Close the originating socket only. A later socket for the same UUID remains usable. |
| DiscoverManager.register and MonitorContext.processReport → job-history/observer | Continue observing after the Dashboard closes using fresh discovery updates. Preserve the last confirmed time and progress if the session changes. |
| MonitorCamera → DeviceMaster.streamCamera | Each attempt releases its own camera. Other connectCamera callers retain their existing explicit disconnect flow. |
| menuDeviceActions → export-funcs.getCachedPromarkTask | The original prepared source survives the lens choice. |
| `apps/app/src/loader.ts` → Easy API | Preserve UPLOADING progress, start boolean/error and DONE/quit ordering even if recording fails. **Touched** `beam-easy-api.ts` publishes the calculated blob before its event. Each start uses one snapshot for staging, upload and attribution. A prepared file belongs to one parser session and model. Overlapping imports serialize their work on the live canvas. Interrupted calculations cannot replace the task held by another session. |
| Dashboard, Easy API and resend → `helpers/device-master.ts` → `go` | Guarded sends keep upload and start in one control queue entry. Preserve progress, task time, lens, refusal and transport errors. |
| Calibration, test marks and other internal `DeviceMaster.go` calls | Keep the existing unguarded transport and reconnect behaviour. |
| Dashboard → `MonitorContext.onPlay` | New launches take the same machine lock as resend and Easy API. Paused jobs still resume separately. Preserve the preview and connection that were current when Start was pressed. |
| `Monitor.tsx` → `MonitorTask.tsx` | Keep existing Job visibility rules outside the saved preview and leave the stop controls reachable on short screens. **Touched** `Monitor.tsx`: `JobHistory/DashboardJobActions` in the header (Resend last job… only since 2026-12-11) and, since 2026-12-11, a fourth tab item `Mode.HISTORY` (`JobHistory/DashboardHistoryTab`) after Job, File and Camera, present for every model and region; the Job, File and Camera items, their keys and their order are unchanged. The saved preview remains a separate dialog. MonitorCamera owns the lifetime of its stream. |
| `Monitor.tsx` → `MonitorFilelist.tsx` | Retain selection, keyboard navigation and Promark's file-pane gate. |
| `Monitor.tsx` → `MonitorCamera.tsx` | Camera streams only in the eligible active pane. Preserve model and region gates. |
| `MonitorTask.tsx` → `FramingTaskManager` | Normal framing keeps live-document inputs. A history preview cannot frame from the unrelated open design. |
| `MonitorTask.tsx` → `NotificationOffer.tsx` | The existing notification setting/offer follows a real new run. Opening history never requests OS permission. |
| Discovery in `helpers/device-master.ts` → `jobRunInfo.ts` | Keep notification name, elapsed time and finish cleanup independent of tracking/retention. |
| `helpers/maintenance/usageTracker.ts` → `DeviceOperationEvents.JobStarted` | Keep the existing payload. A separate attributed event can feed both features. Deleting history cannot erase service usage. |
| `apps/app/src/node/menu-manager.ts` → `menu/fileMenu.ts` | Desktop File recents, Save and accelerators retain their existing dispatch. Add a distinct Work Manager command. **Touched** `fileMenu.ts`: `WORK_MANAGER` after Export to, enabled from the start, no accelerator. |
| `TopBar/Menu.tsx` → `useMenuData.ts` | Offer the new File item without a selected machine. Keep existing menu items and key handling. **Touched** `useMenuData.ts`: `WORK_MANAGER` between Export to and Preferences. |
| `TopBar/DrawerMenu.tsx` → same menu data | Same entry and focusable actions in the mobile drawer. |
| `helpers/menubar/AbstractMenu.ts` → `app/actions/beambox/menuActions.ts` | Dispatch the new File item on the active editor. Focus an open manager once. Existing command IDs and shortcut assignments keep their meanings. **Touched** `menuActions.ts`: `WORK_MANAGER` → `JobHistory/open.openJobHistory()`. 2026-12-11: still the Work Manager for all machines, also when a Dashboard is open (Find in Beam Studio and the desktop File menu can reach it there). |
| `settings/categories/General.tsx` → `shared/hooks/useSettingStore.ts` | Edit the limit as a staged preference. Cancel discards it. Existing settings and OS notification controls retain their own effects. **Touched** `General.tsx`: adds `JobHistory/RetentionSetting` after Show banners. |
| `settings/modal/SettingsModal.tsx` → Apply/Reset | Confirm destructive retention on Apply. Existing validation, retry and discard work. Full profile reset also removes the new local history and preserves user-saved design files/IP list. **Touched**: Apply asks `confirmRetentionChange` only when the staged limit is lower (Cancel restores the staged value and keeps Preferences open); otherwise the old Apply runs unchanged. Reset deletes the history database before reload. |
| `useSettingStore` → `app/stores/globalPreferenceStore.ts` / `beambox-preference.ts` / `interfaces/Preference.d.ts` | Preserve typed defaults, propagation and existing preference keys. A renderer receiving an update never performs a second eviction. **Touched**: new key `work_manager_max_files` (default 30) in all three; eviction runs only in the tab that applies the limit. |
| Renderer subscriptions → `app/constants/ipcEvents.ts` / `apps/app/src/node/tabManager.ts` | Use a distinct history revision event. Existing focus (`app/actions/tabController.ts`), discovery, recents and preference messages keep their payloads. (Not touched: history invalidations use the `beam-studio-job-history` BroadcastChannel and window focus, see §8.3.) |
| Work Manager, Dashboard and Preferences → `interfaces/ILang.ts`, `app/lang/` | Preserve existing keys and substitution parameters. Ship new keys in every locale. **Touched**: one new block `job_history.*` in `ILang.ts`, `en.ts`, `zh-tw.ts`; the other 21 locales still need it (the Electron File menu label reads it at startup). |

## 7. Design

### 7.1 Find the last send and preview it

Put the shortcut beside **Prepare Job File**, where operators already go to send, and in Dashboard's machine actions, including when Job has no thumbnail. **Last** refers to the latest local send for that machine, regardless of replayability. If deleted, evicted or superseded by an uncertain dispatch, explain its availability. Never silently pick an older replayable row. With no selected machine offer the cross-machine list. File → **Work Manager…** remains reachable offline.

```text
[Prepare Job File] [v]               Bench B  ● Idle      [Resend last job…]  [x]
                   Resend last job…  [Job] [File] [Camera] [History]
                   Job history
```

1. Select the shortcut or **Resend…** on an individual record. Open a local saved-job preview in Dashboard's presentation. From Dashboard, reuse the open view: after Start its Job tab comes forward with the run. From history, retain the selected row and filter for Back. Offline preview reads local data without selecting a machine, clearing the canvas, or opening a second control connection.
2. Show the captured thumbnail, original machine name and model, timestamp, layers and estimated duration where known. A missing thumbnail uses a labeled placeholder. If physical devices share a name, show their model and distinguishing serial/UUID suffix wherever a target is chosen or confirmed.
3. On **Start Job**, acquire exclusive launch for that target. Verify identity, current connection/idle state, block status, compatible firmware/work area, module, calibration, origin/rotary settings, captured warnings and lens as applicable. Use the job's saved requirements. Preserve applicable pre-start warnings and checks. If any required check depends on an unavailable document or setup fact, explain that the original design must be prepared again.
4. A busy machine offers Retry and Close. An owned job or other controller is never stopped or kicked by resend. For a validated terminal machine result, use the permitted quit-to-idle transition and verify IDLE before sending the saved blob. Avoid Monitor's general restart-current-job path. Guard repeat activation until launch resolves. Cancel before Start closes preview with zero machine writes.
5. On an accepted resend create a fresh run linked to the chosen one. Machine-file-only rows lack reproducible bytes. For a remaining path, verify its starting context and identify it explicitly. For variable text, use the exact baked output and verified lens. Disable Start when either cannot be established. Never advance today's text counter or rerender today's canvas during replay.

Capture the UUID and serial before requesting the launch locks. Lock both when available so an earlier discovery with only the UUID still conflicts. Connection setup can refresh the discovery object, so verify the selected object and the control's machine information against the snapshot. Read and hash the saved file before checking idle. Check the original control, setup and a fresh idle report again after staging, immediately before dispatch. Discard a private record when these checks fail.

```text
Resend job                              Bench B · Beambox II
[thumbnail]  Coaster
             Sent Dec 9, 14:05 · Estimated 06:45
             2 layers · Engrave, Outline
Same position and settings as the saved job.
Check the material and clear the work area before starting.
[Cancel]                                         [Start Job]
```

### 7.2 Find a particular run

The Dashboard's **History** tab (after Job, File and Camera; 2026-12-11, previously a **Job history** button in its header) shows the list for that machine only, without a machine picker or column, and links to File → **Work Manager…**, which opens the same list for all machines. Prepare Job File ▾ → **Job history** opens the Work Manager filtered to the selected machine, since it needs no connection (a Dashboard does). Apply the parent §6.5 **Disambiguating repeated sends (layer signature + grouping)** within the current filter. Expand a source group, then select the specific run. Show up to six enabled layer colors plus an overflow count, with full layer names accessible in Details. Omit the strip when unknown. Unidentified same-name documents remain separate. Strip the trailing source extension for display.

```text
Work Manager                            Machine [All machines v]
Job history               Saved on this computer · 3/30
Job                  Machine       Sent                Result
> Class badge        Lab beamo     Today 10:12         2 runs
  Coaster            Bench B       Yesterday 14:05     Completed
[Details]                                             [Resend…]
```

```text
Class badge · Lab beamo                                   [Back]
Engrave · 1 layer                                [thumbnail]
Sent       Dec 10, 10:12         Result       Stopped
Started    Dec 10, 10:12         Ended        Dec 10, 10:15
Elapsed            03:00         Estimated            06:45
[Resend…]                                 [Delete from history…]
```

Order by latest send, ties by immutable ID. A dispatch with no confirmed sent time sorts at attempt time and is labeled **Attempted**. An active send may show its last observed state read-only. Keep all control actions in its owning Dashboard. Show full local date, time and timezone in Details. Elapsed is time between two known boundaries, including pauses. Unknown elapsed stays Unknown.

### 7.3 Retention and removal

Use parent §6.4 **Storage & retention preference** and §8 **Local storage & retention**. One limit across machines covers finished runs, including unknown outcomes. Default **30**, range **0–1000**. There is no separate Dashboard limit of 50. In 1a, latest-job Details already offers delete, with a route to Preferences for all-history removal.

```text
Preferences · General                         Work Manager
Finished jobs to keep  [30]                       (0–1000)
Saved on this computer · 27 jobs · 148 MB
[Cancel]                                            [Apply]

Delete 7 finished jobs?
Their saved files will also be removed from this device.
[Cancel]                                           [Delete]
```

Use the same confirmation for individual delete, named with the job, and for eviction on Apply, with the exact number being removed. Cancel preserves the previous limit and records. Refresh the confirmation if another tab changes the affected set. Remove references transactionally and reclaim assets used by no retained run. At zero, clear finished records including names, thumbnails and replay references. In-progress work can still finish. App retention never alters machine files. Increasing the limit later starts with newly retained work.

### 7.4 States, wording and accessibility

| Condition | Presentation and recovery |
|---|---|
| Fresh / empty filter / signed out | Show the local-scope empty message or “No jobs for this machine.” Follow with “Jobs appear here after you send them.” All machines remains available. Local history needs no FLUX ID. |
| Loading list or preview | Show the appropriate loading text immediately with Back/Cancel available. Do not substitute current artwork, stale rows or a cached preview from another machine. |
| No machine / offline / busy | Read and delete offline. Show the named connection or busy reason next to disabled Start. Retry checks the same target. |
| Original setup unverified / file missing or changed | Show saved details and the reason. A deleted or evicted latest send reads “The last job is no longer in history.” If another tab deletes it while preview is open, disable Start and return to history on Back. Opening the original design is a separate File action. |
| Interrupted / unknown | Show Outcome unknown, last known progress and “Last seen at %s” where available. No assumed end time, elapsed, operator, or imported outside run. |
| History off / write failure | Explain why there is no retained last job. Report a save failure once, apart from the real device result. For missing bytes, retain metadata and state the limitation. A read failure offers Retry and never renders a false empty history. Browser site-data removal can erase local history. With history off, an empty list (Work Manager or History tab) offers **Finished jobs to keep** (Preferences) in place of “Jobs appear here after you send them.” (2026-12-11). |
| Desktop / narrow web | Use the same actions. At 375 px stack name, machine, time and result, then Details. Make all labels, layer names and actions available by touch. Short screens scroll inside the dialog. The Dashboard's History tab drops the machine column, keeps its toolbar in place and scrolls the list under a sticky column header inside the fixed-height Dashboard; at ≤ 480 px its tab icon hides like the others, and at 375 px the four tabs (Job, File, Camera, History) take an estimated 190–200 of the 327 px tab bar in English and zh-TW (not yet checked on screen; antd's overflow menu is the fallback). |
| Keyboard / screen reader | Name the caret Job actions. Arrow keys move in its menu. Focus the preview heading on open. Tab reaches filters, expandable rows and named actions. Enter/Space activate buttons. Announce meaningful status changes once, never every tick. Trap focus in the topmost dialog. Escape cancels it, and closing preview restores the selected row or trigger. Focus Cancel in a delete confirmation. The Work Manager focuses its heading on open; the History tab leaves the focus on the tab the user chose. Back from Details returns to the row that opened them in the same list, also with the Work Manager open over the History tab. |

Use existing app labels where indicated. Dates, units and counts use locale formatting. The two scope strings vary between Electron and browser. History result labels below map to the parent's persisted states in §8.2.

| English | Traditional Chinese |
|---|---|
| Prepare Job File / Start Job | 準備工作檔／開始工作 |
| Work Manager… / Job actions / Job history | 工作管理員…／工作選項／工作紀錄 |
| History (the Dashboard tab) | 歷史紀錄 |
| Resend last job… / Resend… / Resend job | 重送上一個工作…／重送…／重送工作 |
| Cancel / Retry / Close / Back / Details | 取消／重試／關閉／返回／詳細資料 |
| Machine / All machines / Job / Layers | 機器／所有機器／工作／圖層 |
| Saved on this computer / Saved in this browser | 儲存在這台電腦／儲存在此瀏覽器 |
| Attempted / Sent / Started / Ended / Elapsed / Estimated / Result | 嘗試送出時間／送出時間／開始時間／結束時間／經過時間／預估時間／結果 |
| Sending / Running / Paused / Completed / Stopped / Failed | 傳送中／工作中／已暫停／已完成／已停止／失敗 |
| Outcome unknown / Last seen at %s / Unknown | 結果不明／最後觀測時間：%s／不明 |
| %s run / %s runs · %s layer / %s layers | %s 次工作 · %s 個圖層 |
| No jobs sent from this computer yet. / No jobs sent from this browser yet. | 尚未從這台電腦送出工作。／尚未從此瀏覽器送出工作。 |
| No jobs for this machine. / Loading history… / Loading saved job… | 此機器沒有工作紀錄。／正在載入工作紀錄…／正在載入已儲存的工作… |
| Jobs appear here after you send them. / The last job is no longer in history. | 送出工作後，即可在此查看紀錄。／上一個工作的紀錄已移除。 |
| Preview unavailable / Couldn’t load job history. | 無法取得預覽圖／無法載入工作紀錄。 |
| Same position and settings as the saved job. | 將使用已儲存工作的位置與設定。 |
| Check the material and clear the work area before starting. | 開始前請確認材料並清空工作區。 |
| This repeats the saved variable text. / Remaining path only / Machine file | 將重複使用已儲存的可變文字。／僅剩餘路徑／機器上的檔案 |
| Connect %s to resend this job. / %s is busy. Try again when it is idle. | 請連線至「%s」以重送工作。／「%s」忙碌中，請在機器閒置時重試。 |
| The saved job file is unavailable. / The machine setup has changed. | 無法取得已儲存的工作檔。／機器設定已變更。 |
| Open the original design to prepare this job again. | 請開啟原始設計檔以重新準備這項工作。 |
| Couldn’t save this job to history. / History is off. | 無法儲存這筆工作紀錄。／工作紀錄已關閉。 |
| Finished jobs to keep / Delete from history… / Delete | 保留的已結束工作數／從工作紀錄刪除…／刪除 |
| Delete “%s” from history? / Delete %s finished jobs? | 要從工作紀錄刪除「%s」嗎？／要刪除 %s 筆已結束的工作嗎？ |
| Their saved files will also be removed from this device. | 儲存在此裝置的對應工作檔也會一併移除。 |

## 8. Data contracts

### 8.1 What this slice keeps from a send

Use parent §6.1 **WorkItem (new entity)** and §9 **Detailed requirements** (§9.1 Capture & persistence, §9.5 Re-send & framing and §9.6 Status & disconnect). One versioned item per send. Keep the parent ID, host prefix, machine snapshot, times, layer signature and status history. These deltas make a receipt usable on existing firmware.

| Addition or narrowing | Contract |
|---|---|
| Intent and lineage | Reserve a host-prefixed UUID before dispatch. Reuse it on persistence retry. Each intentional resend gets a fresh ID and `parentRunId`. Keep parent origins for Go, Monitor and resend. Extend `origin` with API for Easy starts. Use a separate source kind for machine file, partial path or restart. Local machine identity is confirmed serial or stable UUID, never name/IP. Snapshot an allowlist of fields, excluding credentials in IDeviceInfo. |
| Prepared snapshot | Bind source identity, display name, actually processed layers, thumbnail, estimate, transport and requirements to the prepared job. Resolve the **final bytes** at Start. Save a durable blob reference, digest and byte length, and preserve only a thumbnail representative of that output. Never persist an object URL or claim that a variable-text placeholder shows the final value. |
| Evidence of sending | Positive transport acceptance or a fresh locally attributable running transition publishes the candidate. Distinguish attempted, accepted/sent, started and ended times (UTC instants). A start acknowledgement can establish both sent and started only when its semantics establish both. A rejected pre-acceptance attempt drops staging. A timeout after dispatch gives an unknown receipt, with attempt time and no invented sent time. |
| Missing values | Allow absent final blob, image, metadata or estimate on legitimate sends. Record replay availability and a reason. Only exact, integrity-checked bytes plus verifiable requirements are replayable. A machine-file path, even at the same serial, is insufficient. A restart can share assets only when bound to the same immutable job. |
| What never enters the index | Preparing, cancelling, exporting to disk, file upload without Start, calibration, framing, machine-panel runs and resume. A new observed local production restart does enter it. Ordinary Go, bound files, remaining-path starts and Easy API use the same arbitration, even if one source supplies metadata only. |

### 8.2 Attribution, status and concurrency

Use parent §6.2 **Status lifecycle (mapped from DeviceConstants.status)**, §7.3 **Multi-tab synchronization** and §7.5 **Disconnect handling**. This slice creates no Queued items. Stage Sending privately until there is evidence of dispatch. Keep meaningful transitions once per ID/revision. Running ⇄ Paused includes start/resume and error-pause transitions as mapped by the parent.

- Persist **Completed**, **Aborted**, **Failed**, **Disconnected**. Show **Stopped** for a confirmed Aborted, **Outcome unknown** for Disconnected or ambiguous delivery (distinguished by reason). An issued Stop, a Monitor UI flag or a cached device status does not establish a terminal result. A failure requires a terminal error attributable to this run. A recoverable pause retains its run.
- Bind one observer to the actual target and accepted local start. Close of Dashboard can leave fresh discovery observing the run. On reconnect or owner change, require evidence of the same live run. A repeated name, optional session by itself, unidentified IDLE or expired device history proves nothing. Preserve last known time/progress. Terminal evidence outranks stale polls.
- Serialize launch per physical machine across local tabs, including simultaneous attempts through different entry points. Recheck target/state under the lease immediately before the side effect. Separate observation from control. Never take over a foreign controller or resend after a lease timeout. A new owner can observe only a proven continuation.
- A recovery journal records attempted dispatch before the external side effect. If recovery cannot tell whether bytes left, retain uncertainty and require a fresh operator action. A crash before dispatch staging is armed can discard the candidate. History write failure does not prevent an ordinary canvas send. Loss of coordination on a historical resend leaves Start unavailable until a single launch can be guaranteed.
- Emit attributable new-run, samples and terminal independently of retention. [Maintenance Phase 2](maintenance-checklist-phase-2.md) can consume them. Its running seconds exclude pauses, while history's elapsed duration includes them.

### 8.3 Storage and retention deltas

Parent §6.4 **Storage & retention preference**, §8 **Local storage & retention** (R-Store-1–5) and §9.7 **Multi-tab** own the limit, eviction order and shared view. Use a single desktop main-process writer with an index and staged blob files under userData. Publish all references together. On web, store index and blobs in IndexedDB transactions. Broadcast committed ID/revision invalidations via IPC or BroadcastChannel. Refresh missed invalidations on focus. Never broadcast job binaries.

Protect active and future queued items, including through zero-limit transitions. Evict the oldest finished items, with immutable ID as tie-break. Reclaim only unreferenced assets after recovery, including when two resends share bytes. Keep a per-machine pointer to the last attempted/accepted dispatch in order. If its record is removed, mark the shortcut unavailable without retaining its name or payload. Delete that pointer when history is turned off. A failed blob write may still yield a metadata-only receipt. An unavailable store must not imply a durable save.

**As built (2026-12-10).** Both builds use one IndexedDB database, `beam-studio-job-history` (`helpers/job-history/backend.ts`), with stores `records`, `assets` (blobs by SHA-256 digest), `pointers` (machine serial, else UUID → run ID) and `meta` (the 4-character host tag). Every write is one transaction, so a record, its files and its pointer publish together. The desktop app has no main-process writer: its tabs share one renderer session, so they share the database (stored under the Chromium profile in userData), and IndexedDB serializes their transactions. Invalidations cross tabs on the `beam-studio-job-history` BroadcastChannel (no record or job binary is ever posted) and are caught up on window focus. Launch serialization and "who follows this run" use the Web Locks API (`job-history-launch:<uuid>`, `job-history-launch:<serial>`, `job-history-observe:<id>`); without it, one tab still never launches twice and recovery waits 10 minutes before taking a silent run as orphaned. Without IndexedDB nothing claims a save: the list says it couldn't load and the first send says once that it couldn't be saved. Large-raster storage, quota limits per browser and cold-open timing were not measured.

### 8.4 Handoff to the two queue phases

| Owner / phase | Required boundary |
|---|---|
| **Beam Studio, later app-held queue** | Parent §7.1 **Where the queue lives**, §7.2 **Advance = manual (v1)** and §9.3 **Queue** own J6. Store prepared jobs per physical machine, manually release through existing single-job transports, preserve order across restart and keep ownership single-tab. Neither a firmware change nor a new fluxghost command is required. The full manager owns the later Tasks pane, queue actions, tags, stored framing and Promark cache parity. |
| **Firmware, later machine-held queue** | Parent §7.6.1 **The minimal firmware queue contract** and firmware §5 **On-device data model**, §6 **Interface (operations + report)**, §7 **Behavior / state machine** and §8 **Versioning & compatibility** own J7. Advertise compatible `task_queue_v1`, persist ordered payloads and bounded results by opaque client ID, move queued → current → history atomically, serialize panel/app starts, expose panel count and manual Start next. |
| **fluxghost and underlying device client** | Forward the negotiated capability, authenticated `queue.push` with bytes (idempotent by ID), `queue.list` returning current/items/history/rev, `queue.remove`, `queue.reorder` and `queue.start`. Preserve opaque IDs, `current_task_id`, revision, order, result and timestamps end to end. Distinguish `ERR_FULL`, `ERR_ID`, `ERR_RUNNING`, `ERR_NOT_FOUND` and `ERR_BUSY`. Firmware §6 defines operations and errors. Wire names and binary framing are proposals pending external verification. A participating Swiftray path needs equivalent support before its capability is enabled. |
| **Beam Studio reconciliation** | Parent §7.6.2 **Division of labor & reconciliation**, §7.6.3 **Multi-host with the contract** and §7.6.4 **Fallback when the contract is absent**. List by ID after reconnect, revision change/reset or lost push/start response before retrying. Keep capacity-refused work locally. Unknown or missing capability selects the local tier per machine. An acknowledged machine-held job cannot also dispatch locally while its outcome is uncertain. Foreign IDs stay read-only. Firmware §11 **Rollout** owns the F1/F2 split. |

## 9. Performance / packaging

Open the shell from the metadata index, load thumbnails on demand, and read a job blob only when the operator asks to preview/replay it. Page or virtualize up to the parent's 1000-row maximum. Bound staging and revoke temporary object URLs. Measure cold open, large raster storage, peak renderer memory, added send latency and browser quota failure on both adapters. No benchmark or hardware timing is claimed here.

## 10. Rollout

1. **1a — repeat the last send.** Ship the writer, accepted-send capture, verified normal blob replay from both entry points, latest-run details/delete, cap/off controls, concurrency and failure feedback together. A shop can already repeat yesterday's ordinary job. Unsupported inputs can produce explained metadata-only receipts. *Built 2026-12-10* (desktop and web): Prepare Job File ▾ and Dashboard → Resend last job…; the preview is a dialog over the canvas or the Dashboard, and a started run shows in its machine's Dashboard.
2. **1b — browse prior sends.** Ship the machine and all-machine lists, layer groups, detailed timestamps/outcomes and offline browsing. Enable additional variable-text and remaining-path replay only where end-to-end fidelity has been demonstrated. Verify J1–J5 before declaring the local slice complete. *Built 2026-12-10*: File → Work Manager…, Dashboard → Job history, Prepare Job File ▾ → Job history. *2026-12-11*: Dashboard → Job history became the Dashboard's History tab. Variable-text replay is on (the exact baked bytes); remaining-path replay stays off. J1–J5 are covered by unit specs only; no machine was available.
3. **Later phases.** Validate demand with batch operators, then deliver the parent app-held queue (J6). Enable machine queueing only after firmware F1, bridge verification and mixed-fleet testing (J7). Both extensions read the same IDs and records. No queue controls appear in 1a/1b.

## 11. Open decisions

Recommendations drive the acceptance criteria. Parent §14 **Resolved decisions / open questions** retains ownership of the full-manager decisions.

1. ~~**Retention and privacy (parent O1/O4).** Parent D4 specifies 30 (0–1000). 51-13 suggests 50. Parent O1 recommends a lightweight name/result log at zero. This slice recommends 30 across machines and **complete removal of finished rows at zero**, plus individual delete, without a per-send confidential flag in the first release. Decide before capture ships: history already saved cannot be retroactively made private by changing copy.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet. At 0 nothing is captured at all, not even a staged row.
2. ~~**Target and confirmation (parent O3, R13–14).** Parent defaults to the original machine, blocks a different model and weighs immediate send against Monitor preview. Recommend **preview, explicit Start and original physical machine only**, including across same-model devices. Deferral affects which setup data must be captured and the repeat flow operators learn.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet. The preview is its own dialog in the Dashboard's style (not the Dashboard's Job tab); after Start the run shows in that machine's Dashboard. Captured setup: model, firmware version and, on Promark, the lens values; a change in any blocks Start. Curve engraving, rotary and remaining-path jobs are recorded but never replayed.
3. ~~**Result names and evidence.** Parent §6.2 uses **Aborted** (including user Stop) and **Disconnected**, and §7.5 allows best-effort reconciliation. The revised language uses **Stopped** and **Outcome unknown**. Recommend keeping the parent's persisted names, translating them as above, and requiring affirmative evidence for abort/completion. A click or unbound IDLE is insufficient. Decide before schema and reporting ship to avoid reclassifying historical runs.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet. A result counts only after the same source (Dashboard report or discovery) saw the run active; 60 s without an answer, an idle machine or another session gives Outcome unknown, which nothing later resolves. Failed = ALARM/FATAL seen on the run, then ABORTED.
4. ~~**What qualifies for a row.** Parent §6.1 and R1–2 require full FCode, thumbnail, estimate and metadata, using the preview handoff. Recommend accepting metadata-only receipts where those fields are unavailable, capturing at actual dispatch, and keeping ambiguous attempts separately labeled. Require final bytes for replay. Parent R24 folds the Promark cache into history. Recommend deferring replacement until previews that never ran, variable text and retention zero retain parity. Deciding later loses evidence from earlier runs.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet. The Promark cache is untouched. A lost answer (TIMEOUT, dropped connection) after dispatch is kept as Outcome unknown, any other failure as a refusal (no row). A variable-text run keeps no thumbnail (it would show placeholders).
5. ~~**Grouping without identity.** Parent §6.1/§13 allows a filename fallback even if unrelated jobs group together. Recommend separate rows until a stable source key or explicit resend lineage proves a match. Defer this choice and existing groups may appear to refer to another design.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet. Source key = saved file path or cloud file ID.
6. ~~**Local durability and deletion.** Parent §7.3 permits web in-memory plus broadcast, while §9.1 expects survival after restart. Parent R-Store-4 confirms drops above an unspecified N. Recommend durable IndexedDB and confirmation for **any** manual reduction that evicts rows. Automatic rolling-cap eviction needs no prompt. Changing later cannot recover lost browser history or deleted files.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet. IndexedDB is used on desktop as well (§8.3), in place of the main-process writer.
7. ~~**Release boundary and ownership.** Parent §5.1/§5.4, D3/D5/D7 and R15 include a launcher/shortcut, Tasks pane, full manager and stored framing. Parent §7.3 proposes reselecting for handoff. Recommend the job-actions disclosure and filtered list first, with historical framing and richer management deferred, and handoff only on proven continuity. Changing the order delays usable resend or creates an unsafe assumption about the open canvas.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet. No hand-off is attempted: the tab that started a run follows it (Dashboard reports, then discovery); when that tab closes, the run becomes Outcome unknown. The ▾ is hidden on phones, which reach the same list from File → Work Manager… and the Dashboard.
8. **Later queues (parent O2/O7/O8).** Not built (J6/J7 are later phases). Recommend per-machine manual queues over an any-available pool. Enable machine sync by default only on an advertised, verified transport, with a visible opt-out. F1 should deliver five operations, panel Start next and ID/revision reporting. Leave fetch, rich panel and auto-advance for the firmware follow-up. These decisions can wait for the hardware pilot without changing local history. Expanding F1 changes protocol and interoperability testing.

9. ~~**Where a machine's history lives in the Dashboard.** It opened from a Job history button in the Dashboard's top-right corner, beside Resend last job…, as a second dialog over the Dashboard.~~ Decided 2026-12-11 (product owner: 「儀表板工作紀錄入口可以改成歷史紀錄（History），可以收在 Tab 裡而不是額外右上角按鈕」): a **History** / 「歷史紀錄」 tab after Job, File and Camera, on every model; the corner button is gone. The tab is fixed to the Dashboard's machine and links to the Work Manager for all machines. File → Work Manager… and Prepare Job File ▾ → Job history keep opening the Work Manager, which works offline without connecting; with that machine's Dashboard open, the ▾ item selects its History tab instead. Inside the tab the feature keeps its name 工作紀錄 / job history (empty, loading and failure lines, delete confirmations), as English says "History" on the tab and "job history" in its text.
10. **Resend last job… in the Dashboard header.** It stays in the header, reachable from every tab (including a completed Job tab), as the only header action. It could move into the History tab's toolbar to leave the header to the machine name and status; Resend… on the newest row already does nearly the same. Awaiting the product owner.

## 12. Risks & follow-ups

- Legacy reports may miss very short jobs, reuse sessions or lose continuity across disconnects. Test with actual machines before enabling replay for each job/setup combination. Physical lens compatibility, positioning after setup changes and report timing were not verified here.
- A shared device retains artwork-derived data locally. In a shop/classroom pilot, ask an operator to find the right layer variant, explain an unknown result, repeat the intended job and remove its saved files. The audit supplies no verified repeat frequency, storage budget, operator study or current competitive comparison.
- Backend queue commands, device capacities, recovery after power loss and bridge framing were checked against the two repository PRDs only. Treat them as external deliverables. Rollover in a bounded machine history can leave the outcome unknown even on a capable machine.

## 13. Test plan

For concurrent launches, delay history writes, verification and control tasks in `helpers/api/beam-easy-api.spec.ts`, `helpers/job-history/resend.spec.ts`, `app/contexts/MonitorContext.spec.tsx` and `helpers/device-master.spec.ts`. Check the uploaded Blob by identity, the target of run events, the order of control calls and the absence of any private or published run for a cancelled attempt.

For pending Dashboard actions, run `MonitorContext.spec.tsx` with the real File and Job tabs and mocked device transport. Delay history, change the preview, close the dialog, replace a control connection, and exercise empty files, failed reads and rejected uploads. Run `device-master.spec.ts` for cancellation between select and start and socket ownership, and `MonitorCamera.spec.tsx` for unmount and retry. Run `export-funcs.spec.ts` and `helpers/job-history/capture.spec.ts` for the rotary snapshot and unavailable replay when source is missing.

| Criteria | Verification |
|---|---|
| J1–J2 | Unit specs: `helpers/job-history/resend.spec.ts`, `capture.spec.ts`, `assets.spec.ts`, `locks.spec.ts`, `app/components/JobHistory/ResendPreview.spec.tsx`, `show.spec.ts`, `entryPoints.spec.tsx`. Still by hand on machines: Compare the digest and actual uploaded bytes before/after closing the source. Try both entrances, a blank document, two same-name devices, busy/blocked/offline, changed lens/origin/firmware and double-click/two-tab Start. Cancel causes zero machine writes. No variable text is rebuilt or advanced. Check that normal F2, hardware Start and ordinary framing still work. |
| J3–J4 | Unit specs: `app/components/JobHistory/JobHistoryPanel.spec.tsx` (History tab), `open.spec.ts`, `app/components/monitor/Monitor.spec.tsx`, `MonitorFrame.spec.tsx`, `MaintenanceReminder.spec.tsx`, `app/contexts/MonitorContext.spec.tsx` (History tab block), `helpers/job-history/observer.spec.ts`, `recovery.spec.ts`, `grouping.spec.ts`, `preparedJob.spec.ts`, `capture.spec.ts`, `app/contexts/MonitorContext.spec.tsx` (job history block), `helpers/api/beam-easy-api.spec.ts`, `app/actions/beambox/export-funcs.spec.ts`, `JobHistory/JobHistoryDialog.spec.tsx`. Still by hand on machines: Exercise full and partial paths (sliced and converted), bound machine files, Easy API, restart/resume, export-only, pre-acceptance rejection, ambiguous dispatch, pause/error/fatal and late terminal reports. Compare groups and per-run times in two tabs. Verify disconnected and unknown evidence, notification cleanup and independent maintenance counting. History tab by eye: tab order and icon at desktop width and 375 px (icons hide at ≤ 480 px), the list scrolling under its sticky header in the fixed-height Dashboard, a run starting and finishing while History is selected, Resend… from the tab then Start (Job tab comes forward), Work Manager… link over the Dashboard. |
| J5 | Unit specs: `helpers/job-history/repository.spec.ts`, `useJobHistoryStore.spec.ts`, `JobHistory/actions.spec.ts`, `ConfirmDelete.spec.tsx`, `RetentionSetting.spec.tsx`, `JobHistoryDialog.spec.tsx`, `settings/modal/SettingsModal.spec.tsx`, `TopBar/useMenuData.fileMenu.spec.ts`, `apps/app/src/node/menu/fileMenu.spec.ts`. Still by hand: Race simultaneous finishes, delete, cap changes and eviction during preview. Kill/reopen at each dispatch and persistence boundary. Test quota denial, missing blob, reload offline, full reset, 30 → 1 → 0 and increase from zero. Verify accessibility, keyboard focus return and English/zh-TW copy at 375 px and desktop width. |
| J6 · deferred | Test parent Tier 1 on existing firmware with two tabs/machines, reorder, close/reopen, busy release and lost connection. Confirm one operator-initiated release and no automatic dispatch. |
| J7 · deferred | Use firmware §10 **Acceptance criteria**, §8's old/new client × firmware matrix, two hosts, same-name repeats, capacity/full, lost acknowledgements, concurrent panel/app Start, reboot, rev reset and history expiry. Verify supported bridges preserve IDs/errors and pass the fluxghost WebSocket smoke suite when that repository changes. |
