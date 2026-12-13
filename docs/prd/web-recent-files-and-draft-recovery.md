# Web recent files and draft recovery

| Field | Value |
| --- | --- |
| Status | Partly implemented on branch simon, 2026-12-10 — awaiting product-owner review. Rollout steps 1 and 2 are built (opt-in drafts, recovery, Recent Files library, erasure, reset, failure states); step 3 (browser/tablet qualification and budget measurements) is not done. The desktop half of finding 43-2 (a recovery notice for auto-save backups, scenario D1) is built on branch `claude/t1-b`, 2026-12-11: updated 2026-12-13 with isolated Electron and Chromium integration checks. Full application recovery UI qualification remains open. |
| Author | Product design (Codex, UI/UX designer role) |
| Created | 2026-12-10 |
| Target product | Beam Studio web, including tablet, phone and installed web app. Beam Studio desktop for the auto-save recovery notice (D1) only. |
| Owner area | Web editor, file operations and Welcome; desktop auto-save |
| Related code | New: `packages/core/src/web/helpers/browserCopies/` (storage, writer, open/restore), `packages/core/src/web/app/components/browserCopies/` (Welcome tab, notices, editor status, manager). Seams: `apps/web/src/implementations/dialog.ts`, `apps/app/src/node/menu/fileMenu.ts`, `packages/core/src/web/helpers/auto-save-helper.ts`, `packages/core/src/web/helpers/file/export/handlers/save.ts`, `packages/core/src/web/app/pages/Welcome.tsx`. Desktop recovery (D1) — new: `packages/core/src/web/helpers/autoSaveRecovery/` (pending-backups record, restore, window-close reply), `packages/core/src/web/app/components/autoSaveRecovery/` (notice). Seams: `packages/core/src/web/helpers/auto-save-helper.ts`, `apps/app/src/main.ts`, `apps/app/src/node/tabManager.ts`, `packages/core/src/web/app/constants/ipcEvents.ts`, `packages/core/src/web/interfaces/IStorage.d.ts`, `packages/core/src/web/app/components/browserCopies/RecoverySuggestion.tsx` and `BrowserCopies.module.scss`, `packages/core/src/web/app/components/beambox/SvgEditor/SvgEditor.tsx` |
| Source finding(s) | [10-4, Welcome](../../uiux_analytics/10-welcome-page.md), related [43-2, File operations](../../uiux_analytics/43-file-open-save-import-export.md), [implementation index](../../uiux_analytics/00-all-findings.md) |
| External repos | None for browser copies or recovery. No cloud storage allocation or machine protocol change. |

## Summary

Let a web user keep projects on this browser. After an interruption, offer the last completed draft with its timestamp. After a deliberate local open or save, put a reopenable copy in Recent Files. Both features use the same explicit choice about retention on a shared computer. A draft checkpoint is never presented as a successful file download.

On desktop, auto-save already writes backup files, but nothing said so after a crash. The same recovery notice now offers, once at the next launch, the backup of every document that was never closed normally (finding 43-2, desktop half; scenario D1).

## Background & current state

Code references were checked at `5e5168a7e` on `r5/prd`. Core paths below are relative to `packages/core/src/web/`. The audit reproduced drawing a rectangle, reloading and losing it. Finding 10-4 is P1, confidence 80, estimated L. Its index row specifically asks who can see the data, how much to keep and how to clear it.

- `app/pages/Welcome.tsx` builds its first tab from the first visible menu item. Recent Files is behind `!isWeb()`, followed by My Cloud. `apps/web/src/implementations/recentMenuUpdater.ts` supplies an empty update function.
- Desktop remembers up to ten deduplicated **paths** in `helpers/file/recentFiles.ts`. The web filesystem adapter in `apps/web/src/implementations/fileSystem.ts` returns no path for a picked file and reports that disk paths do not exist. `apps/app/src/node/menu/fileMenu.ts:261` rebuilds File > Recent, sends the chosen path to the focused view, supports Clear Recent and notifies Welcome. The app renderer's `apps/app/src/implementations/recentMenuUpdater.ts` checks existence and guards a replacement against unsaved changes.
- `app/components/welcome/TabRecentFiles.tsx` reads disk files and their previews. `GridFileLocal.tsx` opens on one activation, distinguishes identical basenames by folder and offers removal for inaccessible files. Single-click opening landed in `c63acc487`, and missing-file handling in `69faebcd1`. These cards depend on a filesystem.
- Desktop's `helpers/auto-save-helper.ts:22` defaults to enabled, every ten minutes, five rotating .beam files under Documents/Beam Studio/auto-save, with a userData fallback. The interval checks the editor route. `app/svgedit/currentFileManager.ts` starts/stops it on the dirty flag. The helper returns on web. `app/components/settings/categories/AutoSave.tsx` opens the applied desktop folder (`47ba5a63a`). The code establishes disk backups. There was no startup recovery prompt: after a crash, a power cut or a force quit the backups sat in the folder unannounced (finding 43-2). Scenario D1 adds one; its design is under “Desktop: recover auto-save backups”.
- Web Open uses a file input and Save hands a Blob to file-saver in `apps/web/src/implementations/dialog.ts`. The audit suggests a handle on Chromium. The source comment cites missing Firefox picker support as the reason for using the input. Neither is a current compatibility test. Chromium, Firefox, Safari/iPadOS, private-mode and installed-PWA support are **not verified**. The repository's web settings adapter, `apps/web/src/implementations/storage.ts`, uses JSON in localStorage. An IndexedDB project repository is a new dependency on a browser capability.
- `helpers/file/export/handlers/save.ts:41` (now `downloadSceneCopy`, which resolves the handed-off Blob) reports a requested download, prompts for the first local name, reuses it on subsequent Saves, and keeps a cloud binding on Save As (`2d7503fcf`). The page cannot establish that the user kept the download.
- `helpers/file/export/utils/beam.ts:87` collects SVG, image bytes, thumbnail and 3D sources. `helpers/beam-file-helper.ts:280` also serializes document-specific data such as variable text. `app/svgedit/operations/import/handleImportFile.ts` called the .beam reader without awaiting it, so the document identity and clean state were set before the scene had loaded (and the reader's late history entry could leave a just-opened .beam marked dirty). The .bvg reader in `app/svgedit/operations/import/importBvg.ts` returned without a success result when SVG content failed to load. As built: `readBeam` and `importBvgString` / `importBvg` resolve whether the scene was applied, and `handleImportFile` awaits the .beam reader (a thrown read is logged and closes the spinner) before it sets the identity.
- `helpers/fileImportHelper.ts` hands a web Welcome request through memory and the editor hash. `app/components/beambox/SvgEditor/SvgEditor.tsx:63` consumes it. A direct reload of the editor can bypass Welcome.

## Goals & non-goals

- Recover unsaved **local** documents, including an unnamed drawing and edits after a local Save. Reopen a local scene after its original file moves or the browser download is removed.
- Show the timestamp of the last durable copy, including when a later checkpoint failed. Give a teacher one action to turn retention off and erase this feature's data.
- Desktop: after the app ends without a normal close, offer the newest auto-save backup of each document that still had unsaved changes — once, in one tab, at the next launch — and open it as an unsaved document under its original name. Not a goal: detecting the crash itself, recovering changes made after the last backup, offering backups written before this feature, or changing the auto-save interval, folder, file naming or rotation.
- Scope ends at project content. Undo stacks, viewport position, download history, machine jobs, cloud-owned documents, account sync, native file handles and writing back to the original are outside this release.

## Scenarios

| ID | Situation |
| --- | --- |
| W1 | A teacher explicitly enables recovery on a dedicated beamo classroom profile. The tablet reloads before a drawing is named. |
| W2 | A seller opens two different files called Tags.beam, edits one, downloads it, then comes back from Welcome without either original. |
| W3 | A teacher hands the browser to the next class. One open tab is still preparing a checkpoint while another clears local copies. |
| W4 | A hobbyist has intermittent connectivity, two open editors and little storage. They need to know exactly which work can be recovered. |
| D1 | Desktop. A maker has been editing in two tabs for half an hour when the power goes. Auto-save wrote a backup of both documents; at the next launch nothing mentions them. |

## Acceptance criteria

**W1 — recover a dirty canvas**

1. Start signed out in a fresh browser profile. Open the web editor directly, draw a rectangle and select **Keep copies here**. Add a second layer and an image. Wait for **Draft kept at %s**, then reload the editor.
2. The fresh editor offers the draft, its local time and Restore before any blank canvas can replace it. Restore once. Verify both layers, the image and work area, an unsaved indicator and the normal first Save naming flow.
3. Repeat after terminating and reopening the browser via Welcome. Choose Later, start a different drawing, and find the original under Recent Files. Cancel a discard confirmation. Both drafts must remain recoverable after their last committed checkpoint.
4. Reload a pristine new document. No blank draft appears. Delete all artwork on a previously edited document, let the checkpoint complete and reload. Restore that intentional empty scene with its document settings.
5. With retention on, draw a path with the pen and press Esc, then at once press P and place two points of a second path. Wait 5 s without clicking, then place three more points. The second path is one connected line through all five points, and no draft is written until it is finished (**Draft kept at %s** moves on about 2 s later). Double-click a path, drag one of its nodes and wait 5 s: node editing stays open with the node grips shown. Box-select two objects in different layers, drag them together and wait 5 s: they stay selected (**Multiple objects** in the panel), and after a reload the recovered draft has each object in its own layer at the moved position.

**W2 — reopen a saved copy**

1. With retention on, open the two same-named native scenes from different folders through Open and through Welcome drag-and-drop. Give them visibly different geometry. Open each row once and verify the corresponding design. Rows show time, preview when available, and work area.
2. Edit the first scene, use Save, cancel the naming dialog, then reload. Its old recent and newer draft both exist. Restore, successfully request the download and return to Welcome. One updated recent for this working document replaces its prior version.
3. Remove the downloaded file outside the app. The recent still opens. Reopening does not download, reconnect to a machine or require sign-in. A malformed project, a canceled Open and adding an SVG to a current drawing create zero recent entries. Saving that drawing as .beam makes it eligible.
4. Save As a local document under a new name. The new named copy has its own row, the old row still opens its old content. Save As on a cloud document follows the existing download flow and creates no implicit local library entry.

**W3 — shared computer**

1. Choose **Skip on this browser** before opening student work. Revisit in another tab and after restarting. No project names, thumbnails, or bytes were retained by the feature. Change the choice later in Recent Files.
2. With retention on, create two copies and one draft. Choose **Turn off and clear**. Cancel first, then confirm. Reopen in another existing tab. Counts are zero and writes stay off there, including an in-flight write from before confirmation.
3. A local copy removed from one row disappears from every tab. A separately saved disk file and a project already open for editing are still usable. Signing out with retention on leaves the explicitly device-local library accessible as disclosed.

**W4 — failures, offline and concurrency**

1. Work in two tabs, including a duplicate of the first tab. Give each draft different geometry. Reload both after the kept timestamps appear. Neither can overwrite the other's draft. Restoring the same draft twice creates independent working sessions.
2. Interrupt a large checkpoint or deny the storage transaction. Reopen the prior complete version, see its actual timestamp and keep editing or download the current project. No success timestamp advances on failure.
3. With the app already available offline, open a complete stored scene with local artwork, edit and recover it. Do the same with IndexedDB blocked, a per-file oversize fixture and an unreadable stored copy. Each produces its specified action below. A fresh offline visit depends on the app itself being available.
4. Delay the response to Save to Cloud, then edit or undo, or open another document and edit it. Complete the upload. The active title, binding, unsaved indicator and recovery copy stay intact. Repeat for a bound cloud file. A pending close or replacement must stop. Without an intervening change the first upload binds the UUID and retires just the uploaded draft.
5. After confirming Restore or Open copy, change the current document while the copy is being read or verified. The open cancels and both documents remain available. Retry without editing to complete the open.
6. Keep a draft, edit again and start a load just before the two-second checkpoint. Let the timer expire while loading, then fail the load. Within two idle seconds after resuming, recovery must hold the second edit without waiting for another change. A successful replacement must never checkpoint the new canvas under the old identity.
7. Open a valid project A. Try opening B with a truncated image ID, bad image bytes, an unknown block or an invalid embedded 3D payload. A must keep its canvas, file identity, undo history and unsaved state. No recent for B appears. Repeat with a valid numeric image ID and with a legacy header that uses free-form metadata. Both projects should open with their expected artwork.
8. Save a color photo in an Ador printing layer. Repeat with two copies sharing one bitmap. Open each project on a workarea without printing and decline the switch to Ador. The converted images must display in grayscale, retain their original source and survive saving and reopening. Accept the switch in a fresh editor and verify that both projects remain in color. A failed conversion leaves the previous document intact.

**W5 — Cloud operations across edits and account changes**

1. In the editor, edit a local or bound cloud project and open a second project in My Cloud. Cancel or fail the save. The editor keeps the first project. A successful save or explicit discard permits the replacement if the document has not since changed. The loaded document starts clean.
2. Change accounts in a second tab while downloading, decoding, converting a workarea or editing a name. The previous account's list must close. Its pending result must neither install the scene nor rename or detach an unrelated tab. Repeat with a missing-file response after the tab has changed. A late 404 must not detach the new project.
3. Open from Welcome while the new tab is still initializing. A matching login permits the open. Sign out from another tab before the startup profile arrives. The old response cannot restore the account or fetch its list. Failed initialization or another account cancels the handoff. After switching accounts, Save and Rename cannot overwrite the original cloud project. Explicit Save to Cloud under a new name can create a separate copy.
4. Refresh the file list while duplicating a project. Complete the older request last. The new row and its edit selection remain. Change sort order during loading or rename, then confirm that the displayed order matches the final selection. A failed refresh keeps loaded rows. A dismissed list cannot close a replacement dialog.
5. Press Enter and leave the name field before the network replies. Only one rename request is sent. Starting to edit a second row during that request must leave the second edit active.

**D1 — desktop: recover an auto-save backup**

Setup: the desktop app, with Preferences > Auto Save on and **Save Every** set to 1 minute so a backup arrives quickly. “Force quit” below means ending the app without its close question: Force Quit on macOS, End task in Task Manager on Windows, `kill -9`, or cutting the power.

1. Open an editor tab, draw a rectangle, save it as `Box.beam`, then add a circle and do not save. Open a second editor tab and draw a triangle; leave it untitled. Wait until each tab has written a file named `beam-studio autosave-<time>-<tab id>.beam` in the Auto Save folder (Preferences > Auto Save > Open current Auto Save folder). Force quit.
2. Start the app. Welcome shows no notice. Open an editor tab: at the top centre of the canvas a notice headed **Recover a draft** lists `Box` and `Untitled`, each with the time its backup was written, newest first, and its own **Restore** and **Discard**. Open a second editor tab: it shows no notice.
3. Press Restore on `Box`. The canvas holds the rectangle and the circle. The title reads `Box*` — not the backup's file name. File > Save opens the save dialog (it does not write into the Auto Save folder). `Box` has left the notice; `Untitled` is now offered alone, as “Untitled · <time>” with Restore and Discard.
4. Press Discard on `Untitled`. The notice is gone and nothing asks for confirmation; the backup file is still in the folder. Quit normally and start again: no notice.
5. None of these leaves anything to offer at the next launch. Each time: edit, wait for a backup, then (a) File > Save; (b) File > New, answering Don't Save; (c) open another file, answering Don't Save; (d) close the tab, answering Don't Save; (e) quit the app, answering Don't Save or Save; then force quit (or quit) and start again.
6. Edge cases, each starting from a force quit with one backup pending:
   - The backup file is deleted before the next launch: no notice appears and nothing is said.
   - The file is deleted while the notice is showing, then Restore is pressed: an error says “Couldn't restore “Box”. The Auto Save file is missing or incomplete. Look for an earlier one in the Auto Save folder.” with **Open current Auto Save folder** and Close; the canvas is unchanged and the backup has left the notice.
   - The file is cut short (truncate it to half its size) and Restore is pressed: the same message; the canvas is unchanged and the backup stays in the notice until Discard.
   - The editor has unsaved changes when Restore is pressed: the ordinary unsaved-changes question comes first. Cancel leaves the canvas and the notice as they were.
   - Restore, then force quit again before the next backup interval: the same backup is offered again at the next launch. Restore, then Save (or close the tab with Don't Save): it is not.
   - The notice is left unanswered and the app is quit normally: it is offered again at the next launch, as long as the file still exists (the rotation that keeps the newest five backups can remove it; see open decision 5).
   - Backups already in the folder from a version without this feature are never offered.
   - Beam Studio web shows no such notice; W1–W4 behave as before.
7. Open `Art.BEAM` or `Art.BVG` through Recent Files, edit and save. The same case-preserved path receives the correct format. Repeat Save and Save As with a delayed write and edit or replace the active document before it finishes. The current path, unsaved indicator and pending backup survive. A save prompt must stay on the current canvas when the write no longer covers it.

## Must not change

Planned shared touchpoints and direct production callers follow. The new database, recovery views, writer and strings belong to this feature. Use the native reader/serializer through adapters. Extend this list if implementation needs a broader seam.

| Existing seam to edit | Caller — regression contract |
| --- | --- |
| `app/pages/Welcome.tsx` | `app/router.tsx` — desktop initially selects native Recent Files. Web Open, New, drag-and-drop, My Cloud, FLUX 101 and the selected Beamy conversation remain usable. |
| `app/components/beambox/SvgEditor/SvgEditor.tsx` | `app/pages/Beambox.tsx` — initialize the editor once, honor an explicit pending open before any recovery offer and keep the mobile controls reachable. |
| `helpers/auto-save-helper.ts`, web dispatch inside `toggleAutoSave` (web: `notifyDirtyChange(start)` instead of returning) | `currentFileManager.setHasUnsavedChanges` — dirty UI and time-estimate invalidation still run. Desktop timers still start once and stop when clean. |
| Same function | Its `useStorageStore.subscribe` callback — changing the enabled state or interval still restarts the desktop service for dirty documents. |
| `app/svgedit/operations/import/handleImportFile.ts`, completed local scene open | `app/actions/beambox/svg-editor.ts` (`handleFile`) — retain unsaved-change and mode prompts, native path identity, additive-only rejection, image import, desktop recent update and startup handling. |
| `helpers/file/export/handlers/save.ts`, local download handoff (`downloadSceneCopy` resolves the Blob, `recordLocalSave` handles its own errors) | `saveOnWeb` via `saveFile` — repeated Save joins one request and reuses the confirmed name. Cache failure cannot turn a successful handoff into a failed Save. |
| Same file, desktop Save and Save As | `app/actions/beambox/menuActions.ts` — keep the native picker, filters, exact path, atomic writes, successful Save As recent and existing BVG handling. |
| Same desktop handlers | `helpers/file/export/utils/common.ts` — a canceled or stale save may never authorize a pending close or replacement. |
| `helpers/browserCopies/signals.ts`, outermost capture resume | `app/components/ObjectList/useObjectListModel.ts` — reset the object list cache only on document replacement. |
| Same resume signal | `helpers/browserCopies/draftWriter.ts` — resume eligible pending checkpoints, respect the existing retry policy for failed or oversized revisions and leave already committed revisions alone. |
| Same handoff | `helpers/file/export/utils/common.ts` unsaved prompt — continue only when the saved revision still covers the current document. A new edit or replacement during download returns false while preserving the delivered copy. |
| Same handoff | `saveOnWeb` via `saveAsFile` — ask for a name each time, preserve cloud ownership/dirty state on local download, return false on cancel/failure. |
| `app/svgedit/operations/import/importBvg.ts`, report whether scene content was applied | `handleImportFile.ts` — preserve the ordinary .bvg Open and cancellation paths. Keep failed loads out of recents. |
| Same SVG scene reader | `helpers/beam-file-helper.ts` — importing the embedded SVG still belongs to the binary scene's batch with its image/extension blocks. |
| Same SVG scene reader | `helpers/menubar/exampleFiles.ts` — localized example layers and model-specific settings still load. |
| Same SVG scene reader | `helpers/projectTemplates/openTemplate.ts` — apply a prepared SVG template before assigning its title. |
| Same SVG scene reader | `app/components/FirstProjectGuide/utils/loadStarter.ts` — add the starter scene to its parent command. |
| Same SVG scene reader | `helpers/api/beam-easy-api.ts` loadBVG — existing BVG import and subsequent preparation still run in order. |
| Same SVG scene reader | `apps/app/src/implementations/recentMenuUpdater.ts` — native .bvg recents retain their file path and existing menu update rules. |
| `app/svgedit/operations/import/setSvgContent.ts` | `importBvg.ts` — keep SVG sanitization, layer restoration and the undoable replacement of prior content. |
| Same SVG replacement | `app/svgedit/svgcanvas.ts` — retain the `setSvgString` entry point. |
| `helpers/beam-file-helper.ts`, forward the applied/failed result from readBeam | `handleImportFile.ts` — wait for the complete scene before marking a local open successful. |
| Same binary reader | `helpers/api/cloudFile.ts` — cloud opens validate owner and generation through decoding and conversion. Other callers use the normal revision checks without needing an account. |
| `helpers/api/flux-id/base.ts` | Initialization, rating, machine linking and credit consumers of getInfo — ignore a profile response that predates logout or a change of account. A refresh for the same active user remains valid. |
| `helpers/api/flux-id/index.ts` | Welcome cloud handoff via `helpers/fileImportHelper.ts` — wait for the existing startup lookup when necessary. Ordinary startup still calls init once. |
| `app/svgedit/currentFileManager.ts` | `helpers/file/export/handlers/cloud.ts` — retain the owner of a bound UUID in memory. Local saves and explicit new cloud copies can still change ownership. |
| `helpers/api/cloudFile.ts` | `app/components/beambox/TopBar/tabs/Tabs.tsx` — a delayed prompt or response must respect the originally selected document and account. Local rename still clears its old path. |
| `app/contexts/MyCloudContext.tsx` | Welcome `TabMyCloud.tsx` and editor `MyCloud.tsx` — apply the latest list in current sort order without mutating response objects. Preserve single-click handoff on Welcome, double-click open in the editor and the retry state when no list exists. |
| Same API | `app/components/dialogs/myCloud/MyCloud.tsx` and `app/contexts/MyCloudContext.tsx` — retire the previous account's list and prevent pending downloads, duplicates and deletes from affecting a different account. |
| Same binary reader | `helpers/menubar/exampleFiles.ts` — binary examples still load as newly named projects. |
| Same binary reader | `helpers/projectTemplates/openTemplate.ts` — accept complete native template variants before applying the template title. |
| Same binary reader | `helpers/browserCopies/openCopy.ts` — only a complete load may replace the local writer and adopt the source draft or recent. |
| Same binary reader | `helpers/autoSaveRecovery/restoreBackup.ts` — the current file and pending recovery record survive a failed restore. |
| Same binary reader | `apps/app/src/implementations/recentMenuUpdater.ts` — desktop recents still restore binary artwork, including previously supported extension blocks. |
| `helpers/image/updateImageDisplay.ts`, optional decode failure propagation | `helpers/beam-file-helper.ts` — decode sources at native size before publishing a scene and report invalid image bytes. |
| Same image helper | `helpers/color/setElementsColor.ts` — ordinary color conversion keeps existing display updates. |
| Same image helper | `helpers/image/updateImagesResolution.ts` — preserve both requested and native resolutions. |
| Same image helper | `helpers/layer/convertShapeToBitmap.ts` — retain the current bitmap conversion flow. |
| Same image helper | `helpers/layer/full-color/splitFullColorLayer.ts` — keep both split operations and their current display handling. |
| Same image helper | `app/svgedit/bitmapInstances/display.ts` — render shared variants at native size. |
| `app/svgedit/bitmapInstances/display.ts`, read the alternate display created during a workarea conversion | `helpers/beam-file-helper.ts` — restore the original on both displays and redraw only the ones that changed color mode. |
| Same bitmap helper | `helpers/color/setElementsColor.ts` — placements share the display for their layer's color mode. |
| Same bitmap helper | `helpers/image/updateImagesResolution.ts` — preserve per-placement dimensions and the existing export resolution policy. |
| `helpers/file/export/handlers/cloud.ts`, successful save notification | `app/actions/beambox/menuActions.ts` Save to Cloud — the server response determines success. Canceling a name prompt or a denied upload leaves the draft. |
| Same cloud save | `helpers/file/export/handlers/save.ts` saveFile — preserving the bound cloud UUID and usual error handling takes priority over draft bookkeeping. |
| `app/svgedit/currentFileManager.ts`, document-generation notification on `clear` and `setCloudFile` (`notifyDocumentReplaced`, no-op without a listener, so desktop is unaffected) | `app/svgedit/svgcanvas.ts` clear — create and select the new empty layer and reset undo before accepting edits for the new project. |
| Same clear notification | `handleImportFile.ts` — replace the prior identity only for the successfully opened local scene. |
| Same clear notification | `helpers/menubar/exampleFiles.ts` — an example drops its old binding and acquires its example name. Later manual edits can have a draft. |
| Same notification on `setCloudFile` | `helpers/api/cloudFile.ts` openFile — the cloud document replaces the previous one; it is never drafted. |
| `helpers/file/export/utils/beam.ts` `generateBeamBuffer({ keepEditing, thumbnail })` (defaults false / true) | `save.ts`, `cloud.ts` — explicit saves write a preview and ask `getSvgString` for `{ includeFileNotes: true }`. |
| Same serializer | `auto-save-helper.ts` — desktop backups pass `keepEditing: true` and retain the preview. |
| `app/svgedit/svgcanvas.ts` `svgCanvasToString` / `getSvgString`, `SvgStringOptions.keepEditing` | Save, Save As, cloud save, export and job preparation retain their ordinary selection and tool behavior. Background draft and desktop backup captures preserve a path in progress, node editing and multi-selection by serializing a copy. |
| `helpers/file/export/utils/common.ts`, Don't Save marks a discard intent | `toggleUnsavedChangedDialog` callers (`handleImportFile`, `showWelcomePage`, `DeviceSelector`, `svg-editor.ts` clearScene, `menuActions`, `font-funcs`, `web-need-connection-helper`, `exampleFiles`) — same answers (true / false / save result) and same buttons. |
| `helpers/fileImportHelper.ts`, `FileData` gains `{ type: 'browser-copy' }` and its branch in `importFileInCurrentTab` | `SvgEditor.tsx` pending open, Welcome Open / drop / My Cloud / examples, desktop `TabEvents.ImportFileInTab` — the other types load exactly as before. |
| `app/components/beambox/SvgEditor/SvgEditor.tsx`, renders `EditorBrowserCopies` (null on desktop) | `app/pages/Beambox.tsx` — init once, explicit pending open before any recovery offer (the child effect reads `window.importingFile` before the editor consumes it). |
| `app/components/settings/modal/SettingsModal.tsx`, confirmed reset | `showSettingsModal` in that file — await erasure before reload, keep the normal reset confirmation, IP and preference handling, and desktop path. |
| `helpers/auto-save-helper.ts:190` `toggleAutoSave`, desktop branch (D1: turning clean also drops this tab's pending-backup entry) | `app/svgedit/currentFileManager.ts` setHasUnsavedChanges starts one timer when dirty and stops it when clean. `helpers/autoSaveRecovery/handleWindowClose.ts` stops the timer only on approval. The web branch still calls `notifyDirtyChange`. A failure to update the record is logged and never reaches the caller. |
| Same file, the interval tick (`:163` records the backup it just wrote) | The tick itself — same interval, folder, file name (`beam-studio autosave-<time>-<tab id>.beam`), rotation down to `fileNumber`, and the folder-missing alert with its Open Settings button. The file is written whether or not the entry can be. If publishing the index fails, defer rotation until the next successful tick so the last indexed file remains available. |
| Same file, the `useStorageStore.subscribe` callback (`:207`) | Preferences > Auto Save (`app/components/settings/modal/SettingsModal.tsx` `setConfig`) — changing Enabled or Save Every still restarts the desktop timer for a dirty document (now without dropping its pending entry); the web path is the same two `toggleAutoSave` calls as before. |
| Same file, `getConfig` / `setConfig` / `init` / `applyDefaultConfig` (untouched) | `app/actions/beambox/beambox-init.ts`, `SettingsModal.tsx`, `app/components/settings/categories/AutoSave.tsx` — defaults, the stored config and the Preferences page are unchanged. |
| `apps/app/src/main.ts` via `helpers/autoSaveRecovery/handleWindowClose.ts` | `apps/app/src/node/tabManager.ts` closeWebContentsView — send CloseReply(false) on Cancel or failed Save to settle only the pending close. Keep the dirty document and backup. A later tab close must not resume a cancelled Quit. CloseReply(true) stops the timer, invalidates unfinished writes and retires the pending entry. |
| `helpers/file/export/utils/common.ts` unsaved dialog | Close, Quit and replacement callers — handle a rejected Save like a cancelled Save. Keep the editor usable for a retry. |
| Desktop `helpers/fileImportHelper.ts` and `apps/app/src/node/tabManager.ts` | Welcome, Open and OS file handoffs — dispatch a queued file to its own allocated tab even if another tab gains focus. Honour tab capacity. Wait at most 30 seconds for the target renderer to signal readiness. Its file read has no such deadline. A failed load must not promote the path in Recents. Cloud handoff still carries the initiating account in memory. |
| `apps/app/src/implementations/fileSystem.ts` and `interfaces/IFileSystem.d.ts` | `apps/app/src/implementations/recentMenuUpdater.ts`, `apps/app/src/implementations/dialog.ts` and `app/components/welcome/TabRecentFiles.tsx` — encode local paths exactly once for reads and thumbnails. Preserve the native path for saving and history, including literal percent signs, question marks and hashes. |
| Desktop backup Restore | Recheck the document revision after opening progress. Leave a newer edit or replacement document intact. |
| `apps/app/src/node/tabManager.ts`, new sync handler `TabEvents.GetSessionId` (`:66`) and the module constant behind it | `setupEvents` — normal blank tab creation, preloading, focus and `StorageValueChanged` forwarding still work during recovery and targeted imports. |
| `apps/app/src/implementations/storage.ts` | `storageStore.ts` initialization and reload — hydrate the recovery key from main, preserve all other preferences. |
| `apps/app/src/implementations/storage.ts` | `helpers/output-error.ts` — retain the existing preference keys for diagnostics. |
| `app/constants/ipcEvents.ts`, `GetSessionId`, `GetPendingBackups` and `CommitPendingBackups` | Every importer of `TabEvents` (main process and renderers) — all existing event names and values are unchanged. |
| `interfaces/IStorage.d.ts`, one new optional key `'auto-save-pending-backups'` | `app/stores/storageStore.ts`, `apps/app/src/implementations/storage.ts`, `apps/web/src/implementations/storage.ts` — other keys keep their types. `app/constants/storageConstants.ts` `getStorageKeys` (the web adapter's list) is not extended: the web never writes this key. |
| `app/components/browserCopies/RecoverySuggestion.tsx`: `onLater` optional, new optional `onDiscard`, `draft` narrowed to the three fields it reads | `EditorBrowserCopies.tsx`, `WelcomeNotice.tsx` — both still pass a `DraftMeta` and `onLater`: the same markup, Restore and Later, Esc is Later. |
| `app/components/browserCopies/BrowserCopies.module.scss`, new `.region.backup-list` | The web components of that folder — no existing rule changed; none of them uses the new class. |
| `app/components/beambox/SvgEditor/SvgEditor.tsx`, renders `EditorBackupRecovery` (null on web) after `EditorBrowserCopies` | `app/pages/Beambox.tsx` — init once, explicit pending open before any recovery offer, the web draft column unchanged. On desktop the notice is absent unless an earlier run left a backup. |
| `interfaces/ILang.ts`, `app/lang/en.ts`, `app/lang/zh-tw.ts`: one new key `autosave.restore_failed` | `app/lang/index.ts` `getLang` — existing keys unchanged. The other 21 locales need the key in the translation pass; until then the type check reports them and the restore-failed alert has no text there (`getLang` has no per-key fallback). |
| `interfaces/ILang.ts` and `app/lang/*.ts` (one new `browser_copies` block; en and zh-tw only so far) | `app/lang/createI18n.ts` — existing labels still resolve in each supported locale. The other 21 locales get the block in the translation pass (type check reports them until then). |

Desktop's menu, file scanning cards, auto-save folder UI and cloud API need no new caller (none was added). For the web feature `apps/web/src/implementations/` and `apps/app/` are untouched: the storage lives in `packages/core` behind `isWeb()` and an IndexedDB probe, so the desktop renderer never opens it. The desktop recovery (D1) touches `apps/app/src/main.ts` and `apps/app/src/node/tabManager.ts` as listed above, and nothing under `apps/web/`. Embedded project data must stay in the native format so file-mode gates, save/export restrictions and the normal font-resolution UI still apply. Preserve the dirty-state beforeunload handler in `app/actions/beambox/svg-editor.ts:837` even after a successful checkpoint.

## Design

### Decide on retention in context

Welcome gains **Recent Files** on web. Select it by default when there is a draft or retention is on. Otherwise keep the current landing tab, with a compact recovery choice above Start on the first visit. Offer the same choice in the editor at the first committed change or eligible Open if still undecided. This is an inline region. Editing and opening work immediately. Until the user opts in, persist no project information. Skip remembers only the preference.

```text
Keep projects on this browser?
Anyone using this browser profile can open these copies.
Clearing site data removes them.
[Keep copies here]  [Skip on this browser]
```

A working editor shows one compact status near the document title or above the canvas on a phone. On change, keep the previous timestamp until commit. Clicking the status opens the local-copy manager in place without navigating away from work. Closing returns to the invoking control.

```text
Untitled *                      [Draft kept at 14:32]
```

### Return to a draft or a recent

On Welcome, show the newest available draft above Start even if a different content tab was selected. **Later** dismisses the suggestion for this visit. Keep every recoverable draft in the tab. On direct editor reload show the suggestion before first edit, only above an untouched canvas. If the user has started editing, the action opens the manager and requires the ordinary unsaved-change decision before any replacement. An explicit file handoff always wins over an automatic suggestion.

```text
Recover a draft
Untitled · Today, 14:32 · beamo
[Restore]   [Later]

Recent Files                          [Manage copies]
Drafts
Untitled · Today, 14:32               [Restore] [Discard]
Recent copies
[preview] Tags.beam · Beambox II · Today, 14:20  [Open copy] [Remove]
[preview] Tags.beam · beamo · Yesterday, 09:10   [Open copy] [Remove]
```

Sort each group newest first. Use localized date and time, including seconds on identical names/times and an ordinal if still tied. No filesystem path. A missing thumbnail uses the existing file glyph. Restore into a local, dirty document with the original display stem or Untitled. A recent opens locally and clean. A Welcome recovery action hands only the store record ID and expected revision to the new editor in memory. The destination re-reads and validates that record after the canvas is ready. Show a recoverable error if another tab removed it meanwhile. The first subsequent local Save goes through the existing naming flow. Neither action binds a disk path or cloud UUID. Retain the source draft through loading, failures and another crash.

```text
Manage copies
3 recent copies · 1 draft · 12 MiB / 100 MiB
[Turn off and clear]                         [Close]

Turn off and clear browser copies?
All drafts and recent copies in this browser profile will be removed.
[Cancel]                       [Turn off and clear]
```

Row Discard/Remove uses a smaller confirmation naming that copy. Show a draft's last time before deleting it. Removing a recent leaves its distinct unsaved draft accessible. Management with retention off shows the opt-in explanation. Before confirming Reset Beam Studio on web, include the local-copy consequence in its existing dialog. A confirmed app reset clears this database along with its choice. Clear calculations include any suspended writers. If erasure fails, keep the retry visible before reload.

### States, input and wording

| English | Traditional Chinese |
| --- | --- |
| Keep projects on this browser? | 要在此瀏覽器保留專案嗎？ |
| Anyone using this browser profile can open these copies. Clearing site data removes them. | 使用此瀏覽器設定檔的人都能開啟這些副本。清除網站資料會移除副本。 |
| Keep copies here / Skip on this browser | 在這裡保留副本／此瀏覽器略過 |
| Recent Files / Drafts / Recent copies | 最近的檔案／草稿／最近的副本 |
| Recover a draft / Restore / Later | 復原草稿／復原／稍後再說 |
| Open copy / Remove / Discard | 開啟副本／移除／捨棄 |
| Manage copies / Turn off and clear | 管理副本／關閉並清除 |
| Turn off and clear browser copies? | 要關閉並清除此瀏覽器的副本嗎？ |
| All drafts and recent copies in this browser profile will be removed. | 將移除此瀏覽器設定檔內的所有草稿與最近的副本。 |
| Discard draft “%s”? / Remove copy “%s”? | 要捨棄草稿「%s」嗎？／要移除副本「%s」嗎？ |
| %d recent copies · %d drafts · %s / 100 MiB | %d 個最近的副本 · %d 份草稿 · %s / 100 MiB |
| Loading browser copies… / No drafts or recent copies yet. | 正在載入瀏覽器副本⋯／目前沒有草稿或最近的副本。 |
| Keeping draft… / Draft kept at %s | 正在保留草稿⋯／草稿已於 %s 保留 |
| Browser copies are off. / Browser storage is unavailable. Save a file to keep your work. | 瀏覽器副本已關閉。／無法使用瀏覽器儲存空間，請儲存檔案以保留作品。 |
| This project exceeds 50 MiB. Save a file to keep these edits. | 此專案超過 50 MiB，請儲存檔案以保留這些變更。 |
| Storage is full. Remove a copy or save a file. | 儲存空間已滿。請移除副本或儲存檔案。 |
| Couldn't keep these edits. / Last draft kept at %s / No draft kept yet. | 無法保留這些變更。／上次於 %s 保留草稿／尚未保留草稿。 |
| Couldn't open this copy. / Couldn't clear copies. Try again. | 無法開啟此副本。／無法清除副本，請重試。 |
| This cloud project uses My Cloud. | 此雲端專案使用「我的雲端」。 |
| Reset will also remove drafts and recent copies kept in this browser. | 重設也會移除此瀏覽器保留的草稿與最近的副本。 |
| Save a file / Retry / Cancel / Close | 儲存檔案／重試／取消／關閉 |

Pluralize counts and localize date separators. Quoted names are escaped plain text. Loading is distinct from an empty successful read. Read errors offer Retry and removal of a specific corrupt entry. Quota/oversize/blocked states keep Save a file available. A failed purge keeps automatic writes suspended and a visible Retry until the result is known.

At phone width stack time, name and controls in reading order. Default focus in destructive prompts is Cancel. Use native buttons, Enter/Space, Esc for Later or Cancel and return focus to the row, next row or section heading. Announce recovery availability and write failure once with a polite status. Avoid announcing each successful periodic write. No machine, offline and signed-out local use all follow the same flow once the app and required project resources are available.

### As built (2026-12-10)

Where the draft left a choice open or the code needed a reading, this is what was built:

- **Placement of the editor status.** The status, the in-editor retention choice and the reload recovery offer sit in one column at the top centre of the canvas (`EditorBrowserCopies`), not inside the top bar, whose web layout is a tight three-column grid. On phones the column starts below the file-name strip.
- **Reload offer after editing starts.** The offer is shown only above an untouched canvas (fresh document, nothing dirty); with the first edit it disappears rather than turning into a manager button. Every draft stays reachable from the status (manager) and from Welcome > Recent Files, and opening one from there goes through the ordinary unsaved-changes question.
- **Writer identity.** Each document of each page load writes under its own random draft id, created at its first checkpoint. The sessionStorage hint only orders the reload offer. Liveness uses the Web Locks API: a writer holds `beam-studio-draft:<id>` while its document is open; drafts with a held lock are never offered unsolicited. Without the API every draft can be offered.
- **Revision.** The writer counts every dirty notification (each committed change, undo and redo) for the current document; that count is the draft revision and the handoff revision a Save promotes. Checkpoints are serialized without the preview block (`generateBeamBuffer({ thumbnail: false })`); recents keep the saved or opened file, preview included.
- **Checkpoints never interrupt an edit (fixed 2026-12-12).** A timed checkpoint waits while a press is held or the pen has a path under way (`svgCanvas.getStarted()`, `pathActions.hasDrawingPath()`) and tries again 2 s later; the edit commits its own change once it is done. The scene is read with `keepEditing`, so serializing no longer runs `pathActions.clear()`: before this, a checkpoint 2 s after the previous change threw away the path being drawn (the next click started a new one) and ended path node editing. A flush that does not wait (page hidden, rerun) can therefore carry a half-drawn path, as it is on screen. A multi-selection is no longer ungrouped either: its members are written in their own layers from a copy of the scene (`withTempGroupsUngrouped`, which mirrors `ungroupTempGroup`), so the objects stay selected on the canvas and the draft matches what an explicit save would write (byte for byte in the browser check, 2026-12-12).
- **Integrity.** Records carry `sha256:` digests (WebCrypto), or `fnv1a:` where WebCrypto is missing (plain http). Length, digest and the `Beam` signature are checked before a copy touches the canvas.
- **Discard tombstones.** A user discard writes a tombstone so that a suspended writer of that draft cannot write it again; its next change starts a new draft. Clearing removes the tombstones.
- **Clear during background work (2026-12-13).** Skip or a newer clear generation invalidates pending candidates, timers and in-progress conversions, checkpoints and downloads, even if the next observed choice is already Keep. Only a fresh edit or explicit local open/save can start retaining work again.
- **Download ordering (2026-12-13).** `helpers/browserCopies/localFiles.ts` tracks the originating writer and work area through background processing. For the same destination, a later successful handoff supersedes older pending thumbnails. A renamed Save As gets its own destination. Switching documents after handoff leaves the prior promotion running without touching the new writer. `helpers/file/export/handlers/save.ts` keeps changes made during serialization dirty.
- **Restore conflicts (2026-12-13).** `helpers/browserCopies/openCopy.ts` restores the base revision captured by `draftWriter.ts`. A legacy draft with no recorded base or a base changed by another tab saves to a separate recent.
- **Save and restore ordering (2026-12-13).** `helpers/file/export/handlers/cloud.ts` and `save.ts` compare the editor revision before writing and before clearing the unsaved indicator. This includes undo, redo, renames and rebinding. A stale upload can exist on the server, but leaves the editor and its drafts alone. Cloud cleanup in `helpers/browserCopies/localFiles.ts` also checks the original writer and uploaded revision after a pending checkpoint settles. `openCopy.ts` rechecks the revision approved for replacement after storage, verification and progress startup. `signals.ts` notifies the writer when the last capture pause ends so it can reschedule missed checkpoints.
- **Opt-in after an open.** A local file opened (or saved) while the choice is undecided is held in memory for that document only; choosing Keep copies here keeps it as a recent, Skip forgets it.
- **Don't Save then Welcome.** Leaving for Welcome after Don't Save is not a document replacement, so the draft is retained, like closing the tab.
- **Database.** `beam-studio-browser-copies` v1 with stores `settings`, `drafts` and `recents` (metadata only), `payloads` (Blob plus optional preview) and `tombstones`. Every write checks the retention choice and the clear generation inside its transaction.

### Desktop: recover auto-save backups (D1, as built 2026-12-11)

Code references in this subsection were checked on `claude/t1-b` (cut from `simon` at `77cbf5ef8`).

- **No crash detection.** The app keeps a record of *pending backups* instead (`helpers/autoSaveRecovery/pendingBackups.ts`, contract below). The auto-save tick adds or refreshes this tab's entry right after it writes the file (`helpers/auto-save-helper.ts:163`). The entry goes when the document's unsaved state ends normally. An entry that is still there at a later launch, with its file, is by construction work that was lost.
- **Where the unsaved state ends.** Every save, replacement and reset already funnels through `currentFileManager.setHasUnsavedChanges(false)` → `toggleAutoSave(false)` (`app/svgedit/currentFileManager.ts:45`): the save paths in `helpers/file/export/handlers/save.ts` (four) and `cloud.ts:122`; `currentFileManager.clear()` (`:109`, called for a cleared scene by `app/svgedit/svgcanvas.ts:2005`); a completed open in `app/svgedit/operations/import/handleImportFile.ts:213`, `importBvg.ts:363` and `apps/app/src/implementations/recentMenuUpdater.ts:77`; examples, templates and starters (`helpers/menubar/exampleFiles.ts:152`, `helpers/projectTemplates/openTemplate.ts:60`, `app/components/FirstProjectGuide/utils/loadStarter.ts:58`); and leaving for Welcome (`app/components/beambox/TopBar/showWelcomePage.ts:10`). That one point drops the entry (`auto-save-helper.ts:203`). Closing a tab, the window or the app with Don't Save leaves the dirty flag set, so the close reply drops it too (`helpers/autoSaveRecovery/handleWindowClose.ts`), before it tells the main process the tab may close. A backup that was still being serialized when the document turned clean is written as before but not recorded (`unsavedEpoch`, `auto-save-helper.ts:21`). Changing the Auto Save settings restarts the timer and keeps the entry.
- **Which run wrote it.** Tab ids are webContents ids and start over at every launch, so the main process hands every tab the same random id for this run (`TabEvents.GetSessionId`, `apps/app/src/node/tabManager.ts:20` and `:66`). An entry is keyed by run and tab; entries of another run are the leftovers. Clock comparison was ruled out (a power cut can reset the clock).
- **Several tabs, one record.** Main owns a separate `auto-save-recovery.json` store. A tab reads the latest record via `storage.get` and `TabEvents.GetPendingBackups`. Main handles `TabEvents.CommitPendingBackups` in `apps/app/src/node/tabManager.ts` and broadcasts a successful update using `TabEvents.StorageValueChanged`. On a conflict the renderer reapplies its change to a fresh read, up to eight attempts. On failure keep the previous registered backup and defer rotation.
- **Offered once, in one tab.** `EditorBackupRecovery` (mounted by `SvgEditor.tsx`, null on web) asks `claimRecoveryNotice()` when its tab is one of the window's tabs — a preloaded tab builds its editor before the user opens it (`tabManager.ts:319`), so it waits for `tabController.onTabsUpdated`. The first tab to ask while leftovers exist is written into the record as the notice holder of this run; any other tab gets `false`. Entries whose file no longer exists are dropped there, silently. Welcome shows nothing.
- **The notice.** One backup reuses the web's `RecoverySuggestion` card (same place, look and heading; “name · time”), with Discard instead of Later. Several are listed under the same heading, newest first, each with Restore and Discard; same-named backups of the same minute show seconds (`browserCopies/utils/formatCopyTime.ts`). It stays in the holder tab until every backup is answered: there is no Later and Esc does nothing, because Discard is final. Discard asks no confirmation: the file stays in the folder.
- **Restore** (`helpers/autoSaveRecovery/restoreBackup.ts`) asks the ordinary unsaved-changes question, checks the signature and final byte, passes the bytes to `beamFileHelper.readBeam` (`helpers/beam-file-helper.ts`) to verify the SVG block and every block boundary before applying the scene, then makes it an unsaved local document: no path, not a cloud file, the original name, dirty. Save therefore asks where to save and never writes into the Auto Save folder. The entry is **moved to the restoring tab** rather than dropped: it leaves the notice, goes when the restored document is saved or closed normally, and is offered again if this run ends badly too before the next backup (open decision 3). The backup file is left for the rotation.
- **Failure.** A file that vanished after the notice listed it drops its entry and says so; a file that cannot be loaded keeps its entry. Both show `autosave.restore_failed` with Open current Auto Save folder (the folder of that backup, where earlier ones may be). Bookkeeping failures are logged and never break a backup, a save or a close.
- **Wording.** Reused: `browser_copies.recover_title`, `.restore`, `.discard`, `autosave.open_current_folder`, `autosave.cannot_open_folder`, `topbar.untitled`. New: `autosave.restore_failed`.

## Data contracts

| Proposed origin-local data | Meaning |
| --- | --- |
| Settings record | Schema version, retention choice and monotonically increasing clear generation. No user identifier. |
| Recent | Random document ID, revision, display name, work area, last used time, byte count, optional small thumbnail, content digest and native .beam Blob. |
| Draft | Separate ID per working session/document, parent recent ID and its original revision (`parentRecentRevision`) if any, display stem, timestamp, committed revision, byte count, content digest and native .beam Blob. |
| Transaction | Metadata, payload, replacement of an older revision and any permitted evictions succeed or fail together. Lists read metadata only. |

1. Use IndexedDB with a real temporary Blob write/read/delete probe. Opening a database alone does not establish writability. No localStorage/base64 fallback. Use neither file handles nor the original file path. A future File System Access mode would require feature detection, an explicit picker gesture and a permission/revocation UX. Probe `showOpenFilePicker` and `showSaveFilePicker` independently before enabling their respective actions. A denied or revoked handle, an unsupported picker or a moved file returns the user to ordinary Open/download. Never ask for file access during startup. Browser support and quotas were not verified offline.
2. Separate open, save, user discard, cloud binding, dirty change and document replacement signals. A generic clean event can occur while loading. It is insufficient evidence to promote or erase a draft. Reuse the dirty notification and history revision in `app/svgedit/history/undoManager.ts` to coalesce writes. Carry a document generation across asynchronous work. Recheck it, the clear generation and the revision before publishing. Pause capture during load and while identity is unresolved. For cloud opens, resume only after the destination binding is established. For recovery, validate length, digest and supported scene structure before changing the canvas. If a restore or schema read fails, leave the prior drawing and the stored bytes available for retry.
3. On successful eligible local .beam/.bvg open, create a recent (normalize .bvg to a complete .beam after import). Opening two unrelated files starts two identities even with identical names. Opening a recent reuses its ID and remembers its base revision. If a second tab has since saved a different revision, fork a separate named recent on handoff so both copies can reopen. An untitled first save creates a recent. Ordinary saves update it and a renamed Save As forks it. Never obtain a recent from a lone filename, cloud read, example open, image export or canceled dialog.
4. Start a draft after a committed edit of an eligible document. Keep only its latest complete revision. Try after 2 s idle and at least attempt every 30 s during sustained editing. On hidden/route exit attempt an early flush while the document is still valid. Crash or suspension may lose changes after the displayed time. Never depend on beforeunload for the first write.
5. Successful local download handoff promotes **the exact handed-off revision** and retires its draft in one transaction. A newer dirty revision survives. If promotion fails, retain the prior draft. Explicit Don't Save followed by a completed document replacement retires that session's draft. Cancel/failed replacement leaves it. Ordinary tab closure retains it. Saving a local document to My Cloud retires its matching draft only after server success and excludes subsequent cloud edits. Prior independent local recents remain manageable.
6. On editor reload, prefer the draft ID associated with that tab’s last document. An opaque sessionStorage hint can point to that record but never conveys write ownership. On a fresh session suggest the most recently committed unattended draft. Suppress unsolicited recovery banners for projects known to be open in another live tab. A suspended or vanished tab cannot indefinitely block manual Restore. A new tab always receives a new writer identity, even if sessionStorage was duplicated. Restore forks a writer. Transfer ownership of a source draft only once the replacement checkpoint commits. Concurrent restores must compare source revisions and never delete another writer's newer work. An active draft in a different editor may be opened as a copy. A confirmed discard invalidates the targeted generation so suspended tabs cannot resurrect it.
7. The proposed limits are ten recents, 50 MiB per payload and 100 MiB combined including previews. Evict least-recently-used recents first inside the successful transaction. Never auto-evict an unsaved draft for space. At the cap, retain the last committed version and offer management/download. No time expiry for drafts. A site-data purge or browser eviction can remove all data. Reset/clear broadcasts invalidation, and every transaction checks it, even after a suspended tab wakes.

**Desktop pending-backups record (D1).** Stored under the key `'auto-save-pending-backups'` (`interfaces/IStorage.d.ts`, types in `helpers/autoSaveRecovery/types.ts`) in the main process's dedicated `auto-save-recovery.json` ElectronStore, shared by all tabs and kept across launches. The web never writes it.

| Field | Meaning |
| --- | --- |
| `backups[]` | At most one entry per (`sessionId`, `tabId`): the newest backup of one document that still has unsaved changes. |
| `backups[].path` | Absolute path of the backup .beam in the Auto Save folder, as `auto-save-helper` wrote it. |
| `backups[].name` | The document's name as the title showed it; `null` for an untitled drawing. |
| `backups[].writtenAt` | When the file was written, ms since the epoch. Shown in the notice. |
| `backups[].tabId` | The webContents id of the tab that owns the entry. Unique within one run only. |
| `backups[].sessionId` | The run of the app that owns the entry (`TabEvents.GetSessionId`). An entry of any other run is a leftover to offer. |
| `notice` (optional) | `{ sessionId, tabId }` of the tab that shows the notice. Valid for its own run only; a notice of an earlier run is ignored and overwritten. |

Rules: an entry is added or replaced only by its owner, after the file is on disk; removed by its owner when the unsaved state ends normally, by the notice holder on Discard, and by any reader that finds the file gone (entries of the current run are never checked against the disk: their file may still be on its way). Restore rewrites the leftover as the restoring tab's own entry. A stored value of any other shape reads as an empty record. No document content, no user identifier; the document name and a local path are stored, as the settings store already does for recent files.

### D1 recovery integrity (2026-12-13)

- **Settings isolation.** In `apps/app/src/node/tabManager.ts`, read the legacy key once when the dedicated store lacks a record. Persist an empty record even after the last removal. Leave settings untouched so another renderer can safely finish writing them. Verify by pausing a preference write after it reads config.json, committing a backup in another tab, and finishing the write. Both changes must survive. Reopen with an empty index and a stale legacy entry and confirm the notice stays empty. Read failures must leave the previous backup untouched.
- Two renderers may read the same prior record. `helpers/autoSaveRecovery/pendingBackups.ts` submits expected and next records through `TabEvents.CommitPendingBackups` in `app/constants/ipcEvents.ts`. `apps/app/src/node/tabManager.ts` compares and commits synchronously, broadcasts the committed state with the existing StorageValueChanged event, and refuses a stale record. Recompute after a conflict. The notice must retain both tabs, including after a normal close in one tab. Other settings continue to use the existing store.
- Cancel Quit at a dirty tab, then close an unrelated tab. The first document and its recovery entry must remain. Repeat after a rejected Save. Accepting a close retires its backup even if a delayed write completes later. Start Restore and edit while progress opens. The newer edit must survive.
- On desktop open two recent files while switching focus to a third tab. Verify content and titles against their source paths. Repeat with missing files and paths containing spaces, literal `%20`, `#` and, where allowed, `?`. Check entries, thumbnail and Save destination.
- `TabManager.closeWebContentsView` cancels its fallback timeout when the renderer answers or opens a save prompt. An unresponsive tab still closes after ten seconds.

- Keep the previous backup and its notice through serialization and atomic replacement. A second tick must not overtake a slow write. A rejected write must leave the old files intact and allow the next tick to try again. A document saved or replaced in flight must not regain a pending entry.
- `helpers/beam-file-helper.ts` checks the BEAM header, size table, nested binary records, SVG, supported extension types and final marker before application. An embedded zero inside a truncated payload cannot terminate a file. Older files with free-form metadata or no miscellaneous settings remain readable. Resolve image IDs directly in the detached SVG, including numeric IDs, and verify the encoded images before changing the drawing.
- `app/svgedit/operations/import/importBvg.ts` and the BEAM reader check the confirmed editor revision after file I/O and preparation. Pause draft capture only while applying the prepared scene. On a later failure, unwind the uncommitted load command and keep the original document available for recovery and Save.
- The desktop timer in `helpers/auto-save-helper.ts` uses `apps/app/src/implementations/fileSystem.ts` writeFile, also used for normal Save. It must preserve existing editing tools. Restore, browser copies, recent files and cloud import all rely on `helpers/beam-file-helper.ts` readBeam to reject an incomplete container before applying the scene.

### Open failures and refresh ordering (2026-12-13)

`app/svgedit/operations/import/handleImportFile.ts`, `importBvg.ts`, `helpers/api/cloudFile.ts` and desktop `apps/app/src/implementations/recentMenuUpdater.ts` must commit the path, cloud ID and clean state only on successful application. If a cloud or recent-file fetch completes after an edit or document replacement, ignore it before applying the scene. Check uppercase extensions, a rejected reader and unreadable files. `app/components/welcome/TabRecentFiles.tsx` must retry unavailable paths on refocus, reject late results from an older scan and keep removals while scanning. A missing thumbnail still allows an otherwise valid file to open.

On a cold launch, an explicit local open or download in `helpers/browserCopies/localFiles.ts` can start before the initial preference read. With Keep enabled after an earlier Clear, the first file still belongs in Recents. Verify this in a fresh tab with a nonzero persisted generation. A concurrent clear, Skip or replacement of the active document must still fence off stale work.

### Account-bound handoff

The cloud variant of `FileData` carries the initiating account email across the existing in-memory Web or Electron tab handoff. Only the live file manager retains the owner of the open cloud UUID. No new field enters URLs, recent-file records, browser drafts or BEAM bytes. Requests already accepted by the server may complete. The renderer ignores stale results and rolls back an incomplete scene install.

## Performance / packaging

Ship the UI and storage adapter with the web build. One serialization at a time per editor, at most one latest pending revision. Reuse the completed save Blob when possible. Skip unchanged revisions and lazy-load thumbnails outside the initial list read. Bench a simple two-layer vector and an image-heavy 40 MiB fixture while typing, panning and saving. Record commit latency, longest main-thread stall and peak bytes on a classroom tablet before approving the default limits. No measured times are claimed.

## Rollout (PR plan)

1. **Built 2026-12-10.** Ship opt-in local drafts, direct reload and Welcome recovery, timestamps, erasure, reset and failure states together. Users can recover an unnamed project immediately.
2. **Built 2026-12-10, together with step 1** (no schema migration needed: both shipped in schema 1). Add the bounded recent library, source identity, Open/Save As integration and metadata-only list. Migrate the draft schema in place. Preserve existing draft IDs and payloads.
3. **Partly verified 2026-12-13.** Two isolated Chromium 159 tabs with real IndexedDB and BroadcastChannel passed concurrent saves, stale draft restoration, reverse completion, Skip, Clear and cold-start checks. The canvas and UI used test doubles. Verify the complete workflow, full-storage and offline behavior across supported browsers and a classroom tablet.
4. **Desktop recovery built and IPC verified 2026-12-13.** Two isolated Electron renderers exercised backup persistence and claim arbitration. An isolated Electron 43.8.1 run with the real tab manager and synthetic renderer pages verified reversed readiness, cancellation, early destination close and a literal path combining Unicode, percent, spaces, hash and question mark. The manual D1 test in the complete desktop app remains open. All 23 language packs include `autosave.restore_failed`.

## Open decisions

1. ~~**Shared profiles.** Opt in once on the profile, or enable by default with opt-out. Recommend opt-in. Deferring past release would leave previously captured student work on devices without the agreed disclosure.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet.
2. ~~**Storage budget.** Launch at 100 MiB combined / 50 MiB each, or fund a larger tested tier for image-heavy work. Recommend the bounded launch, subject to tablet measurements. Raising limits later is simple. Lowering them later requires a retention transition for existing drafts.~~ Built as recommended 2026-12-10 (`helpers/browserCopies/constants.ts`: 10 recents, 50 MiB per payload, 100 MiB combined); the product owner has not confirmed it yet, and the tablet measurements are still owed.
3. **Desktop: what Restore does with the entry.** Built 2026-12-11: the entry moves to the restoring tab, so a second crash before the next backup interval still offers it. The alternative is to drop it at Restore; then such a crash loses the work a second time, silently. Not confirmed by the product owner.
4. **Desktop: no Later.** Built 2026-12-11: the notice stays in the tab that shows it until each backup is restored or discarded, and comes back at the next launch if left unanswered. A Later that hides it for this run would be one more button; not built.
5. **Desktop: the rotation can remove an offered backup.** `auto-save-helper.ts:141` keeps the newest `fileNumber` files whatever they are, so heavy editing after a crash can rotate away a backup that is still offered, and more unsaved tabs than `fileNumber` lose the oldest tabs' backups even before a crash (the entry is then dropped, silently). Protecting offered files changes the rotation, which D1 was told to leave alone. Decide whether to exempt them.
6. **Desktop: heading.** Built 2026-12-11 with the web's “Recover a draft” (`browser_copies.recover_title`) so both products read the same. A desktop-specific “Recover unsaved work” would need one more string in 23 locales.
7. **Desktop: where Restore opens.** Built 2026-12-11: in the tab that shows the notice, after the ordinary unsaved-changes question. With several backups the user restores one, saves it, then restores the next; answering Don't Save to the question gives the first one up (its file stays in the folder). Opening each backup in a new tab would avoid that; it needs the tab-import path (`TabEvents.ImportFileInTab`) and was not built without a real window to try it in.

## Risks & follow-ups

~~A checkpoint drops a multi-selection.~~ Fixed 2026-12-12: `getSvgString` used to ungroup the temporary selection group (`SelectionManager.ungroupTempGroup` ends in `clearSelection`), so 2 s after moving several objects together they were no longer selected. Waiting could hold drafts back for as long as the selection lasts, so a background capture now leaves the group alone and flattens it in a copy of the scene. Residual: if a checkpoint ever met a temporary group that still holds a transform (a committed move, scale or rotation pushes it into the members, so none is expected), the copy prefixes that transform to each member's own, which draws correctly but is not normalized until the object is next transformed.

A shared browser profile is the privacy boundary, even across FLUX sign-ins. Cloud recovery and separate private user vaults would need a different ownership model. Native-handle permission support, actual PWA storage survival, large scene timings and restore fidelity on target browsers have not been verified. Disk backups on Electron remain a separate recovery route; D1 only announces them.

On 2026-12-13, two isolated Electron 43 renderers ran the desktop backup helpers, the real main-process IPC handler and ElectronStore. Both 16 MiB files matched their inputs. Concurrent index updates, failed writes and a single recovery claimant passed. Preloaded-tab timing and the notice layout in the complete application remain unverified. A paused preference write originally erased a concurrent backup commit when it resumed. With the dedicated index, both changes survived the same interleaving. Both renderers loaded the migrated record, then read an empty index after clearing it despite stale preferences. Ten rounds of conflicting insertions and removals passed. A tab whose renderer alone crashes keeps its entry, but it is offered only at the next launch (it belongs to the current run). Changes made after the last backup are lost as before; the interval is the user's setting.

## Test plan

Unit coverage as built (paths under `packages/core/src/web/`): storage and transactions `helpers/browserCopies/repository.spec.ts`, IndexedDB adapter and probe `backend.spec.ts`, writer timing, generations, failures, clear and discard `draftWriter.spec.ts`, local open/save/cloud promotion `localFiles.spec.ts`, restore/open `openCopy.spec.ts`, store/service `service.spec.ts`, signals `signals.spec.ts`, integrity `bytes.spec.ts`, reload choice `pickRecoveryDraft.spec.ts`; UI under `app/components/browserCopies/*.spec.tsx`; seams in `handleImportFile.spec.ts`, `importBvg.spec.ts`, `beam-file-helper.spec.ts`, `save.spec.ts`, `cloud.spec.ts`, `common.spec.ts`, `currentFileManager.spec.ts`, `auto-save-helper.spec.ts`, `fileImportHelper.spec.ts`, `Welcome.spec.tsx`, `SettingsModal.spec.tsx`. The browser rows below are still to be run.

Desktop recovery (D1), unit coverage as built: the record (add, refresh, two tabs, forget, claim once per run and per tab, missing file, discard, adopt) `helpers/autoSaveRecovery/pendingBackups.spec.ts`; the entry's life through the real `auto-save-helper`, `currentFileManager`, unsaved-changes question and close reply (written on backup; removed on save, clear, replacement, close with Don't Save or Save; kept on Cancel, on a settings change and when nothing happens) `helpers/autoSaveRecovery/lifecycle.spec.ts`; restore (name, no path, dirty, cancelled question, incomplete and missing file, folder button) `helpers/autoSaveRecovery/restoreBackup.spec.ts`; the notice (web, one backup, several, non-holder tab, preloaded tab) `app/components/autoSaveRecovery/EditorBackupRecovery.spec.tsx`; seams in `helpers/auto-save-helper.spec.ts`, `SvgEditor.spec.tsx` and `apps/app/src/node/tabManager.spec.ts` (session id). The D1 row below has not been run.

| Criteria | Verification |
| --- | --- |
| W5 | Delay GET, rename, account initialization and BEAM apply in `helpers/api/cloudFile.open.spec.ts`, `cloudFile.spec.ts`, `helpers/beam-file-helper.spec.ts`, `app/components/beambox/TopBar/tabs/Tabs.spec.tsx` and `helpers/file/export/handlers/cloud.spec.ts`. Exercise sign-out in `MyCloud.spec.tsx` and concurrent list operations in `app/contexts/MyCloudContext.spec.tsx`. |
| W1 | Exercise first edit, layer/image changes, Undo/Redo, intentional empty, direct reload, hard process exit, deferred recovery and first Save. Compare restored geometry, embedded bytes and work area to a manually saved control file. |
| W2 | Exercise Open, drop, recent, .bvg conversion, two identical names, Save/cancel/Save As, unavailable originals, cloud/local transitions and corrupt load. Verify identities and dirty state after each. |
| W3 | Test opt-out from first use, cancel then confirm both deletion scopes and app reset. Suspend a tab mid-write, clear in a second tab, resume and inspect the store after restart. |
| W4 | Inject aborted transactions, blocked IndexedDB, quota exceeded below product cap, mid-serialization edits, cap eviction, duplicate tabs and unavailable network. Check the last good revision, retries, and ordinary downloads. Open eleven eligible scenes to verify ten-item LRU, hit the exact byte limits, and save two edits from the same recent in parallel. |
| D1 | In the desktop app on macOS and Windows: run acceptance steps 1–6 with a real force quit and, once, a real power cut on a laptop without battery or a VM. Check three or more tabs with backups (the list), a backup in the userData fallback folder, a 40 MiB image-heavy backup, and that Preferences > Auto Save, the folder-missing alert and the rotation behave as before. Read the notice in en and zh-TW, in light and dark, with keyboard only. |
| All | Check 375, 768 and 1440 px with keyboard and screen reader in en/zh-TW. Smoke-test desktop native Recent, missing paths and rotating backups. Qualify Chromium, Firefox, Safari and installed mobile web on actual supported releases before making support claims. |
