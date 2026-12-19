# G55 • Rolling vehicles / 可動車模型

| Field | Value |
| --- | --- |
| Status | All 24 appearance goals met in paired review · physical fit pending |
| Author | Beam Studio engineering |
| Created | 2026-12-19 |
| Target product | Beam Studio desktop and web |
| Owner area | Generators / Projects / Models |
| Related code | `packages/core/src/web/app/components/Generators/Projects/` (paths below relative to this directory), `Models/vehicles/{catalog,build,bodywork,hollow,equipment,excavator,profiles,laminated,coach,closures,mudguards}.ts` |

## Summary

Make a pocket-size wooden car that rolls on two round dowels. Choose a hollow, tabbed body or laminated construction, select a vehicle, adjust the body and wheels, and cut the whole kit on one sheet. Generate filled decoration for the two exposed faces and four wheels.

## Background & current state

`types.ts` defines Project fields and a synchronous Builder. `form.ts` checks ranges and steps. `build.ts` builds in a Paper project and caches catalog samples. `parts.ts` uses the centre of each cutout and `assemblyPreview.ts` uses the same contours as Assembly Lab.

Two local reference assemblies in `packages/core/src/web/helpers/projectTemplates/assemblies.json` establish the construction families. `layered-toy-car` places Body 1–9 at 4.39625 mm intervals, then adds doors, fenders and wheels. `sedan-and-van-models` uses side skins, a floor, roof, front and rear panels, plus vehicle-specific details. `tools/project-templates/repair_sedan_van.py` documents roof tabs and shoulder apertures. The parametric geometry here is original.

## Goals and non-goals

Keep the original four vehicles and extend both body families with eight distinct silhouettes. Let users make a collection of working vehicles, family cars and sport models, including a wheeled excavator with a hand-operated boom and bucket. Give a measured dowel shopping list and dry-fit instructions. Round pins are purchased separately. Animated simulation, steering, powered mechanisms and certification as a children’s toy are out of scope.

## Scenarios and acceptance criteria

1. Open Rolling vehicles in Projects. Switch body styles. Each default fits 300 × 210 mm with two side panels, a floor, roof, grille and tail panel by default, or six laminated body plies, four outer wheels and four inner discs or spacers. The roofline, through windows and side decoration change. Both exterior faces point forward together in 3D.
2. Change length, axle inset (18–24 mm from each chassis end), wheel finish (open spokes, engraved spokes, rally or plain), wheel diameter, stock, dowel diameter, measured kerf and bearing play. Wheelbase equals length less twice the inset. Changing among the three engraving finishes preserves every cut. The default open spokes cut radial windows before the axle bore and leave a continuous hub and rim. The 110 mm chassis with 3 mm road-car end panels reports a finished length of 116 mm. The excavator keeps the original chassis length. Verify dimensions in the drawing, the calculated axle length and clearances below. Blank, off-step or out-of-range values block insertion. An undersize bed must never rescale this kit.
3. Insert the design. Engraving is filled and contained within the correct parts. Each hole belongs to one part and cuts before its perimeter. Assembly Lab shows every cut part exactly once. Each wheel rests on the same ground plane.
4. Select Tab-and-slot shell. Change outside width and material. All four main bridging pieces must resize, their tabs must locate in the corresponding slots, and the calculated axle length must change. Inspect the exploded view to identify mating edges. Switch to Laminated layers. Width and joint fit disappear and neither affects stacked geometry.
5. Dry-fit a test cut. In hollow mode prefit the seat and roof accessories before closing the shell. Then insert the floor, roof, grille and tail into one side, match the other and square up before securing joints. In layered mode align and glue body plies with engraving out. Glue a spacer concentrically to the back of each wheel. Slide two dowels through the body and glue wheels to dowels only with equal end play on both sides. After curing, roll forward and back. Both axles must spin without the body dragging.

6. From Generators search G55, police, ambulance, excavator, van, SUV or the Chinese equivalents. In both construction modes choose the eight new cards. A patrol sedan has a raised light bar and readable identification on both sides. An ambulance has a tall rescue module, medical markings and a lower cab. A delivery van has a large blank side panel with a sliding-door rail, and a passenger option replaces the panel with glazing. An SUV has a rear quarter window and roof rails. The fire engine shows a ladder and equipment locker, the bus a row of passenger windows, the rally hatch a spoiler and race graphics. Each must be identifiable at street level with colour removed. Compare the end panels and roof as well as the side. No copied marque emblems or real agency insignia.
7. Choose the excavator in either construction. Change boom and bucket angle at both limits, preview assembled and exploded, then import. The extra controls must change the pose without moving or resizing the cuts. The arm attaches above the wheel and clears the cab. The curled bucket remains above the ground. Fit a separate shoulder pin and bucket pin, following the guide for which holes turn freely. Check the pin list, pose and component count after reopening. Hide both angle inputs on leaving this vehicle.
8. Choose a vehicle using arrow keys across three rows. Confirm thumbnail, title and imported layer names match the active body. Change calibrated dimensions, switch family and back. Retain the user's measurements. Choose a configuration too large for the bed. Block import and recover after changing dimensions. Undo and redo a complete vehicle in one step. Reopen the saved kit in Assembly Lab. Every default must fit a 300 × 210 mm bed.
9. Compare original and proposed models with an independent automotive industrial design reviewer. Judge silhouette without colour (30), stance and proportions (20), structure and motion (25), surface hierarchy (15) and readability at small scale (10). Inspect both the drawing and the actual three-quarter render, then revise. Request separate digital laser and UI checks. Record physical verification gaps.

## Design revision of 2026-12-20

For the coupe, pickup, SUV and rally car, include four independent arched mudguards with a 1.5 mm radial running gap on wheels up to 30 mm. Omit them on oversized tyres and short laminated bodies where they would cover the windows. Keep the axle unobstructed and provide a guide to centering on the wheel. On the rally shell mount the four-lamp pod on two keyed feet in the bonnet. Fit the surfboard and rear wing horizontally on matching racks. Verify the fin and end grain as separate parts in the exploded preview. Seat roofs in open top notches to close the gap between roof and glazing. Retain the raised rails of the SUV and the excavator cab's fixed mortises. Test both construction families with the cut-spoke option on small wheels at maximum kerf. Require finished rear deck teeth of at least 2 mm at all chassis lengths. Add a seat to the tall open excavator cab. Review the actual exported kit with its original concept, using the same reference at every iteration.

Acceptance is per design. Show a new real preview and the fixed concept together in each frame. Ask the independent visual reviewer to score the craft of the preview and the likeness separately. Target at least 90 for **every** right-hand design on its own merits. Record stubborn differences. A quality score cannot be inferred from UI, test success, a polished illustration or average scores.

Open G55, select the shell coupe, taxi and patrol car in turn. Orbit to see a bonnet, separate sloping front window frame, sloping rear window frame and rear deck. Expand them, then insert and reopen the kit. Each is a named real part with its own cut, a shoulder or keyed edge, a physical pose and a matching assembly step. The window must have either a through aperture with enough frame material or a documented etched pane where the scale prevents a safe opening. Use a short bonnet and full rear closure for vans, cab-over fronts on the bus and trucks, an open load bed on the pickup and preserve pivot clearance on the excavator. Avoid a fictitious sedan trunk on a bus.

In laminated mode keep six axial layers, change the inner profiles to carve physical cabin and bed space where possible. Provide front and rear detail without sealing the hollow windows with repeated stock. Verify the end treatment with both short and long bodies. Keep the two families mechanically distinct. Revise lettering, headlights, tread, hub and wheel proportions as needed. All additions must be present in the sheet, assembly and material estimates. Preserve registration of all axles, frame webs, exploded inspection, symbol-free artwork and bore allowances. Verify 300 × 210 mm presets and block overflow without rescaling.

Evaluate actual wood with grain following each sheet, cut-edge highlights, engraving contrast and contact shadows. Keep image studies out of production. An appearance change must never displace a cut, invent a panel, conceal an interference or apply unrelated decoration to a user's project.

## Must not change
- `../../dialogs/RecipeGenerator/types.ts` RecipePart and `../../beambox/PathPreview/AssemblyLab/types.ts` Source — allow an optional sRGB engraving paint swatch. Existing builders, including G53 and G54, continue to omit it.
- `packages/core/src/web/helpers/generator/recipeKit.ts` — recipe insertion preserves an optional six-digit paint colour inside the existing kit JSON. Kit validation rejects malformed colours. No new canvas attributes, change to cut signatures, laser operation, SVG fill, or path order.
- `assemblyPreview.ts` previewParts and `../../beambox/PathPreview/AssemblyLab/recipeKit.ts` imported sources — propagate the same finish for the same engraved paths. Plain wood remains the default. `assemblyPreview.spec.ts` checks this round trip.
- `../../beambox/PathPreview/AssemblyLab/contactShading.ts` — in `view.ts` draw the depth pass on demand only for assembled model cards with a camera direction. Restore the scene, target and shadow state and dispose of temporary GPU resources.

- `../../ProjectTemplates/previewAssembly.ts` calls `AssemblyLab/view.ts:createView` — template stock, framing and controls remain unchanged. Only generator kits opting into interior shading receive the material treatment. Use contact shading only for assembled models on the preview card.
- `Models/pack.ts` shared by G55 and G56 — sort by blank extents without rotating the grain, carry each panel's openings and engraving together, keep the part indices stable and preserve the 3 mm gutter.

- `../../beambox/PathPreview/AssemblyLab/view.ts` and `shadeInterior.ts` → createView in the generator and Assembly Lab — preserve picking, manipulation, standard stock, acrylic, metal, overlays, scene disposal and unmodified non-model displays. Keep the new finish restricted to opted-in kits.
- `assemblyPreview.spec.ts` and `apps/web/cypress/e2e/left-panel/model-generators.spec.ts` → serialized parts and editor regression tests — retain signatures, imports, history and unrelated project coverage.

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

### Closure profiles

Generate each road shell from the path in `coach.ts`. Each segment sets the tangent and outside normal for one end panel, its open notches and the two mating tenons. A concave corner loses the stock thickness times the tangent of half the bend angle at both adjacent ends. Rotated clearances reserve 0.003 mm per end and a 0.002 mm shoulder offset against rounding during contour projection. The pickup retains an open bed behind the rear window. A blunt bus and camper take full-height windshields instead of bonnets. The cab-over service bodies take rear doors. Standard roofs use open edge notches. Keep the closed roof sockets under the SUV luggage rails and on the excavator.

Show the finished road length including the stock at each end and the axle spacing on the unextended chassis. Personalise the kit with painted engraving swatches only in the preview and Assembly Lab. The file always contains filled Engrave artwork and a separate Cut layer.

### Chassis

Default hollow mode uses four transverse parts captured by two mirrored side panels. The floor sits 14 mm above the sill to clear the axle bores. Roof and floor have two tabs per side, front and rear panels one each. Use a nominal gap of 0–0.25 mm in the drawing. The guide reports both finished clearances. Slot thickness after cutting = stock + gap + kerf. Slot length after cutting = finished tab length + gap + 2 × kerf. The shoulder span loses one kerf so the finished outside width can be one kerf narrower and axial float increases by half the kerf per side. The nominal tab projection equals stock thickness. Use the drawn geometry directly in the preview. Unlike hardware bores compensated to size, these slip joints accept adhesive, with the two shoulders and multiple tabs locating the panels. Provide a dry-fit warning for loose stock. Compare the rectangular stock occupied by body blanks in both constructions before nesting, excluding common running gear. When width is hidden in layered mode, identify the comparison as the default shell width. Keep custom width and fit in the draft so switching back restores them.

Layered mode uses two engraved skins, four cut-away inner plies, an open cabin and a shaped seat profile. Road models add two end plates. The pickup retains an open bed. Reflect the far skin in the sheet and reverse its local X axis in the pose to keep engraved faces outside. Nest road kits as groups of through-cuts and marks, preserving blank orientation. The excavator uses a dedicated layout. Keep a 3 mm gap between bounding boxes. Fit the nearest stock size by editing dimensions, never scale hardware. Use a fixed 0.5 mm axial gap per side and a user-specified diametral running clearance. For single-pass cutting without additional compensation, draw bearing diameter = dowel + play − kerf and wheel and spacer bore = dowel − kerf. Dowel length = outside body width + four stock thicknesses + 1 mm, flush at both outer wheel faces. Allow for kerf on the outside of wheels when estimating physical ground clearance.

## Data contracts

`Models/vehicles/catalog.ts` exports G55 as project with English and Traditional Chinese copy. `Models/vehicles/build.ts` exports build returning the Plan in `types.ts`. Geometry in millimetres passes through `Workshop/geometry.ts` once. Only cut pieces get RecipePart records.

## Performance and packaging

A laminated nose can extend beyond the skins by up to 4.5 mm per side on the coupe, pickup, cargo van and SUV. Keep at least 1 mm of longitudinal clearance to the rotating tyre before widening it. Include the extension in blank area estimates. Both patrol cars engrave the field around bare-wood letters in individually closed contours. Reflect each glyph before mirroring the far skin.

At the preset sizes, hollow kits in catalog order contain 25, 24, 23, 22, 22, 21, 20, 20, 26, 24, 24 and 28 parts. Layered kits contain 20, 20, 16, 16, 16, 16, 19, 16, 20, 16, 16 and 20. Four optional guards drop out on oversized wheels or laminated chassis shorter than 105 mm. Keep 24 local WebP thumbnails from the real kit preview. Geometry is calculated locally and requires no model service, fonts or images.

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

The police shell uses a keyed roof light bar. The ambulance and fire truck also receive a separate keyed lower cab roof. Include the extra panels in part counts, layout, instructions and stock estimates. The excavator uses 20 shell parts or 19 laminated parts, two wheel axles and two pivot pins.

### First vehicle comparison

The 24 paired panels exposed a repeated recessed hood, plain disc wheels, a missing board and ladder, and small identifiers. Respond with bolder rims, engraved body breaks and genuinely tabbed accessories. On a hollow camper, taxi, SUV, fire engine and rally car, ensure the roof equipment is visible in silhouette and remains a real component on import. Give road-going hollow kits a separate seat bulkhead with two floor sockets. Do not alter wheel stock, axle lengths, or saved sources in older files. Keep the arm's swept space free.

On laminated taxis and patrol vehicles place the raised roof sign on the two centre plies. Engraving on the two exposed faces must read correctly after both plies are installed. On the SUV reduce the rail projection from 10 to 7.5 units per 110 mm of body length and raise the nose plate from 16 to 19. Shorten the gap between the cab and the boom root for long laminated excavators. Retain the original axle and pivot centres.

## Panel revision review

Each pair shows the original fixed concept and the running 3D assembly in a single image. The independent AI automotive review judged each construction separately. 12 of 12 shells and 12 of 12 layered designs reached the individual 90-point goal. The respective means were 90.83 and 90.33. Resemblance averaged 86.92 and 86.5.

| Vehicle | Concept | Shell | Shell resemblance | Layered | Layered resemblance |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sport coupe | 93 | 90 | 85 | 90 | 85 |
| Farm pickup | 95 | 90 | 87 | 90 | 86 |
| Surf camper | 96 | 91 | 88 | 91 | 89 |
| City taxi | 94 | 92 | 90 | 91 | 87 |
| Police car | 95 | 91 | 88 | 90 | 86 |
| Ambulance | 95 | 91 | 88 | 91 | 88 |
| Excavator | 92 | 90 | 84 | 90 | 86 |
| Cargo van | 94 | 91 | 87 | 90 | 87 |
| SUV | 96 | 90 | 85 | 90 | 86 |
| Fire engine | 95 | 90 | 84 | 91 | 87 |
| City bus | 94 | 91 | 87 | 90 | 86 |
| Rally hatch | 96 | 93 | 90 | 90 | 85 |

The final two layered revisions put a real sloped console inside long excavator cabs and a pale finish on the ladder edges, storage fronts and grille of the fire engine. These last two designs scored 90 and 91 for appearance. The digger still lacks a distinct steering wheel. The fire engine uses engraved lockers in place of an exposed three-dimensional hose reel. The light wood finish is a preview and paint guide. The engraving paths remain on the original operation layer.

### Verification of the panel revision

The generator and assembly regression run passed 1,316 tests across 56 suites. The 396 additional shell parameter combinations exercised wheel, axle and body clearances. In Chrome, ten model cases passed. The gallery run stopped during the change of specs. All five gallery cases passed when run separately. These cover keyboard flow, search, phone layout and focus restoration. At the default dimensions the coupe has 25 parts. The front and rear frames, bonnet and boot lid can each be traced from the assembled preview to the sheet. All 24 vehicle exports went through insert, undo, redo and save. An independent AI workshop reviewer inspected the front, back and exploded view and parsed the shell coupe, layered coupe and modern villa files. Digital practicality scored 95/100. Dry-fit every cover before gluing the chassis and use a removable 0.5 mm shim when centring the wheels. Fabrication, adhesive choice and motion under load remain unverified.

## Baseline paired review before the panel revision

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

Baseline silhouette gaps included the solid bed of the layered pickup, the bus front wheel overlapping the lower door, the missing four-lamp rally pod and the recessed hood on the shell. A preview colour is not an extra material or a paint operation. The 95/100 digital workshop assessment and two 96/100 UI assessments are separate from reference resemblance. Verify pin friction, axle play and glue clearance on real stock.

### Verification of the baseline on 2026-12-20

The focused regression run passed 1,178 tests across 54 suites. Ten model flows and five broader gallery flows passed in Chrome. New browser coverage includes both sets of thumbnails, three-row keyboard wrap, boom and bucket edits with unchanged cut geometry, and the four extra cutouts in a passenger van. All 24 vehicle combinations and eight buildings passed the serialized assembly checks. Each exported Beam file was parsed to check part ownership, rotation, interior treatment and engraving. Browser reopen checks covered a subset of the files. Physical testing remains open.
