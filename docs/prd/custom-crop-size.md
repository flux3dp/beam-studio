# Custom crop size

| Field | Value |
| --- | --- |
| Status | Implemented locally |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio desktop and web |
| Owner area | Image editing |
| Related code | `packages/core/src/web/app/components/dialogs/image/CropPanel.tsx`, `packages/core/src/web/helpers/image-edit-panel/preprocess.ts`, `packages/core/src/web/helpers/image-edit-panel/handle-finish.ts` |

## Summary

Add Custom size at the end of the crop ratio menu for ordinary, axis-aligned, uniformly placed images.

## Background & current state

`CropPanel.tsx` reports the size of a dragged box. `preprocessByUrl` caps the working preview at 600 px, so rounding the typed size through that preview would lose source pixels.

## Goals & non-goals

Enter physical dimensions without scaling the artwork. Keep existing ratio choices and the image edit history. Exclude transformed placements, instances, 3D projections and rotary-warped images with editable trapezoid settings.

## Scenarios and acceptance criteria

1. Select a 780 × 540 px image placed at (46, 28) mm, sized 208 × 144 mm. Open Crop, then Aspect Ratio → Custom size. Enter 120 × 80 mm. OK should take 450 × 300 px at (165, 120) and place it at (90, 60) mm.
2. Repeat and check Lock Aspect. Toggle width between 144 and 120 ten times. At 144, height is 96 mm. The crop is 540 × 360 px at (120, 90) and lands at (78, 52) mm. Moving the box by arrow keys or dragging changes its center. Resizing the window leaves the crop unchanged. For a centered square on this same image, lock 120 × 120 mm and enter a width of 180 mm. Both linked fields show an error and the maximum reads 144 × 144 mm. Entering 144 mm gives a 540 × 540 px crop. Unlocking restores independent width and height limits.
3. Start from an off-center box. Empty, subpixel and oversized values preserve the last valid box, show limits rounded down to usable inputs, and block both crop actions. Center crop explicitly moves the selection. Rounding shows the actual dimensions and pixel count. Accept the rounded size before applying it.
4. Crop and Continue, switch to a preset, or undo the working step. The preview and final crop use the same source region. A 1200 × 1200 px solid image staged at 900 × 900 px stays editable through both Crop and Continue and Undo Crop even if the two previews are identical. Delete and Backspace with focus on the crop frame leave the document untouched. The desktop Edit menu's Delete command must also leave the selected image in place while Crop is open. Editing a number still allows deleting digits. Cancel at any point leaves the image and history untouched. OK applies at most one document command.

## Must not change

Paths are relative to `packages/core/src/web/`.

- `app/components/dialogs/image/CropPanel.tsx` and its styles — `app/actions/dialog-caller.tsx#showCropPanel` keeps the existing single-bitmap entry point, initial Free mode, five original ratios, preview, staged undo, Cancel and OK.
- `helpers/menubar/AbstractMenu.ts#initMenuEvents` — `apps/app/src/implementations/menu.ts` keeps native menu commands from changing the image under the crop dialog. It resumes dispatch immediately when the dialog closes.
- `helpers/menubar/AbstractMenu.ts#initMenuEvents` — `apps/web/src/implementations/menu.ts` retains its existing command dispatch outside Crop. Text fields and the crop frame keep their local keyboard handling.
- `app/actions/beambox/menuActions.ts#DELETE` — the desktop Edit menu must still delete selected objects when Crop is closed.
- `app/lang/*.ts` and `interfaces/ILang.ts` — `helpers/useI18n.ts` and `helpers/i18n.ts` keep all existing labels and keys. Crop labels are additive.

## Design and data contracts

Use the current crop's source rectangle and center. Keep the requested dimensions independently of display precision. Round sizes before origins. The center can differ by half a source pixel when parity changes. Keep the lock ratio independent of rounded display text. Favor an exact ratio if its nearest valid multiple differs by at most two source pixels on each axis (the half-step of 4:3). For larger gaps offer the nearest whole-pixel result. Every changed dimension requires explicit approval. Map preview positions relative to the current source bounds. A custom working step establishes a new preview base so later crops retain its exact offset. No persisted metadata changes.

## Performance and packaging

Update the selection locally on input. Decode pixels only when staging or applying a crop. Use the existing image processing pipeline.

## Rollout

Ship the optional mode with its tests and localized strings.

## Open decisions

None.

## Risks and follow-ups

The preview can conceal a one-pixel difference. Show source pixel counts and require approval for rounded dimensions. Check narrow dialogs and localized labels during visual QA.

## Test plan

Cover cases 1–3 with source geometry and CropPanel tests, including mm and inches. Exercise case 4 through the staged crop, undo, cancel, and commit paths. Check existing preset tests and unchanged dialog snapshots. Run `apps/web/cypress/e2e/left-panel/custom-crop.spec.ts` for commit, undo and cancellation in the web editor. The menu event regression in `helpers/menubar/AbstractMenu.spec.ts` covers Delete and Undo while Crop is open and after closing. In the desktop editor, try Edit → Delete while the frame has focus, then cancel and verify the original image and undo history. Check that Delete works on a selection again after closing Crop.
