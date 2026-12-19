# Architectural models · G56

| Field | Value |
| --- | --- |
| Status | Interlocking revision implemented, physical fit pending |
| Author | Beam Studio development team |
| Created | 2026-12-19 |
| Target product | Beam Studio web and desktop |
| Owner area | Generator projects |
| Related code | `packages/core/src/web/app/components/Generators/Projects/` (paths below relative to this directory), `Workshop/house.ts`, `Workshop/catalog.ts`, `parts.ts`, `Workshop/geometry.ts`, `Models/houses/` |

## Summary

Build a small architectural study from one sheet, then vary its era, region and number of levels. G56 creates an interlocking kit with illustrated façades, through windows and a posed assembly.

## Background & current state

G52 in `Workshop/catalog.ts` and `Workshop/house.ts` provides a gabled cottage and optional LED opening. Keep it available. The project interfaces in `types.ts` and `parts.ts` allow a separate kit with a pose per piece.

## Goals & non-goals

Make traditional and modern Eastern and Western buildings distinct in silhouette and detail. Offer approachable single-storey builds and progressively more intricate stacks. These are decorative interpretations. No historical reconstruction, guaranteed friction fit, automatic kerf compensation or device commands.

## Scenarios and acceptance criteria

1. Open Architectural models in Projects. Switch between a traditional East Asian tower, timber-framed European house, contemporary Japanese screen house and modernist villa. Each default fits 300 × 210 mm, shows distinct wall openings and engraved details and uses a recognizable roof or eave profile.
2. Change one storey to two or three. Each added level has its own four walls and supporting deck. The upper level stands inside the lower footprint. Only the top level receives the final roof. Show the physical part count, assembled height and assembly guidance in English and Traditional Chinese.
3. Change width, depth, wall height and thickness. Side walls fit between front and back. Keep cutouts clear of edges throughout the allowed ranges. Invalid fields prevent import. An oversized sheet uses the existing fit warning without rescaling.
4. Preview and import. Cut apertures before perimeters. Use filled decorative engraving. Every cut belongs to exactly one assembly piece. Check the roof ridge, inside corners and deck contacts in assembled view.
5. Set eave projection to change the roof and intermediate decks without moving walls. Enable an LED passage and set a diameter. Aligned circular cuts pass through the base and each intermediate deck, leaving the roof intact. Require 2 mm clearance inside the top walls. Explain the allowed diameter and disable import if too large. Disabling the passage removes all corresponding cuts.

6. Expand the assembly. Each wall has a central foot, each side wall has two pairs of corner fingers, and every upper deck receives two pairs of top tabs from the front and rear walls. Both pitched halves receive inclined tabs. A flat roof receives four straight tabs. Assemble the wall ring before inserting it into the base. Vary slot adjustment and check that female openings change while the tabs and wall poses stay fixed. Test one matching foot and slot in scrap with the same cut settings. Negative adjustment creates intentional nominal interference. Show the slot dimensions and the estimated clearances after an uncompensated cut. Never force the tabs.

## Must not change

No edits to existing shared files in this feature folder. Shared registration and dialog integration belong to the model collection PRD. Keep G52 and its LED option unchanged.

## Design

Choose architecture first, then storeys and dimensions. Fit two fingers per side edge through complementary notches in the front and rear. Centre one foot per wall on the deck. Stagger the two upper tabs on each end wall away from the central mortises of the next level. Keep at least 2 mm of board outside each deck slot. Inclined keys project normal to the gable slope and pass through matching rectangular mortises in each roof half. Reserve clear bands for roof slots and corner joints before generating ornament. A horizontal plate closes each level and supports the next. For pitched roofs, extend the top end panels to a ridge and seat two planar roof halves on their slopes. For flat roofs, vary the overhang. Keep detail on solid stock. Use contrasting roofs and warm façades for assembly guidance. Seat each level from below with engraved faces out. Check for square and glue any freely sliding joints.

## Data contracts

`Models/houses/catalog.ts` exports project G56. `Models/houses/build.ts` exports a synchronous Builder. Numeric choices are zero-based, storeys are integers, dimensions are mm. `Models/houses/joints.ts` defines 6 mm feet, 5 mm fingers and 5 mm upper tabs. A signed −0.2 to +0.3 mm adjustment changes female dimensions. With uncompensated laser kerf k, the cut hole expands by k and the tab narrows by k. Expected clearance across the board is fit + k and along the tab is fit + 2k. Angled mortises include 0.008 mm projection relief and a 0.002 mm nominal vertical allowance for contour rounding. Use `Workshop/geometry.ts` for serialization and `parts.ts` for centre-based positions and unit quaternions.

## Performance and packaging

Bound the design to three levels. Generate vector paths locally with no asset or font downloads. Lay out stock without rotating engraved faces.

## Rollout

Land catalog, builder and geometry tests together with model collection registration. Verify browser discovery, import and assembly before release.

## Open decisions

1. Physical stock and glue recommendations await a workshop sample.

## Risks and follow-ups

Square-cut pitched halves touch at the inner ridge, leaving an exterior seam. Dry fit first. Real kerf, warping and glue strength require physical tests.

## Test plan

For 1–3 run all styles at each level count and dimension extremes, checking sheet bounds, openings and piece counts. For 4 verify closed paths, unique ownership, engraving containment and aligned wall and roof poses. For 6 measure tab and slot dimensions, test matched and offset joints in the collision engine, and verify positive and negative adjustments. For 5 test the passage at its diameter limit and beyond, and check roof coverage. Inspect representative previews and import through the shared dialog. Dry fit a single-storey house and three-storey tower on actual stock before claiming physical validation.

## Verification

The two-storey pavilion packs 12 parts into 193 × 133.83 mm at the default settings and stands approximately 74.6 mm tall. All 29 focused Jest tests passed. These cover the 12 style and storey pairings, limits, non-integral stock, shifted decks and roofs, intentional interference, and clearance of glazing past 4 mm corner joints. A physical test cut is pending.
