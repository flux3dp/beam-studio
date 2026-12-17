# Photo curve editor

| Field | Value |
| --- | --- |
| Status | Implemented, under review |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Electron |
| Owner area | Photo editing |
| Related code | `packages/core/src/web/app/components/dialogs/image/Curve.tsx`, `packages/core/src/web/app/widgets/Curve-Control.tsx`, `packages/core/src/web/app/components/dialogs/image/ImageEditComparePanel.tsx` |
| Companion PRDs | [Bitmap editing](bitmap-import-edit.md), [Swiftray editor](swiftray-editor.md) |

## Summary

Show where the input photo's tones lie, let people select and adjust a precise input/output pair, and keep the picture and the curve visible together.

## Background and current state

`Curve-Control.tsx` originally showed only a black spline and small square nodes on the panel background. Only the mouse could adjust coordinates. `Curve.tsx` applies an interpolated lookup table to each RGB channel, preserving alpha. The photo preview uses a reduced working copy from `helpers/image-edit-panel/filterPreview.ts`. Phone screens have separate brightness and contrast sliders.

## Goals and non-goals

Use the actual preview for the tone histogram. Keep the identity line visible as a reference. Make the graph usable with a keyboard and in both themes. Keep the existing interpolation, full-size output and mobile controls. No channel mixing or project format changes.

## Scenarios and acceptance criteria

1. Select a bitmap and open Curve on desktop. A dark photo should concentrate the histogram on the left. A transparent border contributes no tones. An unreadable preview histogram leaves usable controls. The distribution stays fixed while editing. The graph and picture must remain readable in light and dark appearances.
2. Click the line or use Add point. Select the new point and enter an input and output, then use arrow keys to nudge the point. Hold Shift for steps of ten. Keep values in 0–255, preserve distinct input coordinates and let a selected point be removed using either the button or Delete/Backspace when at least two points remain. Text edits must never remove a point.
3. Drag the top endpoint down 200 pixels. The output becomes 55. Hold Compare with the pointer, Space or Enter and release, reset the curve, then apply the identity. The original remains unchanged. Applying an adjustment creates one undoable command at the original dimensions. Cancel or supersede a preview and verify a late response cannot replace the new image.
4. On a phone, Brightness and Contrast retain their slider limits and commit behavior. On shorter screens all desktop tools remain reachable.

## Must not change

Paths below are relative to `packages/core/src/web/`.

- `app/widgets/Curve-Control.tsx` via `dialogs/image/Curve.tsx` — the identity mapping, spline calculation, plot coordinate units and deletion semantics remain intact.
- `app/components/dialogs/image/Curve.tsx` via `showCurvePanel` — the desktop and mobile mappings, actual preview source, compare and single full-resolution edit remain intact.
- `app/components/dialogs/image/ImageEditComparePanel.tsx` and `index.module.scss` via Sharpen — retain modal sizing, slider layout, comparison and confirmation.
- `app/components/dialogs/image/CompareButton.tsx` and `index.module.scss` via Curve and Sharpen — keep press-and-hold comparison, including release and pointer cancellation. Support keyboard hold and release on both.
- `app/lang/*.ts` and `interfaces/ILang.ts` via the photo controls — provide new labels for input, output, tonal distribution and both point actions without renaming existing keys.

## Design and data contracts

The desktop photo and editing rail share a modal. Draw 256 luminance bins behind the spline, using the original working copy and weighting samples by alpha. Normalize the graph vertically with a square root to keep rare tones visible. Keep the plot's one-pixel coordinate scale, quarter grid, tonal ramp and diagonal reference. Show the active node's guides and editable input and output. The Add action chooses an unused point in the widest gap. Arrow-key edits use the same update path as numeric entry. Retain the previous 256-byte RGB table contract.

## Performance and packaging

Build the distribution once per working copy, at most 600 pixels per axis. Coalesce numerical and drag changes over 90 ms and refresh immediately at mouse-up. Use the existing preview pipeline for changes and full-resolution Swiftray worker for confirmation. No additional image library or network request.

## Rollout

Ship desktop controls and localized labels together. Leave the phone layout separate.

## Open decisions

None.

## Risks and follow-ups

A downscaled photo has fewer extreme tones than the original. The histogram guides edits and does not measure source pixels at full resolution.

## Test plan

Verify scenarios 1–2 with deterministic histogram samples, node controls, keyboard and reset tests. Cover scenarios 3–4 with current curve commit, late-result, mobile and browser drag checks. Inspect light and dark desktop views.


On 2026-12-16 Chrome 159 passed the desktop flow in light and dark appearances.
A selected point moved from output 161 to 171 with Shift + Up, accepted 196
by numeric entry and reset. The original Cypress drag coordinates still
produced SVG y = 197 and output 55. Keyboard comparison, add/remove,
one-step Undo and Redo passed with WebSockets disabled. A Jest test covers
the phone controls. The combined photo and stamp test run passed all 199
tests across 23 suites in band.
