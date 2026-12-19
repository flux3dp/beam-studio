# PRD: Maintenance Checklist Phase 2 — reminders after observed use

| | |
|---|---|
| **Status** | Partly implemented on branch simon, 2026-12-10 — awaiting product-owner review. Built: 2a (attribution, job/day counts, v2 migration, usage rows, print, badge) and 2b (observed running time, coverage, usage summary, job-end card, daily suppression, preference), plus the 2c hour-limit mechanism with a test fixture. 2026-12-11: the badge moved from the separate top-bar maintenance button to the machine button and its menu ([parent D13](maintenance-checklist.md)). Missing: FLUX-service-approved hour limits (none shipped), the "Loading usage…"/"Couldn't load usage." states (§7.2), and the hardware measurements of §9. All 23 language files now include `maintenance_usage`. See §10. |
| **Author** | Product design (Codex, UI/UX designer role) |
| **Created** | 2026-12-10 |
| **Target product** | Beam Studio Electron, web and mobile web |
| **Owner area** | Machine workflows, Dashboard and Maintenance Checklist |
| **Related code** | `packages/core/src/web/helpers/maintenance/` (`records.ts`, `usageRecord.ts`, `runTracker.ts`, `usageStore.ts`, `usageTracker.ts`, `dueStatus.ts`, `essentialCounts.ts`), `packages/core/src/web/app/constants/maintenance/`, `packages/core/src/web/app/components/dialogs/MaintenanceChecklist/` (`components/UsageSummary.tsx`, `components/Footer.tsx`, `components/TaskRow.tsx`, `utils/formatUsage.ts`), `packages/core/src/web/app/components/monitor/MaintenanceReminder.tsx`, `packages/core/src/web/app/contexts/MonitorContext.tsx`, `packages/core/src/web/app/components/beambox/TopBar/SelectMachineButton.tsx` and `packages/core/src/web/helpers/maintenance/useHasOverdueEssential.ts` (the badge; `TopBar/MaintenanceButton.tsx` until 2026-12-11), `packages/core/src/web/helpers/api/beam-easy-api.ts`; i18n: `maintenance_usage` namespace |
| **Source finding** | [81-15(b), Missing features and opportunities](../../uiux_analytics/81-missing-features-and-opportunities.md) · [Audit disposition](../../uiux_analytics/00-all-findings.md) |
| **Companion PRD** | [Digital Maintenance Checklist](maintenance-checklist.md) — parent specification and record of Phase 1 delivery. [Job history and resend](job-history-and-resend.md) can consume the same attributed run events independently. |
| **External repos** | Phase 2 uses reports already delivered to Beam Studio. A lifetime meter would require a separate firmware and fluxghost contract. |

## 1. Summary

After the first cut since a Beambox II owner cleaned the honeycomb, its checklist should say that cleaning is due again. The finished job offers a way to record the cleaning while the operator is at the machine. Twelve jobs on the same day can make the row due twelve times, but prompt the operator at most once.

Count locally confirmed completions, distinct operating days and observed running time. The first release can use the catalog's existing per-operation tasks. An interval in running hours requires a published service decision for that model and task. The draft's recommendations that differ from the parent are pending in §11.

## 2. Background & current state

Code paths in the body start at `packages/core/src/web/` unless prefixed with `apps/`. References to the parent name its section number and title. Line numbers in this section describe the Phase 1 code at `d970c46b9`, before this work changed those files.

| Question | Evidence in this branch |
|---|---|
| What shipped? | Parent §12 **Rollout** records Phase 1 in #931 (`d68906db8`). The model/language resolver in `app/constants/maintenance/index.ts:18–49` projects the catalog into rows. In `tasks.ts:87–131`, seven models use per-operation chassis and honeycomb cleaning. Ador chassis has a two-week interval. The shipped record IDs here are `chassis` and `honeycomb`. |
| What does “use” mean today? | `app/actions/beambox/beambox-init.ts:83` registers `helpers/maintenance/usageTracker.ts:14–20`. A JobStarted event stamps `lastUsedAt` only for an existing key. `records.ts:21–46,85–119` stores service records and a timestamp. It has no completion or duration counter. |
| When is a cleaning row red? | After a recorded cleaning, `dueStatus.ts:48–95` checks for a later start and compares the cleaning date plus the proxy interval to today. Several starts in one afternoon still have a single timestamp. Before the first mark, the row is neutral. `essentialCounts.ts:15–30` derives the counts used by the badge and health ring. |
| Which events are trustworthy? | In `app/contexts/MonitorContext.tsx:1027–1157` the new upload, machine-file start, restart and resume branches converge on JobStarted. `helpers/api/beam-easy-api.ts:57–72,84–100,193–216` also emits a start and observes completion in discovery. Selecting an already-running device can set its working flag. Neither event alone identifies a locally completed operation. |
| Is running time already measured? | Monitor asks for a report every 1.5 s while mounted (`MonitorContext.tsx:332–340,389–460`). `interfaces/IDevice.d.ts:36–47` declares status, progress and an optional session. It supplies no cumulative laser-on time. `helpers/device-master.ts:116–174` formats notification elapsed time from a wall-clock start in `helpers/device/jobRunInfo.ts`, which can include pauses. |
| What moved since the audit? | The local storage note in `MaintenanceChecklist/components/Header.tsx` landed for 52-5 (`b56ff98c8`). The 81-15(b) index row has an empty Commit cell. Its P2, confidence 60, cost M are audit assessments. Neither the audit nor the catalog establishes an approved hours-to-service value. |

Finding 81-15(b) correctly identifies the missing hours and job-end reminder. The related [machine-menu audit](../../uiux_analytics/52-machine-menu-and-maintenance.md) describes the cadence as calendar-only. The start gate above already existed at audit revision `658e08fc0`: an idle machine can stay current past its one-day proxy if it has had no later start.

## 3. Goals & non-goals

- Let an operator tell which machine and task need service, why the row is due, and what changed after recording service.
- Make missed observations visible. Keep service usable on a shared computer, signed out and with Dashboard closed.
- Leave startup, pre-send safety checks, service procedures, consumable sales and fleet history outside this phase. This reminder is optional and never a condition for starting another job. The parent owns the shipped checklist and manual record workflow.

## 4. Scenarios

1. **Between sheets.** A Beambox II shop owner cleans the honeycomb between two coaster batches. The chassis still needs attention. The owner wants to keep cutting without a prompt after every sheet.
2. **Between classes.** A teacher runs a beamo for ten minutes, pauses it over lunch, then finishes the last five minutes. A second run is stopped. Which time counts toward service?
3. **After an upgrade.** A lab has five logged services, an outstanding inspection failure and two machines named “Lab”. Two operators use different tabs to log work.
4. **Away from the bench.** A signed-out operator opens the checklist on a narrow tablet, reviews yesterday's records, and turns off reminders for this browser.

## 5. Acceptance criteria

| ID / scenario | Entry and steps | Observable result and edges |
|---|---|---|
| M1 · Between sheets | In a Beambox II checklist mark both cleaning tasks Done. Leave the machine unused for two days. Start, pause, resume and complete one production job with its Dashboard open. Dismiss the card and finish two more. | Waiting, Start and Resume leave the two rows current. The first completion makes both overdue, labels the reason and shows one card naming the machine. After three completions the totals read three jobs and one operating day. Only one card appeared. |
| M2 · Between sheets | Open the card, mark only Honeycomb Table Cleaning Done, then close the checklist. Inspect the badge on the top bar's machine button and finish another job that day. Repeat across midnight, keeping unrelated essentials current. | Honeycomb clears immediately, chassis stays due and the badge stays on. The next completion makes honeycomb due again. A run crossing midnight counts once on its completion date and can show the first card of that day. Opening or dismissing adds no service history. |
| M3 · Between classes | Run the 10-minute / 30-minute pause / 5-minute sequence with continuous reports. Then exercise Stop, restart, a failed upload, a connection gap, duplicate completions, and a job begun at the panel. | The first job contributes 15 minutes within one sampling interval at each boundary, one completion and one day. Restart can produce a second operation. Stop, failure and the panel-only run add zero completions. Only known running intervals from an attributable interrupted run count. The gap is labeled. |
| M4 · Between classes | In a test build give a serviced task “2 observed hours or 14 days”. Inspect at 1:59, at 2:00, with day 14 first, and with both limits reached. Mark Done during an active run. | The row is due soon at 1:59 and overdue at 2:00, or on day 14 if earlier. Both reasons can be read when both apply. Marking starts fresh task baselines. Machine totals and other rows keep their values. The test interval never enters the production catalog. |
| M5 · After an upgrade | Open a Phase 1 record with a prior start, due cleaning, material, five service entries, and a failed inspection. Reopen twice, complete a job with the checklist closed, then race Done and a material edit from different tabs. Select the other “Lab”. | Prior severity and history survive. Past starts add zero jobs/hours. Each new change appears once in both tabs for the right physical machine. The other “Lab” receives none. Opening the app shows no service prompt. |
| M6 · Away from the bench | At 375 px, signed out, select a known offline machine and a bare model. Disable reminders, reconnect and finish a job. Turn reminders on again and finish an eligible job next day. Try with storage unavailable. | Saved totals remain readable offline. The model offers a schedule and connection hint. With reminders off, the rows and badge update. Re-enabling applies to future completions. A failed usage write shows inline feedback and leaves the machine result visible. Keyboard users can reach both card actions and return from the checklist. |

## 6. Must not change

Each row identifies a caller of a proposed integration. Short checklist filenames below belong to `app/components/dialogs/MaintenanceChecklist/` (view components under `components/`). Parent §8 **Detailed requirements** is the regression reference for the dialog.

| Existing caller → shared boundary | Behaviour to preserve |
|---|---|
| `beambox-init.ts` → `registerMaintenanceUsageTracker` | Register once per editor lifetime, independent of opening the checklist. It now also upgrades stored records once and adds one discovery listener. |
| `helpers/api/discover.ts` → `discoverManager.register` listeners | The new read-only `maintenance-usage` listener receives the same lists; `device-master` and `easy-manipulator` keep theirs. |
| `MonitorControl.tsx` → `MonitorContext.onPlay` | Play runs the bound target. Resume continues it. A quiet pause retains confirmed Stop, a running job retains immediate Stop. |
| `MonitorContext.componentDidUpdate` → `onPlay` | The existing auto-start is consumed once when idle. A failed counter write cannot retry a machine command. |
| `MonitorContext.processReport` → retry callback | Quit/retry after abort and resume after error-pause keep their different meanings. |
| `app/actions/monitor-controller.tsx` → `MonitorContextProvider` | Opening an outside job displays its live state even without a local run ID. |
| `apps/app/src/loader.ts` → `helpers/api/beam-easy-api.ts` | Easy start retains progress and boolean/error behaviour. DONE still precedes quit. |
| `usageTracker.ts` → `DeviceOperationEvents.JobStarted` / `records.ts` | Preserve the device argument and old-key compatibility. The new counter consumes separately attributed events. |
| Discovery in `device-master.ts` → `jobRunInfo.ts` | Existing native/browser notifications retain permission, file name, elapsed time and cleanup after completion/abort. Paused-error notifications still work. |
| `useMaintenanceActions.markTask` → `records.markTaskDone` | One date, result, optional account attribution and one newest-first log entry per mark. A fail keeps its warning. The mark now also restarts that task's usage baselines, after `runTracker.checkpointBeforeService`. |
| `useMaintenanceActions.setMaterial` → `records.setPrimaryMaterial` | Persist material on the selected key and recompute its material-dependent cadence. |
| `MachineSelect.tsx` → records / `machineKeyOf` | Retain connected, saved and regional bare-model choices and the user's selection. No matching by nickname. |
| `app/constants/maintenance/index.ts` → `tasks.ts` and `types.ts` | Preserve catalog IDs, model filters, localized guide URLs, essential flags and area order. |
| `Body.tsx` → `statusOf` | Essential overdue first within each area. Never-serviced calendar and condition tasks keep their current semantics. |
| `TaskRow.tsx` → `nextDue` / `formatCadence` | Date and material controls still work on calendar rows. Show the event-based reason on usage rows. |
| `useMaintenanceActions.ts` → `nextDue` | The success toast includes a next date only when there is a clock-based date. |
| `essentialCounts.ts` → `statusOf` | Count a task once when both triggers fire. |
| `useMaintenanceData.ts` → schedule / records / `essentialCounts` | Health reports OK essentials divided by total essentials for the current selection. |
| `Header.tsx` → `useMaintenanceData` / `useAllClearEdge` | Preserve health ring, legend, local storage note and machine picker. |
| `Celebration.tsx` → `useAllClearEdge` | Celebrate a genuine transition on one machine. Switching to an already healthy machine stays quiet. |
| `HistoryModal.tsx` → `useMaintenanceData` | Only manual actions appear in service history. |
| ~~`MaintenanceButton.tsx`~~ `TopBar/SelectMachineButton.tsx` → `helpers/maintenance/useHasOverdueEssential.ts` → records / schedule / `essentialCounts` | The accessible overdue badge (on the machine button and its menu's Maintenance Checklist item) follows the top-bar selection, including when reminders are off and while the machine is offline. *(The separate button was removed on 2026-12-11.)* |
| `Footer.tsx` → `printChecklist.ts` | Print the selected model/machine and continue to offer History beside Print / PDF. |
| `printChecklist.ts` → `statusOf` / `nextDue` | Preserve escaped labels and calendar dates. Print the usage reason in place of a fabricated date. |
| Help in `menuActions.ts` → `showMaintenanceChecklist()` | Open with the usual default selection. |
| Machines in `menuDeviceActions.tsx` → same opener | Open the chosen machine's checklist. |
| ~~`MaintenanceButton.tsx`~~ The machine menu in `TopBar/SelectMachineButton.tsx` → same opener | Open the live selected machine's key. The reminder also uses the single-dialog registry. |
| `MaintenanceChecklist/index.tsx` → Header, Body, Footer | The usage summary and inline preference belong to the selected checklist. History retains its own dialog and Escape closes only the topmost surface. |
| `app/components/monitor/Monitor.tsx` → `MonitorTask.tsx` | Keep job controls, image, framing and NotificationOffer reachable on short screens. |
| `records.ts` → `app/stores/storageStore.ts` / `interfaces/IStorage.d.ts` | Existing readers can hydrate old records. Committed updates leave other machines and unrelated storage keys intact. New optional key `should_remind_maintenance`; `maintenance-records` entries gain optional `usage` fields only. |
| `apps/app/src/node/tabManager.ts` → storage listeners | Keep existing IPC key/value messages compatible. Only the maintenance writer orders maintenance mutations. |
| `apps/web/src/implementations/storage.ts` → `app/constants/storageConstants.ts` | The web key inventory still hydrates maintenance records and the new reminder preference for the current origin. |
| Automatic error reporting → `helpers/error-report/scrub.ts` | The maintenance record, including its added fields, stays excluded from automatic report dumps. |
| Checklist, Dashboard and print string consumers → `interfaces/ILang.ts` | Preserve shipped keys and substitution arguments. Supply new keys in every locale before release. |

## 7. Design

### 7.1 At the finished job

1. Commit an attributed completion and recompute that machine's essential tasks. Only an overdue essential with a fired **usage** trigger makes a card eligible. A calendar-only deadline or a migrated warning stays in the checklist and badge.
2. Show the card immediately below the result when the owning tab is showing that job. Keep the result and the machine controls in place. Use the first two eligible names in checklist order and append the remaining count. A pause, failure, unknown outcome or newly launched app has no card.
3. **Open checklist** passes the completed job's machine key, even if the top-bar selection has changed. If the target can no longer be resolved, keep the result open and show the connection hint. Never fall through to another machine's Done action. For matching labels, show the serial or UUID suffix beside the machine name. **Later** dismisses. Count the impression at visible presentation, across tabs, once per machine per operating day. A rerender or subsequent action cannot consume a second impression.
4. If Dashboard was closed or showing another pane, leave the badge available. Returning to the identified finished result on that operating day may show the card once. Never bring a window to the front for a reminder.

```text
Lab B — Completed
[Job]   [File]   [Camera]

Maintenance due on Lab B
Chassis Cleaning · Honeycomb Table Cleaning
[Open checklist]                              [Later]
```

### 7.2 Inside the checklist

Add the usage summary below the machine picker and the local preference beside the footer actions. Parent §5.2 **Main dialog (default state)**, §5.3 **Marking done — feedback**, and §5.5 **Switching machines** specify the surrounding dialog. The added information follows the selected machine, including an offline selection.

```text
Maintenance Checklist                 Machine [Lab B v]
Essential health 4/6
Observed on this computer · Since Dec 10
3 completed jobs · 1 operating day · 15 min running

Working Area
Chassis Cleaning          Each operation · Due since Dec 10   [Done]
Honeycomb Table Cleaning  Each operation · Due since Dec 10   [Done]

[x] Show maintenance reminders after jobs
[History]                                             [Print / PDF]
```

| State | Presentation |
|---|---|
| Known key, no observations | Show the empty text below. Do not show “0 hours” as the machine's lifetime usage. |
| No device, bare model, unknown schedule | Use parent §5.4 **States**. For a bare model show the connection hint in the summary. Keep existing model-keyed manual entries independent from physical-machine totals. |
| Loading / offline | Keep the selected name in place while reading. Once loaded, show the last committed totals and tracking start date, including offline. On a read error, show “Couldn’t load usage.” and Retry. Never briefly show all-clear while loading. |
| Interrupted coverage / storage failure | Add the partial-coverage line below totals. If a write fails, show a single save error in the result or checklist. Keep the previous committed values, allow independent service actions, retry the same mutation ID. |
| Signed out / another computer | Use the current desktop or browser storage note. The preference applies to all machines in this profile and defaults on. Changing it has no effect on logging, the badge or OS notifications. |
| Phone / keyboard / screen reader | Stack totals and actions at 375 px. Announce result, then the card once in a polite live region. Keep focus on the current control. Tab reaches Open checklist and Later. Enter/Space activate. Escape closes the topmost dialog. Return to its trigger, or the Job tab if the card has gone. Expose due reasons as text. |

### 7.3 Copy

Use the shipped task names, action labels and units from `app/lang/en.ts` and `app/lang/zh-tw.ts` (`maintenance`). Format local dates, durations and plurals using the active locale. The card's reason may say “this job” only for the result that crossed the threshold.

| English | Traditional Chinese |
|---|---|
| Maintenance due on %s | 「%s」有到期的維護項目 |
| and %s more | 另有 %s 項 |
| Open checklist / Later | 開啟維護檢查表／稍後 |
| Show maintenance reminders after jobs | 工作結束後顯示維護提醒 |
| Observed on this computer / Observed in this browser | 此電腦觀測到的使用量／此瀏覽器觀測到的使用量 |
| Since %s | 自 %s 起 |
| %s completed job / %s completed jobs | 已完成 %s 項工作 |
| %s operating day / %s operating days | 使用天數：%s 天 |
| %s running | 運轉時間：%s |
| Due after this job / Due since %s / After the next completed job | 本次工作結束後到期／自 %s 起到期／下次工作完成後到期 |
| Due after %s running hours / Due by %s | 運轉達 %s 小時後到期／於 %s 到期 |
| Last service needs review | 請確認上次維護紀錄 |
| No jobs observed yet. | 尚無觀測到的工作。 |
| Connect this machine to track usage. | 請連線至此機器以追蹤使用量。 |
| Loading usage… | 正在載入使用量… |
| Couldn’t load usage. / Retry | 無法載入使用量。／重試 |
| Some running time could not be observed. | 部分運轉時間無法計入。 |
| Couldn’t save usage for this job. | 無法儲存本次工作的使用量。 |

## 8. Data contracts

### 8.1 Count only attributed work

| Observation | Phase 2 rule |
|---|---|
| New local production run | Allocate a run ID per accepted upload-and-start, bound machine-file start, restart or Easy API start. Bind machine key, owner, purpose and start evidence. Use a positive start response or fresh attributable transition. Passive selection, preview, export, upload alone, camera, calibration and framing contribute nothing. Omit runs of indeterminate purpose. |
| Pause/resume or a second observer | Keep the same ID. Only the owner credits an interval. Consume fresh Monitor reports or identifiable fresh discovery observations. Replaying a cached device list, re-rendering or reopening a modal produces no sample. No new polling or machine selection. |
| Two consecutive RUNNING samples | Add monotonic elapsed time only for the same uninterrupted run. Proposed maximum sample gap is 10 s. Break the interval on pause, startup, tool change, sleep, suspension, reconnect or change of observer. When report freshness or continuity is unknown, skip it and flag partial coverage. This measures observed machine motion/work cycles, with no claim to laser-on time. |
| Confirmed COMPLETED | Finalize once per run. Add one completed job, including when a short run has no measurable interval. Credit one operating day for the first confirmed completion on that date, even across midnight. Duplicate Monitor/discovery deliveries have no effect. |
| Aborted, fatal, vanished or app closed | Keep the positively observed seconds through the last committed checkpoint. Mark missing coverage when observation was lost. Add no completed job or day. A later unidentified IDLE/COMPLETED is insufficient. |
| Service during a run | Serialize the service with the counter. Checkpoint known running time at service, then take that task's baseline. If observations cannot place an interval on one side of the mark, skip that interval and flag the gap. |

### 8.2 When a task becomes due

Use parent §6.1 **Schedule definition (per model — the "easy way to describe the table")** for targeting and stable IDs. The following are the changes to parent §6.2 **Cadence (how "due" is computed)** and §6.3 **Status derivation**.

- For `per_operation`, compare completed jobs with the count at that task's last service (zero when never serviced since tracking began). A positive difference is overdue at the **first** such completion. Store that crossing time for “Due since”. More jobs do not move that date. Before first use show Never done or the saved service state. Once serviced, show “After the next completed job”. There is no amber period or predicted date.
- On an approved calendar/material task, resolve an optional positive `usageIntervalSeconds`. Count elapsed observed seconds above its service baseline. The first limit reached, calendar or hours, makes the task overdue. Hours are due soon at 85% and due at 100%. Keep the calendar window in `dueStatus.ts:39`, including its half-interval cap. When both fire show both reasons in details, hours first, and count one task.
- Activation on a previously serviced task captures the current total as the starting hour baseline. Until first service on a never-serviced hours task, show the existing calendar state and Done action. A service mark restarts both intervals for that task. Condition and Pass/Fail keep their existing rules. A partial run may cross an hour threshold. Show it on the checklist and consider it at the next confirmed completion.

### 8.3 Additive record and migration

Extend parent §6.4 **Stored record (per machine — local)** and §6.5 **Lifecycle rules** in the existing `maintenance-records[machineKey]`. Keep the shipped fields, task IDs and capped manual log in place. Use the actual catalog IDs when migrating, including IDs absent from the current schedule.

| New field or state | Meaning |
|---|---|
| Machine usage v2 | Schema version, tracking start (UTC instant), fixed IANA operating timezone from first observation, integer completed jobs, operating days and observed running seconds, partial-coverage flag, last counted completion day and last reminder day. Keep subsecond remainder while accumulating. Freeze the zone across laptop travel. |
| Task usage | Baseline of completed jobs and running seconds at service, optional hour-rule activation baseline, first trigger instant/reason since service and optional frozen legacy severity. Counters are absolute. Done updates only this task's baseline alongside its normal history entry. |
| Active run / revision | Keep bounded owner checkpoints with run ID, machine key, run sequence, cumulative credited seconds and last committed sequence. A terminal watermark rejects finalized or superseded sequences after retries or crashes. Serialize completion dates in observation order. Backward wall-clock movement cannot count an already passed day or re-enable its banner. |
| Reminder setting | Local boolean `should_remind_maintenance`, default true. Persist an impression atomically by machine/day on presentation. Job name, artwork and job-history retention have no place in this record. |

1. On first v2 use, upgrade a legacy record once. Preserve service dates/results, material, nickname, unknown task IDs and the five-entry histories. Evaluate the old per-operation proxy at upgrade **before** applying a new start. Freeze due soon/overdue as “Last service needs review” until a confirmed completion or explicit service. Preserve prior clean/neutral states until use. Retain `lastUsedAt` for compatibility. Never backfill jobs, hours or reminders from it.
2. With no record, first *confirmed use* can create a real-machine usage record (confirmed completion or first credited interval). A start, bare-model view or discovery alone cannot create an observed machine. If UUID was the only key and a serial later appears, keep records separate until the same live identity proves the association. Never sum potentially overlapping histories.
3. Order **all** per-machine mutations, including Phase 1 marks/material edits, run checkpoints and reminder claims. On Electron a single writer commits against the current revision. On web, use a serialized origin-wide update, reread the latest record under the lock and invalidate other tabs after commit. If the map stays a single storage value, serialize across the entire map so two machines cannot overwrite each other. A stale renderer snapshot is never a write base.
4. A crash retires unresolved observations as partial. Retry persistence with the same run/operation sequence. Failure to save a counter cannot turn a completed device job into a failed job or generate an impression from an uncommitted result.

## 9. Performance / packaging

Reuse status delivery even when history retention is zero. Accumulate intervals in memory, checkpoint on transitions and at most once per minute during continuous running. Render committed changes together. Measure the counting gap on real short jobs and backgrounded web tabs before enabling hours. No new executable, job-file store or external service is needed.

## 10. Rollout

1. **2a — counts and due rows.** Ship attribution, completion/day totals, v2 migration and the per-operation row/print/badge behaviour together. An operator can already see which part needs cleaning and log it. Gate on M1–M3 and M5 for the supported start paths. — **Built 2026-12-10** (commit “Count attributed jobs and make cleaning rows due after a completed job”). Hardware gate (M1–M3 on a real machine) not run.
2. **2b — time and reminder.** Add observed seconds and coverage, the result card, daily suppression and the preference. Validate M1–M3 and M6 in a shop and classroom. No numeric service recommendation is needed for this release. — **Built 2026-12-10** (running time ships with 2a's tracker; summary, card and preference in “Show observed usage in the checklist and a daily reminder after finished jobs”). Shop/classroom validation not run.
3. **2c — approved hour intervals.** Validate the dual trigger with a fixture, then enable only model/task pairs approved by FLUX service. Parent §12 **Rollout** owns remote schedules and fleet sync beyond this phase. — **Mechanism and fixture built 2026-12-10; not enabled.** Waiting for FLUX service to approve model/task hour limits.

**Implementation notes (2026-12-10).** Where the build took a reading of this PRD:

- *Attribution* (`helpers/maintenance/runTracker.ts`). `MonitorContext.recordNewRun` (canvas start, bound machine-file start, restart) and `EasyManipulator.start` begin a run after the machine accepted the start; resume, a refused start and an outside job begin none. A terminal report counts only after the run was seen underway (any state other than IDLE/COMPLETED/ABORTED), so the stale result shown right after a restart is ignored. IDLE after the job was underway ends the run as vanished (seconds kept, partial, no job). Discovery messages are fresh only when their `lastAlive` (set by `helpers/api/discover.ts` when a message arrives) is newer than the run's start and the last one used; they confirm ends but never credit time.
- *Single writer* (`records.ts`, `mutateRecords`). Every maintenance write — marks, material, checkpoints, reminder claims — rereads the whole map from storage itself (`storage.get`, not the renderer snapshot), applies its change and writes it back in one synchronous step. No Web Lock and no main-process writer were added: each write is a single JavaScript task, so writers in one renderer never interleave, and the cross-tab window shrinks to that task. Web tabs refresh their snapshot from `storage` events (`usageTracker.ts`); Electron tabs already get `StorageValueChanged`.
- *Crash retirement.* An unfinished checkpoint is retired (partial, no job, id added to the watermark) when the next run of the same machine commits, not at app start: at app start another Electron tab may still own it.
- *Card timing.* The card is shown for the completion's operating day only; a result found again on a later day leaves the badge and rows to speak. A failed usage write shows “Couldn’t save usage for this job.” in the Job tab and in the checklist summary; the card waits for the committed result and the write is retried with the same sequence.
- *Not built.* The “Loading usage…” and “Couldn’t load usage. / Retry” states of §7.2: storage reads are synchronous here, so there is no loading phase and no recoverable read error to show; their strings were not added.

## 11. Open decisions

The acceptance criteria use the recommendations pending owner review.

1. ~~**Completion or operating day.** Parent §7 **Usage-based cadence (the differentiator) — phased** makes a row due when the operating-day counter advances. The revised design makes it due after *every completed job* since service. Recommend the latter for the seven catalog schedules labeled “Each operation”, with both counters retained. Delay changes same-day service expectations, baseline migration and M1/M2.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet. Both counters are stored (`MachineUsage.completedJobs`, `operatingDays`); `per_operation` rows use completed jobs (`dueStatus.ts`, `evaluatePerOperation`).
2. ~~**Reminder occasion and frequency.** Parent §8 **Detailed requirements** R5 and §12 **Rollout** propose an opt-out startup reminder at most once per session. Alternatives are a job-end card on every newly due transition, or once per machine/operating day. Recommend the daily job-end card. Changing later affects stored impressions, copy and batch interruption frequency.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet. No startup reminder exists; the impression is `MachineUsage.lastReminderDay`.
3. ~~**What an hour means and where to enable it.** Parent §7 proposes engraving hours. The available reports support observed RUNNING seconds, including non-emitting motion. Recommend explicitly labeled running time and service-approved model/task intervals. Defer any interval that requires a true emission meter. Generic hour thresholds would make an unverified service claim. Waiting for thresholds delays only 2c.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet. Running time is measured and labeled “running”; a calendar task can carry `usageIntervalSeconds` (`app/constants/maintenance/types.ts`), evaluated whichever-first in `dueStatus.ts`. **No limit is in the catalog**: the service-approved model/task values do not exist yet, and `schedules.spec.ts` fails if one is added without updating that test.
4. ~~**First service and legacy evidence.** Parent §6.3 starts every unmarked task at Never. Recommend that the first confirmed operation makes an unmarked per-operation row due, while old amber/red evidence survives as reviewable at its prior severity. Keeping Never until an operator first logs service would hide cleaning due on a new machine. Decide before the migration ships.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet (`TaskUsage.legacySeverity`, `usageRecord.ts` `upgradeRecord`).
5. ~~**Compatibility of service records and dates.** Parent §15 Appendix A names the two keys `chassis_cleaning` and `honeycomb_cleaning`. The shipped catalog and revised design use `chassis` and `honeycomb`. Parent §8 R19 also calls for a next date after Done and §14 D11 describes the calendar window without the shipped half-interval cap. Recommend preserving the shipped IDs, date-free success for usage-only tasks, and the existing calendar cap. Using the illustrative IDs, proxy dates or a wider window would disconnect real service histories or change unrelated reminder timing. Decide before 2a.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet. IDs stay `chassis`/`honeycomb` (pinned in `schedules.spec.ts`); `nextDue` returns no date for `per_operation`, so Done shows the date-free toast; `dueSoonWindow` is unchanged.

## 12. Risks & follow-ups

- Panel jobs, another computer and periods without fresh reports can leave a machine undercounted. Check whether operators interpret the tracking start and coverage line correctly. The physical cadence of reports, including short jobs and Promark reconnect, was not verified on hardware.
- The catalog and audit provide neither validated service intervals in running hours nor usage/adoption data from Phase 1. The owner and service team should review intervals against the specific model. The two-hour example is a test fixture.
- In a pilot, ask operators to identify the machine, explain the due reason, and log just one of two eligible tasks. Count repeat impressions for the same machine/day (expected zero). Daily reminder tolerance and the 10-second observation limit have not been validated with operators or machines.
- Two Electron tabs writing the same `maintenance-records` value within the same millisecond could still lose one write: the fresh-read-then-write (§10 implementation notes) shrinks the window but is not a lock. A main-process writer would close it; no case of two tabs committing at once is known from the flows above.
- A job that completes between two 1.5 s reports without ever being seen underway is not counted (conservative). Short jobs on real machines should be checked before 2c.

## 13. Test plan

| Criteria | Verification before release |
|---|---|
| M1, M2 | Replay two CO₂ schedules, Ador's calendar chassis and a missing schedule. Cover repeated jobs, one-row and last-row service, two dashboards, closed Dashboard, midnight, timezone change, print and reopened result. Check one visible impression and correct badge independently. |
| M3 | Replay timed fresh/repeated/cached samples, long pauses, short/overlong gaps, sleep, abort, restart, resume, successful and rejected machine-file/Easy starts, repeated terminal, panel start and app termination. Compare counters with a timed observed hardware run. |
| M4 | Synthetic rule just below/at/above 85% and 100%, calendar first, both due, first activation and service mid-interval. Change primary material and verify normal calendar and Fail states. |
| M5 | Upgrade absent, old and already-v2 records twice. Include a shared nickname, UUID fallback, unknown task, frozen amber and red. Race service, terminal, preference, and writes to two different machines. Kill/restart during checkpoint and retry once. |
| M6 | Signed out in both platforms, 375 px, loading, offline, no machine, quota refusal, stored reminder off across restart. Check keyboard, screen-reader announcement, focus return, English/zh-TW and existing notification permission settings. |

Unit coverage on this branch (all `packages/core/src/web/`): M1 — `helpers/maintenance/runTracker.spec.ts` (“M1 · Between sheets”), `app/components/monitor/MaintenanceReminder.spec.tsx`; M2 — `helpers/maintenance/records.spec.ts` (baselines), `MaintenanceReminder.spec.tsx` (one impression), `helpers/maintenance/usageRecord.spec.ts` (midnight); M3 — `runTracker.spec.ts` (“M3 · Between classes”, discovery), `app/contexts/MonitorContext.spec.tsx`, `helpers/api/beam-easy-api.spec.ts`; M4 — `helpers/maintenance/dueStatus.spec.ts` (“hour limits”), `usageRecord.spec.ts` (activation), `app/constants/maintenance/schedules.spec.ts` (no limit shipped); M5 — `usageRecord.spec.ts` and `records.spec.ts` (Phase 1 shaped records, single writer, two machines named alike), `helpers/maintenance/usageTracker.spec.ts`, `MaintenanceChecklist/components/MachineSelect.spec.tsx`; M6 — `MaintenanceChecklist/components/UsageSummary.spec.tsx`, `Footer.spec.tsx`, `runTracker.spec.ts` (storage failures); rows and print — `TaskRow.spec.tsx`, `printChecklist.spec.ts`, `helpers/maintenance/essentialCounts.spec.ts`. Not covered: the hardware and classroom checks above, 375 px layout and screen-reader output (verify in a browser).
