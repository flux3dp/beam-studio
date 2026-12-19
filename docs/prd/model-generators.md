# Model generators and folding cartons

| Field | Value |
| --- | --- |
| Status | Revision 2 implemented and digitally verified · physical trial pending |
| Author | Beam Studio development team |
| Created | 2026-12-19 |
| Target product | Web and Electron, 2D documents |
| Owner area | Generators / Projects, recipe import and assembly preview |
| Related code | Under `packages/core/src/web/app/components/`, `Generators/Projects/`, `dialogs/RecipeGenerator/`, `beambox/PathPreview/AssemblyLab/recipeKit.ts` and `../../helpers/generator/recipeKit.ts` |
| Companion PRDs | [G53 organizer](compartment-organizer.md), [G55 rolling vehicles](rolling-vehicles.md), [G56 architecture](architectural-models.md) |

## Summary

Bring four complete builds to one Models & boxes family. G54 lets a maker lay out a gift, display or product carton on cardstock, inspect a folded shell, and edit the scored folds independently on canvas.

## Background and current state

Paths below are relative to the components directory. `Generators/Projects/catalog.ts` and `build.ts` originally registered 52 designs. `ProjectDialog.tsx` in that folder gates insertion by validity and sheet size. `dialogs/RecipeGenerator/exportToCanvas.ts` originally created filled engravings and unfilled cuts. The SVG editor's `../svgedit/dashes/pattern.ts` reads stroke-dasharray in scene units. `../../helpers/generator/recipeKit.ts` and `beambox/PathPreview/AssemblyLab/recipeKit.ts` support preview panels for folded templates.

### Packaging references

[TemplateMaker’s polygon generator](https://www.templatemaker.nl/en/polygon/) uses regular prisms with variable side counts. [Its catalog](https://www.templatemaker.nl/en/) separates wraps, trays and gift shapes. [乾記印刷](https://www.dodo168.com.tw/colorbox) distinguishes separate lids, drawers, tuck ends and handle boxes. [三達印刷](https://www.santapress.com.tw/zh-TW/box/boxes-10-H-02.html) shows an interleaved four-flap bottom. Our own nets use radial walls with a fitted removable cap, a ribbon-tied alternative and an arrow tongue under two dust ears. No supplier dielines or production fit claims are imported.

## Goals and non-goals

Design usable original kits with bilingual controls, project illustrations, measured feedback and assembly steps. The same plan drives preview and insertion. No machine presets, automatic job dispatch, material certification or remote generation. The paper model is a nominal thin-sheet design. Test-fold a sample to tune allowance for real stock.

## Scenarios and acceptance criteria

1. Open Generators → By project → Models & boxes on desktop and phone. Find all four projects once, search by English or Traditional Chinese name or G53–G56, then launch with Enter. Existing tools remain available. Inner engraving hides projects.
2. Open Paper boxes. Choose a tuck carton, open tray, hinged gift box or sliding drawer. Change width, depth and height. The tray has four shouldered tabs and matching slots. Thread the heads back inside the tray to keep the outside smooth. The hinged box adds a lid, closing tongue and side ears. The carton wraps four walls with a side seam and two closing ends. The drawer has a separate wrap and tray with clearance. Provide an optional round or arched display opening, kept away from creases. Defaults fit a 300 × 210 mm sheet. Reject tabs that would collide and impossible closures.
3. Switch to Paths. Distinguish cut edges from blue folds and see the same dash and gap lengths in the editor. Choose a continuous crease to omit dashes. Keep folds slightly inside edges. Import into separate Score and Cut layers. Select one fold and change its pattern with Dashed line. No extra cut along a shared edge. Undo once to remove both operations. A failed layer rolls back.
4. Inspect each project in 3D and switch to its flat drawing. Show physical piece count, clear dimensions or hardware, and assembly guidance without requiring import. Carton 3D shows the outer panels and opening. Concealed glue tabs and overlapping flaps stay in the flat plan. Reopen the kit in Assembly Lab and compare poses, holes and visible faces.
5. Clear a numeric field or exceed the work area. Suppress insertion of stale plans immediately, explain the problem and recover after correction or reset. Do not scale to fit. Keep actions reachable with narrow and translated labels. See companion PRDs for the three wooden kits.

6. Select Polygon box, set 3, 5, 6, 8 and 12 sides, size by vertex diameter, then lift the separate lid in 3D. Both nets have the requested side count, tabs clear adjacent walls, and the cap includes stock and fit clearance. Windows cut only the lid. Narrow tabs warn before insertion. The variant is searchable by 多邊形.
7. Choose Ribbon pyramid. Enter a side count, vertex diameter and height. Raise the facets on the scored regular base, then lace one hole per facet and draw together. Reject eyelets too close to edges. No adhesive. The rounded-off tip gap admits the tie.
8. Choose Two-piece box. Lock four corners per blank and lift the cap to see the tray. Change caliper and per-side clearance. Ensure it clears the locked corners. For the drawer, slide the tray in 3D. Allow for stock under the seam. Use the stock value in all 3D panels.
9. Choose Lock bottom. Close the receiving flap first, two side dust ears next and the shouldered tongue last. Check that the return enters the slot without piercing the ears. The top still tucks in. Keep this for light goods.
10. Apply the same independent fabrication review to each kit including fit, assembly sequence, appearance, material use and editable outputs. Resolve reproducible issues before UI review. Record digital and bench evidence separately.

## Must not change

Under `Generators/Projects/` unless stated otherwise.

- `catalog.ts`, `types.ts` → Browser, desktop and mobile drawers — keep existing family membership, search ranking, keyboard return and quick tool counts.
- `build.ts` → ProjectDialog and Browser sample fallback — preserve G01–G52 geometry, default samples, asynchronous font loading and validation.
- `ProjectDialog.tsx` and its SCSS → showProject — preserve reset, discard, canvas locking, sheet navigation, remembered settings, text, clock and photo controls.
- `Drawing.tsx` → Browser — no change to old sample fallback. ProjectDialog — keep hole fill rules, artwork and sweep indicator.
- `Assembly.tsx` → ProjectDialog — preserve 3D navigation, disposal, and controls for every kit without moving sections.
- `assemblyPreview.ts` → Assembly — preserve original centre, thickness, material, artwork and rotation for non-folded parts.
- `dialogs/RecipeGenerator/types.ts` → builder and preview consumers — all existing plans remain valid without score geometry.
- `dialogs/RecipeGenerator/exportToCanvas.ts` → RecipeGenerator — keep layer order, history and failure recovery for both original recipes. ProjectDialog — retain page visibility, kit signatures, selection and one undo.
- `../../helpers/generator/recipeKit.ts` → importRecipeBuild — keep normal kit validation and mark binding. Template imports — preserve canvas binding and panel registration.
- `beambox/PathPreview/AssemblyLab/recipeKit.ts` → collectSources — preserve old templates, reject incomplete or modified kits and fall back to ordinary artwork.
- Existing catalog, build, assembly and browser tests and `apps/web/cypress/e2e/left-panel/generator-projects.spec.ts` — retain prior assertions with updated totals.

## Design

Group the new projects at the top of the library. Keep the existing validated field and preview lifecycle. Make the folded shell inspectable and default the carton to its flat plan for crease inspection. Fold marks have independent paths and no fill. Use the existing dashed stroke convention after insert since the SVG path import helper recreates attributes. Keep a safety margin at outer ends of scores. Use corner relief, slotted catches and narrowed tuck tongues. Polygon trays use a regular base with one trimmed seam ear per wall. The pyramid facets hinge along the base and share eyelet height. Model the outer skin, with fastening details on the flat pattern. Pack paired blanks with at least 3 mm separation. For the drawer, enlarge the sliding wrap by card allowance and leave its ends open.

### Revision 2 manufacturing decisions

Use the supplied paper caliper t (0.2–0.8 mm) and added per-side clearance c (0.2–3 mm). A sleeve clears a wrapped tray at 2t + c per side in width and t + c vertically with the seam on the outside. A removable rectangular lid adds 3t + c at each side to pass both the outer wrap and the inner return arrow. Both slots can align on a 12 mm tall box. A polygon lid expands its apothem by 2t + c for the wall pair and the inner seam. The same stock thickness is used to build every displayed panel.

Use a regular base with 3–12 sides and a vertex-circle diameter. Limit the seam ear relative to the angle between adjacent walls and reject unusably short seams. The pyramid uses truncated tips with a 2 mm hole in each facet and a minimum 1 mm paper bridge. Score each hinge 0.6 mm short of its endpoints. Model exterior faces only, with 0.01 mm mitre relief and a 0.001 mm hinge relief for the sloping paper faces on the contour grid. Keep corner arrows and bottom fasteners in the actual net. The steps identify them even when hidden from the exterior view.

The eight styles use a two-row radio group. Up and down move between corresponding columns. Provide a separate shell/layer selector for G55 with matching samples per construction. Reset scroll position when assembly instructions change. Use the current sheet for both artwork and stored poses, keeping inspection offsets out of the file.

## Data contracts

G53–G56 use the existing Project and Builder interfaces. Each exports project from catalog.ts and build from build.ts. Project instructions can depend on validated inputs. Store millimetres until serialization at ten scene units per mm. Optional single-sheet score data contains paths and an optional positive dash-gap pair. No new SVG attributes. Store paper faces in the existing RecipePart.panels representation relative to the first cut move. Count real blanks separately from folded faces.

## Performance and packaging

Synchronous bounded geometry in the lazy project chunk. Keep first-level discovery independent of Paper.js geometry and WebGL. Bundle small WebP samples. Reuse the debounced preview and in-tab memory.

## Rollout

Land catalog, geometry and imports with tests. Review functionality and iterate before independent UI reviews. Recheck after refinement. Require a real-stock trial before recommending production settings.

## Open decisions

1. ~~Crease or perforation only?~~ Support continuous scoring and editable dashed folds (2026-12-19).
2. ~~Which additional structures?~~ Add polygon, ribbon pyramid, separate rectangular lid and lock bottom. Preserve indices 0–3 (2026-12-19).
3. What card allowances work best for stocked materials after bench testing?

## Risks and follow-ups

Thin stock bends differently by grain. Excess energy can separate a fold. Test on scrap, set Score separately and avoid cutting through solid scores. A folded shell cannot predict material stress.

## Review and verification

| Digital review, 2026-12-19 | G53 | G54 | G55 | G56 |
| --- | ---: | ---: | ---: | ---: |
| First fabrication review | 68 | 53 | 60 | 42 |
| After joinery, closure and assembly revisions | 95 | 95 | 95 | 96 |
| Independent functional QA | 95 | 95 | 96 | 95 |
| UI design review | 96 | 97 | 96 | 96 |
| UI engineering review | 97 | 97 | 95 | 96 |

Scores reflect internal reviews of digital output. Actual holding force, load, wheel travel, grain effects, stock variation and tape or adhesive tolerances need bench trials. The exterior illustration omits internal flap stacks. Narrow windows may require scrolling to read longer guides.

### Integration results

On 2026-12-19, 753 tests in 33 related Jest suites passed in band. Six Cypress project workflows and five existing gallery regressions passed in Chrome without retries. Local Chrome also imported, undid, redid, saved and reopened 13 projects. Assembly Lab reported no interference on all eight paper styles, a hollow camper, layered pickup, jewelry organizer, two-storey pavilion and three-storey Tudor. The octagonal case preserved 32 individual scored paths with a 1.3 mm dash and 0.6 mm gap, and reopened with 18 exterior faces across two blanks. The same mesh checks cover every regular side count from 3 to 12. No machine job was sent.

## Test plan

Map 1 to Browser/catalog and Cypress gallery tests. Map 2–3 to net bounds, contour ownership, folds, native dash styling, import rollback, and browser undo. Map 4 to assembled mesh comparison after XML serialization plus checks in the running product. Map 5 to field tests, oversized sheets, narrow phone and desktop interaction. Map 6–9 to physical mates, window ownership, compensated clearances, fold isolation, facet poses and all supported side counts. For 10 ask a fresh reviewer to challenge the least plausible assemblies. Verify companion acceptance separately. Physical checks include a loaded tray, a folded window carton and drawer, two free-running axles and a stacked house.
