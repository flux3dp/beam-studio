# Regular polygon boxes

| Field | Value |
| --- | --- |
| Status | Implemented and verified in the web app and unit tests |
| Author | Astra |
| Created | 2026-12-14 |
| Target product | Beam Studio web and desktop |
| Owner area | Generators / Box Generator |
| Related code | `packages/core/src/web/app/components/boxgen/`, `packages/core/src/web/helpers/boxgen/`, `packages/core/src/web/app/stores/boxgenStore.ts`, `packages/core/src/web/app/components/beambox/PathPreview/AssemblyLab/boxKit.ts` |

## Summary

Generate a straight box with a regular 3–12 sided base, one wall per edge and an optional cover. Keep Basic Box as the initial mode.

## Background & current state

Paths below are relative to `packages/core/src/web/`. Initially `app/components/boxgen/BoxSelector.tsx` hides a one-item selector. `BoxCanvas.tsx` and `helpers/boxgen/Layout.tsx` each construct rectangular panels. `helpers/boxgen/boxKitData.ts` recognizes six role names and `app/components/beambox/PathPreview/AssemblyLab/boxKit.ts` looks up a pose per role.

## Goals & non-goals

Support regular prisms in the same preview, import and assembly workflow. Arbitrary polygons, bevel cuts and angled screw slots are out of scope. Straight through-cuts leave small gaps on angled seams, so the UI recommends glue.

## Scenarios and acceptance criteria

1. Open Generators → Box Generator, select Polygonal prism and set six sides, outside side length 40 mm, height 80 mm and thickness 3 mm. The preview shows a hexagonal prism and Import with labels shows Top, Bottom and Side 1–6 over as many sheets as needed. Disable Cover to omit Top and keep a flat rim.
2. Select three, five and twelve sides. Changing side count updates every seam including the last. Pick Inside to retain the requested internal side length and height. Try inches, custom thickness, finger and butt joints. T-slot is available only on Basic Box. Finger tabs seat in matching cap notches and adjacent walls alternate at each corner.
3. Enter dimensions too small for the material or too large for a sheet. Show a warning and block invalid output. A boundary-size panel that only fits with less compensation can be adjusted at Import. Restrict side counts to integers in range.
4. Import, open Assembly Lab and inspect the assembled set including hidden pages. Reopening the generator preserves the shape. Switching back to Basic Box retains its independent choices. Reset restores Basic Box and the original import options.

## Must not change

- `interfaces/IBoxgen.ts` — existing rectangular callers in `app/components/boxgen/{Shape,Controller,BoxCanvas}.tsx` and `helpers/boxgen/Layout.tsx` accept existing settings and produce unchanged profiles.
- `app/stores/boxgenStore.ts` — `app/components/boxgen/{Boxgen,Controller,ExportButton,BoxCanvas}.tsx` keep unit defaults, reset and remembered export options.
- `helpers/boxgen/Layout.tsx` — `app/components/boxgen/ExportButton.tsx` retains rectangular pagination, label positions, kerf and import history.
- `helpers/boxgen/{Layout.tsx,boxKitPaths.ts,boxKitData.ts}` — `app/components/beambox/PathPreview/AssemblyLab/boxKit.ts` retains legacy panel order, transforms, matching and invalid-kit rejection.
- `helpers/boxgen/boxKitData.ts` — `app/svgedit/kerf/jobScene.ts` still detects already compensated layers.
- `app/components/beambox/PathPreview/AssemblyLab/boxKit.ts` — `app/components/beambox/PathPreview/AssemblyLab/sources.ts` continues to return complete rectangular sets across hidden pages.
- `interfaces/ILang.ts` and `app/lang/*.ts` — existing Box Generator strings and unrelated translation lookups remain intact.

## Design

Use a mode selector and independent form state. The regular polygon apothem is the side length divided by twice the tangent of half the turning angle. Subtract one sheet thickness from the outside apothem for the cavity. Subtract a base thickness and, when present, a cover thickness from outside height.

Use a shared set of nominal contours and poses. Cut cap notches to wall thickness and use the same symmetric spans for the wall tabs. At vertical corners alternate which wall extends toward the outer vertex. Trim its neighbour by the projection of the extension on that wall so square ends do not collide. Every wall uses complementary left and right ends, even with odd side counts. Butt joints omit tabs. Centre the actual bounding boxes for packing and carry the offset into the preview poses, including odd-sided caps.

The generator rounds profiles to the 0.001 mm contour grid and reserves 0.005 mm of clearance at joints. The assembly collision test exposed sub-grid overlap at rotated edges without this clearance. Finger joints need at least 6 mm of usable width and height. A glued box needs 1 mm.

## Data contracts

Add an optional side count to the controller and existing box kit metadata. Width denotes outside edge length in this mode. Keep rectangular metadata readable. Number wall roles from one and validate the count and settings before reconstructing profiles from a file. Reuse the existing layer attribute and canvas history batch.

## Performance and packaging

Bound the panel count to fourteen and bound tooth generation. Use existing Three.js and Clipper dependencies.

## Rollout

Ship as one opt-in generator mode in core for both clients.

## Open decisions

1. ~~Initial side range~~ 2026-12-14 — 3–12 sides with a six-sided default.

## Risks and follow-ups

Angled corners need glue. Actual fit depends on material thickness and compensation. Test-cut a short section before production.

## Test plan

1–2. Verify profile extents, wall counts, tab alignment and collision-free assembly across odd and even counts.
3. Exercise invalid settings, work-area limits and compensation in unit and dialog tests.
4. Run the Box Generator, store, helper and Assembly Lab kit suites in band, including rectangular regression cases.

### Verification on 2026-12-14

- The 12 suites covering Box Generator, its store and helpers, Assembly Lab box kits and kerf job scenes passed 133 tests and four snapshots in band.
- Chrome imported a closed five-sided box with 35 mm edges and 80 mm height into a single sheet. With eight 90 mm edges and the same height, the 400 × 375 mm work area required three sheets. The ten roles were present across those sheets under one kit ID. Both tests used 3 mm material and 0.1 mm compensation.
- Physical cutting and glue fit remain unverified.
