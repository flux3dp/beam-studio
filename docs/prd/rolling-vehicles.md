# G55 • Rolling vehicles / 可動車模型

| Field | Value |
| --- | --- |
| Status | Implemented and digitally reviewed · twelve styles in both families · physical fit pending |
| Author | Beam Studio engineering |
| Created | 2026-12-19 |
| Target product | Beam Studio desktop and web |
| Owner area | Generators / Projects / Models |
| Related code | `packages/core/src/web/app/components/Generators/Projects/` (paths below relative to this directory), `Models/vehicles/{catalog,build,bodywork,hollow,equipment,excavator,profiles}.ts` |

## Summary

Make a pocket-size wooden car that rolls on two round dowels. Choose a hollow, tabbed body or laminated construction, select a vehicle, adjust the body and wheels, and cut the whole kit on one sheet. Generate filled decoration for the two exposed faces and four wheels.

## Background & current state

`types.ts` defines Project fields and a synchronous Builder. `form.ts` checks ranges and steps. `build.ts` builds in a Paper project and caches catalog samples. `parts.ts` uses the centre of each cutout and `assemblyPreview.ts` uses the same contours as Assembly Lab.

Two local reference assemblies in `packages/core/src/web/helpers/projectTemplates/assemblies.json` establish the construction families. `layered-toy-car` places Body 1–9 at 4.39625 mm intervals, then adds doors, fenders and wheels. `sedan-and-van-models` uses side skins, a floor, roof, front and rear panels, plus vehicle-specific details. `tools/project-templates/repair_sedan_van.py` documents roof tabs and shoulder apertures. The parametric geometry here is original.

## Goals and non-goals

Keep the original four vehicles and extend both body families with eight distinct silhouettes. Let users make a collection of working vehicles, family cars and sport models, including a wheeled excavator with a hand-operated boom and bucket. Give a measured dowel shopping list and dry-fit instructions. Round pins are purchased separately. Animated simulation, steering, powered mechanisms and certification as a children’s toy are out of scope.

## Scenarios and acceptance criteria

1. Open Rolling vehicles in Projects. Switch body styles. Each default fits 300 × 210 mm with two side panels, a floor, roof, grille and tail panel by default, or six laminated body plies, four wheels and four spacer rings. The roofline, through windows and side decoration change. Both exterior faces point forward together in 3D.
2. Change length, axle inset (18–24 mm from each end), rim engraving (spokes, rally or plain), wheel diameter, stock, dowel diameter, measured kerf and bearing play. Wheelbase equals length less twice the inset. Changing rim decoration preserves every cut. Verify dimensions in the drawing, the calculated axle length and clearances below. Blank, off-step or out-of-range values block insertion. An undersize bed must never rescale this kit.
3. Insert the design. Engraving is filled and contained within the correct parts. Each hole belongs to one part and cuts before its perimeter. Assembly Lab shows every cut part exactly once. Each wheel rests on the same ground plane.
4. Select Tab-and-slot shell. Change outside width and material. All four main bridging pieces must resize, their tabs must locate in the corresponding slots, and the calculated axle length must change. Inspect the exploded view to identify mating edges. Switch to Laminated layers. Width and joint fit disappear and neither affects stacked geometry.
5. Dry-fit a test cut. In hollow mode prefit the seat and roof accessories before closing the shell. Then insert the floor, roof, grille and tail into one side, match the other and square up before securing joints. In layered mode align and glue body plies with engraving out. Glue a spacer concentrically to the back of each wheel. Slide two dowels through the body and glue wheels to dowels only with equal end play on both sides. After curing, roll forward and back. Both axles must spin without the body dragging.

6. From Generators search G55, police, ambulance, excavator, van, SUV or the Chinese equivalents. In both construction modes choose the eight new cards. A patrol sedan has a raised light bar and readable identification on both sides. An ambulance has a tall rescue module, medical markings and a lower cab. A delivery van has a large blank side panel with a sliding-door rail, and a passenger option replaces the panel with glazing. An SUV has a rear quarter window and roof rails. The fire engine shows a ladder and equipment locker, the bus a row of passenger windows, the rally hatch a spoiler and race graphics. Each must be identifiable at street level with colour removed. Compare the end panels and roof as well as the side. No copied marque emblems or real agency insignia.
7. Choose the excavator in either construction. Change boom and bucket angle at both limits, preview assembled and exploded, then import. The extra controls must change the pose without moving or resizing the cuts. The arm attaches above the wheel and clears the cab. The curled bucket remains above the ground. Fit a separate shoulder pin and bucket pin, following the guide for which holes turn freely. Check the pin list, pose and component count after reopening. Hide both angle inputs on leaving this vehicle.
8. Choose a vehicle using arrow keys across three rows. Confirm thumbnail, title and imported layer names match the active body. Change calibrated dimensions, switch family and back. Retain the user's measurements. Choose a configuration too large for the bed. Block import and recover after changing dimensions. Undo and redo a complete vehicle in one step. Reopen the saved kit in Assembly Lab. Every default must fit a 300 × 210 mm bed.
9. Compare original and proposed models with an independent automotive industrial design reviewer. Judge silhouette without colour (30), stance and proportions (20), structure and motion (25), surface hierarchy (15) and readability at small scale (10). Inspect both the drawing and the actual three-quarter render, then revise. Request separate digital laser and UI checks. Record physical verification gaps.

## Must not change

Shared paths relative to Projects unless fully qualified.

- `Models/StylePicker.tsx` and `Models/StylePicker.module.scss` → ProjectDialog — preserve native left/right selection, the carton and architecture four-column grids and their vertical wrap, house size reset and all organizer options.
- `ProjectDialog.tsx` and `ProjectDialog.module.scss` → showProject — preserve tab-local draft state, existing validation, reset, focus, closed-dialog behaviour and dimensions for other projects.
- `assemblyPreview.spec.ts` → gallery kit regression tests — keep existing round-trip, collision and mesh checks, including the original wheel kit.
- `apps/web/cypress/e2e/left-panel/model-generators.spec.ts` → model generator suite — retain house, carton and organizer coverage and existing vehicle behaviour.
- `packages/core/src/web/assets/img/generators/samples/G55*.webp` → gallery and StylePicker — keep existing filenames for IDs 0–3, with the two construction families distinct.
- `../../beambox/PathPreview/AssemblyLab/shadeInterior.ts` → createView — restrict the wood grain to models with an interior finish. Preserve the engraving orientation, cut geometry, collision data and all other kits.
- `Workshop/geometry.ts`, `parts.ts`, `fields.ts`, recipe export and Assembly Lab — retain the existing units, rendering contracts, recipe signatures, history and source discovery. No new persisted attributes or device actions.

## Design

### Collection and assembly

Keep numeric IDs 0–3 (coupe, pickup, camper, taxi). Append 4 patrol, 5 ambulance, 6 excavator, 7 van, 8 SUV, 9 fire engine, 10 city bus and 11 rally hatch. Avoid identical roof and nose angles across the collection. The first independent review identified the common trapezoid, wheel-obscured artwork and generic grille as weak spots. Prioritize the roofline, side openings, bumper and lighting over small decorative cuts. Use both outside faces for legible engraved graphics. Show actual kit artwork on every card.

Use a short rear cab and a separate chassis pivot on the wheeled excavator. Two external cranked arms pivot at the shoulder. Two cheeks and a transverse blade form a movable scoop. Allow 0.5 mm side play per moving joint. Report the two extra pin lengths separately. The illustrated position is hand-held. Only stationary pin ends may be bonded. Select angles only for this style and keep the flat drawing invariant. Make a passenger and a cargo configuration of the same van with different side cutouts.

### Chassis

Default hollow mode uses four transverse parts captured by two mirrored side panels. The floor sits 14 mm above the sill to clear the axle bores. Roof and floor have two tabs per side, front and rear panels one each. Use a nominal gap of 0–0.25 mm in the drawing. The guide reports both finished clearances. Slot thickness after cutting = stock + gap + kerf. Slot length after cutting = finished tab length + gap + 2 × kerf. The shoulder span loses one kerf so the finished outside width can be one kerf narrower and axial float increases by half the kerf per side. The nominal tab projection equals stock thickness. Use the drawn geometry directly in the preview. Unlike hardware bores compensated to size, these slip joints accept adhesive, with the two shoulders and multiple tabs locating the panels. Provide a dry-fit warning for loose stock. Compare the rectangular stock occupied by body blanks in both constructions before nesting, excluding common running gear. When width is hidden in layered mode, identify the comparison as the default shell width. Keep custom width and fit in the draft so switching back restores them.

Layered mode stacks six matching through-cut profiles. Reflect the far skin in the sheet and reverse its local X axis in the pose to keep engraved faces outside. Pack bodies in two columns, wheels and spacers alongside or below. Keep a 3 mm gap between bounding boxes. Fit the nearest stock size by editing dimensions, never scale hardware. Use a fixed 0.5 mm axial gap per side and a user-specified diametral running clearance. For single-pass cutting without additional compensation, draw bearing diameter = dowel + play − kerf and wheel and spacer bore = dowel − kerf. Dowel length = outside body width + four stock thicknesses + 1 mm, flush at both outer wheel faces. Allow for kerf on the outside of wheels when estimating physical ground clearance.

## Data contracts

`Models/vehicles/catalog.ts` exports G55 as project with English and Traditional Chinese copy. `Models/vehicles/build.ts` exports build returning the Plan in `types.ts`. Geometry in millimetres passes through `Workshop/geometry.ts` once. Only cut pieces get RecipePart records.

## Performance and packaging

Laminated road kits have 14 parts. Hollow road kits have 15–18 including a seat, cab roof where applicable, and style-specific keyed accessories. Both excavators have 19 parts, including two arms, two bucket cheeks and a blade. Keep 24 local WebP thumbnails from the real kit preview. Geometry is calculated locally and requires no model service, fonts or images.

## Rollout

Register together with model projects after geometry and assembly checks. Verify the shared editor and both languages before release.

## Open decisions

1. ~~Axles from sheet or purchased?~~ Round dowels for smooth rotation (2026-12-19).

2. ~~Tracked or wheeled excavator?~~ Wheeled to preserve the existing rolling chassis, with a separate hand-pivoted boom and bucket (2026-12-19).

## Risks and follow-ups

Plywood movement, inaccurate kerf, adhesive squeeze-out and dowel variation can bind bearings. Test a bore on scrap, sand as needed and keep glue out of moving joints. Small loose pieces require care. Physical fit remains unverified until a shop test.

## Test plan

Automate scenarios 1–3 with Paper contour, mark containment, dimension, pose and preview tests plus shared editor checks. For scenario 4 verify each tab and slot dimension after kerf, the outboard faces and explosion offsets. For scenario 5 measure a cut sample on real stock, check end play and roll on a level bench.


For 6–9 exercise all twelve styles in both constructions, both van variants, arm extremes, closed contours and containment of decoration, axle play, ground contact, motion clearance, board size and save/reopen. Check the list and construction picker at desktop and small widths in English and Traditional Chinese. Inspect the real generated previews, including both sides of directional lettering. Validate physical fit separately.

## Paired visual acceptance

Place each original concept on the left and the real generated three-quarter view on the right, in the same image. Independently inspect both constructions. Record each side’s visual quality separately from its fidelity to the reference. Compare silhouette and volumes, placement of windows and functional components, surface detail and material. Flag a mismatch even if it is a deliberate simplification for fabrication. Never use an illustration as an in-product sample.

The police shell uses a keyed roof light bar. The ambulance and fire truck also receive a separate keyed lower cab roof. Include the extra panels in part counts, layout, instructions and stock estimates. The excavator uses 19 parts, two wheel axles and two pivot pins.

### First vehicle comparison

The 24 paired panels exposed a repeated recessed hood, plain disc wheels, a missing board and ladder, and small identifiers. Respond with bolder rims, engraved body breaks and genuinely tabbed accessories. On a hollow camper, taxi, SUV, fire engine and rally car, ensure the roof equipment is visible in silhouette and remains a real component on import. Give road-going hollow kits a separate seat bulkhead with two floor sockets. Do not alter wheel stock, axle lengths, or saved sources in older files. Keep the arm's swept space free.

## Paired review results

On 2026-12-20 a separate AI automotive reviewer inspected each of the 24 full-width side-by-side comparisons. The left concept remained fixed. The right side came from the running preview, with no illustrative retouching. Visual quality and resemblance are independent judgments out of 100. The fidelity rubric allots 35 to form, 25 to openings and functions, 25 to detail and 15 to finish and lighting. Each pair of scores below is first comparison → final. The intermediate review prompted longer door frames and guards, diagonal patrol markings and a framed rally number.

| Model | Concept | Shell quality | Shell fidelity | Layers quality | Layers fidelity |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sport coupe | 93 | 55 → 71 | 43 → 63 | 60 → 68 | 47 → 60 |
| Farm pickup | 95 | 62 → 76 | 56 → 72 | 57 → 68 | 46 → 57 |
| Surf camper | 96 | 61 → 77 | 49 → 71 | 59 → 81 | 48 → 77 |
| City taxi | 94 | 62 → 82 | 53 → 79 | 68 → 78 | 58 → 72 |
| Police car | 95 | 68 → 78 | 57 → 72 | 66 → 70 | 54 → 62 |
| Ambulance | 95 | 67 → 79 | 56 → 74 | 71 → 82 | 61 → 80 |
| Excavator | 92 | 64 → 77 | 46 → 67 | 65 → 76 | 48 → 64 |
| Cargo van | 94 | 69 → 80 | 64 → 77 | 67 → 80 | 60 → 78 |
| SUV | 96 | 59 → 74 | 48 → 65 | 64 → 71 | 53 → 61 |
| Fire engine | 95 | 59 → 77 | 44 → 71 | 66 → 74 | 52 → 65 |
| City bus | 94 | 62 → 74 | 53 → 65 | 60 → 78 | 49 → 73 |
| Rally hatch | 96 | 55 → 74 | 41 → 63 | 67 → 77 | 53 → 69 |

Current silhouette gaps include the solid bed of the layered pickup, the bus front wheel overlapping the lower door, the missing four-lamp rally pod and the recessed hood on the shell. A preview colour is not an extra material or a paint operation. The 95/100 digital workshop assessment and two 96/100 UI assessments are separate from reference resemblance. Verify pin friction, axle play and glue clearance on real stock.

### Verification on 2026-12-20

The focused regression run passed 1,178 tests across 54 suites. Ten model flows and five broader gallery flows passed in Chrome. New browser coverage includes both sets of thumbnails, three-row keyboard wrap, boom and bucket edits with unchanged cut geometry, and the four extra cutouts in a passenger van. All 24 vehicle combinations and eight buildings passed the serialized assembly checks. Each exported Beam file was parsed to check part ownership, rotation, interior treatment and engraving. Browser reopen checks covered a subset of the files. Physical testing remains open.
