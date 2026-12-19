# Recent file actions

| Field | Value |
| --- | --- |
| Status | Implemented locally, tested in Chrome and an isolated Electron renderer |
| Author | Codex |
| Created | 2026-12-19 |
| Target product | Beam Studio desktop and web |
| Owner area | Welcome |
| Related code | packages/core/src/web/app/components/welcome/GridFileLocal.tsx, packages/core/src/web/app/components/browserCopies/CopiesList.tsx |

## Summary

Inspect a recent project and remove its history entry directly from Welcome.

## Background & current state

`packages/core/src/web/app/pages/Welcome.tsx` routes Recent Files to TabRecentFiles on desktop and RecentFilesPanel on web. Desktop already removes broken paths in TabRecentFiles.onRemove. Web's CopiesList.confirmRemoval deletes actual copies after confirmation.

## Goals and non-goals

Support right click and keyboard access. Keep drafts, stored project contents and existing explicit copy management intact.

## Scenarios and acceptance criteria

1. Right-click any desktop card or focus its button and press Shift+F10 or Menu. Choose File info. See a selectable full path, size, model, creation time and modification time. Missing and unreadable cards show their status. Unknown fields show a dash. Escape returns to the card without opening the editor.
2. Remove one of two identically named files in different folders. Only that path disappears from history and native recents. Focus moves to a neighbour or the tab. The file stays on disk.
3. On web inspect a recent copy. Show the browser copy's size, model, saved and last used times. Remove its history entry, reload and check that Manage still lists the copy. Opening it again restores it to history.

## Must not change

- packages/core/src/web/app/components/welcome/TabRecentFiles.tsx
  - Welcome — retain progressive thumbnail loading, path-specific removal, menu updates and focus handoff.
- packages/core/src/web/app/components/welcome/GridFileLocal.tsx
  - TabRecentFiles — single click opens a valid file only once. Missing paths keep the existing removal action.

- apps/app/src/implementations/fileSystem.ts and packages/core/src/web/interfaces/IFileSystem.d.ts, statSync
  - TabRecentFiles — retain mtime and size and handle missing files.
- packages/core/src/web/app/components/browserCopies/CopiesList.tsx
  - ManageCopies — show every draft and copy with existing confirmation and open actions.
  - RecentFilesPanel — preserve retention states, drafts, open and explicit remove actions.
- packages/core/src/web/app/components/browserCopies/RecentFilesPanel.tsx
  - Welcome — Manage remains available with retention on.
- packages/core/src/web/app/lang/*.ts and packages/core/src/web/interfaces/ILang.ts
  - useI18n consumers — preserve existing keys and labels.

- packages/core/src/web/app/components/browserCopies/showManageCopies.tsx
  - EditorBrowserCopies — keep opening in place and prompting for unsaved changes.
  - RecentFilesPanel — allow access to copies hidden from history.

## Design and data contracts

Use a shared context menu and read-only dialog. Desktop obtains optional birthtime via existing stat and removes by exact path. Web hides only the selected copy at its current lastUsedAt in local browser preferences. No filesystem paths are stored there.

## Performance and packaging

Reuse loaded metadata and previews. No additional project reads or dependencies.

## Rollout

Ship both surfaces together with locale strings.

## Open decisions

None.

## Risks and follow-ups

Disabled browser storage limits hidden history persistence to the mounted Welcome view.

## Test plan

Exercise scenarios 1 and 2 with GridFileLocal and TabRecentFiles tests and scenario 3 with CopiesList and RecentFilesPanel tests. The isolated desktop renderer displayed the supplied project as beamo II, 1.36 MB, with a path and both dates. Removing the test entry left the 1,355,431-byte file intact. Chrome showed the hidden web copy in Manage copies after removing it from history. Keyboard menu and Escape handling were also exercised in the component check.
