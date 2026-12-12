# Box Generator assemblies

| Field | Value |
| --- | --- |
| Status | Implemented on simon. Verified in Jest and local Chrome on 2026-12-13. |
| Author | Codex |
| Created | 2026-12-13 |
| Target product | Beam Studio desktop and web |
| Owner area | Box Generator and Assembly Lab |
| Related code | `packages/core/src/web/app/components/boxgen/ExportButton.tsx`, `packages/core/src/web/helpers/boxgen/{Layout.tsx,boxKitData.ts,boxKitPaths.ts}`, `packages/core/src/web/app/components/beambox/PathPreview/AssemblyLab/boxKit.ts` |
| Companion PRD | [Assembly Lab](assembly-lab.md), [Layer kerf](layer-kerf.md) |

## Summary

When a user imports a generated box, Assembly Lab can show its cut panels in their assembled positions. A complete box includes panels on all generated cut pages, including pages the editor initially hides.

## Background and current state

Paths below are relative to `packages/core/src/web/`.

- `app/components/boxgen/Controller.tsx` converts inner dimensions to outer millimetres. `app/components/boxgen/Shape.tsx` draws the nominal profiles, including finger joints and optional T slots.
- `helpers/boxgen/Layout.tsx` assigns the cover, bottom, front, back, left and right to output pages, offsets contours by beam radius, and positions optional labels. Its Front/Back profiles span depth and Left/Right span width. The standalone preview in `app/components/boxgen/BoxCanvas.tsx` uses the opposite assignment. Reading the exported contours preserves the geometry of a non-square cut layout.
- `app/components/boxgen/ExportButton.tsx` imports pages in reverse order, each as a cutting layer and optionally a separate label layer. It places them together, disassembles the imported uses, hides later pages and records a single undo batch. `app/svgedit/operations/disassembleUse.ts` can leave the paths in a temporary selection group. `app/svgedit/selection/originalLayer.ts` records the logical source layer on those children.
- `app/svgedit/svgcanvas.ts` can serialize paths using relative commands. `app/components/beambox/PathPreview/ObjectPreview/geometry.ts` consumes closed contours in millimetres and reverses drawing Y for extrusion.

## Goals and non-goals

- Keep generated panel identity across pages and save/reopen. Preserve the actual compensated cuts on the canvas. Assemble the corresponding nominal profiles using the same joints, material thickness and panel orientation.
- Ignore partial, edited or ambiguous kits and let the ordinary part scanner inspect those layers. Unrelated artwork, imported SVG, old projects and text labels must never be inferred from a name.
- Keep the generator dialog, cutting layout, manufacturing settings, jobs and editor history independent of the lab. No assembly animation, interference calculation, screw models or live link to future form changes is introduced here.

## Scenarios

1. Import a rectangular, covered box with finger joints and inspect its assembly.
2. Import a box without a lid on a small canvas with label layers, then inspect it while only page one is visible.
3. Save, reopen, rename a layer or switch canvases before entering the lab.
4. Delete, edit or replace a panel, or import ordinary paths on a similarly named layer.

## Acceptance criteria

1. Open Generators → Box Generator. Set width 120 mm, depth 80 mm, height 60 mm and sheet thickness 3 mm. Import, then open Assembly Lab. Six actual outlines form one box. The board centres sit half a sheet thickness inside each outside plane. Finger notches meet neighbouring tabs. Repeat with edge joints, T slots and nonzero beam radius. Compare with the zero-radius version. The canvas shows the offset cut paths, while the two assemblies retain identical dimensions and joint fit.
2. Turn Cover off and Label on. Choose dimensions that require at least two output pages. Import and open the lab without showing other pages. Five panels are present. The upper opening is clear, no label makes a panel and no layer eye changes. Repeat with the new parts still selected.
3. Save and reopen the project. A complete kit remains available even after a page rename. Separate generator runs have distinct identities. The same display name on another canvas cannot supply a missing panel. Undo and redo the import as a unit.
4. Edit a contour, add artwork to a cutting page, delete or duplicate one page, or remove the manifest. Do not show a stale or partial assembly. Leave these layers to the normal scanner. Opening a manually created layer named Box 1-1 must not create a kit. Invalid metadata must not throw or hide unrelated artwork.

## Must not change

- `helpers/boxgen/Layout.tsx` — `app/components/boxgen/ExportButton.tsx` retains panel order, joins, offsets, pagination, SVG path output, label text and preview.
- `app/components/boxgen/ExportButton.tsx` — `app/components/boxgen/Boxgen.tsx` keeps cancellation, canvas locking, name selection, page visibility, placement, one undo batch, remembered options and the cut-settings notice for shape layers only.
- `app/components/boxgen/ExportButton.spec.tsx` — the existing dialog and export regression cases keep their placement, history and notice assertions.
- The companion integration owns the `g` whitelist entry in `packages/core/public/js/lib/svgeditor/sanitize.js`. Existing save and import sanitization rules stay in force.

## Design

Capture the role of each panel in the same order as the generated SVG paths. Resolve the actual newly created groups via `getObjectLayer` before disassembly. Annotate only fully imported cutting pages after disassembly. Include the relevant children of the temporary selection group by logical layer title. Avoid opening hidden layers or altering the selection.

Read all supplied layers for one canvas. Validate page membership, roles, physical dimensions and the generated cut profiles against the live SVG before emitting any face. Use the live outline at zero radius. For a positive radius, reconstruct the panel using the same profile and zero tool offset. This depicts the material after cutting. Exclude the whole kit from automatic assembly on validation failure. Handle equivalent relative and absolute line commands. Consume metadata as bounded data only.

The worker centres each extrusion about the origin. World Z is up, X spans generator width and Y spans generator depth. Top and bottom lie in XY. Front and back span depth on the X ends. Left and right span width on the Y ends. Side panels map their drawing top to positive Z. Position each panel at half the corresponding outside dimension less half the thickness. Do not inflate dimensions a second time or recompute nominal rectangles.

## Data contracts

- Only a cutting layer `g` carries `data-box-kit`. Version 1 includes an import identifier, page membership, outer dimensions and thickness in millimetres, ordered panel roles, joint dimensions and the applied radius. Labels and individual path elements receive no saved attributes. `hasBoxKitKerf(layer)` lets the output pipeline identify a positive built-in offset without loading a renderer.
- `readBoxKits(layers: SVGGElement[], canvasId: string): BoxKit[]` returns stable import identities, names, contributing layers and faces with validated panel outlines, thickness, centre and a Three.js quaternion in XYZW order. The caller scopes identities to a canvas and owns UI, normal part discovery and worker execution.

## Performance and packaging

No backend, new dependency or network request. Limit parsing to marked layers and the generated polygon format. Keep document metadata independent of the number of teeth. Do not duplicate path text in the manifest.

## Rollout

1. Land role capture, kit reader, whitelist and unit tests alongside Assembly Lab.
2. Check import and reopen on web and desktop. Existing files without metadata remain available for ordinary part assembly.

## Open decisions

1. ~~Use the standalone preview or exported roles for side assignment?~~ Use the actual cut profiles from Layout, including when width differs from depth (2026-12-13).
2. ~~Extrude compensated paths directly?~~ Use the nominal profiles after validating the actual cuts. In a 120 × 80 × 60 mm finger-joint box, the 0.1 mm tool offset applied to the model itself created 12 apparent overlaps. With the nominal profiles the same collision test found zero (2026-12-13).

## Risks and follow-ups

The model assumes the selected compensation represents material lost during cutting. It cannot predict the actual kerf of an individual sheet. Unsupported path edits must defer to the ordinary part scanner.

## Test plan

1. `AssemblyLab/boxKit.spec.ts` uses real Layout and Shape output for non-square dimensions, cover settings, finger, edge and T-slot joints. It checks normals, poses, panel sizes and contours. It runs the assembled panels through `buildParts`, `projectFor` and `detectCollisions` at 0 and 0.1 mm compensation.
2. `boxgen/ExportButton.spec.tsx` checks reverse import order, label exclusion, failed requests and one history batch. The reader tests check hidden pages and temporary selections without mutating the canvas.
3. The reader tests include distinct kits, renamed groups, relative paths after XML round-trip, duplicate pages and canvas ownership. Local Chrome also exercised the editor serializer (`svgCanvas.getSvgString`) and loader (`svgCanvas.setSvgString`). With 3 mm stock and 0.1 mm compensation, a 120 × 80 × 60 mm finger-joint box produced six parts. A 260 × 210 × 180 mm open T-slot box with labels produced five parts across three pages. Both retained the same visible layers after reload and reported no interference. This browser check did not involve an external file picker, desktop build or machine.
4. The reader rejects missing and malformed metadata, incomplete pages, inconsistent parameters and changed contours. Run `npx jest -c packages/core/jest.config.ts --runInBand 'AssemblyLab/boxKit.spec.ts|/components/boxgen/|/helpers/boxgen/'` at the repository root. On 2026-12-13 all 72 tests in eight suites and all four snapshots passed.

### T-slot file round trip

On 2026-12-13 the local web editor generated a 260 × 210 × 180 mm open T-slot box with labels over three layout pages. Entering Preview immediately after importing the selection produced five placed panels. A downloaded `.beam` reopened in a fresh editor with the same five panels and no interference.
