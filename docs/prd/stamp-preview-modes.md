# Stamp Generator preview modes

| Field | Value |
| --- | --- |
| Status | Implemented and tested locally on 2026-12-14 |
| Author | Codex |
| Created | 2026-12-14 |
| Target product | Beam Studio desktop and web |
| Owner area | Generators · Stamp Generator |
| Related code | `packages/core/src/web/app/components/dialogs/StampGenerator/{StampGenerator.tsx,components/Preview.tsx,builders/buildShape.ts,useStampStore.ts,exportToCanvas.ts}` |

## Summary

Keep the editable design as the opening view. Add a floating control to inspect the rubber die in 3D, compare a local photograph and simulate the resulting print on paper.

## Background and current state

Paths below are relative to `packages/core/src/web/`. The gallery entry in `app/components/Generators/generators.config.tsx` and GENERATOR_STAMP in `app/actions/beambox/menuActions.ts` both open Stamp Generator. IMAGE_STAMP opens a separate bitmap editor via `app/actions/dialog-caller.tsx` and `app/components/StampMakerPanel/index.tsx`.

In `app/components/dialogs/StampGenerator/`, `builders/buildShape.ts` produces the unmirrored engraving paths and one outer cut, including any inversion. `useStampStore.ts` commits this shape, its preview SVG and the physical scale together after resolving fonts and edits. `exportToCanvas.ts` mirrors only when requested. The designer thumbnails in `assets/img/stamp-generator/` have no documented photographic provenance.

## Goals and non-goals

Make orientation, positive and negative space, aspect ratio and selected size easy to check before import. Keep the photo local and separate from the design. The model is illustrative. Predicting material response, recommending laser settings, editing a photo and changing the image editor are outside scope.

## Scenarios and acceptance criteria

1. **Check the drawing.** In a normal 2D document open Generators → Stamp Generator. The original unmirrored drawing, cut legend and size in the current units appear first. Switch modes and return. The same design remains editable. All four controls remain reachable on a narrow screen.
2. **Inspect the die.** Choose 3D on a round template. Drag horizontally and vertically, then reset the view. Arrow keys rotate the focused preview. Choose a portrait or wide template. The block follows its cut, including rounded corners. The mirrored face corresponds to the import setting. On a multi-size template change size. Width and height track the displayed measurements, and the fixed-depth layers change in proportion. No animation continues at rest.
3. **Check an imprint.** Choose a template with asymmetric lettering. In Impression, with horizontal flip enabled, the print reads the same way as the design. Disable the flip and the print reads backwards. Invert colors to swap ink and paper. Text, decorative frames and cut updates follow completed rebuilds. The dashed cut guide never prints.
4. **Compare a photograph.** Select Photo and choose a local JPEG, PNG or WebP up to 16 MiB. Display the original image at its own aspect ratio alongside a separately labeled drawing. Editing the stamp updates only the drawing. Stack the two on narrow screens. Switching views preserves it for this dialog. Canceling a file choice keeps the current photo. Reject unsupported, oversized or undecodable files with a visible error. Replacing, removing or closing releases the file. Reopening starts without a photo.
5. **Import safely.** Import from any view. Verify the same engraving and cut layers, placement, selection and undo history as importing from the original drawing. Preview controls alone must never trigger the unsaved-template warning. Canceling creates nothing.

## Must not change

The translation changes affect `app/lang/{ca,cs,da,de,el,en,es,fi,fr,id,it,ja,kr,ms,nl,no,pl,pt,se,th,vi,zh-cn,zh-tw}.ts` and `interfaces/ILang.ts`. Only the new `support.stamp` subtree is added.

- `app/lang/index.ts` — keep all 23 packs registered with the same defaults.
- `app/lang/createI18n.ts` — keep locale matching and fallback in both runtimes.
- `helpers/i18n.ts` — keep existing locale loading and translations available.
- `helpers/useI18n.ts` — existing consumers keep their current reactive language selection.
- `app/components/Generators/generators.config.tsx` — preserve the typed gallery keys and visibility.
- `app/components/StampMakerPanel/index.tsx` — preserve IMAGE_STAMP labels, filters, history and completion.
- `app/components/dialogs/StampGenerator/StampGenerator.tsx` — preserve settings, template confirmation, import and cancellation.

The existing document-color allowance in `helpers/designTokens/colourLiteralAllowances.json` covers the preview's paper, rubber and ink artwork.

- `helpers/designTokens/colourLiterals.spec.ts` — continue checking every unrelated file against the existing limits.

All other changes live under Stamp Generator. No changes to stored design state, shared dialogs, canvas SVG attributes, export paths or machine communication.

## Design

Place four localized, keyboard-accessible controls inside the preview. Keep dimensions in the heading for design-dependent views. The photo view puts the local reference beside a live drawing. Only the drawing gets physical dimensions. Keep mode, camera and file state out of the stamp store.

Use an orthographic projection of a layered solid built from the actual cut contour in millimeters. Project its walls and front surface with Three.js math and draw on a 2D canvas so the view also works without WebGL. Restrict rotation to the front hemisphere. Show the recessed engraving and raised rubber separately. The mounting block, cushion and relief depths are illustrative. The impression uses textured ink on paper with the same raised surface mask. A photo always comes from a user-selected file.

## Data contracts

- Convert the committed bounds to millimeters with `sizeRatio / PX_TO_MM_RATIO`. Do not assume the 150-unit design square is the cut boundary.
- Material that receives ink is the area inside `shape.cut` minus the union of `shape.engrave`. Respect nonzero winding and the generator's existing inversion. Never scale or otherwise mutate the Paper.js project.
- Horizontal reflection equals `state.flipHorizontal` on the die and its opposite on paper. Leave the design SVG untouched.
- A new committed shape replaces the previous preview. Local photo selections are discarded on close and excluded from project data, network requests and remembered settings.

## Performance and packaging

Reuse the existing 150 ms edit coalescing. Rasterize the active preview only, bound the long side of its mask at 1024 pixels and cap the 3D viewport at 1440 pixels or 2× device scale, whichever is smaller. Repaint on input, resize and commits only. Release pending frames, resize observers, intermediate canvas buffers and decoded bitmaps. Close each source bitmap after copying at most 2048 pixels per edge. Use the existing Three.js dependency. No remote textures or new binary assets.

## Rollout

Ship the dialog, translations and regression tests together. The existing design stays the default. No migration or feature flag.

## Open decisions

1. ~~Which real photographs ship?~~ Resolved 2026-12-14. Let users load a local photograph. Designer thumbnails remain in the picker.

## Risks and follow-ups

Ink wear, mounting geometry and relief depth are approximations. A stamp made with different engraving settings may produce a different impression. The photo cannot change with user text. Keep the distinction explicit in the UI.

## Test plan

- Scenarios 1–4 — exercise view switching, template updates, scale, mirror, mask composition, interaction, file validation and cleanup in Jest. Inspect narrow and wide layouts in the web editor.
- Scenario 5 — run the full Stamp Generator suite including existing store, template and export tests. Compare orientation across drawing, die and impression without sending a job.


### Local results · 2026-12-14

The Stamp Generator suite passed 83 tests across 12 suites. Headless Chrome with the bundled Lobster font exercised drag, text edits, inversion, both flip states, a local JPEG, return to the photo, a 375 px viewport and the square size change from 12 mm to 30 mm. The offline fixture lacked the Chinese font, so the square check verifies physical size only. The image used to test local loading was an existing design thumbnail. It ships only in the template picker. The final compact mobile spacing passed Sass compilation. Export coverage comes from the existing import unit tests.
