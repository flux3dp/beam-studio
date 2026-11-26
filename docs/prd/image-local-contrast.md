# PRD: Local Contrast (CLAHE) for images

| | |
|---|---|
| **Status** | Algorithm (`ec90d675b`) and dialog + Actions-panel entry + i18n landed with specs (2026-11-26); manual check on web / desktop with the reference photos pending |
| **Author** | EstherFu (with Claude) |
| **Created** | 2026-11-26 |
| **Target product** | Beam Studio (desktop + web) |
| **Owner area** | Image editing (right panel → Actions) |
| **Related code** | Algorithm: `packages/core/src/web/helpers/image-edit-panel/clahe.ts` (+ `clahe.spec.ts`, `__fixtures__/`). Processing + tile grid: `helpers/image-edit-panel/local-contrast.ts` (+ spec). Dialog: `packages/core/src/web/app/components/dialogs/image/LocalContrast.tsx` (+ spec). Touched: `dialogs/image/index.tsx`, `components/beambox/RightPanel/ActionsPanel.tsx` (+ spec, snapshot), `icons/action-panel/ActionPanelIcons.tsx` (+ `local-contrast.svg`), `lang/*.ts`, `interfaces/ILang.ts` |

---

## 1. Summary

A new image action, **Local Contrast**, next to **Curve** in the Actions panel. It opens the same kind of
compare dialog as Sharpen and Curve, with one **Strength** slider and a live preview, and on OK replaces the
image with an enhanced copy (undoable).

The enhancement is CLAHE (contrast-limited adaptive histogram equalisation): the picture is cut into small
tiles and each tile's own light/dark range is stretched, blended smoothly between tiles. It is plain image
processing — deterministic, no model, no backend.

## 2. Background & current state

- Engraving compresses a photo's range into what the material can show. On dark photos everything lands in the
  few darkest tones and faces disappear. HEXA G tests (2026-11-25, test125 / test126) showed a group photo that
  engraved as one dark block becoming readable — every person distinguishable — after CLAHE, with no other
  change. A bright family portrait improved mildly at strength 2 and became blotchy on faces at strength 4.
- A whole-picture adjustment (Curve, `dialogs/image/Curve.tsx`) cannot do this: it has one curve for the whole
  image. CLAHE adapts per region, so several pictures on one canvas, or a dark corner in a bright photo, are
  each handled on their own.
- The effect is large and content-dependent, so the user must see it before applying — hence a dialog with
  preview rather than a silent step in the raster pipeline.
- Existing building blocks:
  - `helpers/image-edit-panel/clahe.ts` — `claheRgba(data, width, height, { clipLimit, tilesX, tilesY })` on
    RGBA buffers (lightness only, transparent pixels ignored), `getTileGrid`. Matches OpenCV within one grey
    level; ~10 ms per megapixel.
  - `dialogs/image/ImageEditComparePanel.tsx` + `useImageEdit.ts` — preview scaled to ≤ 600 px, hold-to-compare
    button, OK / Cancel. Used by `Sharpen.tsx` and `Curve.tsx`.
  - `helpers/jimp-helper.ts` — `urlToImage` / `imageToUrl`; `image.bitmap.data` is an RGBA buffer.
  - `helpers/image-edit.ts` — `addBatchCommand(name, element, { origImage, 'xlink:href' })` for undo.
  - `dialogs/image/index.tsx` — `showCurvePanel` / `showSharpenPanel` launchers (`getProps()` picks the
    selected image and its `origImage`).

## 3. Goals & non-goals

**Goals**

1. One-click access from the image Actions panel, right after Curve.
2. Live preview of the result as it will be engraved (same gradient / threshold rendering as the canvas), with
   hold-to-compare against the original.
3. Result independent of image resolution and of how many pictures share the bitmap: tiles sized in mm.
4. Works on web and desktop without fluxghost.

**Non-goals**

- No automatic application at export, no per-layer setting (may follow once defaults are trusted).
- No change to Curve, Sharpen, or the raster pipeline (Swiftray / fluxghost).
- Not offered for inner-engraving (3D) photos in this version.
- No top-menu entry in this version (see open decision 2).

## 4. Scenarios

1. **Dark photo.** A user imports a dim group photo, selects it, clicks *Local Contrast*, sees faces appear in
   the preview at the default strength, clicks OK.
2. **Bright photo, too much.** The user drags Strength up, sees faces turn blotchy, drags it back down, OK.
3. **Not wanted.** The user sets Strength to 0 or clicks Cancel: the image is unchanged.
4. **Undo.** After OK, Ctrl+Z restores the previous image; redo re-applies it.

## 5. Acceptance criteria

| # | How to operate | Expected |
|---|---|---|
| A1 | Select a bitmap image; look at the right panel Actions | A *Local Contrast* button directly after *Curve* (desktop section "ACTIONS"; on mobile right after the brightness button) |
| A2 | Click it | Compare dialog titled *Local Contrast*: preview (already showing the default strength once the image has loaded), a Strength slider + number input (0–4, step 0.1, default 2), Compare, Cancel, OK |
| A3 | Change Strength | Preview updates when the slider is released / the input blurs; a progress indicator shows meanwhile |
| A4 | Hold *Compare* | Preview shows the original while held |
| A5 | OK with Strength > 0 | Image on canvas replaced; `origImage` updated; element size, position, gradient / threshold settings unchanged; one undo step named for the feature |
| A6 | OK with Strength 0, or Cancel | No change, no undo step |
| A7 | Transparent PNG | Transparent areas stay transparent and do not affect the rest |
| A8 | Full-colour image (`data-fullcolor="1"`) | Colours keep their hue; only light/dark changes |
| A9 | The same picture at 600 px and at 6000 px wide, same size on canvas | Visually the same result (tile grid derives from mm, not pixels) |
| A10 | Web version with no machine / fluxghost connection | Works |
| A11 | Open the dialog twice | Second request ignored while the first is open |

Edge cases: an image smaller than one tile uses a single tile; strength 0 must **skip** the call (a small clip
limit is not a no-op — see `clahe.ts` and its spec).

## 6. Must not change

| Shared file | Callers / behaviour that must stay |
|---|---|
| `components/beambox/RightPanel/ActionsPanel.tsx` | Image branch — every existing button keeps its label, icon, order relative to the others, options (`autoClose`, `supportedIn3D`, `isFullLine`) and handler; other branches (text, path, rect, …) untouched. Snapshot spec changes only by the added button |
| `components/dialogs/image/index.tsx` | `showCurvePanel`, `showSharpenPanel`, `showUpscaleModal`, `showRotaryWarped` and the rest — unchanged signatures and behaviour (`menuActions.ts` `IMAGE_CURVE` / `IMAGE_SHARPEN`, `ActionsPanel`) |
| `icons/action-panel/ActionPanelIcons.tsx` | All existing exports unchanged; one icon added |
| `lang/*.ts`, `interfaces/ILang.ts` | Keys only added |
| `helpers/image-edit-panel/clahe.ts` | Already covered by `clahe.spec.ts`; not expected to change |
| `ImageEditComparePanel.tsx`, `useImageEdit.ts`, `Sharpen.tsx`, `Curve.tsx` | Reused as is; if a change is needed, list it here first |

## 7. Design

- **Component** `dialogs/image/LocalContrast.tsx`, modelled on `Sharpen.tsx`: `useImageEdit(element, src)`,
  `ImageEditComparePanel`, antd `Slider` + `InputNumber`, `progressCaller` while processing.
- **Processing** `helpers/image-edit-panel/local-contrast.ts` — `applyLocalContrast(url, strength, grid)`:
  `jimpHelper.urlToImage(url)` → `claheRgba(bitmap.data, w, h, options)` → write back → `imageToUrl`.
  Preview runs on `state.previewSrc` (≤ 600 px), apply on the full `src`.
- **Preview timing**: because the default strength is not 0, the dialog runs one preview as soon as
  `useImageEdit` has the preview image (`state.imageWidth > 0`), then again whenever the slider is released or
  the input blurs. A preview that finishes after a newer one was requested is dropped (its blob url revoked).
- **Tile grid** from physical size, not pixels: element width / height in mm (canvas units ÷ dpmm 10, from the
  element's `width` / `height` attributes) ÷ tile size **5 mm**, rounded, min 1
  (`getLocalContrastTileGrid(element)`; a missing or invalid size gives one tile). The same grid is used for
  preview and full resolution, so the preview is faithful. (test126 used 8 tiles across a 35 mm short side,
  ≈ 4.4 mm.)
- **Strength** = `clipLimit`. 0 skips processing entirely: the preview goes back to the unprocessed image, and
  OK just closes the dialog (no undo step).
- **Apply** `imageEdit.addBatchCommand('Local Contrast', element, { origImage: newUrl, 'xlink:href': result })`
  with `result = await calculateImageData(newUrl)`, as Sharpen does.
- **Launcher** `showLocalContrastPanel` in `dialogs/image/index.tsx` (id `local-contrast-panel`), no
  `webNeedConnectionWrapper`.
- **Entry** `ActionsPanel.tsx`: `content.localContrast` (button id `local-contrast`), inserted after
  `content.grading` in the desktop ACTIONS list and after `'grading'` in the mobile order;
  `{ autoClose: false }` (half-width on desktop, not `supportedIn3D`, so disabled for inner-engraving photos).
- **i18n** `beambox.right_panel.object_panel.actions_panel.local_contrast` (button) and
  `beambox.photo_edit_panel.local_contrast` (title) / `.local_contrast_strength`. EN "Local Contrast" /
  "Strength"; zh-TW「局部對比」/「強度」. Added to all 23 language files (the 21 others are our own translations,
  not reviewed by native speakers).
- **Icon** a new `local-contrast.svg` in `icons/action-panel/` (half-filled circle, used for desktop and
  mobile; placeholder until design supplies one).

## 8. Performance

`claheRgba` measured ~4–9 ms for 0.3 MP in Node; a 24 MP photo is expected around 0.3 s plus jimp
decode / encode, the same order as Sharpen. If the full-resolution apply blocks the UI noticeably, move it to
a worker — the function has no DOM dependency.

## 9. Rollout

1. ~~Algorithm + spec~~ — done, `ec90d675b` (2026-11-26).
2. ~~Dialog, launcher, Actions-panel entry, i18n (all 23 languages), specs~~ — done (2026-11-26).
3. Manual check on web and desktop with the two reference photos (dark group photo, bright family portrait).

## 10. Open decisions

1. Default strength 2 and range 0–4: from two photos only. Revisit after more material / photo types.
2. Top-menu entry (Edit → Image, after Curve): needs `useMenuData.ts`, `apps/app/src/node/menu-manager.ts`,
   `menuActions.ts`, `helpers/addOn/innerEngraving.ts`. Left out for now.
3. Expose tile size ("detail size") as a second control, or keep 5 mm fixed?
4. Offer it for inner-engraving photos (`supportedIn3D`)?
5. Final icon from design.

## 11. Risks & follow-ups

- 2026-11-26: the first dialog build jumped visibly between strength 0 and 0.1 on pictures that are large on
  the canvas. Cause: OpenCV-style clipping works in whole pixels, and the ≤ 600 px preview of a large picture
  has only a few hundred pixels per 5 mm tile, so every tile was fully equalised whatever the strength (and
  the preview did not match the full-size result). `clahe.ts` now clips in fractions by default
  (`opencvCompatible` restores the old arithmetic): the effect fades to nothing at 0 and is the same at every
  resolution. The Curve button became half-width so the two sit on one row.

- High strength amplifies noise and makes smooth areas (faces, sky) blotchy; the preview is the mitigation.
- It changes the picture's overall light/dark balance (a dark photo gets lighter); users who want fidelity
  should not use it — which is why it is an explicit action, not a default.
- Follow-up: once defaults are trusted, a per-layer "enhance" toggle applied at export could reuse the same
  function.

## 12. Test plan

- `clahe.spec.ts` (exists): OpenCV parity, locality, clip limit, mask, RGBA, edge cases.
- `LocalContrast.spec.tsx`: renders; strength change triggers preview processing with the expected options;
  strength 0 skips processing; OK calls `addBatchCommand` with `origImage` + `xlink:href`; Cancel does not
  (A2, A3, A5, A6).
- `local-contrast.spec.ts`: mm → tiles, same grid for preview and full size, min 1; `applyLocalContrast` passes
  the decoded pixels, strength and grid to `claheRgba` and writes the result back (A9).
- `ActionsPanel` spec / snapshot: button present after Curve on desktop and mobile (A1).
- Manual: A4, A7, A8, A10, A11 (`showLocalContrastPanel` has no spec), undo / redo, and a visual check of A9.
