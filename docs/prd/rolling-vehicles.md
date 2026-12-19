# G55 • Rolling vehicles / 可動車模型

| Field | Value |
| --- | --- |
| Status | Both construction families implemented and geometry tested, physical fit pending |
| Author | Beam Studio engineering |
| Created | 2026-12-19 |
| Target product | Beam Studio desktop and web |
| Owner area | Generators / Projects / Models |
| Related code | `packages/core/src/web/app/components/Generators/Projects/` (paths below relative to this directory), `Models/vehicles/{catalog,build}.ts` (new) |

## Summary

Make a pocket-size wooden car that rolls on two round dowels. Choose a hollow, tabbed body or laminated construction, select a vehicle, adjust the body and wheels, and cut the whole kit on one sheet. Generate filled decoration for the two exposed faces and four wheels.

## Background & current state

`types.ts` defines Project fields and a synchronous Builder. `form.ts` checks ranges and steps. `build.ts` builds in a Paper project and caches catalog samples. `parts.ts` uses the centre of each cutout and `assemblyPreview.ts` uses the same contours as Assembly Lab.

Two local reference assemblies in `packages/core/src/web/helpers/projectTemplates/assemblies.json` establish the construction families. `layered-toy-car` places Body 1–9 at 4.39625 mm intervals, then adds doors, fenders and wheels. `sedan-and-van-models` uses side skins, a floor, roof, front and rear panels, plus vehicle-specific details. `tools/project-templates/repair_sedan_van.py` documents roof tabs and shoulder apertures. The parametric geometry here is original.

## Goals and non-goals

Offer distinctive coupe, pickup, camper and taxi profiles with matching window openings and trim. Give a measured dowel shopping list and dry-fit instructions. Purchased axles, motion simulation, steering, powered mechanisms and certification as a children's toy are outside the kit.

## Scenarios and acceptance criteria

1. Open Rolling vehicles in Projects. Switch body styles. Each default fits 300 × 210 mm with two side panels, a floor, roof, grille and tail panel by default, or six laminated body plies, four wheels and four spacer rings. The roofline, through windows and side decoration change. Both exterior faces point forward together in 3D.
2. Change length, axle inset (18–24 mm from each end), rim engraving (spokes, rally or plain), wheel diameter, stock, dowel diameter, measured kerf and bearing play. Wheelbase equals length less twice the inset. Changing rim decoration preserves every cut. Verify dimensions in the drawing, the calculated axle length and clearances below. Blank, off-step or out-of-range values block insertion. An undersize bed must never rescale this kit.
3. Insert the design. Engraving is filled and contained within the correct parts. Each hole belongs to one part and cuts before its perimeter. Assembly Lab shows every cut part exactly once. Each wheel rests on the same ground plane.
4. Select Tab-and-slot shell. Change outside width and material. All four bridging pieces must resize, their tabs must locate in the corresponding slots, and the calculated axle length must change. Inspect the exploded view to identify mating edges. Switch to Laminated layers. Width and joint fit disappear and neither affects stacked geometry.
5. Dry-fit a test cut. In hollow mode insert the floor, roof, grille and tail into one side, match the other and square up before securing joints. In layered mode align and glue body plies with engraving out. Glue a spacer concentrically to the back of each wheel. Slide two dowels through the body and glue wheels to dowels only with equal end play on both sides. After curing, roll forward and back. Both axles must spin without the body dragging.

## Must not change

No existing shared files touched by this module. The parent model generator PRD owns registration and shared UI. Existing callers of `Workshop/geometry.ts`, `parts.ts` and `fields.ts` retain their contracts.

## Design

Default hollow mode uses four transverse parts captured by two mirrored side panels. The floor sits 14 mm above the sill to clear the axle bores. Roof and floor have two tabs per side, front and rear panels one each. Use a nominal gap of 0–0.25 mm in the drawing. The guide reports both finished clearances. Slot thickness after cutting = stock + gap + kerf. Slot length after cutting = finished tab length + gap + 2 × kerf. The shoulder span loses one kerf so the finished outside width can be one kerf narrower and axial float increases by half the kerf per side. The nominal tab projection equals stock thickness. Use the drawn geometry directly in the preview. Unlike hardware bores compensated to size, these slip joints accept adhesive, with the two shoulders and multiple tabs locating the panels. Provide a dry-fit warning for loose stock. Compare the rectangular stock occupied by body blanks in both constructions before nesting, excluding common running gear. When width is hidden in layered mode, identify the comparison as the default shell width. Keep custom width and fit in the draft so switching back restores them.

Layered mode stacks six matching through-cut profiles. Reflect the far skin in the sheet and reverse its local X axis in the pose to keep engraved faces outside. Pack bodies in two columns, wheels and spacers alongside or below. Keep a 3 mm gap between bounding boxes. Fit the nearest stock size by editing dimensions, never scale hardware. Use a fixed 0.5 mm axial gap per side and a user-specified diametral running clearance. For single-pass cutting without additional compensation, draw bearing diameter = dowel + play − kerf and wheel and spacer bore = dowel − kerf. Dowel length = outside body width + four stock thicknesses + 1 mm, flush at both outer wheel faces. Allow for kerf on the outside of wheels when estimating physical ground clearance.

## Data contracts

`Models/vehicles/catalog.ts` exports G55 as project with English and Traditional Chinese copy. `Models/vehicles/build.ts` exports build returning the Plan in `types.ts`. Geometry in millimetres passes through `Workshop/geometry.ts` once. Only cut pieces get RecipePart records.

## Performance and packaging

Fixed part count of 14. No network, image or font load. A local Jest run of 100 builds per construction cycling through all four shapes and three rim settings averaged 0.86 ms for hollow and 0.82 ms for layered on 2026-12-19, excluding preview rendering. Hollow defaults measure 271 mm wide and 129, 129, 136 and 130 mm tall for coupe, pickup, camper and taxi respectively. Layered defaults measure 271 × 129 mm for coupe, 271 × 135 mm for pickup, 271 × 153 mm for camper and 271 × 138 mm for taxi.

## Rollout

Register together with model projects after geometry and assembly checks. Verify the shared editor and both languages before release.

## Open decisions

1. ~~Axles from sheet or purchased?~~ Round dowels for smooth rotation (2026-12-19).

## Risks and follow-ups

Plywood movement, inaccurate kerf, adhesive squeeze-out and dowel variation can bind bearings. Test a bore on scrap, sand as needed and keep glue out of moving joints. Small loose pieces require care. Physical fit remains unverified until a shop test.

## Test plan

Automate scenarios 1–3 with Paper contour, mark containment, dimension, pose and preview tests plus shared editor checks. For scenario 4 verify each tab and slot dimension after kerf, the outboard faces and explosion offsets. For scenario 5 measure a cut sample on real stock, check end play and roll on a level bench.
