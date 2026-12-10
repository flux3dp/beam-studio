# PRD: Make your first project

| | |
|---|---|
| **Status** | Partly implemented on branch simon, 2026-12-11 — awaiting product-owner review. Built: the reading edition, the physical edition's steps, starter loader and completion hand-off behind the pack manifest, the editor host, and (2026-12-11) the machine checklist's entries into the guide. Missing: an approved starter pack (artwork, material, focus directions and safety wording need the hardware trial and the product + hardware-safety sign-off of open decision 2), so every machine gets the reading edition and the checklist row never offers Make your first project yet. |
| **Author** | Product design (Codex, UI/UX designer role) |
| **Created** | 2026-12-10 |
| **Target product** | Beam Studio desktop and web editor. Reading on phones. Proposed first physical project on beamo. |
| **Owner area** | Onboarding, editor learning content, hardware education |
| **Related code** | `packages/core/src/web/app/actions/beambox/tutorials.ts`, `packages/core/src/web/app/constants/tutorial-constants.tsx`, `packages/core/src/web/app/components/tutorials/InterfaceTour.tsx`, `packages/core/src/web/app/components/welcome/StartSection.tsx`, `packages/core/src/web/helpers/menubar/exampleFiles.ts`, `packages/core/src/web/app/actions/beambox/export/GoButton/handleExportClick.ts`, `packages/core/src/web/app/components/monitor/MonitorControl.tsx`. Built: `packages/core/src/web/app/components/FirstProjectGuide/` (`openFirstProjectGuide.ts`, `store.ts`, `manifest.ts`, `index.tsx`, `GuidePanel.tsx`, `StepBody.tsx`, `utils/`), host in `packages/core/src/web/app/pages/Beambox.tsx`, focus target id on `packages/core/src/web/app/components/beambox/TopBar/GoButton.tsx`. Opened from: `packages/core/src/web/app/components/dialogs/MachineChecklist/actions.ts` (`makeFirstProject`, `readFirstProjectGuide`) |
| **Source finding(s)** | [81-3 and 81-15(a), first project and first-use safety](../../uiux_analytics/81-missing-features-and-opportunities.md), [20-2, first editor visit](../../uiux_analytics/20-editor-layout-and-topbar.md), [52-2, machine checklist](../../uiux_analytics/52-machine-menu-and-maintenance.md), [audit disposition](../../uiux_analytics/00-all-findings.md) |
| **Companion PRD** | [Machine newcomer checklist](machine-newcomer-checklist.md) owns discovery, local per-machine decisions and startup prompts. [FLUX 101](flux-101/flux-101.md) owns course progress. |
| **External repos / owners** | No new backend, firmware or cloud endpoint. Hardware education supplies and tests the starter, material specification and model-specific focus directions. Product and safety approve the physical workflow and bilingual safety copy. |

## 1. Summary

Guide a new owner from an empty canvas to an engraved piece they can hold. Start with one model, one material and one project. The proposed pilot engraves a small leaf on a prepared wooden blank. The operator places and focuses the material, positions the artwork in Camera Preview, prepares the job in Beam Studio and starts it in the Dashboard. After inspecting the piece they can mark that machine's test engraving done.

This guide opens by choice. Its safety page is the first page of the activity. It adds no startup or setup-completion dialog.

## 2. Background & current state

Short paths below are relative to `packages/core/src/web/`.

- Audit 81-3 (P1, confidence 70, M–L) infers a gap between connecting a machine and making something. The report describes code inspection, not a witnessed finished job. The index assigns starter-file production to other teams. Audit 81-15(a) places a first-use safety page here; repeat pre-send checks in 81-15(c) need a separate policy decision.
- After first successful setup, `app/pages/InitializeMachine/utils/exitSetup.ts::completeSetup` opens the web editor or sets a one-shot desktop flag consumed in `app/pages/Welcome.tsx:151`. Skipping setup takes a different route. Do not put another screen in front of Start Creating.
- The current **Getting Started Tutorial** is already a machine exercise. `app/actions/beambox/tutorials.ts` waits up to three seconds, offers connection/retry/skip, and asks for a device. `app/constants/tutorial-constants.tsx:43` generates the preview, rectangle, circle, layer and material steps, including focus media for beamo II. The EN and zh-TW copy is under `tutorial.newUser` in `app/lang/en.ts` and `app/lang/zh-tw.ts`. The guide removes the need to draw the job from scratch.
- The **Interface Tour** is distinct. `generateInterfaceTutorial` in the same constants file names editor targets; `app/components/tutorials/InterfaceTour.tsx` supports Back, Next, Skip and missing targets. It needs no machine. Help still offers these activities on larger screens in `app/components/beambox/TopBar/useMenuData.ts:747`.
- The **FLUX 101** course has lessons, progress and a player. `app/components/welcome/TabFlux101.tsx` renders the embedded course; `app/components/welcome/StartSection.tsx` offers the next lesson. In `app/components/dialogs/Flux101/catalog.ts`, lessons 1-2 and 1-3 already describe safety and material compatibility and supply help-article IDs. Reading this guide earns no course credit.
- Commit `96a851ae1` added **Open an Example** to Welcome. `helpers/menubar/exampleFiles.ts:40–58` maps machine models to example keys with explicit exclusions. `helpers/menubar/exampleList.ts:66` maps beamo to `examples/badge.bvg`; the file in `apps/app/public/examples/badge.bvg:142` contains multiple layers with stored parameters. Its suitability for a particular blank has **not been verified**. An example appearing for a model is insufficient evidence to offer it as a first physical job.
- `helpers/menubar/exampleFiles.ts:96–176` starts an XHR, uses a remote host on web, and checks unsaved changes in the editor. Returning from `loadExampleFile` does not establish that the artwork loaded. `app/actions/beambox/export/GoButton/handleExportClick.ts:86` advances the legacy tutorial's send step **before** device selection and export blockers. In contrast, `app/components/monitor/MonitorControl.tsx` runs Start Job and `MonitorTask.tsx:154` distinguishes completed from aborted. Physical quality is known to the operator.
- `app/svgedit/freshDocumentStore.ts` already distinguishes an untouched new project from an empty-looking saved or edited one. `app/svgedit/currentFileManager.ts` retires that state on edits, naming and file opens. Read that state before offering to load the starter. `helpers/layer/checkContent.ts::isCanvasEmpty` can clear selection and show a toast and would be inappropriate for a passive readiness check.
- The Camera Preview control in `app/components/beambox/LeftPanel/components/DrawingToolButtonGroup.tsx:136–144` owns its disabled state and calls `handlePreviewClick`. `app/components/beambox/TopBar/GoButton.tsx` owns the top bar's run button and F2. Its label is **Go** in English and 「開始工作」 in Traditional Chinese (`tutorial.newInterface.start_work`); the Dashboard's Start Job is `monitor.go`, which also reads 「開始工作」 in zh-TW, so the guide names where each one sits (top bar, Dashboard). Focusing those controls lets the user continue in the working editor without registering a second hardware shortcut.
- Audit 20-2 and 52-2 cover the entry interruptions. The [checklist PRD](machine-newcomer-checklist.md) documents the partial fixes (`29f2e254e`, `92193637d`, `69ed78d4b`, `d00b46b79`) and the common one-prompt contract. This feature does not introduce another welcome offer.

## 3. Goals & non-goals

A first-time user should be able to name the required material before touching the machine, recognize the expected finished piece, find where a job actually starts, and recover after a failed attempt. Success for this activity is an **operator-confirmed physical result**.

Drawing instruction stays in Getting Started Tutorial, UI orientation in Interface Tour, and video learning in FLUX 101. Template browsing, account rewards, mandatory safety certification, automatic calibration, fleet-wide activation analytics and recurring pre-send attestations are outside this release.

## 4. Scenarios

| ID | Situation |
|---|---|
| S1 | A teacher has connected a beamo and has the specified blank. She wants to demonstrate one successful engraving to a class without creating geometry. |
| S2 | A hobbyist explores from a signed-out tablet with no reachable machine. Later they read the steps on a phone. |
| S3 | A shop owner already has an unsaved customer's design open, uses a Beambox II for batches, and has access to a beamo for training. |
| S4 | A novice's camera disconnects during placement, or the job aborts. They need to inspect the machine and continue when ready. |

## 5. Acceptance criteria

- **AC1 (S1), enter by choice.** Complete first-run beamo setup. After at most the unanswered consent question, draw immediately or choose Machine checklist → Focus and make a test engraving → Make your first project. The guide first names the machine, the finished piece, the required stock, the preparation and the safety conditions. Opening it does not import, take a photo or move a machine.
- **AC2 (S1), make one piece.** On a supported, idle beamo with the approved blank, explicitly confirm preparation, open the starter on a fresh canvas and see a single engraving layer. Use the normal Camera Preview to place it on the blank. Proceed through material/placement review, the top bar's Go and the Dashboard's Start Job. Verify only the last deliberate action starts the job. When finished, inspect the piece and press **I made this piece**. See the success panel and one completed test-engraving row for the original machine.
- **AC3 (S2), reading before connecting.** Enter Help → Machine checklist without a machine and use **Read the first project guide**. Read all four steps in sequence without signing in. No acknowledgment or completion is stored. With the app shell loaded offline, bundled instructions are readable; a missing starter cannot be loaded. At 375 px and 200% text zoom read every line, exit and find the same place in the editor. The phone offers no guided machine controls.
- **AC4 (S3), existing work and model mismatch.** With an unsaved customer drawing, launch the guide. It may be read. Attempt to open the starter and get a request for a new project. Cancel the editor's ordinary save/discard interaction and verify the original file name, layers, cloud association and undo history. On Beambox II, offer reading and its ordinary examples. Do not load a beamo job. Return to the named beamo and a pristine new project to start the pilot.
- **AC5 (S4), interruption.** Cancel loading, disconnect the camera, choose a different machine, cancel job preparation, abort a job or close the Dashboard. None of these actions marks a piece complete or sends it again. Reconnect and re-check material, focus and placement before trying again. Refreshing the editor never restarts a hardware operation. If the piece was completed outside this guide, **Already done** in the checklist remains available.
- **AC6 (S1, S4), completion and exit.** Exit at any step with Escape or End guide. Keep an already loaded starter as a normal editable document. Returning to the guide after leaving starts a fresh review without discarding it. Opening FLUX 101 is an explicit choice after completion. Course progress, consent and the other checklist rows have their prior values.

## 6. Must not change

The guide adds its own panel, reviewed asset loader and manifest. It can ship with no new event inside job preparation, monitor, camera or tutorial code. Reach existing controls by returning focus to the editor or Dashboard. Use a checklist-owned completion call for one task.

As built (2026-12-10), the shared files touched are `app/pages/Beambox.tsx` (one host element), `app/components/beambox/TopBar/GoButton.tsx` (an `id` so focus can be handed to the button), `interfaces/ILang.ts`, `app/lang/en.ts` and `app/lang/zh-tw.ts` (one new `first_project_guide` namespace). Everything else is new under `app/components/FirstProjectGuide/`. On 2026-12-11 the checklist's entries were added in the checklist's own folder (`app/components/dialogs/MachineChecklist/`, see the checklist PRD); on this side only the doc comments of `openFirstProjectGuide.ts` changed, and the `first_project_guide` blocks of `en.ts`, `zh-tw.ts` and `ILang.ts` got back the closing brace the merge with Find in Beam Studio had dropped (no key changed).

| Shared integration seam | Caller — regression contract |
|---|---|
| Checklist panel specified in 52-2, test-engraving row | Selected-machine menu — pass the captured machine identity; keep the fallback reading panel, manual acknowledgment and skip/undo for other models. *As built 2026-12-11: `makeFirstProject` binds the row's key (serial or UUID) and passes `completeTestEngraving` for that key; View steps, I made a test engraving, Already done, Skip and Mark as to do are unchanged.* |
| Same panel, Help entry | Editor Help — show the reading link even with no selected machine. Reading does not create a per-machine record. *As built 2026-12-11: the no-machine state's Read the first project guide passes no machine and no completion.* |
| `app/pages/Beambox.tsx` (host a guide rail inside the CanvasProvider) | Editor route — desktop docks, mobile canvas, file-open routing, top bar, first-entry initialization and document focus remain usable. No mount-time launch: `<FirstProjectGuide />` renders nothing until `openFirstProjectGuide` is called. |
| `app/components/beambox/TopBar/GoButton.tsx` (adds `id="topbar-go"`) | `TopBar/TopBar.tsx` — click and F2 still call `handleExportClick` through the same throttle; label, title, disabled reason tooltip, `aria-*` and Promark export registration unchanged. `GoButton.spec.tsx` snapshot gains only the id. |
| `interfaces/ILang.ts` and additive keys in `app/lang/*.ts` | `app/lang/index.ts` — every shipped language pack meets the same contract; existing tutorial, menu, monitor and course strings keep their meanings. The guide only reads `tips.machine_no_unattended_operation`, `flux_101.lessons`, `tutorial.newInterface.start_work`, `monitor.go`, `topbar.menu.*` and `beambox.left_panel.label.preview`. |

Dependencies used without changing their behavior:

| Existing entry point | Caller — regression contract |
|---|---|
| `helpers/menubar/exampleFiles.ts::loadExampleFile` | Not called by the guide (it has its own loader). Welcome StartSection — Open an Example still opens the ordinary example for the configured model. |
| Same entry point | `helpers/menubar/AbstractMenu.ts` — File → Examples retains its model availability, file names and unsaved-change behavior. |
| Same entry point | `helpers/fileImportHelper.ts::importFileInCurrentTab` — ordinary example handoff between tabs remains independent. |
| `app/svgedit/operations/import/importBvg.ts::importBvgString` | Called by `FirstProjectGuide/utils/loadStarter.ts` only after checksum, contract and pristine-document checks; File open, examples and other importers call it unchanged. |
| `app/svgedit/currentFileManager.ts`, `app/svgedit/freshDocumentStore.ts`, `layerManager.getAllLayerNames`, `historyUtils.undo` | Read by the guide; written only by the starter load (name, clean flag) as an opened example is, and `undo` only to take back an import that failed its own check. |
| `helpers/api/discover.ts::discoverManager.register` | Physical edition only: one listener while open, no new discovery or polling. Top bar and other listeners unaffected. |
| `app/components/dialogs/Flux101/catalog.ts` (`helpArticleIdFor`, `helpArticleUrl`), `showFlux101` | Read-only reuse of the course's Help Center article ids; Open FLUX 101 opens the existing course window. No course progress is written. |
| `handleExportClick` | `TopBar/GoButton.tsx` click and F2 — keep empty-canvas, machine, serial, compatibility, warning, busy and duplicate-start guards. |
| Same handler | Promark hardware-button registration in `GoButton.tsx` — keep hardware initiation and cleanup. |
| Same handler | `app/components/dialogs/FramingModal/FramingModal.promark.tsx` — retain the framing-to-job action. |
| `app/actions/beambox/menuActions.ts` | Existing Help entries — Getting Started Tutorial, Interface Tour, touch gestures and FLUX 101 still open explicitly without starting the project guide. |

## 7. Design

### Entry, workspace and project

Use the checklist as the single invitation after connection. On supported models the test-engraving row offers **Make your first project**. Its Help/no-machine state has **Read the first project guide**. For other models keep the checklist's ordinary test-engraving instructions and a secondary reading link labeled with the pilot model. Welcome's Open an Example and FLUX 101 retain distinct meanings; a fifth startup decision would repeat the machine menu invitation.

*As built (2026-12-11, `MachineChecklist/actions.ts`):* Machines → [machine] → Machine checklist → Focus and make a test engraving reads **Make your first project** where `canMakeFirstProject(model)` holds and opens the physical edition with the row's machine, Back to checklist and the checklist's completion. Otherwise the row keeps **View steps**; its reading panel has **Read the first project guide** below the instructions, which opens the reading edition with the row's machine and Back to checklist, so the guide names that machine and, once a pack is approved, says which models the project is for (`available_for`): that is the “secondary reading link labeled with the pilot model”. Help → Machine checklist with no machine shows **Read the first project guide** below Select a machine, which reads with the example machine. The checklist dialog is closed while the guide is open and comes back on Back to checklist, on the same machine with focus on the test-engraving row. The reading entries pass no completion.

The proposed starter is a **leaf badge** on a **pre-cut 50 × 50 mm, 3 mm untreated basswood blank**, engraved only. These are design inputs for the hardware team's trial. Release the physical path only with a matched, approved stock description, actual artwork and settings. Supply a small outline engraving of a leaf with no text or fonts and enough clear margin for placement. The user should recognize a leaf on the surface and an intact edge. Specific power, speed and focus settings come from the reviewed asset and model instructions.

On desktop and tablet use a compact, nonmodal editor rail. Place the step heading and **End guide** first, with a collapse control while drawing or positioning. Existing device dialogs take focus above it. The rail itself never captures camera images or sends a job. On phone use a reading sheet. Every screen below uses the same header, counts and Back control. Steps 1–4 are available in read-only mode.

```text
Make your first project                      [–] [End guide]
Lab A · beamo
Step 1 of 4 · Safety
<pack name>                                  (pack copy)
<pack description>                           (pack copy)
Material: <pack material>                    (pack copy)
• <pack's reviewed safety sentences>         (pack copy)
• Never leave the machine running unattended.   (shipped: tips.machine_no_unattended_operation)
Help Center: Safety Consideration · Materials & Compatibility
[ ] <pack acknowledgment>                    (pack copy)
                                           [Next]

Step 2 of 4 · Prepare
Place the material and focus the machine following the beamo guide.
[Focus instructions] (expands the pack's focus steps)
Help Center: Focusing the Laser
[Open starter project]
After loading: <pack name> · 1 engraving layer
[Back]                              [Next]

Step 3 of 4 · Place
In Camera Preview, position the entire artwork inside the material.
[Show the Camera Preview button]
[Back]                              [Placement checked]

Step 4 of 4 · Review
Lab A · beamo / Material: <pack material> / Engraving only
Check the machine, material and artwork position.
Choose Go in the top bar. In the Dashboard, check the job and
choose Start Job when ready.
[Back]                              [Show the Go button]

After the run
Return here after the job ends. If the machine name differs, cancel.
Has the job ended, and can you see the artwork on your material?
[Not yet]                           [I made this piece]

Your piece is ready
Test engraving marked done for Lab A.
[Back to checklist]                 [Open FLUX 101]
```

As built (2026-12-10): the project's own words (name, description, material line, focus steps, safety sentences, acknowledgment) are **pack copy**: they ship inside the reviewed starter pack (§8), in English and Traditional Chinese, and never in the language files. The language files carry only the workflow words, written so they fit any pack (artwork, material) instead of the leaf and the blank. No pack is approved yet, so the leaf-badge wording, the basswood description and the PRD's proposed safety sentences are not shipped anywhere.

1. **Safety.** The concise proposed copy covers ventilation, attendance and unsuitable stock. Only the physical path requires the unchecked acknowledgment. It is per attempt, in memory, and does not replace device interlocks, the machine manual or any existing warning. Reading mode displays the copy and Next with no checkbox. Product/safety must review the exact wording and applicability before publishing even the reading edition. *As built:* the page shows the pack's reviewed sentences (none yet), then the sentence the app already ships for attendance (`tips.machine_no_unattended_operation`), then links to the Help Center articles FLUX 101 already uses for this model (lessons 1-2 Safety Consideration and 1-3 Materials & Compatibility, `Flux101/catalog.ts`). No new safety advice was written.
2. **Prepare.** Focus instructions open the approved beamo directions. Bundle the necessary focus text in the pilot so a link failure does not strand an offline desktop user. Loading is deliberate. Only load into a pristine, unnamed, unlinked, empty project with no undoable content. Otherwise ask the user to save their work and start a new project through Beam Studio's normal New Project flow (File > New, `topbar.menu.clear_scene`). Keep the current document on cancel. Recheck machine, target tab and document immediately before import. Changes made during loading invalidate the request. Show Next only after import and validation succeed. *As built:* "pristine" is `freshDocumentStore` fresh + no name, path, cloud link or unsaved change (`FirstProjectGuide/utils/document.ts`); the rail is nonmodal, so after File > New the user can press Open starter project again without reopening the guide. Both editions also link the model's "Focusing the Laser" article (lesson 2-2).
3. **Place.** **Show the Camera Preview button** returns focus to the ordinary control (`#left-Preview`) without clicking it, rings it for four seconds and collapses the guide. Keep the machine's normal motion notice, calibration flow and preview controls. Returning users can expand it (Resume guide) and affirm placement after seeing the artwork within the material. If they cannot verify placement, offer Back or End guide. Provide no default coordinates or automatic start.
4. **Review and make.** Display the bound identity, stock and operation before handoff. **Show the Go button** focuses the actual top-bar command (`#topbar-go`, labelled Go / 「開始工作」) without pressing it. It leaves the rail on a brief instruction to return after the run. Job preparation (Go) and actual start (the Dashboard's Start Job) are two separate user actions in Beam Studio. An ordinary device picker may offer another target; tell the operator to cancel if it differs. Observed changes to machine, document or workarea invalidate this guided attempt and remove its completion action. The normal editor remains independently operable. *As built:* "observed" means the document check runs on Placement checked, Show the Go button and I made this piece (same name, no file opened or saved over it, no New since, same work area, exactly the pack's layers), and the machine check runs live (selected machine and still discovered). Edits to parameters or geometry inside the starter's layer are not detected.
5. **Inspect.** On returning to the rail, ask the physical-result question. Only a deliberate Yes for this attempt and machine earns completion. **Not yet** returns to Review with no automatic retry. Closing the Dashboard, a job-start event and a 100% progress bar are insufficient. This narrow release accepts operator attestation and makes no claim to have correlated a backend task ID. If status is unknown, tell the user to check the Dashboard before any further operation (shown while the machine is lost on this page).

The reading edition keeps the same four headings and instructional text, with Back and Next in place of actions on the machine. Its final button is **Back to checklist** (Close when the opener passed no checklist). In the physical edition, **Focus instructions** expands the reviewed directions in the rail. Keep Back available. A companion article is optional. Before that model's directions exist, keep the physical edition unavailable.

**Entry API (as built).** The checklist opens the guide with one call, `openFirstProjectGuide({ machine?, onBackToChecklist?, onComplete? })` from `app/components/FirstProjectGuide/openFirstProjectGuide.ts`. `machine` is the row's machine (an `IDeviceInfo` fits: model, name, serial, uuid); without it the guide reads. `onComplete` is the checklist's idempotent `test-engraving` completion (source `first-project`); a rejection is shown as a save error with Retry. `canMakeFirstProject(model)` tells the row whether its action is Make your first project (an approved pack and not a phone); otherwise the row keeps the checklist's View steps, whose panel links to Read the first project guide. *Decided 2026-12-11: this sentence first named Read the first project guide as the row's other label; the Entry paragraph above, the checklist PRD's test-engraving design and its rollout step 3 are more specific and keep the reading panel for other models, so the row was built that way and this sentence aligned.* Opening again starts a new attempt.

### States, input and words

```text
Read the first project guide                     [–] [Close]
Example machine: beamo
Step 1 of 4 · Safety
You can read all four steps here.
(Connect a supported machine on a computer or tablet to make the
project. — only once some model has an approved pack)
                                                       [Next]

Open a new project to load the starter
Save your work, then choose File > New and reopen this guide.
[Open starter project]
```

| English | Traditional Chinese |
|---|---|
| Make your first project / Read the first project guide | 製作第一件作品／閱讀首件作品指南 |
| *(pack copy, pending approval)* Leaf badge / You will engrave a leaf on a pre-cut wooden blank. | 葉片徽章／您將在裁好的木片上雕刻一片葉子。 |
| Material: %(material)s *(the material itself is pack copy)* | 材料：%(material)s |
| *(pack copy, pending approval)* Use the specified material. Never process PVC or unidentified stock. | 請使用指定材質。切勿加工 PVC 或材質不明的材料。 |
| *(pack copy, pending approval)* Use the exhaust system. Stay with the machine throughout the job. | 請啟用排煙設備，加工期間請全程在場看顧機器。 |
| *(pack copy, pending approval)* I have the specified material and can supervise the machine. | 我已備妥指定材料，並能全程看顧機器。 |
| Step %(step)d of %(total)d / Safety / Prepare / Place / Review | 第 %(step)d 步，共 %(total)d 步／安全須知／準備／擺放圖案／確認工作 |
| Place the material and focus the machine following the %(model)s guide. | 放入材料，並依照 %(model)s 說明調整焦距。 |
| Focus instructions / Open starter project / Loading starter project… | 對焦說明／開啟入門專案／正在載入入門專案⋯ |
| 1 engraving layer / Engraving only | 1 個雕刻圖層／僅雕刻 |
| In %(preview)s, position the entire artwork inside the material. | 在「%(preview)s」中移動圖案，讓整個圖案都在材料範圍內。 |
| Show the %(preview)s button / Placement checked | 前往「%(preview)s」按鈕／已確認圖案位置 |
| Check the machine, material and artwork position. | 請確認機器、材質與圖案位置。 |
| Choose %(go)s in the top bar. In the %(dashboard)s, check the job and choose %(start)s when ready. (Go, Dashboard, Start Job) | 在上方工具列選擇「%(go)s」。在%(dashboard)s確認工作內容，準備好後再選擇「%(start)s」。（開始工作、儀表板、開始工作） |
| Show the %(go)s button / After the run | 前往「%(go)s」按鈕／加工結束後 |
| Return here after the job ends. If the machine name differs, cancel. | 工作結束後請回到這裡。若顯示的機器名稱不同，請取消。 |
| Has the job ended, and can you see the artwork on your material? / Not yet / I made this piece | 工作已結束，而且材料上看得到圖案了嗎？／還沒有／我已完成這件作品 |
| Your piece is ready / Test engraving marked done for %(machine)s. | 您的作品完成了／「%(machine)s」的試雕已標為完成。 |
| Back / Next / End guide / Close / Collapse guide / Resume guide | 上一步／下一步／結束指南／關閉／收合指南／繼續指南 |
| Back to checklist / Open FLUX 101 | 返回入門清單／開啟 FLUX 101 |
| Example machine: %(model)s / You can read all four steps here. / Connect a supported machine on a computer or tablet to make the project. | 範例機型：%(model)s／您可以在這裡閱讀全部四個步驟。／若要製作作品，請使用電腦或平板連線支援的機器。 |
| Open a new project to load the starter / Save your work, then choose %(file)s > %(new)s and reopen this guide. | 請開啟新專案以載入入門專案／請先儲存目前作品，再選擇「%(file)s」>「%(new)s」並重新開啟指南。 |
| This project is available for %(models)s. *(Read steps belongs to the checklist row)* | 此入門專案適用於 %(models)s。 |
| The starter could not be loaded. / Retry | 無法載入入門專案。／重試 |
| Cancel / The guide is paused. Your project is still open. | 取消／指南已暫停，您的專案仍然開啟。 |
| Reconnect %(machine)s to continue. / Check the Dashboard before trying again. | 請重新連線「%(machine)s」以繼續。／請先查看儀表板，再決定是否重試。 |
| The machine or project changed. Review the steps again. | 機器或專案已變更，請重新確認步驟。 |
| Progress could not be saved on this device. *(same wording as the checklist's save error)* | 無法在此裝置儲存進度。 |

**Loading, error, offline.** Disable repeat activation while loading, show countable load progress if available, otherwise a changing busy indicator with Cancel. Stage and validate the asset before opening it, keep a failed or superseded import out of the working scene, and recover a clean blank after partial import. A recoverable disconnect pauses physical steps; on reconnect return to Prepare and clear physical acknowledgments. Discovery and internet availability are independent. A LAN-connected machine and a locally available starter may work without internet. A disconnected machine can always use reading mode. Signed-out users have the complete pilot experience.

**Keyboard and screen reader.** Give the rail a labeled region, focus its heading on explicit open, announce the step count on navigation, and associate checkbox and reason with Next. Keep Tab free to leave a nonmodal rail. Escape closes the topmost dialog first, then a focused rail, without sending a command. A return link in the editor restores the current step. Keep focus clear of Start Job when dismissing the guide. On a reading sheet trap focus until Close, then restore the opener. Completion is announced as text; celebration needs no sound, animation or network. *As built:* the rail is a `section` labelled by its title; the step heading ("Step 2 of 4 · Prepare") takes focus on open, on every step and on Resume; the unavailable Next is described by the acknowledgment text; notices sit in a polite live region; Escape inside the rail ends the guide and is stopped before any editor shortcut; on close focus returns to the opener unless that is the Go button. The return link is the collapsed rail's **Resume guide · Step n of 4** button. Phones (≤ 600 px) get an antd bottom Drawer at full height and always the reading edition.

## 8. Data contracts

- The pilot manifest specifies stable project ID, revision, supported exact model and standard configuration, material name and thickness, blank size, artwork dimensions, expected visible layers and operation, asset path and checksum, localized focus/safety copy and approved review revision. No match or unapproved revision yields reading mode. No nearest-model or firmware-version guesses. *As built:* `STARTER_PACKS` in `app/components/FirstProjectGuide/manifest.ts` (empty) holds `StarterPack` entries (`types.ts`): `id`, `revision`, `approvedReview` (null = unavailable), exact `model`, `asset { path, sha256 }`, `layers` (expected visible layer names in order) and `copy` per language (`en` required and the fallback; `name`, `description`, `material` — stock, size and thickness in one line —, `focusSteps`, `safety`, `acknowledgment`). Blank size and artwork dimensions live in the material line and the reviewed artwork; standard configuration is checked as the pack's work area plus no rotary in the file.
- Proposed artwork contract: one visible, named engraving layer, no cut path, external image, font, print, rotary or accessory dependency. Hardware education delivers the source asset, matching EN/zh-TW instructions, expected appearance and test sign-off. Read the manifest and verified bytes together. A stock description change requires a new review revision. *As built:* `utils/loadStarter.ts` reads the bundled file by XHR (file:// on desktop), compares its SHA-256 with the manifest, checks the contract on the parsed SVG (`utils/starterAsset.ts`: exactly the listed layers, visible, drawn with plain shapes, not a print module; no image, text, `use`, foreignObject, script or rotary flag), asks once more that the attempt, machine and pristine document still hold, imports with `importBvgString`, checks the layers again and undoes the import if that fails or the load was canceled meanwhile. "No cut path" is a property of the reviewed parameters and is covered by the checksum, not re-derived.
- Per-attempt renderer state holds the bound checklist identity, target editor/document instance, manifest revision, step, acknowledgment and whether this attempt loaded and reviewed the starter. Layout collapse is ephemeral. Only positioning the approved artwork is part of the guide; edits to layers, parameters, scale or artwork invalidate review and require a fresh starter for a guided run. Ordinary editing remains available after exit. *As built:* the state lives in `app/components/FirstProjectGuide/store.ts` (Zustand, renderer memory only). A reopened guide starts at Safety with nothing checked; a starter loaded by an earlier attempt stays an ordinary document, and a guided run needs File > New and a fresh starter. Layer-set, work-area and document changes are detected; parameter or geometry edits inside the starter layer are not (see Design, step 4).
- The only durable result is a call to the checklist's `test-engraving` completion for that physical key, source `first-project`. A repeated click is idempotent. No course credit, uploaded job record, serial in analytics or new protocol is required. If storage fails, show the physical success heading with the checklist's save-error message and Retry. Withhold “marked done” until the write succeeds. *As built:* the call is the opener's `onComplete`; the guide stores nothing itself and the reading edition never calls it. The checklist passes `onComplete` only from Make your first project: `completeTestEngraving` for the key captured when the row was pressed (never the list open later), throwing when it could only be kept for the session; the reading links pass none (2026-12-11).

## 9. Performance / packaging

Bundle a small vector and text with the app and the web guide's static resources. Load them on request. Verify actual packaged paths and offline availability; the existing examples' XHR host is documented above. Reading does not poll machines, fetch course videos or require a new service. Existing focus and preview operations keep their own progress and cancellation.

## 10. Rollout

1. Ship voluntary, offline-readable steps and model-specific preparation text through the checklist after content review. They help an operator prepare before their machine is connected. Offer reading only, with no claim that a starter is ready. *Built 2026-12-10* (the reading edition; its only safety sentence is one the app already ships). Reachable from the checklist since 2026-12-11: Help → Machine checklist without a machine → Read the first project guide, or a machine's Focus and make a test engraving → View steps → Read the first project guide.
2. Release the beamo physical guide after hardware education and safety sign off, bundled asset/locale checks pass, and the checklist's first-entry policy is live. Rolling back a manifest entry restores reading and the ordinary checklist row. *Code built 2026-12-10 behind the manifest*; release = add the approved pack to `STARTER_PACKS` and its asset to the desktop and web static resources; the checklist row then offers Make your first project for that model with no further change (wired 2026-12-11). Not done: the asset, its copy, the hardware trial and the sign-off.
3. Add a Beambox II pack only after a separate real-material trial. Further models require matching machine instructions, artwork and a passed run. Promark, rotary, print modules and open-lid jobs each need their own workflow assessment.

## 11. Open decisions

1. ~~**Pilot model and material supply.** Validate the proposed beamo basswood badge, or pilot on Beambox II with stock the product team can reliably supply. Recommend beamo and a single engraving layer. A late change replaces the asset, focus copy, translations and hardware trial.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet. The reading edition's example machine is beamo (`READING_EXAMPLE_MODEL`) and the artwork contract expects one engraving layer; the pack itself (stock, artwork, trial) is still to be supplied, so a change of pilot only changes the pack.
2. ~~**Safety wording and ownership.** Publish the reviewed embedded safety page, or keep the physical guide unpublished pending revised language. Recommend product and hardware safety jointly approve the wording and material for each supported revision. Late sign-off delays publication; keep ordinary examples and tutorials available.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet. The embedded safety sentences and the acknowledgment are pack copy that ships only with an `approvedReview`; until then the physical guide is unavailable and the reading edition shows only the shipped attendance sentence and the existing Help Center safety and materials articles. The joint approval itself has not happened.
3. ~~**What counts for product reporting?** Accept local operator confirmation for checklist progress, or commission job-correlated activation measurement. Recommend the former. Delaying telemetry leaves the seven-day activation baseline unknown; adding it later needs consent, task correlation and a separate data contract.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet. "I made this piece" calls the checklist's completion; no telemetry was added.

## 12. Risks & follow-ups

No hardware run, sample stock, starter parameters, safety approval, current activation baseline or measured time-to-first-piece was verified. The existing badge is a candidate reference only. Observe whether a newcomer can distinguish the top bar's Go from the Dashboard's Start Job (in Traditional Chinese both read 「開始工作」, so the guide names the top bar and the Dashboard), recognize an unsuitable material and find their way back after aborting. Expansion criteria are successful supervised trials and clear recovery, not the number of example files available.

## 13. Test plan

| Coverage | Verification |
|---|---|
| Unit (built) | `app/components/FirstProjectGuide/index.spec.tsx` (reading walk-through, Escape, collapse/resume, focus return, phone sheet, physical walk-through with a fixture pack: acknowledgment gate, starter, focus hand-off to Camera Preview and Go without pressing them, completion, save error + Retry, new-project request, pause), `store.spec.ts` (modes, steps, invalidation, pause/resume, cancel/retry, late loads), `openFirstProjectGuide.spec.ts` (shipped manifest has no approved pack), `utils/*.spec.ts` (identity, pristine/starter document, checksum, contract, loader order). Entries from the checklist (2026-12-11): `app/components/dialogs/MachineChecklist/index.spec.tsx` (“first project guide”: labels, reading links, Back to checklist, completion for the opening machine only) and `MachineChecklist/actions.spec.ts` (with this store: reading never records, physical completion, save error + Retry, phone reads). |
| AC1, AC3 | Clean profile with/without consent, completed/skipped setup, signed out, touch phone and tablet. Count unsolicited prompts. Read all steps without network or machine and verify zero device calls. |
| AC2 | Supervised real beamo trial with signed-off stock and packaged starter. Read step labels aloud in both languages. Observe correct placement, prepare, Dashboard start and the visible physical result. Verify one local row only after confirmation. |
| AC4 | Dirty local and cloud files, an empty-looking named file, wrong model, unexpected workarea, changing selection while loading, malformed or unavailable asset. Verify cancellation, no document loss and recoverable retry. |
| AC5 | Busy or missing machine, dismissed calibration, camera error, canceled preparation, abort, reload, close/reopen and change of target. Compare machine call count before/after returning to the guide. Never replay a job. |
| AC6 | Keyboard-only and screen-reader walkthrough at wide, 768 px and 375 px widths. Test focused control handoff, persistent ordinary project, repeated confirmation, failed local write, and explicit navigation to the existing FLUX 101 course. |
