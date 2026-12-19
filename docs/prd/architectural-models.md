# Architectural models · G56

| Field | Value |
| --- | --- |
| Status | Digitally tested · 8 of 8 at the appearance target · physical fit pending |
| Author | Beam Studio development team |
| Created | 2026-12-19 |
| Target product | Beam Studio web and desktop |
| Owner area | Generator projects |
| Related code | `packages/core/src/web/app/components/Generators/Projects/` (paths below relative to this directory), `Workshop/house.ts`, `Workshop/catalog.ts`, `parts.ts`, `Workshop/geometry.ts`, `Models/houses/` |

## Summary

Build an architectural study from one sheet, then vary its era, region and number of levels. Distinguish the eight buildings through massing, structure, shadow and ordered openings before surface detail. G56 creates an interlocking kit with illustrated façades, through windows and a posed assembly.

## Background & current state

G52 in `Workshop/catalog.ts` and `Workshop/house.ts` provides a gabled cottage and optional LED opening. Keep it available. The project interfaces in `types.ts` and `parts.ts` allow a separate kit with a pose per piece.

### Independent design review

The four G56 models at 14867ba26 repeat the same opening arrangement on multiple walls. Identical 5 mm dark intermediate slabs divide the façades into horizontal boxes. The narrow footprint makes even the villa look tower-like. Preserve IDs 0–3, but rebalance footprint and eaves, vary front, side and upper-floor openings, and give each silhouette an appropriate entry and roof. Use image studies to inform decisions. The preview and thumbnails must show actual generated parts. An image must never substitute for the manufactured details.

## Goals & non-goals

Make traditional and modern Eastern and Western buildings distinct in silhouette and detail. Offer approachable single-storey builds and progressively more intricate stacks. These are decorative interpretations. No historical reconstruction, guaranteed friction fit, automatic kerf compensation or device commands.

## Scenarios and acceptance criteria

1. Open Architectural models in Projects. Switch between a traditional East Asian tower, timber-framed European house, Kyoto merchant townhouse and modernist villa. Each default fits 300 × 210 mm, shows distinct wall openings and engraved details and uses a recognizable roof or eave profile.
2. Change one storey to two or three. Each added level has its own four walls and supporting deck. Some upper levels step back. Tudor, mansion and canal façades remain vertically aligned. Only the top level receives the final roof. Show the physical part count, assembled height and assembly guidance in English and Traditional Chinese.
3. Change width, depth, wall height and thickness. Walls on the eave sides fit between the gable walls. Keep cutouts clear of edges throughout the allowed ranges. Invalid fields prevent import. An oversized sheet uses the existing fit warning without rescaling.
4. Preview and import. Cut apertures before perimeters. Use filled decorative engraving. Every cut belongs to exactly one assembly piece. Check the roof ridge, inside corners and deck contacts in assembled view.
5. Set eave projection to change the roof and intermediate decks without moving walls. Enable an LED passage and set a diameter. Aligned circular cuts pass through the base and each intermediate deck, leaving the roof intact. Require 2 mm clearance inside the top walls. Explain the allowed diameter and disable import if too large. Disabling the passage removes all corresponding cuts.

6. Expand the assembly. Each wall has a central foot, each eave wall has two pairs of corner fingers, and every upper deck receives two pairs of top tabs from the end walls. Both pitched halves receive inclined tabs. The suburban garage has its own shallow third panel. Two double-tenon fascia boards stand perpendicular to the pavilion roof pitches. The modern flat roof receives four straight tabs below and the three parapet feet above. The Dutch roof fits onto two rear tabs and slides into two front sockets. Assemble the wall ring before inserting it into the base. Vary slot adjustment and check that female openings change while the tabs and wall poses stay fixed. Test one matching foot and slot in scrap with the same cut settings. Negative adjustment creates intentional nominal interference. Show the slot dimensions and the estimated clearances after an uncompensated cut. Never force the tabs.
7. In the eight-card style chooser, select American suburban. Expect a four-post porch, a separate garage slope, a legible off-centre garage door, horizontal siding and an upper row of framed windows. Select American mansion. The garage disappears. A centred full-height pediment and column screen creates a shaded entrance with symmetric flanking bays. The projecting assembly is cut separately with locating keys.
8. Select Dutch canal house. A tall narrow front ends in a stepped gable. Select Mediterranean arcade. A projecting wall of arches sits below a low roof. Both can be cut and the front treatment seats on its base.
9. Select the moon pavilion, Tudor cottage, Kyoto townhouse and modernist villa in turn. Look for a framed round gate and lattice, a steep timber truss, a low roof above a timber shopfront, and offset horizontal glazing respectively. Rotate the model. Secondary elevations should support the entrance without duplicating it. Check that intricate detail uses engraving, and openings retain material at corners.
10. Switch styles by mouse and keyboard. Provide recommended proportions while preserving user-edited measurements and stock calibration. Change the width to 56 mm, then switch through Tudor to Kyoto. Retain 56 mm even though this equals the Tudor default. Restore style sizes to obtain 70 mm for Kyoto, preserving material, fit and lighting. Keep the manual one-to-three-storey range. Expanded parts must stay in their normal positions when imported. Reopen a saved design and compare the entrance, roof and artwork to the generator.
11. Present each original ImageGen study and the matching generated preview to the architecture consultant in the same frame, with the study on the left. Score the left and right independently and report resemblance separately. Document the critique, accepted changes and deliberate departures from the images. Require separate fabrication and interaction checks.

## Design revision of 2026-12-20

Acceptance is per design. Show a new real preview and the fixed concept together in each frame. Ask the independent visual reviewer to score the craft of the preview and the likeness separately. Target at least 90 for **every** right-hand design on its own merits. Record stubborn differences. A quality score cannot be inferred from UI, test success, a polished illustration or average scores.

Open G56 and inspect all eight presets. Prioritize changes in silhouette, depth and rhythms of real openings rather than increasing engraving density. Study the roofline, deep reveals, thresholds and shadow lines of the reference. Retain mechanically sound wall, roof and porch connections, light passage, editable proportions and the 300 × 210 mm preset footprint. Decompose visibly separate trims into actual cut parts when practical. Recheck dimensions, clearance, explosion, part counts and the assembly sequence.

Evaluate actual wood with grain following each sheet, cut-edge highlights, engraving contrast and contact shadows. Keep image studies out of production. An appearance change must never displace a cut, invent a panel, conceal an interference or apply unrelated decoration to a user's project.

In the modern villa place the five default sun blades across a 26.25 mm upper bay. The left edge of the screen and the roof return share an origin with the clear gap to the bedroom ribbon window. Recompute the number of fins at every setback. Preserve two keyed brackets under the machiya canopy. Carry the sill colour over the support pads. Scale the suburban balustrade to a fine engraving where a through-cut would leave fewer than three openings. Carry the canal house sandstone tint through the coping, entrance head and splayed lintels.

The final hip-roof arcade test includes a separate front tile course over the paired wall mortises. Register its scalloped edge against the matching eave after the structural assembly passes a dry fit. Glue only this decorative overlay to the supported face. Use the same slope quaternion for both and keep the top edge below the ridge. Leave the small-span gable construction unchanged. A shorter rear fascia on the pavilion avoids overemphasizing the far pair of tips. Engrave two battens on each solid upper machiya mullion and engrave a reveal on the side of each villa fin, with an 8.4 mm top projection to preserve their spacing. Carry a continuous dark lintel and sill across the taller front ribbon window. Engrave the upper posts over solid 2 mm webs and avoid cutting through the corner joints.

## Must not change
- `../../dialogs/RecipeGenerator/types.ts` RecipePart and `../../beambox/PathPreview/AssemblyLab/types.ts` Source — allow an optional sRGB engraving paint swatch. Existing builders, including G53 and G54, continue to omit it.
- `packages/core/src/web/helpers/generator/recipeKit.ts` — recipe insertion preserves an optional six-digit paint colour inside the existing kit JSON. Kit validation rejects malformed colours. No new canvas attributes, change to cut signatures, laser operation, SVG fill, or path order.
- `assemblyPreview.ts` previewParts and `../../beambox/PathPreview/AssemblyLab/recipeKit.ts` imported sources — propagate the same finish for the same engraved paths. Plain wood remains the default. `assemblyPreview.spec.ts` checks this round trip.
- `../../beambox/PathPreview/AssemblyLab/contactShading.ts` — in `view.ts` draw the depth pass on demand only for assembled model cards with a camera direction. Restore the scene, target and shadow state and dispose of temporary GPU resources.

- `../../ProjectTemplates/previewAssembly.ts` calls `AssemblyLab/view.ts:createView` — template stock, framing and controls remain unchanged. Only generator kits opting into interior shading receive the material treatment. Use contact shading only for assembled models on the preview card.
- `Models/pack.ts` shared by G55 and G56 — sort by blank extents without rotating the grain, carry each panel's openings and engraving together, keep the part indices stable and preserve the 3 mm gutter.

- `../../beambox/PathPreview/AssemblyLab/view.ts` and `shadeInterior.ts` → createView in the generator and Assembly Lab — preserve picking, manipulation, standard stock, acrylic, metal, overlays, scene disposal and unmodified non-model displays. Keep the new finish restricted to opted-in kits.
- `assemblyPreview.spec.ts` and `apps/web/cypress/e2e/left-panel/model-generators.spec.ts` → serialized parts and editor regression tests — retain signatures, imports, history and unrelated project coverage.

The parent model collection PRD covers the existing project import contracts. Keep G52 and its LED option unchanged. Shared integration under `Generators/Projects/` has these constraints.

- `ProjectDialog.tsx` and `ProjectDialog.module.scss` → showProject — keep custom sizes, material, fit, validation, reset and keyboard behaviour. Non-architecture style changes retain their existing rules.
- `Models/StylePicker.tsx` and its SCSS → ProjectDialog — preserve all carton row navigation and labels, both vehicle thumbnails and organizer presets.
- `assemblyPreview.ts` → Assembly — default view and inspection behaviour stay identical for other kits. Reuse the existing kit view direction contract for architectural views.
- `types.ts` → project definitions and builders — existing options remain optional and backward compatible.
- `../../dialogs/RecipeGenerator/exportToCanvas.ts` and its types → importRecipeBuild — preserve history, scale, layers and original camera defaults when a kit supplies no view direction.
- `form.ts` → ProjectDialog — style suggestions fill unchanged dimensions only. Ordinary parsing, range checks and defaults stay intact.
- `../../../../helpers/generator/recipeKit.ts` → recordRecipeKit and validPart — maintain existing assembly data and validation. Accept only finite bounded interior dimensions.
- `../../beambox/PathPreview/AssemblyLab/recipeKit.ts` and `types.ts` → collectSources and buildParts — preserve existing imports and per-part poses. Only kits that opt in receive interior shading.
- `../../beambox/PathPreview/AssemblyLab/shadeInterior.ts` → createView — apply grain only to panels with interior shading, preserving one-sided art and hit testing.
- `../../beambox/PathPreview/AssemblyLab/view.ts` → Assembly Lab and generator preview — preserve standard materials on other projects. Keep collision geometry, part picking, camera controls, and exported paths independent of display shading.
- Existing assembly tests, gallery samples G56 and G56-1 through G56-3 and `apps/web/cypress/e2e/left-panel/model-generators.spec.ts` — keep current IDs, original storey range, oversized failure recovery and other generator tests.

## Design

Choose architecture first, then storeys and dimensions. Fit two fingers per side edge through complementary notches in the end walls. On Kyoto, mansion and arcade designs rotate the gables and matching mortises so that the ridge runs parallel to the street. Centre one foot per wall on the deck. Stagger the two upper tabs on each end wall away from the central mortises of the next level. Leave at least 2.15 mm nominal board outside each deck slot at +0.30 mm fit. Inclined keys project normal to the gable slope and pass through matching rectangular mortises in each roof half. Reserve clear bands for roof slots and corner joints before generating ornament. A horizontal plate closes each level and supports the next. For pitched roofs, extend the top end panels to a ridge and seat two planar roof halves on their slopes. For flat roofs, vary the overhang. Keep detail on solid stock. Use contrasting roofs and warm façades for assembly guidance. Seat each level from below with engraved faces out. Check for square and glue any freely sliding joints.

### Architectural vocabulary

| Style | Primary change | Secondary detail |
| --- | --- | --- |
| Moon pavilion | Circular portal and stepped silhouette | Lattice bays and bracketed eaves |
| Tudor | Steep roof and connected timber truss | Diagonal braces and staggered scalloped shingles |
| Kyoto | Shallow pitched roof, timber screen and separate door | Grouped upper windows and exposed timber |
| Modernist | Two-to-one picture window below ribbon glazing and an offset canopy | Slim fins and quiet roof |
| American suburban | Porch on the left, garage on the right | Clapboard, paired sashes and attic vent |
| American mansion | Broad symmetric front and full-height portico | Pediment, fanlight and shutters |
| Dutch canal house | Narrow stepped gable | Tall lintelled bays and brick courses |
| Mediterranean arcade | Projecting arches, shallow pitched roof | Recessed doors, restrained stucco and tile ribs |

Preserve a usable web between through-cuts. Where the scale prevents full detail, simplify the number of bays and engrave small divisions. Size the base and adjust its 3D centre for projecting components while keeping all original wall sockets and the light well fixed in world space. Provide a lower three-quarter model view and a steeper exploded view suitable for inspecting joints. Keep tool paths vector-native and deterministic.

### Depth and roof construction

At their suggested sizes the pavilion and Mediterranean arcade use keyed roofs with four slopes. Where there is insufficient room for hip seams and a crest, the narrower plans retain their two full roof panels. The Tudor and canal house also have separate relief doors. Use the engraving on the main wall as an alignment guide. Leave the overlay off if a flush door is preferred.

The pavilion gains a curved crest, the Tudor a taller timber gable and chimney, and Kyoto a pitched street awning seated on two wedge brackets per upper floor. Scale the modernist sunshade fins with wall clearance. Give the American porch a pierced vent and a lighter lintel. The mansion uses two full roof slopes and two triangular hips when width ≥ 74 mm and width − depth ≥ 34 mm, falling back to gables to keep chimney slots clear on narrow footprints. The Dutch attic contains a real pitched roof behind the stepped facade. Lower the Mediterranean openings clear of the arch crowns. Model applied paint with optional engraving colours on real sheet artwork.

### Render review

The first generated models exposed engravings on the inside of the opposite wall and overly bright floors. Use a display-only interior on oriented house walls and under the roof. Expose the normal finish on decks beyond the wall line. Leave genuine openings transparent. Lower the view and reduce yaw on columned façades so the entrance remains visible. Compare with the flat cut paths and inspect the rear of the model.

### Independent architectural review

For each extension, have a separate architecture reviewer critique the reference first. Compare the hierarchy of entrance, silhouette, roof, window rhythm, material depth and legibility at thumbnail scale. Identify details that would require extra stock, unsupported freestanding parts or a different manufacturing method. Give the reviewer the generated front and oblique views at design size and a small chooser thumbnail. Record the visible defect, the accepted revision and the remaining gap. Review the cut drawing and physical assembly separately from the architectural score. Never score a generated reference in place of the actual kit.

### Review outcomes

The independent architecture agent evaluated two ImageGen studies and iterated on real product renders. The images inform design intent only. Use a flat engraved panel for shutters, lattice and fanlights. Omit tiny freestanding balusters, turned posts, loose chimney caps and curved three-dimensional tiles. The porch, portico and arcade are separate structural pieces, each with two base keys and two canopy mortises. Install these before the overhead deck or roof. Assemble the top storey of the canal house separately in a U, drop the roof over the rear keys, slide on the stepped front, then lower the unit onto the deck.

Review of the first renders identified the repeated office-like glazing, unconnected Tudor roof marks, a bright band dividing the canal house and an obscured arcade window. The revised design uses asymmetric glazing at ground level, connected shingle courses, a tonal brick cornice and a frontal view of the arches. Further candidates include a Taiwanese shophouse with a covered sidewalk, a Nordic A-frame with full-height roof slopes, and a mid-century American ranch with an open carport.

## Data contracts

`Models/houses/catalog.ts` exports project G56. `Models/houses/build.ts` exports a synchronous Builder. Numeric choices are zero-based, storeys are integers, dimensions are mm. `Models/houses/joints.ts` defines 6 mm feet, 5 mm fingers and 5 mm upper tabs. A signed −0.2 to +0.3 mm adjustment changes female dimensions. With uncompensated laser kerf k, the cut hole expands by k and the tab narrows by k. Expected clearance across the board is fit + k and along the tab is fit + 2k. Angled mortises include 0.008 mm projection relief and a 0.002 mm nominal vertical allowance for contour rounding. Optional `styleSizes` presets apply only to untouched keys in the tab-local form. Restoring the selected style clears its overrides. A `viewDirection` vector sets the initial camera in the existing recipe kit. An optional `interior` flag selects one-sided artwork. On decks it is a tuple of inside half-width, inside half-depth and signed centre offset in mm. Keep the original recipe engraving bindings so other engraving layers cannot contaminate a house. These fields affect the preview only. Use `Workshop/geometry.ts` for serialization and `parts.ts` for centre-based positions and unit quaternions.

## Performance and packaging

Bound the design to three levels. Generate vector paths locally with no asset or font downloads. Choose the shallowest of four deterministic packing orders without rotating engraved faces. Round panel extents up to 0.001 mm before packing so the contour grid stays consistent when changing bed width.

## Rollout

Land catalog, builder and geometry tests together with model collection registration. Verify browser discovery, import and assembly before release.

## Open decisions

1. ~~Which two American forms?~~ Offset suburban porch and garage, plus a formal columned mansion (2026-12-19).
2. Physical stock and glue recommendations await a workshop sample.

## Risks and follow-ups

Square-cut pitched halves touch at the inner ridge, leaving an exterior seam. Dry fit first. Real kerf, warping and glue strength require physical tests.

## Test plan

For 1–3 run all styles at each level count and dimension extremes, checking sheet bounds, openings and piece counts. For 4 verify closed paths, unique ownership, engraving containment and aligned wall and roof poses. For 6 measure tab and slot dimensions, test matched and offset joints in the collision engine, and verify positive and negative adjustments. For 5 test the passage at its diameter limit and beyond, and check roof coverage. Inspect representative previews and import through the shared dialog. Dry fit a single-storey house and three-storey tower on actual stock before claiming physical validation.

For 7–10 check all eight styles at their design sizes, smallest and largest dimensions, 1–3 storeys and maximum stock. Test added piece counts, web widths, invalid openings, nominal collisions, sheet bounds and browser import/undo. For 11 compare each reference with cuttable geometry and the running product at desktop and narrow widths.

## Verification

All 24 style and storey combinations are exercised. The recommended two-storey moon pavilion uses 19 parts including a keyed crest and entry step. The house suites check the recommended sizes, extreme dimensions, non-integral stock, shifted panels, intentional interference, deck margins and engraving containment. A separate round trip compares per-part mesh data, artwork, interior shading and camera direction against the serialized kit.

All eight suggested sizes fit the 300 × 210 mm work area at 3 mm stock. Layouts are recomputed for the selected bed. The maximum flat sheet height across these presets is 161 mm at 300 mm width. An additional 640 seeded combinations of dimensions and roof types were checked for collisions, actual height, part count and path containment. The recommended part counts by style are 19, 16, 16, 21, 11, 21, 17 and 13. Production source round-trips check poses, openings, engraving and collision for all eight.

The final focused run passed 272 tests across five house and assembly suites, overlapping the broader generator checks. All eight house presets passed insert, undo, redo and export in Chrome. Across the 24 vehicle and eight building files, each of the 2,579 closed cut paths belonged to exactly one of the 624 parts. The check also verified engraving layer presence, normalised rotations and assembled positions independent of the exploded preview. This is a digital check. The physical fit, wear and strength of the joints remain unverified.

## Current architecture review

The latest side-by-side assessment by the AI architecture reviewer places 8 of 8 designs at or above the 90-point threshold. Average appearance is 90.38. Average resemblance is 87.62. The per-design threshold remains independent of these averages.

| Design | Concept | Appearance | Resemblance |
| --- | ---: | ---: | ---: |
| Moon pavilion | 95 | 90 | 86 |
| Tudor cottage | 94 | 90 | 87 |
| Kyoto machiya | 96 | 90 | 87 |
| Modernist villa | 94 | 90 | 88 |
| American suburban | 96 | 91 | 89 |
| American mansion | 96 | 91 | 88 |
| Dutch canal house | 95 | 90 | 87 |
| Mediterranean arcade | 94 | 91 | 89 |

The final round compared each default assembly beside its original concept in one 1120 × 484 image. Lowering the far eave improved the silhouette of the pavilion, though the flanks of the roof still have straight edges. Paired battens tighten the machiya screen. The reference has finer horizontal rails. In the villa the five fins cast distinct shadows and a taller dark window band joins the upper bays. A full slab still connects the entrance and balcony where the study shows a thinner independent canopy. The front course of barrel tiles now bridges the sockets on the Mediterranean roof. A horizontal lap line remains.

Retain a full gable on spans where the angled seams cannot clear the necessary mortises. The two decorative door leaves register to the engraved jambs and need glue. On a single-storey suburban house the pitch of the main roof limits the height of the canopy at its widened left rear corner. Check this at 44 mm width before increasing the overhang.

## Baseline side-by-side architecture review

On 2026-12-20 the independent architecture AI reviewer read all eight comparisons as single images. Each contains the original ImageGen study at left and the real generated 3D model at right. This replaces the earlier unpaired 93–95 ratings. Quality and visual resemblance are separate judgments out of 100. The resemblance assessment weights massing 35, openings 25, details 25 and finish and lighting 15. Each arrow shows first paired review → final paired review.

| Model | Concept | Model quality | Fidelity | Change and residual difference |
| --- | ---: | ---: | ---: | --- |
| Moon pavilion | 95 | 66 → 78 | 37 → 64 | Open gate, transverse ridge and two keyed curved fascias. The paired roof planes still lack a central peak. |
| Tudor cottage | 94 | 72 → 79 | 53 → 70 | A timber door replaces the open arch. The chimney is absent. |
| Kyoto machiya | 96 | 68 → 83 | 60 → 78 | Off-centre entry and screens. The intermediate deck is flat. |
| Modernist villa | 94 | 64 → 76 | 32 → 65 | Three keyed parapets raise the right entry. The slab continues through it. |
| American suburban | 96 | 65 → 84 | 44 → 82 | Four posts and a separate shallow garage roof. The porch lacks steps. |
| American mansion | 96 | 76 → 83 | 58 → 74 | Revised portico, fanlight and shutters. The dual chimneys and hip roof remain absent. |
| Dutch canal house | 95 | 70 → 78 | 44 → 72 | Two storeys and a glazed stepped attic. The roof behind the gable is flat. |
| Mediterranean arcade | 94 | 74 → 79 | 56 → 69 | Crossbars visible through the arches. The square courses differ from barrel tiles. |

The second inspection prompted the additional roof pieces in `Models/houses/eaves.ts` and `Models/houses/parapet.ts`. Use the keyed curved panels on the two opposing roof pitches. Fit the three parapets into the flat roof with the trim facing outwards. The digital workshop reviewer scored the revised instructions and nominal mechanism 95/100. Dry-fit the curved tips, single-foot parapets and porch columns before production. This assessment does not measure visual resemblance.
