# Production queue in machine storage

| Field | Value |
| --- | --- |
| Status | Implemented. Browser workflow and BM2 storage verified on 2026-12-17 |
| Author | Codex |
| Created | 2026-12-17 |
| Target product | Beam Studio desktop and web |
| Owner area | Editor, Path Preview, machine storage and Job History |
| Related code | packages/core/src/web/app/actions/beambox/export/productionQueue, packages/core/src/web/helpers/production-queue, packages/core/src/web/app/components/JobHistory |
| Companion PRDs | [Job History](job-history-and-resend.md), [Work Manager](work-manager.md), [Firmware queue](machine-task-queue-firmware.md) |

## Summary

Upload a project's canvases as separate jobs. A machine folder is the shared record of pending and completed work. An operator chooses which job to start and when to mark it complete.

## Background and current state

PathPreview/jobOutput.ts stores one job on SD. JobHistory/JobHistoryPanel.tsx reads local dispatches. The control protocol already supports directories, file transfers, metadata, selection and playback.

## Goals and non-goals

Support manual production on storage-capable machines without a firmware scheduler. Upload never starts a job. Do not infer physical completion, advance the laser to the next job or clear a running machine.

## Scenarios and acceptance criteria

1. In a saved project with two different designs and an empty canvas, choose **Upload canvases to queue…** from the arrow beside Start or Path Preview's Upload button. Verify all eligible canvases are selected and confirm. Expect progress with the current canvas, phase and count, two different FC files, and the queue for the target machine. Playback position has no effect on these full jobs. Reopen the editor on its original canvas and layer selection.
2. Repeat the upload. Suffix collisions, preserve prior files and refuse a stale connection. Cancel mid-batch. Stop scheduling, report how many transfers the machine acknowledged and keep those jobs. Reject unsupported targets, a busy machine and variable data. A project without eligible artwork reports no content.
3. From the selected machine's menu open **Job History**. Sent jobs retain their local history, filters, thumbnails and Details. The second tab reads the selected machine's queue, with pending and completed counts, thumbnails, estimates, paging and refresh. Missing previews retain a placeholder. The sent tab works offline.
4. Confirm Start on one pending job. Verify serial, compatibility, file presence, connection and idle state. Acknowledge a previous finished or aborted job only for a confirmed start and recheck idle. Record that dispatch and bring forward the Dashboard. A declined start must leave playback untouched.
5. Mark one or several jobs complete. Refresh or reopen to verify the completed list persists on the machine. Select items to delete, review the machine and filenames, cancel to keep them, or confirm to remove only those jobs. Surface the names of any failed operations and reload the list.
6. Open a queue of 16 jobs at desktop and phone widths. Keep the machine selector, counts and paging controls reachable while scrolling the jobs. At 1360 × 826 with standard zoom, show at least eight complete jobs both before and after selecting rows. Select jobs on both pages and confirm that batch actions target the selected jobs only.
7. Open **Preferences → Editor → Work area → Thumbnail scope**. New and upgraded profiles default to **Job content**. Upload two canvases with small designs in different positions. Each thumbnail should frame its own design. Choose **Machine work area**, save and reopen the app. New jobs should show the full bed. Start a job from **Current position** and verify only its thumbnail uses content framing. Return to absolute positioning and verify the full bed again. Check the same choices for Path Preview's remaining work.

8. From either dropdown, choose **Upload current canvas to queue**. Upload just the active canvas with no picker. An empty current canvas does not upload other canvases. For a batch, review the destination and thumbnails, clear all, select a subset and confirm. Empty and reference-only canvases are disabled. Zero selections disable confirmation. Cancel or leave Preview before confirming and verify no work was sent. Only selected canvases undergo preflight, conversion, progress accounting and upload, in document order. An unselected variable job cannot block them. Changed documents or connections must not redirect the upload.
9. Verify a queue item named `Badge_01.fc` appears as `Badge_01` in both tabs of the queue, tooltips, action dialogs, failure messages and checkbox labels. Start, mark complete and delete still address the exact original name. Check the same behavior with uppercase extensions and names containing another period.

## Must not change

Paths below are relative to packages/core/src/web. Component names include their styles and tests.

- app/actions/beambox/export/GoButton/exportTask.ts — existing Start and hardware-button flows keep the origin warning and single-job conversion.
- app/components/beambox/PathPreview/index.tsx and CanvasNavigator.tsx — normal preview navigation still replaces playback on a canvas change. Temporary compilation visits keep the player's canvas pinned.
- PathPreview/PathPreview.tsx and SidePanel.tsx — single upload, export, remainder, start, simulation and playback restrictions remain available under their existing conditions.
- app/components/beambox/TopBar/SelectMachineButton.tsx and machineMenuIcons.ts — the machine picker, Dashboard, maintenance and settings actions retain live-device and modal checks.
- app/components/JobHistory/JobActionsButton.tsx — Start's menu keeps resend last and offline history access.
- JobHistory/open.ts and show.tsx — the File menu keeps all-machine history, Dashboard keeps its own history, and resend still enters the appropriate monitor.
- JobHistory/JobHistoryDialog.tsx and JobHistoryPanel.tsx — sent records, retention, deletion and resend operate only on local data. DashboardHistoryTab keeps the standalone panel.
- JobHistory/JobThumbnail.tsx — existing sent, Details and resend views still read local assets and revoke URLs on unmount.
- helpers/api/control.ts and interfaces/IControlSocket.d.ts — existing storage and monitor transfers keep their legacy upload format. New storage capabilities are optional for alternate transports.
- helpers/device-master.ts — MonitorContext.goFromFile callers retain atomic selection and start with no extra callback required.
- interfaces/ILang.ts and app/lang/*.ts — all 23 locales include the queue controls. Folder names are unchanged. Bug Report Review and the PCB Prototype menu keep their existing lookup keys with localized values in every catalog.
- interfaces/Preference.d.ts, app/actions/beambox/beambox-preference.ts and app/stores/globalPreferenceStore.ts — profile startup, reload and setting updates preserve unrelated options. The shared test store mirrors the thumbnail default.
- app/components/settings/categories/Editor/Workarea.tsx — Settings keeps staged edits, cancellation and mobile layout. Other work area controls retain their values.
- app/actions/beambox/export/generate-thumbnail.ts — export-funcs.ts and export-funcs-swiftray.ts keep their PNG data and blob URL contracts for preview, monitor, variable text and batch conversion. Preserve 3D inner engraving renders.
- helpers/file/export/utils/getBBox.ts — existing canvas measurements for framing and file export retain their inclusion rules.
- app/components/beambox/PathPreview/PathPreview.tsx — Start Here and remaining exports keep the same cut position and path bytes. Only the preview image changes.
- app/components/beambox/CanvasesPanel/thumbnails/renderCanvasThumbnail.ts — the Canvases panel and PNG export keep whole-bed 112 px pictures and include reference layers. Share only the rasterizer with queue previews.
- app/svgedit/layer/layerManager.ts — canvasManager and export cleanup keep the canvas chosen in a new document through the first full-colour layer rebuild. Opening a new document still selects its first canvas.

## Design

Capture the canvas list and active ID when the menu action is invoked. Present a multi-select grid for a batch and skip the grid for current-canvas uploads. Use the job thumbnail preference for the picker. Build each preview from the corresponding visible, enabled groups without activating a canvas. Release temporary URLs on close.

Run a serial preflight, then compile and transfer one full scene at a time using the regular conversion engine and thumbnail generation. Allocate 80 percent of each job's progress to preparation and 20 percent to storage. Keep the editor locked during the temporary canvas changes. Cancellation may have to wait for the current upload to settle.

Check target, control socket and locale before machine commands. Serialize mutations across app tabs with the existing job locks and serialize device commands through the control socket. Read visible thumbnails on demand. A start uses the existing launch guard and machine-file capture.

Keep the queue controls and pagination outside the scrolling list. Keep the dialog within the viewport and allow a single scrolling dialog on short landscape screens. Use a compact row with a zoomable thumbnail and the estimated duration. On narrow screens, show two lines of the filename with labeled action icons. Click or tap the name to read the full text.

Frame new 2D job thumbnails using the active canvas or the whole bed. Fit the remaining path in a partial export. Use proportional padding for small designs. Keep the original bed when no usable content bounds exist. Current position overrides the scope for that job alone. Previously saved files, sent history and project covers keep their original images.

## Data contracts

Persist `task-thumbnail-scope` as `content` or `workarea`. The old `crop-task-thumbnail` flag was saved even for untouched profiles, so it cannot distinguish the old default from a manual choice. Start both groups on content and respect subsequent selections.

Store `SD/<localized folder>/<document>_<canvas>.fc`. Strip the project extension, normalize Unicode and replace invalid path characters. Replace whitespace in filenames and folder names with underscores. BM2 firmware 6.5.6 rejects ASCII spaces in upload commands with BAD_PARAMS even when the path is quoted for FLUXGhost. Hide only the final case-insensitive `.fc` in the queue UI. Use the stored filename for all operations. Leave room for numeric suffixes and completion markers. Localized folders remain separate when switching languages. Mark completion with an empty sibling directory named `<filename>.done`. Keep all original bytes until explicit deletion. The local sent history remains independent of the queue.

## Performance and packaging

Compile sequentially. Fetch metadata for the visible page of up to 12 jobs. Load queue controls and the batch action on demand.

## Rollout

Ship both upload entry points and both history tabs together. No firmware migration or automatic machine execution is required.

## Open decisions

1. ~~How to persist manual completion without moving or rewriting the job?~~ 2026-12-17. Use the existing SD directory operations and a sibling marker.

## Risks and follow-ups

The protocol has no cross-client atomic create-if-absent. Independent controllers can race. Removing a job manually outside the queue can leave an orphan marker. Verify directory support when extending to additional firmware families.

## Test plan

- Scenarios 1–2 use productionQueue, PathPreview, JobActionsButton and GoButton tests, plus a browser run against FLUXGhost's SVG parser and control API with in-memory storage. Check distinct payloads, names and embedded PNGs.
- Scenarios 3–5 use JobHistory, SelectMachineButton, production-queue, device-master and MonitorContext tests. Exercise selection, completed markers, delete confirmation, stale connections and launch refusal.
- Scenario 6 uses a browser run with 16 distinct FC jobs and embedded previews. Check row counts, thumbnail magnification, horizontal overflow, page changes and cross-page selection in the queue. In a 16-job Traditional Chinese browser test at standard zoom, the list showed 7 complete rows at 1280 × 720, 9 at 1360 × 826, 10 at 1440 × 900, 12 at 1920 × 1080 and 7 at 390 × 844.
- Scenario 7 uses profile, Editor, export thumbnail and Path Preview tests. Compare embedded PNGs in a browser run with both origins and scopes. Verify normal and preview generation agree. On 2026-12-17, three canvases produced nine FC files through FLUXGhost with simulated BM2 storage. Switching scope preserved all three CONT chunks byte for byte. With the work area selected, all three current-position previews matched the content previews pixel for pixel.
- Scenarios 8–9 use the two dropdown suites, picker and compiler tests, QueuePanel tests and a browser run against simulated storage. Check that uploads contain the selected IDs only, and that no selection, cancellation and an empty active canvas never default to a different job. The 28-canvas browser test showed 12 complete thumbnails at 1360 × 826 and 8 at 390 × 844. Both menu entry points sent the fourth canvas alone or exactly the two selected canvases to simulated BM2 storage.
- Hardware check uses only newly created, uniquely named test files on an authorized idle BM2. Read them back and remove the test data. Never initiate physical playback during the upload check. On 2026-12-17 a beamo II running 6.5.6 returned identical bytes and PNG previews for two zero-motion jobs in the Traditional Chinese folder and a third in the English folder. Marker creation, listing and cleanup passed. The machine stayed idle. This run used Unicode spaces. The final underscore naming convention was checked via the control API with simulated storage. The SDK reported UNKNOWN_COMMAND for removal of temporary pairing records. Ephemeral test keys were discarded.
