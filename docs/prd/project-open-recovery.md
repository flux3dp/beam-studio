# Recovery guidance when a local project fails to open

| Field | Value |
| --- | --- |
| Status | Implemented and unit tested |
| Author | Codex |
| Created | 2026-12-14 |
| Target product | Beam Studio desktop and web |
| Owner area | File > Open |
| Related code | `packages/core/src/web/app/svgedit/operations/import/handleImportFile.ts`, `apps/app/src/implementations/recentMenuUpdater.ts`, `packages/core/src/web/app/components/settings/categories/AutoSave.tsx` |

## Summary

Identify a zero-byte local .beam file before parsing it. On desktop help the user look for an earlier copy without writing to either file.

## Background & current state

Two reports confirmed empty files and a third described missing content with unknown file size. In the core paths below, relative to `packages/core/src/web`, `helpers/beam-file-helper.ts` validates project blocks and returns a boolean. The import handler shows a generic failure. The desktop recent menu clears selection before parsing and returns silently on false. Settings already opens the configured Auto Save folder.

## Goals & non-goals

Give one actionable warning per failed open. Preserve work in progress. Keep cloud, templates, browser copies and startup backup restoration on their existing flows. No diagnosis of the cause, automatic restore, backup search or writes.

## Scenarios

1. Someone picks or drops an empty local project while editing.
2. Someone reopens a truncated or unreadable project and needs to find a possible backup.
3. Someone cancels or chooses a valid file.

## Acceptance criteria

1. Select an unsaved shape. Open a zero-byte `.BEAM` through File > Open and repeat by dropping it. See one warning stating 0 bytes. The shape, selection, save target and dirty indicator survive.
2. Repeat with a project missing its final byte, including Open Recent and a desktop OS open. If prompted, choose Don't Save. See one general failure warning with no size claim. For both warnings desktop explains how to use Save As on an earlier copy. Close or Escape leaves files untouched. Opening the folder uses the saved Auto Save location. An inaccessible folder yields the existing folder error. The web warning has no folder action.
3. Cancel the picker or unsaved prompt. See no failure warning. Open a valid project and verify its title, clean state and normal recent entry.

## Must not change

- `app/svgedit/operations/import/handleImportFile.ts` → `app/actions/beambox/svg-editor.ts` — drops and pasted files retain format dispatch and only successful opens replace the document.
- `app/actions/beambox/svgeditor-function-wrapper.ts` → `menuActions.ts` — File > Open accepts supported formats and File > Import remains additive.
- `registerCanvasShortcuts.ts` — the open shortcut invokes the same picker.
- `StandardToolbar/commands.ts` — Open retains supported files.
- `DrawingToolButtonGroup.tsx` — artwork still selects the normal tool.
- `CanvasTabBar.tsx` — mobile opens the same picker.
- `Welcome.tsx` — cancelling leaves Welcome intact.
- `StartSection.tsx` — Open checks the tab limit.
- `menuDeviceActions.tsx` — a late Welcome result cannot replace an editor.
- `helpers/fileImportHelper.ts` → `app/actions/tabController.ts` — native paths retain the original path and dispatch exactly once.
- `SvgEditor/SvgEditor.tsx` — a web handoff waits for the editor.
- `apps/app/src/implementations/recentMenuUpdater.ts` → MenuEvents.OpenRecentFiles — missing paths keep their specific notice and cleanup. Stale results never replace edits.
- `helpers/fileImportHelper.ts` — recent tab opens update recents only on success.
- `apps/app/src/implementations/dialog.ts` → `svgeditor-function-wrapper.ts` — a cancelled picker returns null. Read errors never supply bytes to the editor.
- `preset-helper.ts` — preset selection stays unchanged.
- `backUpCalibrationData.ts` — calibration selection stays unchanged.
- `MonitorContext.tsx` — job selection stays unchanged.
- `VariableTextSettings.tsx` — CSV selection stays unchanged.
- `ActionsPanel.tsx` — bitmap selection stays unchanged.
- `app/lang/*.ts` and `interfaces/ILang.ts` → `helpers/i18n.ts` — existing keys and fallback semantics stay intact.
- `helpers/useI18n.ts` — all 23 locale objects retain their shared shape.

## Design

The local open paths inspect File or Blob size before invoking the BEAM parser. The receiving tab handles the warning for a delivered project. An earlier native read error stops delivery and gets the general message. The recent menu leaves BEAM selection changes to `setSvgContent.ts` during installation. Both paths share a localized warning. Its optional desktop action reads `autoSaveHelper.getConfig().directory` at click time and uses `fileSystem.openFolder` like Settings.

## Data contracts

Use the existing `readBeam` boolean and warning ID `open_project_failed`. Only a known zero size qualifies as empty. No new stored or IPC data.

## Performance and packaging

Check size on the supplied file without a second read. No new dependency.

## Rollout

Ship local open handlers, desktop action, translations and regression tests together.

## Open decisions

None.

## Risks and follow-ups

Rotation or disabled Auto Save can leave the folder empty. Wording must make recovery conditional.

## Test plan

1. Exercise the empty-file short circuit, state preservation and web warning in import specs.
2. Cover recent, picker and OS read failures, folder success and failure, dismissal and the existing real parser truncation tests.
3. Cover cancellation, stale reads, additive imports and successful opens in the same suites.

On 2026-12-14, 160 core tests and 16 desktop tests passed across nine suites. The folder action uses a mocked file system in these tests.
