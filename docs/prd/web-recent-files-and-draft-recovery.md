# Web recent files and draft recovery

| Field | Value |
| --- | --- |
| Status | Partly implemented on branch simon, 2026-12-10 — awaiting product-owner review. Rollout steps 1 and 2 are built (opt-in drafts, recovery, Recent Files library, erasure, reset, failure states); step 3 (browser/tablet qualification and budget measurements) is not done. |
| Author | Product design (Codex, UI/UX designer role) |
| Created | 2026-12-10 |
| Target product | Beam Studio web, including tablet, phone and installed web app |
| Owner area | Web editor, file operations and Welcome |
| Related code | New: `packages/core/src/web/helpers/browserCopies/` (storage, writer, open/restore), `packages/core/src/web/app/components/browserCopies/` (Welcome tab, notices, editor status, manager). Seams: `apps/web/src/implementations/dialog.ts`, `apps/app/src/node/menu/fileMenu.ts`, `packages/core/src/web/helpers/auto-save-helper.ts`, `packages/core/src/web/helpers/file/export/handlers/save.ts`, `packages/core/src/web/app/pages/Welcome.tsx` |
| Source finding(s) | [10-4, Welcome](../../uiux_analytics/10-welcome-page.md), related [43-2, File operations](../../uiux_analytics/43-file-open-save-import-export.md), [implementation index](../../uiux_analytics/00-all-findings.md) |
| External repos | None for browser copies or recovery. No cloud storage allocation or machine protocol change. |

## Summary

Let a web user keep projects on this browser. After an interruption, offer the last completed draft with its timestamp. After a deliberate local open or save, put a reopenable copy in Recent Files. Both features use the same explicit choice about retention on a shared computer. A draft checkpoint is never presented as a successful file download.

## Background & current state

Code references were checked at `5e5168a7e` on `r5/prd`. Core paths below are relative to `packages/core/src/web/`. The audit reproduced drawing a rectangle, reloading and losing it. Finding 10-4 is P1, confidence 80, estimated L. Its index row specifically asks who can see the data, how much to keep and how to clear it.

- `app/pages/Welcome.tsx` builds its first tab from the first visible menu item. Recent Files is behind `!isWeb()`, followed by My Cloud. `apps/web/src/implementations/recentMenuUpdater.ts` supplies an empty update function.
- Desktop remembers up to ten deduplicated **paths** in `helpers/file/recentFiles.ts`. The web filesystem adapter in `apps/web/src/implementations/fileSystem.ts` returns no path for a picked file and reports that disk paths do not exist. `apps/app/src/node/menu/fileMenu.ts:261` rebuilds File > Recent, sends the chosen path to the focused view, supports Clear Recent and notifies Welcome. The app renderer's `apps/app/src/implementations/recentMenuUpdater.ts` checks existence and guards a replacement against unsaved changes.
- `app/components/welcome/TabRecentFiles.tsx` reads disk files and their previews. `GridFileLocal.tsx` opens on one activation, distinguishes identical basenames by folder and offers removal for inaccessible files. Single-click opening landed in `c63acc487`, and missing-file handling in `69faebcd1`. These cards depend on a filesystem.
- Desktop's `helpers/auto-save-helper.ts:22` defaults to enabled, every ten minutes, five rotating .beam files under Documents/Beam Studio/auto-save, with a userData fallback. The interval checks the editor route. `app/svgedit/currentFileManager.ts` starts/stops it on the dirty flag. The helper returns on web. `app/components/settings/categories/AutoSave.tsx` opens the applied desktop folder (`47ba5a63a`). The code establishes disk backups. An automatic desktop startup recovery prompt was not verified.
- Web Open uses a file input and Save hands a Blob to file-saver in `apps/web/src/implementations/dialog.ts`. The audit suggests a handle on Chromium. The source comment cites missing Firefox picker support as the reason for using the input. Neither is a current compatibility test. Chromium, Firefox, Safari/iPadOS, private-mode and installed-PWA support are **not verified**. The repository's web settings adapter, `apps/web/src/implementations/storage.ts`, uses JSON in localStorage. An IndexedDB project repository is a new dependency on a browser capability.
- `helpers/file/export/handlers/save.ts:41` (now `downloadSceneCopy`, which resolves the handed-off Blob) reports a requested download, prompts for the first local name, reuses it on subsequent Saves, and keeps a cloud binding on Save As (`2d7503fcf`). The page cannot establish that the user kept the download.
- `helpers/file/export/utils/beam.ts:87` collects SVG, image bytes, thumbnail and 3D sources. `helpers/beam-file-helper.ts:280` also serializes document-specific data such as variable text. `app/svgedit/operations/import/handleImportFile.ts` called the .beam reader without awaiting it, so the document identity and clean state were set before the scene had loaded (and the reader's late history entry could leave a just-opened .beam marked dirty). The .bvg reader in `app/svgedit/operations/import/importBvg.ts` returned without a success result when SVG content failed to load. As built: `readBeam` and `importBvgString` / `importBvg` resolve whether the scene was applied, and `handleImportFile` awaits the .beam reader (a thrown read is logged and closes the spinner) before it sets the identity.
- `helpers/fileImportHelper.ts` hands a web Welcome request through memory and the editor hash. `app/components/beambox/SvgEditor/SvgEditor.tsx:63` consumes it. A direct reload of the editor can bypass Welcome.

## Goals & non-goals

- Recover unsaved **local** documents, including an unnamed drawing and edits after a local Save. Reopen a local scene after its original file moves or the browser download is removed.
- Show the timestamp of the last durable copy, including when a later checkpoint failed. Give a teacher one action to turn retention off and erase this feature's data.
- Scope ends at project content. Undo stacks, viewport position, download history, machine jobs, cloud-owned documents, account sync, native file handles and writing back to the original are outside this release.

## Scenarios

| ID | Situation |
| --- | --- |
| W1 | A teacher explicitly enables recovery on a dedicated beamo classroom profile. The tablet reloads before a drawing is named. |
| W2 | A seller opens two different files called Tags.beam, edits one, downloads it, then comes back from Welcome without either original. |
| W3 | A teacher hands the browser to the next class. One open tab is still preparing a checkpoint while another clears local copies. |
| W4 | A hobbyist has intermittent connectivity, two open editors and little storage. They need to know exactly which work can be recovered. |

## Acceptance criteria

**W1 — recover a dirty canvas**

1. Start signed out in a fresh browser profile. Open the web editor directly, draw a rectangle and select **Keep copies here**. Add a second layer and an image. Wait for **Draft kept at %s**, then reload the editor.
2. The fresh editor offers the draft, its local time and Restore before any blank canvas can replace it. Restore once. Verify both layers, the image and work area, an unsaved indicator and the normal first Save naming flow.
3. Repeat after terminating and reopening the browser via Welcome. Choose Later, start a different drawing, and find the original under Recent Files. Cancel a discard confirmation. Both drafts must remain recoverable after their last committed checkpoint.
4. Reload a pristine new document. No blank draft appears. Delete all artwork on a previously edited document, let the checkpoint complete and reload. Restore that intentional empty scene with its document settings.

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

## Must not change

Planned shared touchpoints and direct production callers follow. The new database, recovery views, writer and strings belong to this feature. Use the native reader/serializer through adapters. Extend this list if implementation needs a broader seam.

| Existing seam to edit | Caller — regression contract |
| --- | --- |
| `app/pages/Welcome.tsx` | `app/router.tsx` — desktop initially selects native Recent Files. Web Open, New, drag-and-drop, My Cloud, FLUX 101 and the selected Beamy conversation remain usable. |
| `app/components/beambox/SvgEditor/SvgEditor.tsx` | `app/pages/Beambox.tsx` — initialize the editor once, honor an explicit pending open before any recovery offer and keep the mobile controls reachable. |
| `helpers/auto-save-helper.ts`, web dispatch inside `toggleAutoSave` (web: `notifyDirtyChange(start)` instead of returning) | `currentFileManager.setHasUnsavedChanges` — dirty UI and time-estimate invalidation still run. Desktop timers still start once and stop when clean. |
| Same function | Its `useStorageStore.subscribe` callback — changing the enabled state or interval still restarts the desktop service for dirty documents. |
| `app/svgedit/operations/import/handleImportFile.ts`, completed local scene open | `app/actions/beambox/svg-editor.ts` (`handleFile`) — retain unsaved-change and mode prompts, native path identity, additive-only rejection, image import, desktop recent update and startup handling. |
| `helpers/file/export/handlers/save.ts`, local download handoff (`downloadSceneCopy` resolves the Blob; `recordLocalSave` is fire-and-forget with its own catch) | `saveOnWeb` via `saveFile` — repeated Save joins one request and reuses the confirmed name. Cache failure cannot turn a successful handoff into a failed Save. Desktop Save / Save As untouched. |
| Same handoff | `saveOnWeb` via `saveAsFile` — ask for a name each time, preserve cloud ownership/dirty state on local download, return false on cancel/failure. |
| `app/svgedit/operations/import/importBvg.ts`, report whether scene content was applied | `handleImportFile.ts` — preserve the ordinary .bvg Open and cancellation paths. Keep failed loads out of recents. |
| Same SVG scene reader | `helpers/beam-file-helper.ts` — importing the embedded SVG still belongs to the binary scene's batch with its image/extension blocks. |
| Same SVG scene reader | `helpers/menubar/exampleFiles.ts` — localized example layers and model-specific settings still load. |
| Same SVG scene reader | `helpers/api/beam-easy-api.ts` loadBVG — existing BVG import and subsequent preparation still run in order. |
| Same SVG scene reader | `apps/app/src/implementations/recentMenuUpdater.ts` — native .bvg recents retain their file path and existing menu update rules. |
| `helpers/beam-file-helper.ts`, forward the applied/failed result from readBeam | `handleImportFile.ts` — wait for the complete scene before marking a local open successful. |
| Same binary reader | `helpers/api/cloudFile.ts` — cloud opens continue to load server bytes before binding the UUID. |
| Same binary reader | `helpers/menubar/exampleFiles.ts` — binary examples still load as newly named projects. |
| Same binary reader | `apps/app/src/implementations/recentMenuUpdater.ts` — desktop recents still restore binary artwork, including previously supported extension blocks. |
| `helpers/file/export/handlers/cloud.ts`, successful save notification | `app/actions/beambox/menuActions.ts` Save to Cloud — the server response determines success. Canceling a name prompt or a denied upload leaves the draft. |
| Same cloud save | `helpers/file/export/handlers/save.ts` saveFile — preserving the bound cloud UUID and usual error handling takes priority over draft bookkeeping. |
| `app/svgedit/currentFileManager.ts`, document-generation notification on `clear` and `setCloudFile` (`notifyDocumentReplaced`, no-op without a listener, so desktop is unaffected) | `app/svgedit/svgcanvas.ts` clear — create and select the new empty layer and reset undo before accepting edits for the new project. |
| Same clear notification | `handleImportFile.ts` — replace the prior identity only for the successfully opened local scene. |
| Same clear notification | `helpers/menubar/exampleFiles.ts` — an example drops its old binding and acquires its example name. Later manual edits can have a draft. |
| Same notification on `setCloudFile` | `helpers/api/cloudFile.ts` openFile — the cloud document replaces the previous one; it is never drafted. |
| `helpers/file/export/utils/beam.ts` `generateBeamBuffer({ thumbnail })` (default true) | `save.ts`, `cloud.ts`, `auto-save-helper.ts` — every existing call passes nothing and still writes the preview block. |
| `helpers/file/export/utils/common.ts`, Don't Save marks a discard intent | `toggleUnsavedChangedDialog` callers (`handleImportFile`, `showWelcomePage`, `DeviceSelector`, `svg-editor.ts` clearScene, `menuActions`, `font-funcs`, `web-need-connection-helper`, `exampleFiles`) — same answers (true / false / save result) and same buttons. |
| `helpers/fileImportHelper.ts`, `FileData` gains `{ type: 'browser-copy' }` and its branch in `importFileInCurrentTab` | `SvgEditor.tsx` pending open, Welcome Open / drop / My Cloud / examples, desktop `TabEvents.ImportFileInTab` — the other types load exactly as before. |
| `app/components/beambox/SvgEditor/SvgEditor.tsx`, renders `EditorBrowserCopies` (null on desktop) | `app/pages/Beambox.tsx` — init once, explicit pending open before any recovery offer (the child effect reads `window.importingFile` before the editor consumes it). |
| `app/components/settings/modal/SettingsModal.tsx`, confirmed reset | `showSettingsModal` in that file — await erasure before reload, keep the normal reset confirmation, IP and preference handling, and desktop path. |
| `interfaces/ILang.ts` and `app/lang/*.ts` (one new `browser_copies` block; en and zh-tw only so far) | `app/lang/createI18n.ts` — existing labels still resolve in each supported locale. The other 21 locales get the block in the translation pass (type check reports them until then). |

Desktop's menu, storage adapter, file scanning cards, auto-save folder UI and cloud API need no new caller (none was added). `apps/web/src/implementations/` and `apps/app/` are untouched: the storage lives in `packages/core` behind `isWeb()` and an IndexedDB probe, so the desktop renderer never opens it. Embedded project data must stay in the native format so file-mode gates, save/export restrictions and the normal font-resolution UI still apply. Preserve the dirty-state beforeunload handler in `app/actions/beambox/svg-editor.ts:837` even after a successful checkpoint.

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
- **Integrity.** Records carry `sha256:` digests (WebCrypto), or `fnv1a:` where WebCrypto is missing (plain http). Length, digest and the `Beam` signature are checked before a copy touches the canvas.
- **Discard tombstones.** A user discard writes a tombstone so that a suspended writer of that draft cannot write it again; its next change starts a new draft. Clearing removes the tombstones.
- **Opt-in after an open.** A local file opened (or saved) while the choice is undecided is held in memory for that document only; choosing Keep copies here keeps it as a recent, Skip forgets it.
- **Don't Save then Welcome.** Leaving for Welcome after Don't Save is not a document replacement, so the draft is retained, like closing the tab.
- **Database.** `beam-studio-browser-copies` v1 with stores `settings`, `drafts` and `recents` (metadata only), `payloads` (Blob plus optional preview) and `tombstones`. Every write checks the retention choice and the clear generation inside its transaction.

## Data contracts

| Proposed origin-local data | Meaning |
| --- | --- |
| Settings record | Schema version, retention choice and monotonically increasing clear generation. No user identifier. |
| Recent | Random document ID, revision, display name, work area, last used time, byte count, optional small thumbnail, content digest and native .beam Blob. |
| Draft | Separate ID per working session/document, parent recent ID if any, display stem, timestamp, committed revision, byte count, content digest and native .beam Blob. |
| Transaction | Metadata, payload, replacement of an older revision and any permitted evictions succeed or fail together. Lists read metadata only. |

1. Use IndexedDB with a real temporary Blob write/read/delete probe. Opening a database alone does not establish writability. No localStorage/base64 fallback. Use neither file handles nor the original file path. A future File System Access mode would require feature detection, an explicit picker gesture and a permission/revocation UX. Probe `showOpenFilePicker` and `showSaveFilePicker` independently before enabling their respective actions. A denied or revoked handle, an unsupported picker or a moved file returns the user to ordinary Open/download. Never ask for file access during startup. Browser support and quotas were not verified offline.
2. Separate open, save, user discard, cloud binding, dirty change and document replacement signals. A generic clean event can occur while loading. It is insufficient evidence to promote or erase a draft. Reuse the dirty notification and history revision in `app/svgedit/history/undoManager.ts` to coalesce writes. Carry a document generation across asynchronous work. Recheck it, the clear generation and the revision before publishing. Pause capture during load and while identity is unresolved. For cloud opens, resume only after the destination binding is established. For recovery, validate length, digest and supported scene structure before changing the canvas. If a restore or schema read fails, leave the prior drawing and the stored bytes available for retry.
3. On successful eligible local .beam/.bvg open, create a recent (normalize .bvg to a complete .beam after import). Opening two unrelated files starts two identities even with identical names. Opening a recent reuses its ID and remembers its base revision. If a second tab has since saved a different revision, fork a separate named recent on handoff so both copies can reopen. An untitled first save creates a recent. Ordinary saves update it and a renamed Save As forks it. Never obtain a recent from a lone filename, cloud read, example open, image export or canceled dialog.
4. Start a draft after a committed edit of an eligible document. Keep only its latest complete revision. Try after 2 s idle and at least attempt every 30 s during sustained editing. On hidden/route exit attempt an early flush while the document is still valid. Crash or suspension may lose changes after the displayed time. Never depend on beforeunload for the first write.
5. Successful local download handoff promotes **the exact handed-off revision** and retires its draft in one transaction. A newer dirty revision survives. If promotion fails, retain the prior draft. Explicit Don't Save followed by a completed document replacement retires that session's draft. Cancel/failed replacement leaves it. Ordinary tab closure retains it. Saving a local document to My Cloud retires its matching draft only after server success and excludes subsequent cloud edits. Prior independent local recents remain manageable.
6. On editor reload, prefer the draft ID associated with that tab’s last document. An opaque sessionStorage hint can point to that record but never conveys write ownership. On a fresh session suggest the most recently committed unattended draft. Suppress unsolicited recovery banners for projects known to be open in another live tab. A suspended or vanished tab cannot indefinitely block manual Restore. A new tab always receives a new writer identity, even if sessionStorage was duplicated. Restore forks a writer. Transfer ownership of a source draft only once the replacement checkpoint commits. Concurrent restores must compare source revisions and never delete another writer's newer work. An active draft in a different editor may be opened as a copy. A confirmed discard invalidates the targeted generation so suspended tabs cannot resurrect it.
7. The proposed limits are ten recents, 50 MiB per payload and 100 MiB combined including previews. Evict least-recently-used recents first inside the successful transaction. Never auto-evict an unsaved draft for space. At the cap, retain the last committed version and offer management/download. No time expiry for drafts. A site-data purge or browser eviction can remove all data. Reset/clear broadcasts invalidation, and every transaction checks it, even after a suspended tab wakes.

## Performance / packaging

Ship the UI and storage adapter with the web build. One serialization at a time per editor, at most one latest pending revision. Reuse the completed save Blob when possible. Skip unchanged revisions and lazy-load thumbnails outside the initial list read. Bench a simple two-layer vector and an image-heavy 40 MiB fixture while typing, panning and saving. Record commit latency, longest main-thread stall and peak bytes on a classroom tablet before approving the default limits. No measured times are claimed.

## Rollout (PR plan)

1. **Built 2026-12-10.** Ship opt-in local drafts, direct reload and Welcome recovery, timestamps, erasure, reset and failure states together. Users can recover an unnamed project immediately.
2. **Built 2026-12-10, together with step 1** (no schema migration needed: both shipped in schema 1). Add the bounded recent library, source identity, Open/Save As integration and metadata-only list. Migrate the draft schema in place. Preserve existing draft IDs and payloads.
3. **Not done** (needs real browsers and a classroom tablet). Qualify duplicate-tab races, full-storage and offline behavior across browser profiles. Publish the tested browser/version matrix and adjust proposed budgets from results.

## Open decisions

1. ~~**Shared profiles.** Opt in once on the profile, or enable by default with opt-out. Recommend opt-in. Deferring past release would leave previously captured student work on devices without the agreed disclosure.~~ Built as recommended 2026-12-10; the product owner has not confirmed it yet.
2. ~~**Storage budget.** Launch at 100 MiB combined / 50 MiB each, or fund a larger tested tier for image-heavy work. Recommend the bounded launch, subject to tablet measurements. Raising limits later is simple. Lowering them later requires a retention transition for existing drafts.~~ Built as recommended 2026-12-10 (`helpers/browserCopies/constants.ts`: 10 recents, 50 MiB per payload, 100 MiB combined); the product owner has not confirmed it yet, and the tablet measurements are still owed.

## Risks & follow-ups

A shared browser profile is the privacy boundary, even across FLUX sign-ins. Cloud recovery and separate private user vaults would need a different ownership model. Native-handle permission support, actual PWA storage survival, large scene timings and restore fidelity on target browsers have not been verified. Disk backups on Electron remain a separate recovery route.

## Test plan

Unit coverage as built (paths under `packages/core/src/web/`): storage and transactions `helpers/browserCopies/repository.spec.ts`, IndexedDB adapter and probe `backend.spec.ts`, writer timing, generations, failures, clear and discard `draftWriter.spec.ts`, local open/save/cloud promotion `localFiles.spec.ts`, restore/open `openCopy.spec.ts`, store/service `service.spec.ts`, signals `signals.spec.ts`, integrity `bytes.spec.ts`, reload choice `pickRecoveryDraft.spec.ts`; UI under `app/components/browserCopies/*.spec.tsx`; seams in `handleImportFile.spec.ts`, `importBvg.spec.ts`, `beam-file-helper.spec.ts`, `save.spec.ts`, `cloud.spec.ts`, `common.spec.ts`, `currentFileManager.spec.ts`, `auto-save-helper.spec.ts`, `fileImportHelper.spec.ts`, `Welcome.spec.tsx`, `SettingsModal.spec.tsx`. The browser rows below are still to be run.

| Criteria | Verification |
| --- | --- |
| W1 | Exercise first edit, layer/image changes, Undo/Redo, intentional empty, direct reload, hard process exit, deferred recovery and first Save. Compare restored geometry, embedded bytes and work area to a manually saved control file. |
| W2 | Exercise Open, drop, recent, .bvg conversion, two identical names, Save/cancel/Save As, unavailable originals, cloud/local transitions and corrupt load. Verify identities and dirty state after each. |
| W3 | Test opt-out from first use, cancel then confirm both deletion scopes and app reset. Suspend a tab mid-write, clear in a second tab, resume and inspect the store after restart. |
| W4 | Inject aborted transactions, blocked IndexedDB, quota exceeded below product cap, mid-serialization edits, cap eviction, duplicate tabs and unavailable network. Check the last good revision, retries, and ordinary downloads. Open eleven eligible scenes to verify ten-item LRU, hit the exact byte limits, and save two edits from the same recent in parallel. |
| All | Check 375, 768 and 1440 px with keyboard and screen reader in en/zh-TW. Smoke-test desktop native Recent, missing paths and rotating backups. Qualify Chromium, Firefox, Safari and installed mobile web on actual supported releases before making support claims. |
