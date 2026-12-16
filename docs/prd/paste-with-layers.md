# Paste with Layers

| Field | Value |
| --- | --- |
| Status | Implemented and verified on local Web. Native desktop verification pending |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio web and desktop |
| Owner area | Editor, clipboard and layers |
| Related code | `packages/core/src/web/app/svgedit/operations/clipboard/{actions/copy.ts,pasteWithLayers.ts,useClipboardStore.ts}`, `packages/core/src/web/app/svgedit/layer/layerManager.ts` |

## Summary

Edit → Paste with Layers… previews a copy from another canvas of the same open document. Confirm to create independent layers at the original coordinates in one undo step.

## Background and current state

[Multi-canvas A2](multi-canvas.md) places a cross-canvas Paste in Place on the working layer. In `operations/clipboard/class/Clipboard.ts`, single-layer snapshots also intentionally discard the origin hint. Users reusing a nameplate often want its text and frame to stay independently editable.

## Goals and non-goals

Preserve selected objects, stacking, colour and effective power, speed, DPI and pass count on standard flat beamo canvases. Keep the workflow local to one open tab. No machine request, project format change, preset linkage, shortcut or new ordinary-paste prompt.

## Scenarios and acceptance criteria

1. Copy a blue single-line name over a black rectangle from two layers. Add a canvas and choose Edit → Paste with Layers…. Review the source, destination, counts, object descriptions, names and settings. Cancel, close or press Escape. Nothing on the canvas or in history changes.
2. Repeat and confirm twice in quick succession. Exactly two new layers appear above the existing stack. Only the copied objects are selected, the upper layer is active, coordinates and four values match the copy, and editing one side leaves the other untouched. Earlier edits to the originals after copying have no effect. With one rectangle, create one layer.
3. Occupy both the name and its localized copy name on the destination, including hidden or locked layers. Reserve all free source names before numbering conflicts. Preview and output agree, even with two same-colour source layers and multiple rectangles in a layer.
4. Copy something else, undo once, then redo. Undo restores the previous selection and removes the whole batch. Redo restores the same layers. The completion message offers Undo only while this is the latest step. Save and reopen to check ordinary editable objects and custom values.
5. Cut, replace the document, delete the source canvas or stay on the source. There is no eligible local copy. Reject a changed clipboard, target or history while confirming. Reject a non-editable target, incompatible mode, advanced layer settings, unsupported objects, missing fonts or out-of-bed artwork as a batch. If insertion fails after creating a layer, restore the previous stack and selection and record no paste.
6. Use the keyboard to inspect settings and cancel, then return and confirm from the button. A long list scrolls independently of the actions. Warn about possible overlap and processing order. Never reposition artwork.

## Must not change

Paths below are relative to `packages/core/src/web/app/svgedit/operations/clipboard/`.

- `actions/copy.ts` — `app/actions/beambox/svg-editor.ts` still copies the current selection and restores temporary grouping only when the write remains current.
- `actions/copy.ts` — `actions/cut.ts` deletes only after a successful, current write.
- `actions/copy.ts` — `actions/clone.ts` retains the private artwork and references for duplication.
- `actions/copy.ts` — `actions/array.ts` keeps its existing placement and batch history.
- `actions/copy.ts` — `actions/circularArray.ts` retains its existing rotation, placement and batch history.
- `class/Clipboard.ts` — `actions/copy.ts` keeps serialized writes, native and memory formats, local reference handling and the same offset reset.
- `useClipboardStore.ts` — `actions/paste.ts` keeps ordinary and in-place positioning, signature and undo semantics.
- `useClipboardStore.ts` — `helpers/destination.ts` still rejects an intervening write.
- `useClipboardStore.ts` — `singleton.ts` never replaces a memory clipboard after the first write.
- `useClipboardStore.ts` — `class/Clipboard.ts` keeps the existing write request and publication ordering.

The menu integration and translations ship in the companion menu commit. Paths are relative to `packages/core/src/web/` unless stated otherwise.

- `app/actions/beambox/beambox-global-interaction.ts` — editor focus, mode and selection updates continue to enable existing commands independently.
- `app/actions/beambox/menuActions.ts` — both menus still run Copy, Cut, Paste and Paste in Place through their original handlers.
- `app/components/beambox/TopBar/useMenuData.ts` — the web Edit menu keeps existing command ordering and accelerators.
- `app/components/beambox/TopBar/Menu.tsx` — keyboard and pointer menu users retain access to the existing commands.
- `helpers/menubar/AbstractMenu.ts` — native and web menu attachment continues to respect the existing command state.
- `helpers/menubar/menuItemStatus.ts` — web subscriptions preserve all unrelated enabled states.
- `apps/app/src/node/menu-manager.ts` — desktop menu dispatch and shortcuts on the active tab stay unchanged.
- `interfaces/ILang.ts` and `app/lang/*.ts` — existing localization callers keep their keys and values.

## Design and data contracts

Capture only explicit Copy, after releasing the temporary selection group. Keep a detached layer description and object membership in memory, associated with the successful clipboard signature, document generation, SVG root and source canvas. The active clipboard backend must return this signature both before preview and at confirmation. The memory backend identifies only its own most recent editor copy. See `class/MemoryClipboard.ts`.

Plan in display order, allocate localized names with `helpers/getCopyName.ts`, then create layers bottom first with `layerManager.createLayer`. A new layer receives normal defaults and explicit custom values. The insert commands own their entire subtrees including fresh artwork IDs. Discard incomplete creations on failure. No extra persistent SVG attributes.

## Performance and packaging

Keep one local snapshot. Only selected layers and supported artwork need additional work. No new dependencies.

## Rollout and open decisions

Ship the menu entry separately from the clipboard implementation. Removing the entry leaves saved layers usable.

1. Additional machines, object types and advanced settings require a separate round-trip contract.

## Risks and follow-ups

Check external clipboard replacement on native desktop. Browser memory mode cannot observe a system copy made outside the editor. Check screen reader announcements, long localized names and 200% zoom manually.

## Test plan

Use Jest to verify naming, compatibility, stale writes and rollback (2–5). Run `apps/web/cypress/e2e/top-bar/paste-with-layers.spec.ts` against the real editor for preview, cancellation, insertion and undo/redo (1–4). Re-run the existing clipboard specs to guard the regression contract. Verify file reopening, keyboard and native focus behaviour in release testing (4–6).
