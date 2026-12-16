# Restore brush in Edit Image

| Field | Value |
| --- | --- |
| Status | Implemented locally, pending integration |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio desktop and web, desktop layout |
| Owner area | Image editing |
| Related code | `packages/core/src/web/app/components/ImageEditPanel/{index.tsx,store.ts,components/KonvaImage.tsx,components/Sider/Eraser.tsx}` and `packages/core/src/web/helpers/image-edit-panel/handle-finish.ts` |

## Summary

Add Restore next to Erase inside the existing Eraser tab. A user can repair part of a long stroke while leaving the rest erased.

## Background and current state

`ImageEditPanel/index.tsx` previously drew strokes directly over a filtered Konva image with destination-out compositing. In `ImageEditPanel/store.ts`, Undo still removes the entire stroke. `helpers/image-edit-panel/handle-finish.ts` applies the result in one document command.

## Goals and non-goals

Recover only pixels hidden by the manual eraser during this editing session. Keep the three existing tabs, initial tool, brush range, navigation, and document format. There is no image generation, restoration across sessions or replacement of Magic Wand.

## Scenarios

1. A single sweep removes both a speck and a desired detail.
2. An image has transparent edges, a removed background and rounded corners.
3. A user changes zoom, switches tools, undoes a repair, or backs out.

## Acceptance criteria

1. Select an image, open Edit Image and check Eraser starts in Erase at size 20. Restore is disabled. Erase across two opaque marks with size 76. Switch to Restore at size 36 and click only the second mark. Only the second returns. Switch back to find size 76. Both sizes accept 1–128.
2. Erase across source alpha values 0, 128 and 255. Cover them fully with Restore twice and expect 0, 128 and 255. Repeat after removing the background with Magic Wand and rounding the corners. Both exclusions persist. An empty repair gives feedback and preserves Redo. After undoing an erasure, try erasing outside the image, across transparent pixels or on the removed background. Restore stays disabled and Redo stays available. If the layer locks while editing, OK reports the lock without changing the document or view.
3. At 200% zoom, pan with Space and drag. No line appears. Restore a detail and use Undo then Redo. Only that repair disappears then returns. With a brush radio focused, the usual Undo and Redo shortcuts still work. Back or Escape offers to discard or continue. OK keeps the edited result selected. Document Undo reverts the session at once. Reopening the edited bitmap starts with Restore disabled.

## Must not change

Paths below are relative to `packages/core/src/web/`.

- `app/lang/*.ts` and `interfaces/ILang.ts` are extended only within `image_edit_panel.eraser`.
  - `app/components/ImageEditPanel/components/Sider/index.tsx` — Eraser keeps its existing accessible tab name and order.
  - `app/components/ImageEditPanel/components/Sider/Eraser.tsx` — the original eraser description and size label stay available.
- `apps/web/cypress/e2e/right-panel/image-edit-panel.spec.ts` (repository root) — existing tests for opening, all three tools, OK and discard continue to run independently.

## Design

Use named radio controls and separate size settings. Replay the ordered strokes as a manual alpha mask on the same transparent layer. Erase adds coverage and Restore subtracts it. Draw the cached, filtered and rounded source outside the mask. The source supplies all visible colour and opacity. On release, test overlap with visible pixels for Erase and recoverable pixels for Restore. Only a change commits history. A single click uses a round dot because some canvas implementations skip zero-length strokes.

## Data contracts

Only transient editor state changes. Each stroke carries its mode, image-space points and width. Undo and Redo still use the panel's ordered history. OK sends the existing full-resolution image to the existing finish handler.

## Performance and packaging

Reuse the layer for display and export. Probe the stroke bounds using a scratch canvas of at most 512 × 512 pixels. Stop at the first changed tile. Store stroke geometry, with no image copies per history entry. No new runtime dependency.

## Rollout

One editor change plus shared translations. Verify on web and desktop before release.

## Open decisions

None.

## Risks and follow-ups

Check antialiasing on translucent details, stage scaling, long strokes and memory use on large bitmaps. Mobile layout and a general keyboard drawing system are outside this change.

## Test plan

- Scenario 1 — sidebar and store tests for mode, size and defaults, plus a two-point pixel test.
- Scenario 2 — compositing, filtered-source and empty-repair tests.
- Scenario 3 — store, pointer and close tests, plus the Edit Image browser flow for the committed bitmap.
