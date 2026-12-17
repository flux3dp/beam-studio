# Shape masks for images

| Field | Value |
| --- | --- |
| Status | Implemented and verified locally in Chrome and Jest |
| Author | Codex |
| Created | 2026-12-16 |
| Target product | Beam Studio web and desktop |
| Owner area | Image editing and object actions |
| Related code | `packages/core/src/web/app/components/ImageEditPanel`, `packages/core/src/web/app/components/beambox/RightPanel/{ActionsPanel.tsx,TextCurve/index.tsx}`, `packages/core/src/web/app/svgedit/{bitmapInstances/changes.ts,text/curve/model.ts,dashes/geometry.ts}`, `packages/core/public/js/lib/svgeditor/sanitize.js` |
| Companion PRD | [Object thumbnails](object-thumbnails.md) |

## Summary

Use a closed shape already on the canvas to keep part of a photo. Edit Image combines the shape picker with the corner radius control. A two-object selection offers the same operation directly in Actions.

## Background and current state

`ImageEditPanel/index.tsx` captures original pixels from a Konva stage and prepares the display bitmap with the current image settings. Its store tracks brush, wand and corner history. `RightPanel/TextCurve/index.tsx` uses ObjectList projection for named paths on the active canvas. `SelectionManager.ts` adds a temporary border rectangle around each selected bitmap.

## Goals and non-goals

Preserve the placement, transparency and pixel resolution of the image. Keep the editable shape separate from job output. The applied mask is a pixel edit, with no new file format or live dependency on a moved shape.

## Scenarios and acceptance criteria

1. Import a photo and draw a closed path over it. In Edit Image open Shape mask, search by name or layer and choose the path. Keep exactly the overlap, including holes. Adjust radius and undo the two changes separately. Choosing Image bounds removes the shape and retains the radius. Cancel leaves both canvas objects intact.
2. Select one photo and one closed shape in either order. Hover or keyboard-focus Shape mask to inspect the overlap, then leave the control. The original display returns with no history entry. One activation applies the result. An open path, locked object, third artwork item or non-photo selection does not enable the action.
3. Repeat with rotation, nonuniform scaling and different layers. The result stays in image coordinates. One undo restores the source path and the original bitmap, one redo restores the mask. A non-overlapping or fully transparent result cannot erase the photo. Stale or cancelled operations make no edit.
4. Inspect the layer list and Paths after applying. The original shape is available in a hidden, zero-power layer. The job receives the masked bitmap only. The photo retains its layer and its processing settings. Editing a shared bitmap placement leaves its siblings untouched.

## Must not change

Paths here are relative to `packages/core/src/web`.

- `app/components/beambox/RightPanel/ActionsPanel.tsx` → ObjectPanel keeps existing mobile, multi-selection, image and 3D actions and enabled states.
- `app/components/ImageEditPanel/index.tsx` → dialog-caller retains Decode, Cancel, OK, zoom, brush, wand, locked layer and image-only edits.
- `app/components/ImageEditPanel/{store.ts,components/KonvaImage.tsx,components/Sider}` → ImageEditPanel keeps full-resolution capture, corner slider history, erase and restore, wand previews and shortcuts.
- `app/components/ImageEditPanel/{index.module.scss,components/TopBar/index.tsx,components/Sider/index.module.scss}` → ImageEditPanel retains zoom presets, undo/redo actions, keyboard navigation and legible controls in both themes. The shared ZoomableTopBar stays unchanged for other editors.
- `app/lang/*.ts` and `interfaces/ILang.ts` → existing localized callers keep their keys and formatting.
- `app/components/beambox/ObjectThumbnail` → the shape selector uses the shared preview glyph without changing its inputs or other object lists.
- `packages/core/public/js/lib/svgeditor/sanitize.js` (repo root) → SVG and project loading continue to reject unlisted attributes. The new marker is allowed on groups only.

## Design

Use the same canvas scope, labels and layer order as TextCurve. Accept closed paths, rectangles, circles, ellipses and polygons. Ignore temporary image borders and private definitions. Map the source geometry into image-local coordinates using SVG transform lists, then into decoded pixels. Compound paths default to even-odd winding and respect explicit nonzero fill. A temporary clip previews the pair without replacing either element. Clip the Konva image before caching so wand sampling, manual masking, display and final capture agree. Retain the selected outline and relative placement in editor history. The corner radius still applies to the photo bounds, so combining it with a shape retains their intersection.

## Data contracts

Use existing bitmap attributes, layer visibility and power. The photo stores only pixels. The original shape is moved to a group marked `data-shape-mask-layer="1"`, following the text guide layer convention. Reuse the active canvas's marked layer only while it is hidden, attached, unlocked, untransformed and at zero power. A user-created layer with the same name remains independent. Use the bitmap copy-on-write helper and one history batch for image changes and the editable source layer.

## Performance and packaging

Hover does no bitmap decode or encoding. Work on the original resolution only during the edit or final application. Reuse browser Canvas and Konva paths. No additional runtime package.

## Rollout

Ship the two entry points and localized controls together. Verify the image editor and object actions before release.

## Open decisions

1. ~~Should the original shape be discarded?~~ 2026-12-16. Preserve it on a hidden, reusable layer with zero power.

## Risks and follow-ups

Tiny overlaps and self-intersections can leave a transparent bitmap. Reject empty pixels before committing. Reject stale element references and source changes during encoding. The shape remains independently editable after applying.

## Test plan

Verified locally on 2026-12-16. The in-band Jest run covered ImageEditPanel, ActionsPanel and both PathPreview entry point suites. All 196 tests and 30 snapshots passed across 13 suites.

| Scenario | Verification |
| --- | --- |
| 1 | `components/Sider/ShapeSelect.spec.tsx` checks thumbnails, labels, eligible artwork and clearing. `shapeMask/commit.spec.ts` checks radius and shape history. In Chrome the Shape mask tab, picker, image bounds and final image were inspected in English light mode and Traditional Chinese dark mode. |
| 2 | Chrome hover and leave added no history. The action applied with one click. A disjoint path made no edit. Jest checks image borders, reversed order, open contours, extra items and protected artwork. |
| 3 | In Chrome, both entry points retained a 400 × 320 source rotated 15° under a nonuniform scale. Five alpha probes on original and processed PNGs agreed at 0, 255, 0, 255, 0, including the hole. One undo and redo restored both objects. Jest also covers cancellation, stale inputs and a transparent result. |
| 4 | A second rounded rectangle reused the hidden layer in Chrome. The SVG sanitizer retained the marker, visibility and zero power. Jest verifies shared bitmap isolation and checks `PathPreview/localVectors.ts` output for the processed bitmap and absence of a vector path. |

Desktop packaging and physical output were outside this local verification.
