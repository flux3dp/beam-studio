# Image Stamp Maker • shoulders, proof and placement

| Field | Value |
| --- | --- |
| Status | Implemented locally. Padding and Swiftray shoulders verified in Chrome on 2026-12-16. Selection conversion, cut layer and automatic sampling verified in Chrome. Physical test impressions pending |
| Author | Beam Studio engineering |
| Created | 2026-12-14 |
| Target product | Beam Studio desktop and web, desktop layout |
| Owner area | Object → Convert → Stamp Maker |
| Related code | `packages/core/src/web/app/components/StampMakerPanel/{index.tsx,artwork.ts,commit.ts,raster.ts,store/,components/}`, `packages/core/src/web/app/components/common/StampPreview`, `packages/core/src/web/helpers/image-edit-panel/useImageEditTask.ts` |
| Companion PRD | [Image stamp previews](image-stamp-preview.md) and [template stamp previews](stamp-preview-modes.md) |

## Summary

Make a usable relief from selected laser artwork, including text, paths, groups, imported SVG content and bitmaps. Allow the shoulder to grow beyond a tight source, keep the original artwork in place, and show which part will actually touch paper. Keep the existing four views. The default is for dark artwork on white paper. Every output change is visible before Apply.

## Background and current state

At 9931029bf, `StampMakerPanel/store/index.ts` builds filters with ten source pixels per mm. `components/KonvaImage.tsx` caches exactly the source rectangle and `index.tsx` exports the stage at that size. A resized image gets a different physical shoulder and a tight one loses the outside part. `components/bitmap.ts` turns the resulting gray into opacity. `common/StampPreview/model.ts` stacks that texture on a block. Neither this stack nor tinting the same partial opacity on paper represents the shoulder as a slope below the contact plane.

Before this extension, `app/components/beambox/RightPanel/ActionsPanel.tsx` placed Stamp Maker under bitmap optimizations. `app/actions/dialog-caller.tsx` rejected non-bitmaps and temporary selections. `helpers/convertToImage/index.ts` changes the document and selection during conversion. `StampMakerPanel/stampTask.ts` and `raster.ts` rejected an oversized input or enlarged raster.

### Product research and choices

- [FLUX Stamp Maker](https://support.flux3dp.com/hc/zh-tw/articles/13658787903247) explains inversion, mirroring, the shoulder and the grayscale/depth output. Retain these concepts and put threshold preparation inside the tool.
- [xTool Studio bitmap editing](https://support.xtool.com/article/2528) describes inverting a bitmap for dark materials. Show polarity and orientation independently with a one-action starting point and a live example.
- [LightBurn Fill Mode, Ramp Length](https://docs.lightburnsoftware.com/latest/Reference/CutSettingsEditor/FillMode/) defines the slope's horizontal reach and zero as off. Use a physical width. Leave the exterior of the cleared field flat instead of creating an unintended raised rim.
- [Epilog Stamp Settings](https://support.epiloglaser.com/laser-machine/fusion-m2/getting-started/print-drive-tour_fusion/) separates character widening from shoulder support. Provide an independent signed adjustment of the contact edge.
- [Trotec Ruby stamp settings, page 20](https://www.troteclaser.com/static/pdf/Knowledge/ruby-help/Ruby_V2.11_SM_en-us.pdf#page=20) separates shoulder shape, mirror and clearance to the outline. Provide slope profiles and a minimum cleared margin. Cut geometry and bridges need separate vector layers, tool order and cut parameters. Keep those in the canvas workflow so applying a bitmap never secretly schedules cutting. Do not infer power, engraving depth or material settings from an illustration.

## Goals and non-goals

Support logos, fine lettering, reversed marks, transparent images and grayscale originals. Make size changes explicit, with no loss of scale, duplicated mirror or position drift. Operate entirely locally. Keep the template tool, firmware, job planner, machine selection, mobile routing and document format unchanged.

## Scenarios and acceptance criteria

1. **Make a first stamp.** Select a single dark-on-white bitmap, open Objects → Convert → Stamp Maker. See a mirrored, raised dark motif ready for a normally readable proof. Two live thumbnails of the selected artwork and illustrated help distinguish die and paper. Both thumbnails open their corresponding views. Switch the two options independently for already mirrored or negative art. Undo, redo and restore defaults work without changing the canvas until Apply.
2. **Support fine details.** Adjust binarization and threshold, contact width, shoulder width, profile and extra clearance. A nonzero shoulder descends outside the top only. Widening and thinning affect the ink footprint, changing the slope alone does not. Zero shoulder means off. A small counter, diagonal and isolated dot all use Euclidean distances. Warn if no useful design survives.
3. **Grow the output.** Start with a 480 × 300 image at 48 × 30 mm, with a raised feature touching each edge. At a 0.5 mm shoulder and zero extra margin expect at least five extra pixels per side, 49 × 31 mm and the original center. On 960 × 600 at the same size expect twice the pixel allowance. An ample existing background needs no growth. A single edge can grow its whole axis symmetrically. Preview, dimensions and PNG agree. Undo restores the original exactly. Rotation and nonuniform scale must not move the motif. Display original, ink bounds and output separately. Show the per-side increase, an optional original border in Engraving, and the direction and amount of off-bed growth before Apply. Do not auto-translate the artwork.
4. **Check the relief.** Switch to 3D, turn and zoom the stamp. Highlights move across a continuous slope. A straight edge, a diagonal and the corner of a letter retain their shape without layered translucent echoes. Inspect its paper proof, which receives only the contact mask and one reflection. The depth and ink texture are illustrative. Switch from ink simulation to a flat, zoomable monochrome proof. Load a local photo and change tabs without losing it. Compare it with the proof or original.
5. **Apply and recover.** Apply from each view. The same settings produce the same full-resolution stamp regardless of view zoom. Keep PWM and grayscale for slopes. A selected symbol instance separates without changing siblings. Cancel or Escape (after closing any help first) leaves the original intact. A stale preview, failed allocation or changed source must never write to the document. Test light and dark, short desktop heights and multilingual labels.

6. **Convert laser artwork.** Select text, a path, a basic shape, a group, an imported SVG reference, multiple shapes or a bitmap on a laser layer. Open Objects → Convert → Stamp Maker. The proof contains only the selection. Cancel preserves editable objects, selection, layers and history. Apply creates one stamp in place. Undo recovers the original types, order and layers. Hide the desktop action for print, mixed print/laser, mobile and 3D selections.
7. **Add a cut line.** Open Stamp Maker on rotated art, add padding, turn on Add cut line layer and apply. A new laser layer contains one closed, unfilled rectangular outline aligned with the expanded die. Start the layer at zero power for manual configuration. No job is launched. One Undo removes the outline and restores the source. Redo restores both. Leave the switch off for a bitmap only.
8. **Prepare a large image.** Try a 6000 × 4000 photo, a narrow image longer than 16384 px and an image whose padding alone exceeds the budget. Preview and Apply automatically reduce sampling as needed. Keep the original aspect ratio, physical dimensions and centre. Shoulder and padding may extend those dimensions symmetrically. Malformed or blank artwork still receives a warning.

### Artwork padding
Observed in Chrome with 480 × 180 artwork at 48 × 18 mm. At 2 mm per side, Uninked keeps a 31.5 × 6.6 mm impression on a 52 × 22 mm raster. Inked gives a 52 × 22 mm impression. The 0.35 mm bevel rounds up to 4 px per side, giving a 52.8 × 22.8 mm raster. Both preserve the center.

In Objects → Convert → Stamp Maker, set Padding to 1 mm and choose Uninked or Inked. Each side gains the entered width, rounded up to a whole source pixel on each axis. A raised border appears in the ink proof only for Inked. Keep the centre and original artwork scale fixed. Zero width leaves existing files unchanged. Advanced Clear margin still measures the minimum clearance around the relief. Undo, redo, restore, rotation, work area checks and the pixel budget apply to the expanded image. A blank source remains invalid.

In the local Chrome development build, React performance instrumentation enumerated the full contact mask through preview props. Keeping the mask non-enumerable in `useStampBitmap.ts` retains the same typed array for the proof without recording a property per pixel. With the 3,000 × 2,100 FLUX fixture, opening Stamp Maker, entering the paper view, changing padding and reading the responsive preview took 23.138 s before and 2.473 s after in a single profile pair. This includes the test script's waits and is not a production or WASM kernel benchmark. Both runs produced the same 64 × 46 mm clear and 64.72 × 46.72 mm inked outputs.

## Must not change

- `app/lang/*.ts` and `interfaces/ILang.ts` — add localised width, border mode and help without changing the existing minimum clear margin.
- `StampMakerPanel/raster.ts` — preserve the zero-width case, proof, placement and the JS and WASM bevel contract. `store/` keeps parameters rather than bitmap history.

Paths below are relative to `packages/core/src/web`.

- `app/components/beambox/RightPanel/ActionsPanel.tsx` and `app/actions/beambox/menuActions.ts#IMAGE_STAMP` → `app/actions/dialog-caller.tsx#showStampMakerPanel` — preserve the single bitmap entry point, original URL resolution, dialog ID and selection on return.
- Stamp Maker → `helpers/image-edit-panel/useImageEditTask.ts` and `app/svgedit/bitmapInstances/changes.ts#writableBitmap` — apply geometry and pixels in one history action. Preserve source identity checks and isolation. Other image edits keep their existing behavior.
- `app/components/dialogs/StampGenerator/components/Preview.tsx` → `app/components/common/StampPreview/{Die.tsx,model.ts,Impression.tsx,Photo.tsx,Modes.tsx,StampPreview.module.scss}` — keep template artwork rendering, controls, photo cleanup, dimensions and export unchanged. New relief behavior must be opt-in.
- Image Stamp Maker and template preview → `app/lang/*.ts`, `interfaces/ILang.ts` — retain existing keys and unrelated locales. Add only stamp-specific labels and instructions in 23 languages.
- Advanced parameter guides and preferences → `app/components/settings/shared/components/SettingHelp.tsx` — consume its illustrated help pattern without changing existing triggers or dismissal.
- `app/widgets/FullWindowPanel` and `app/components/common/ZoomableTopBar` callers — retain existing mobile and desktop behavior. Do not modify other editors or global keyboard bindings.

- `app/components/beambox/RightPanel/ObjectPanel.tsx` → `ActionsPanel.tsx` — retain ordering, availability and callbacks for all other conversions, optimizations, mobile and 3D actions.
- `app/actions/beambox/menuActions.ts` → `app/actions/dialog-caller.tsx` — route Image Stamp through the same eligibility check and preserve unrelated dialogs.
- `StampMakerPanel` → `app/lang/*.ts` and `interfaces/ILang.ts` — add the opt-in cut layer label, explanation and layer name only.

## Design

Rasterize a detached copy with local resources into the same editor as a photo. Normalize laser path colours and exclude selection adornments. Keep the temporary result out of document history until Apply. Use one command for source replacement, bitmap separation and optional cut geometry. The cut switch lives next to padding and starts off. Explain its geometry and the need for operator settings in illustrated help. Show its outline and legend on the engraving view only. Toggling the outline reuses the current preview and leaves the exported pixels untouched.

Use a fixed back/header and footer, with a scrollable settings body and an always-visible Apply. Give the die-to-paper relationship a prominent live example. Group basic choices separately from optional detail controls. Use the existing parameter help interaction with small, original cross-section diagrams. Show actual initial/final dimensions and any important warning near Apply. Main views remain edit, 3D, local photo comparison and paper proof. Keep the original photo private and unmodified.

## Data contracts

- Local immutable options in mm. `inverted` and `horizontalFlip` start true for ordinary black artwork. `binary` starts true, `threshold` uses the existing intentional threshold or 128. `widening` starts at 0 mm per side (−1…1). `bevelRadius` starts at 0.35 mm (0…10). `profile` offers linear, broad and steep. `margin` is the minimum extra clear distance after the ramp (0…10, default 0). Include presets or a reset for quick recovery. No automatic process setting changes outside the bitmap.
- Composite transparent source over white. Compute luminance and threshold or retain grayscale. Apply inversion and mirroring once. Use physical pixel pitches from document-space object axes. Build a contact mask, apply signed per-side adjustment, then use a distance field for the ramp. Add only missing symmetric clearance in integral source pixels and preserve source pitch. Black is cleared material, white is high. Keep the contact information separate so descending gray does not print. In grayscale mode retain low relief, which does not count as clear space in the minimum margin.
- The current processed canvas, contact mask, size, per-axis padding and diagnostics form one revision. Use the same geometry for display and Apply. Offset local x and y by the padding scaled into local artwork coordinates. Retain any transform. Do not persist preview metadata.

- Use a closed path on an ordinary laser layer. Keep its transform in document coordinates and derive the four corners from the final image placement. Use existing SVG attributes only.
- Fit the source before allocating a canvas. Account for additional physical padding before the worker allocates the output. When settings change, resample from the bounded source, never from a prior proof.

## Performance and packaging

At 16 MP the worker keeps a 16 MiB grayscale source after converting the initial 64 MiB RGBA buffer. Compose the display canvas in 64-row strips. Use linear-time raster processing and checked limits before allocations. Avoid repeated work for tab or angle changes. Superseded work may not publish, including a reply received during the debounce after Undo. Run the distance transform in a worker. Automatically downsample input and padded output to 16,777,216 total pixels with a maximum of 16,384 per dimension. Average contact coverage by area on reduction, including single-pixel alternating strokes. Bound the 3D sampling grid, simplify while dragging and refine when idle. Preserve a usable CPU path with no additional network or graphics dependency.

## Rollout

Land image processing, controls, preview and tests together. Run the stamp and shared preview tests in band, the app lint and both builds. Collect independent first-use reviews from screenshots before finalizing.

## Open decisions

1. ~~Should the image shrink to fit?~~ Resolved 2026-12-14. Expand raster extent and preserve pitch and center.
2. ~~Should the editor add a cutter path on Apply?~~ Revised 2026-12-16. Add an explicit, default-off cut layer option. Leave job setup and start to the operator.
3. ~~Should the die preview infer real depth?~~ Resolved 2026-12-14. Use normalized heights and an illustrative vertical scale.

## Risks and follow-ups

Very small details can merge when widened. Very small source bitmaps have coarse shoulder increments. A graphic already prepared for engraving can need both switches off. Do not imply that a physical test print is unnecessary. Padded art at the bed edge may require repositioning.

## Test plan

1. Scenarios 1–2 — test defaults, reversible settings, control labels, help focus and keyboard dismissal, then contact and ramp value sequences.
2. Scenarios 2–3 — test anisotropic and scaled images, tight edges, holes, disjoint shapes, spare margin, thin strokes, extremes, blank and transparent sources, dimension limits, placement and history.
3. Scenarios 4–5 — test independent paper and die appearance, rotation, zoom, local photos, one-click undo and preserved template rendering. Inspect real editor captures on desktop in both color schemes and collect unbriefed reviews.
4. Scenarios 6–8 — inspect desktop action groups and help in Chrome. Test detached rendering, cancel, commit, single-step undo/redo, transformed cut paths, print exclusions, source and padded dimensions, and default-off behaviour.

## Selection and output verification · 2026-12-16

- Chrome exercised a text label, an open-stroke outline, a rotated group, an SVG symbol, a temporary selection, a bitmap and a 6000 × 4000 image. Test fixtures were placed on the live canvas through the SVG editor selection API. Actions ran through the visible controls. Each Apply created one history entry and survived Undo and Redo. Escape left the text, multiple selection and large source unchanged. An SVG preview proxy linked back to its original vector in the English dark appearance.
- A 48 × 32 mm bitmap with a 31° off-centre rotation and 2 mm of clear padding per side produced 4922 × 3408 px at 52.016 × 36.016 mm. Its cut path matched all four transformed corners within 0.00001 CSS px. The cut layer retained the laser module and started at zero power. No device job was sent.
- In-band Jest passed 200 tests and 29 snapshots across 17 suites covering Stamp Maker, the actions panel and bitmap instances. Targeted TypeScript checks passed for the implementation.

## Review and verification · 2026-12-14

Three independent Astra reviewers saw first-pass screenshots without the design discussion or PRD. These are simulated workflows. No customer or machine operator participated.

| Perspective | Observed difficulty | Revision |
| --- | --- | --- |
| First personal stamp | The mirrored face looked wrong. The example did not show the actual name. | Use live die and paper thumbnails, label the engraving polarity and name the Apply destination. |
| Stamp shop | The larger output could be mistaken for a larger print. Texture obscured fine gaps. | Separate the three physical sizes, report bed overflow and add a flat paper proof with pointer and keyboard zoom. |
| Production proofing | A pre-cut blank might no longer fit. Thickening could close a counter. The photo was compared with untouched art. | Show per-side growth and the original boundary, clarify per-side widening, expose detail controls on short screens and compare a photo with the current proof by default. |

Keep alignment under operator control. The bed check has no knowledge of a pre-cut blank. Automatic minimum feature judgments and registered photo comparison need physical measurements. Retain manual placement and the separate decision to output a cut path.

- In the local Web build, a 960 × 600 full-bleed test image at 48 × 30 mm with a 0.50 mm linear shoulder produced 980 × 620 at 49 × 31 mm. At the left midpoint the ten added pixels were 13, 38, 64, 89, 115, 140, 166, 191, 217 and 242 before 255. Local coordinates changed from (460, 420, 480, 300) to (455, 415, 490, 310). A second case retained its 33° rotation through Apply, Undo and Redo. A 480 × 300 test at the same physical size needed five pixels on each side. A centered design with 1 mm of clear space did not grow at the default radius.
- An independent code review prompted tests for grayscale margins, superseded worker responses, and averaging dense stripes. A 10,240 × 200 alternating stripe pattern reduced to 1,280 × 25 produced 128/255 coverage in both phases. The full-resolution monochrome proof can zoom to 64×. Its zoom has no effect on Apply.
- Offline Chrome interactions covered PNG import, object selection, settings and history, all eight illustrations, four views, a local reference file retained across tabs, 3D rotation and zoom, blank art, expanded bounds, a 0.5 mm overshoot, light and dark appearance, German and Traditional Chinese, and a 1040 × 660 desktop window.
- In-band Jest passed 295 tests and 29 snapshots across 31 suites covering Stamp Maker, template Stamp Generator, bitmap instances, shared image edits and callers. Both local Webpack builds compiled. Project lint passed with 34 warnings outside this change. Full-project TypeScript and colour-literal checks remain non-green outside this scope, with no diagnostics in these changes. No physical job or calibration was performed.
