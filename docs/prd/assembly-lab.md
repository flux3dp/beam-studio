# Assembly Lab

| Field | Value |
| --- | --- |
| Status | Implemented on simon, tested in local Chrome and Electron on 2026-12-13 |
| Author | Codex for Simon |
| Created | 2026-12-13 |
| Target product | Beam Studio desktop and web editor |
| Owner area | Preview, design files and cut parts |
| Related code | `packages/core/src/web/app/components/beambox/PathPreview/{index.tsx,ObjectPreview,AssemblyLab}`, `packages/core/src/web/app/svgedit/{svgcanvas.ts,canvases/scope.ts,history/undoManager.ts}` |
| Companion PRD | [Design and Preview](design-preview.md), [Box kits](assembly-box-kit.md), [Layer kerf](layer-kerf.md) |

## Summary

Fit cut pieces from multiple canvases together in a non-machining Preview workspace. A document can have several named assemblies. A generated box opens with its pieces in their assembled positions. Kerf is a separate output feature and does not change the nominal dimensions of these parts.

## Background and current state

`PathPreview/index.tsx` mounts one active canvas at a time. `ObjectPreview/snapshot.ts` reads visible art, including engraving. `ObjectPreview/geometry.ts` already flattens closed curves and nests holes with Clipper. Its fallback blank for engraving is unsuitable for deciding whether a physical part exists. Inactive layers are hidden by an external stylesheet in `app/svgedit/canvases/mask.ts`. Editor groups can be an SVG g or several objects with a shared outer ID in `app/svgedit/group/crossLayerGroup.ts`. Boxgen's `ExportButton.tsx` hides subsequent layout pages.

## Goals and non-goals

Find actual closed cut contours on every canvas, preserve holes, support compound pieces, direct manipulation, fixed and revolute connections and interference inspection. Preserve work in editable projects. This is a design aid. It does not simulate force, material flex, friction or machine motion. The 2D art remains authoritative.

## Scenarios and acceptance criteria

1. Draw a rectangle and enter Preview. Assembly Lab appears when the asynchronous check finishes. Add a second blank, open-line-only, hidden, print-only or engraving-only canvas. The entry disappears. Add a closed cutting contour on that canvas and it returns. Switching modes or canvases without editing reuses the result. Geometry, style, layer, group or document changes invalidate the cache. No global canvas switch is used to scan the document. Inner engraving stays on its existing route.
2. Open the lab. Parts are organized by 2D canvas with silhouettes and dimensions. Drag a part onto the work plane or use its button to insert it. Create, name, switch and remove independent assemblies. Select, reposition, rotate and remove instances without moving the source. An empty assembly explains how to start. Fit the camera and orbit on open space. Return to 3D and back without losing work.
3. Use the floating tools to place a connector on a clicked face. Offer a face-centre snap with visible feedback, an unsnapped position, and fixed or revolute connections. Select the moving anchor then the receiving anchor. Mate with opposing normals. Changing a joint angle pivots the attached part and its children about the common centre. Detach without a jump. Reject self-links, reused anchors, duplicate parents and cycles. Deleting a member removes incident mates.
4. Place overlapping solids, including rotated instances. Identify conflicting pairs and highlight the corresponding pieces. Face contact and a smaller part inside a hole are clear. Compound layers of one instance never conflict with each other. A pending, failed or over-budget check must not report a clear assembly.
5. Group paths in Design or group across layers. Use the group as one part. Keep relative XY placement and stack distinct layers in document order, with internal cutouts per layer. Individual parts are available for separate insertion. A cut with a hole remains one part. Import a box using the generator. A valid complete kit has one assembled view and individually selectable faces, including additional layout pages. Invalid kits revert to measured art.
6. Save an editable design with instances and joints, reopen it, and re-enter the lab. Retain named assemblies, transforms and anchors. Handle missing or changed source parts without silently connecting them to an unrelated shape. Creating or moving a part is undoable. Merely entering Preview creates no history or document metadata. The lab never submits a task.
7. Import a generated kit, move the pieces together, open Preview and inspect its named parts at their designed thicknesses and poses. Save and reopen the editable file. All parts including holes and hidden layout pages must remain available, with only the first page initially visible in Design. A single undo removes the entire import. Redo restores it. A deleted page, moved hole, edited contour, duplicate cut reference or invalid pose must fall back to ordinary visible art without affecting other kits.

## Must not change

- `AssemblyLab/viewTypes.ts` and `AssemblyLab/view.ts` — `AssemblyLab/index.tsx` retains selection, anchors, drag, snap and camera controls when the optional `readOnly` flag is omitted.
- `AssemblyLab/viewTypes.ts` and `AssemblyLab/view.ts` — `Generators/Projects/assemblyPreview.ts` uses a separate read-only view. Dragging over a generated part orbits the camera. Parameter changes replace the preview geometry and release obsolete buffers without writing a document or editing the user's assembly.

Paths below use `packages/core/src/web` as base where applicable.

- `app/components/beambox/PathPreview/index.tsx` — SvgEditor keeps the normal Design/Preview transition, offline 3D, active canvas, vector estimate, machine gating, cancellation and hidden activity lifecycle.
- `PathPreview/Preview.module.scss` — the standard mode switch, canvas chooser and path fit remain usable on a narrow screen. Lab tools cannot obscure the other inspectors.
- `app/components/beambox/TopBar/PathPreviewButton.tsx` and its spec — the editor restores temporary selection groups before the active canvas content check. Disabled, unsupported, mobile and already-active modes still leave the selection alone. An empty canvas stays in Design.
- `PathPreview/ObjectPreview/runModel.ts` — `ObjectPreview/index.tsx` still rejects active geometry failures and offers its retry UI. Rapid switching to the lab while a worker chunk is downloading should cancel only that request, with no global error.
- `PathPreview/index.spec.tsx` — existing mode and discovery tests retain device-free operation and unsubscribe checks.
- `app/svgedit/svgcanvas.ts` file projections — save and export handlers in `helpers/file/export/handlers/{save,export}.ts` and `helpers/file/export/utils/beam.ts` retain notes, canvas registry, background snapshots and all artwork. Include assembly metadata only for editable file callers.
- `helpers/color/setElementsColor.ts` via `updateLayerColor` — restore a layer without filling a cut outline whose parent group supplies the no-fill paint. Preserve explicit child fills, full-color artwork, image instances and symbols.
- `helpers/color/setElementsColor.ts` via `updateElementColor` — keep the same grouped cut intent on a single element update. A child fill overrides the group. Without group paint the existing default applies.
- `svgcanvas.ts` loading and clearing — the editor opens documents without assemblies as before and resets state for a new document. Task serializers, thumbnails and detached simulation receive no assembly records.
- `packages/core/public/js/lib/svgeditor/sanitize.js` — file load treats assembly metadata as text only. Preserve existing whitelists, explicitly accept layer attributes for box kits and kerf.
- `app/lang/en.ts`, `app/lang/zh-tw.ts`, `interfaces/ILang.ts` — existing language consumers retain key types and fallback. Other locales use the existing preview fallback and optional layer labels during development.
- `.agents/skills/path-preview/SKILL.md` — preserve task selection, indexed playback, resume and cancellation guidance.
- The companion PRDs cover box import, layer parameters and output processing. Their shared files retain their documented callers and regression contracts.
- `app/components/dialogs/RecipeGenerator/{types.ts,exportToCanvas.ts}` — RecipeGenerator retains single-page coaster and nameplate imports, selection, rollback and the cut notice. Generators/Projects retains the same workflow on builds without kit or page data.
- `AssemblyLab/sources.ts` — catalogFor retains ordinary cut discovery on every canvas and unchanged box kit handling. The SVG sanitizer preserves the new layer and path markers only on their own element types.
- `apps/web/cypress/e2e/top-bar/generator-kits.spec.ts` — the generated-house scenario exercises file save and reopen independently of the existing eligibility and undo fixtures.

## Design

Use the existing mode switch. Inside the lab, put source silhouettes on the left, a floating tool palette above the 3D stage and a compact selection inspector with the assembly chooser, instances, coordinates, connectors and conflict status. Keep tools keyboard accessible and include numeric input for precise adjustments. Use an orthographic, Z-up view. Face centres are derived from the planar patch, not a triangle vertex. Use local anchor frames so rotation and translation never accumulate rounding in the fixed partner.

## Data contracts

Generator builds may partition cut indices into named parts with a centre in millimetres, XYZW orientation, thickness and optional tint. Local Y points up. Each part fits on one sheet. Optional page lists partition the same indices into page-local layouts. Multi-page designs may explicitly attach engraving to the first sheet. Store a versioned `data-recipe-kit` record on each cut layer and a `data-recipe-cut` index on each generated cut path. Reconstruct solids only from actual paths after verifying every page, pose and translation-independent part fingerprint. A kit can contain up to 512 parts. Verify scenario 7 with round-trip, malformed data, visibility and transaction tests.

Coordinates and depths are in millimetres. A source outline carries the SVG d and its transform into bed millimetres. Each returned sheet has local XY, unit Z, depth, Z offset, tint and a closed silhouette. A part can contain multiple sheets. An instance references a part by stable key, has a local-to-world translation and quaternion, and owns local anchor positions and unit normals. Each joint connects a child to a parent. Propagate rigid deltas down the acyclic graph. Editable files store a version 1 JSON record in a single direct child `metadata.beam-assemblies`. The limit is 2,097,152 UTF-16 code units with up to 64 assemblies, 512 instances per assembly and 128 anchors per instance. The record holds the selected assembly at the last edit, transforms, local anchors, connections and dismissed kit IDs. Geometry is rebuilt from the source. Normal part IDs include the canvas, a fingerprint of the local contours and thicknesses, and an occurrence index. Identical copies are interchangeable. Changes to a source that invalidate the fingerprint are shown as missing parts. Box kits map actual face outlines and local frames into this same representation.

## Performance and packaging

Lazy-load the lab. Cache both positive and negative results by SVG root and source state. Yield on large scans and run tessellation and collision in cancellable workers. Do not keep a renderer alive for a hidden assembly. Keep one collision worker during a visible session. Reuse its immutable meshes for pose-only changes. Debounce collision by 140 ms, queue only the latest pending pose, reject obsolete results and exclude same-instance child pieces. Limit the scan to 45,000 visited nodes, 120,000 flattened vertices, 1,024 parts, 64,000,000 mesh bytes and 30 seconds of worker time. If reconstruction fails, the entry stays hidden. Broad phase uses world bounds, followed by triangle prism intersection with contact tolerance. Limit collision input to 512 meshes, 1024 sheet instances, 64 MiB of source positions, 200,000 candidate prisms, 10,000 reported pairs, one million SAT tests and ten seconds. Report unavailable on exhaustion.

## Rollout

Ship the preview entry, library, assembly model, gestures and clash worker together. Keep box metadata and kerf opt-in through the corresponding document actions. No external service or new machine command.

## Open decisions

1. ~~Which drawings qualify?~~ 2026-12-13. Each canvas must yield at least one solid. A single canvas qualifies. A blank fallback slab never qualifies.
2. ~~How should the initial project appear?~~ 2026-12-13. Seed valid box layouts. Other drawings start with a blank work plane and an insertion hint.
3. ~~How much kerf offset belongs in an assembly?~~ 2026-12-13. Keep nominal geometry. Compensate the centreline of a toolpath in an output copy only.

## Risks and follow-ups

Cut intent is inferred from layer settings and visible vector outlines. A closed decorative score can be marked with Score Only under Advanced. Assembly uses the thickness and material of each cutting layer preset, with a 3 mm wood fallback. It does not apply temporary appearance adjustments from the independent 3D inspection view. Reference layers, open or dashed lines, fills and masked artwork do not establish eligibility. A compound part stacks distinct source layers with no air gap. Individual sheets in the same source layer keep their relative positions. Contact detection is geometric and does not certify fit. Connections form a tree per connected component. A closed kinematic loop is out of scope. Use a bounded fallback for missing references and untrusted metadata.

## Test plan

Map 1 and 5 to outline, grouping, box and cache tests. Map 2, 3 and 6 to transform, history, storage and live browser workflows. Map 4 to rotated, contained, touching, hollow, separated, grouped and cancelled collision fixtures, plus an actual WebGL scene. Re-run existing preview suites, lint, check both application type baselines and inspect screenshots. Tests never start a machine.

### Verification on 2026-12-13

- Scenarios 1 and 2. `catalog.spec.ts` covers both cache outcomes and cancellation. Local Chrome switched canvases and returned through Design and Preview without starting a second part worker. Empty, hidden, engraving-only and open-stroke canvases prevented entry. Dragging a source from the library, inserting by click, renaming, switching assemblies and viewing at 920 × 700 were exercised.
- Scenarios 3 and 4. A pointer drag to 87° reverted to 0° in one undo and redid to 87°. Matching anchors brought two panels into contact. Overlapping them before mating raised exactly one conflict, cleared by undo. Collision suites cover clearances, holes, rotated solids, shared meshes, budgets and cancellation.
- Scenarios 5 and 6. Saved and reopened downloaded `.beam` files for a 45° joint with two assemblies, a 122 × 122 × 14 mm four-layer group with five cut pieces, and a five-face T-slot box on three layout pages. The group test also caught loss of inherited no-fill on layer recoloring. The corrected loader restored every cut piece using the original failing file. A six-face box passed editable SVG serialization and reload.
- Scenario 7. Electron Cypress `apps/web/cypress/e2e/top-bar/generator-kits.spec.ts` passed a G52 house import, undo, redo, rename and downloaded `.beam` reopen. All seven parts were placed without interference before and after reload. The test caught a redundant closing edge inserted by `pathActions.fixEnd` on load. Kit fingerprints now recognize both forms.
- The combined focused Jest run passed 103 suites, 887 tests and 55 snapshots with `--runInBand`. The Electron Cypress run passed all six cases across `apps/web/cypress/e2e/top-bar/{assembly-lab,design-preview}.spec.ts`. The repository lint results matched the pre-feature baseline exactly. No hardware or production desktop installer was tested.

## Featured templates and 3D colors

| Field | Value |
| --- | --- |
| Status | Implemented on simon, 46 featured designs and 281 machine layouts, 2026-12-13 |
| Author | Codex for Simon |
| Created | 2026-12-13 |
| Target product | Desktop and web |
| Owner area | Project templates and Preview |
| Related code | `packages/core/src/web/helpers/{projectTemplates/openTemplate.ts,generator/recipeKit.ts}`, `packages/core/src/web/app/components/beambox/PathPreview/{AssemblyLab,ObjectPreview}` |

### Summary and background

A verified catalog scene is loaded by `openTemplate.ts`. The same design can be translated, rotated or split over different canvases for each machine. Existing `AssemblyLab/sources.ts` reads each generator recipe within one canvas. The existing layer color switch in `ObjectPreview/index.tsx` controls the artwork overlay on a single stock mesh.

### Goals, scenarios and acceptance criteria

8. Open a supported featured project from Templates, then choose Preview and Assembly Lab. See its named, positioned, individually editable pieces, including pieces on other canvases. Compare the arrangement, openings and colors against the catalog photo. Each cut belongs to exactly one part. On an unrecognized revision or incomplete kit, leave ordinary art available. Skip uncertain designs and flexible bends. This preview does not validate manufacturing tolerances.
9. Open 3D on a drawing with two separated cutouts in one layer and a third on another. Set a layer color, then click one solid and give it its own color. Its sibling keeps the layer color, the other layer stays unchanged. Reset a piece to the layer and reset the layer to stock. Orbit drags do not select. Keep overrides per canvas during this preview. Design colors, engravings and output are unchanged.
10. In Assembly Lab select a placed piece on the stage or in the list. Change its 3D color and reset to the original finish, including a multicolor part. Other copies stay unchanged. Undo, redo and reopening an editable file restore the appropriate overrides. Invalid color data cannot reach the renderer.

### Must not change

- `helpers/projectTemplates/openTemplate.ts` — Welcome and editor template launches still check the original checksum before changing the work area or importing. Machine examples and unsigned layouts follow their prior routes.
- `helpers/generator/recipeKit.ts` — RecipeGenerator continues to record validated single-canvas kits with hidden pages and stable cut signatures.
- `AssemblyLab/{sources,recipeKit}.ts` — catalogFor still requires solids on all canvases, rejects edited kits as a unit and discovers ordinary groups and generated boxes.
- `AssemblyLab/{types,project}.ts` — useProject keeps prior v1 layouts, undo, transforms, connections and dismissed kit behavior.
- `AssemblyLab/{view,Inspector,Library}` — AssemblyLab and generator preview keep their cameras, anchors, hit tests, interference warnings and source colors.
- `ObjectPreview/{geometry,types,snapshot,materials,scene,index}` — the model worker preserves topology, UVs, camera contours, material and relief settings. AssemblyLab keeps its existing shared contour API. Paths and canvas switching remain independent.
- `app/lang/{en,zh-tw}.ts` and `interfaces/ILang.ts` — usePreviewLabels keeps the existing fallback.
- No changes to catalog assets, layer paint, saved cut coordinates, machine commands or task preparation.

### Design, data contracts and performance

Record thumbnail-reviewed poses in millimetres and XYZW rotations for complete sets of cuts. Bind machine layouts to verified scene versions. Reuse recipe attributes and part signatures, with explicit cross-canvas membership for template kits. Keep labels and placement separate from geometry. Missing metadata must not block opening. Use per-solid vertex ranges on the existing extrusion, ray picking on click and a shared color control with an explicit reset. Object color takes priority over layer color, then the material. Store an optional six-digit hex color per assembly instance. Recolor without retessellating.

### Rollout, decisions and risks

1. ~~Which templates should ship?~~ 2026-12-13. Include confirmed layouts in batches. Skip ambiguous models and variants without a reliable mapping. Photos may show accessories or paint absent from cut geometry.
2. ~~Where should colors persist?~~ 2026-12-13. Use preview session settings for ordinary drawings and the editable assembly project for linked parts and their layers.

### Test plan

Verify 8 with real compressed variants, cross-canvas geometry, missing or changed cuts and layout round-trips. Verify 9 with contour ownership, vertex ranges, color precedence and a browser click and orbit check. Verify 10 with saved data validation, selection, reset, undo and a rendered kit.

### Verification of templates and color on 2026-12-13

- Scenario 8. The focused Jest run passed 677 tests across 33 suites. All 281 BVG layouts produced one assembly with the expected number of solids across the original canvases. Changing a contour invalidated the kit. The offline mapper rejected a 0.1 mm shift of a hole on the vine frame. 19 designs report a fit warning on at least one machine. Fit warnings are reported separately from the completeness of the assembly.
- Local Chrome opened eight additional layouts and showed the expected part counts. The beamo TV stand had 29 pieces, ornaments 9, pumpkin lantern 26 and shaved ice box 55. The Beambox vine frames had 18. The HEXA plant, six-bottle carrier and magnetic frame had 18, 6 and 3 respectively.
- Scenario 9. In local Chrome the Cut layer was painted red, then a clicked piece was painted blue. Orbiting did not select a piece. The automated test also checks same-layer siblings, holes and camera stock.
- Scenario 10. In local Chrome, the beamo floral rabbit opened on four canvases. Painting the Flowers instance blue, saving the file and reopening it kept the blue finish and all four parts. Reset restored the original orange. Undo and redo were also exercised. The sample describes the appearance only. No physical test cut was made.

### Catalog integration details

For the additional catalog batches, verify closed outlines against the thumbnail before compensating for endpoint rounding. Only in a signature-checked template, let `ObjectPreview/geometry.ts` join consecutive portions of one contour at the same point, discard an exactly retraced first segment and close a remaining gap up to 0.2 mm. Keep one copy of identical contours in the same solid. In both previews sample elliptical arcs in mm using the SVG rotation in degrees. The 218 × 180 mm laurel frame and 52.68 × 42.42 mm Halloween lettering must keep their reference dimensions after rotation. `AssemblyLab/buildParts.ts` opts in for these templates. Ordinary art, generated parts and camera outlines retain strict closure. The preview never writes the corrected contours into the drawing.

The offline mapper in `tools/project-templates/map_assemblies.py` may match a rigid rotation outside the quarter turns only if the complete contour agrees. Apply the inverse packing rotation in the assembly reader before centering a non-rectangular piece. Independently packed wave decorations get their own poses. Explicitly enumerated submillimetre scraps and point marks are checked against the source, preserved on the canvas and excluded from solids. Verify this by comparing the same parts in different machine layouts, including the beamo pumpkin rib, and rejecting moved holes.

- `packages/core/public/js/lib/svgeditor/sanitize.js` — SVG import preserves the template score marker on layer groups. User drawings and generator layers without that marker keep their current discovery rules.
- `app/components/dialogs/RecipeGenerator/types.ts` and `AssemblyLab/buildParts.ts` — existing generator builds and normal solids keep opaque default materials, part IDs and cut nesting. The optional opacity is for transparent panels in mixed-material kits.
- `AssemblyLab/index.tsx` — the lab keeps the current labels on generated boxes and manually inserted parts. A featured kit shows the assembly title once and uses the individual part names in its lists.
- `AssemblyLab/view.ts` — show selected and conflicting outlines in blue and red. Keep the interference list and numeric checks, and retain the part color on the faces. Fit flat template art from a higher angle.
- `ObjectPreview/ObjectPreview.module.scss` — keep the appearance panel scrollable with long layer names and the original acrylic, thickness and camera controls.

Catalog Score layers carry `data-template-score="1"`. Score Only keeps closed lines on the surface in 3D and excludes the layer from assembly geometry, even with a cutting preset. Preview-only thickness can follow measured slot widths and differs from the catalog preset on some joints. The fit check uses the same contact tolerance for every project.

### Featured template coverage

The catalog includes 756 editable pieces across 46 designs and all 281 catalog drawings for these designs. The first 13 previously unmatched machine layouts are included. A fit warning means at least one drawing reported contact. The plant pot, for example, has tabs about 0.5 mm wider than the matching recesses. The six-bottle carrier uses a preview thickness of 6.5 mm based on its slots. The carved heart box shows the alternate lid beside the assembled box. Contact thresholds are unchanged. The forest shade uses the restored paths and machine layouts described below.

#### Boxes, racks and enclosures (13)

| Catalog title | ID | Pieces | Layouts | Fit warning |
| --- | --- | ---: | ---: | --- |
| 愛心雕花收納盒 | `carved-heart-box` | 7 | 7 | Yes |
| 雕花置物籃三件組 | `carved-storage-baskets` | 15 | 1 | — |
| 魔法森林燈罩 | `enchanted-forest-lampshade` | 6 | 7 | — |
| 窗花竹製小夜燈 | `lattice-bamboo-night-light` | 7 | 7 | Yes |
| 聖誕小屋倒數月曆 | `christmas-countdown-house` | 28 | 7 | Yes |
| 萬聖節燈罩 | `halloween-lampshade` | 6 | 7 | Yes |
| 曼陀羅雕花杯墊組 | `mandala-coasters-with-box` | 14 | 7 | Yes |
| 恭喜發財八寶盒 | `new-year-candy-box` | 16 | 7 | Yes |
| 六瓶手提啤酒架 | `six-bottle-carrier` | 6 | 7 | Yes |
| 直立式四子棋盒 | `upright-disc-drop-game` | 81 | 7 | Yes |
| 壁掛香料罐收納架 | `wall-spice-rack` | 16 | 5 | Yes |
| 波浪花朵花瓶組 | `wave-flower-vase-sleeves` | 16 | 7 | Yes |
| 鏤空紅酒禮盒 | `wine-bottle-gift-box` | 11 | 6 | Yes |

#### Interlocking pieces (11)

| Catalog title | ID | Pieces | Layouts | Fit warning |
| --- | --- | ---: | ---: | --- |
| 壓克力龜背芋盆栽 | `acrylic-monstera-plant` | 18 | 6 | Yes |
| 動物棲息地造景 | `animal-habitat-diorama` | 11 | 7 | — |
| 彩色立體動物拼圖 | `color-3d-animal-puzzles` | 12 | 7 | — |
| 乳牛杯墊架 | `cow-coaster-holder` | 9 | 7 | — |
| 幾何花瓶與花束 | `geometric-vase-bouquet` | 27 | 7 | Yes |
| 萬聖節鬼屋擺飾 | `halloween-haunted-house` | 4 | 3 | — |
| 萬聖節南瓜燈籠 | `ribbed-pumpkin-lantern` | 26 | 7 | — |
| 簡易西洋棋組 | `slotted-chess-set` | 22 | 4 | Yes |
| 立體兔子頭牆飾 | `slotted-rabbit-head` | 13 | 7 | — |
| 藤蔓鏤空相框組 | `vine-photo-frames` | 18 | 7 | Yes |
| 木片插花組 | `wooden-flower-arrangement` | 32 | 6 | Yes |

#### Layered art and signs (22)

| Catalog title | ID | Pieces | Layouts | Fit warning |
| --- | --- | ---: | ---: | --- |
| 籃球火焰掛飾 | `basketball-flame-sign` | 46 | 7 | — |
| 小熊森林夜燈 | `bear-forest-night-light` | 12 | 7 | Yes |
| 多層花圈鏡框 | `floral-wreath-mirror` | 23 | 6 | — |
| 萬聖節南瓜倒數牌 | `halloween-countdown-sign` | 20 | 4 | — |
| 萬聖節門牌 | `halloween-door-sign` | 37 | 7 | — |
| 三層聖誕掛飾 | `layered-christmas-ornaments` | 9 | 7 | — |
| 多層聖誕花環 | `layered-christmas-wreath` | 15 | 4 | — |
| 花紋兔子分層擺飾 | `layered-floral-rabbit` | 4 | 7 | — |
| 浮世繪海浪掛畫 | `layered-ocean-wave-art` | 8 | 4 | — |
| 南瓜多層牆飾 | `layered-pumpkin-wall-art` | 6 | 7 | — |
| 分層老虎頭壁飾 | `layered-tiger-head` | 6 | 7 | — |
| 分層世界地圖掛畫 | `layered-world-map` | 6 | 4 | — |
| 雪花村疊層景卡 | `moonlit-snow-village` | 7 | 6 | — |
| 母親節紙雕卡片 | `mothers-day-paper-card` | 2 | 7 | — |
| 電影場記板擺飾 | `movie-clapperboard-decor` | 32 | 7 | — |
| 棕櫚樹霓虹燈 | `palm-tree-neon-sign` | 2 | 4 | — |
| 復古電視手機架 | `retro-tv-phone-stand` | 29 | 7 | Yes |
| 首爾街道地圖 | `seoul-street-map` | 4 | 3 | — |
| 日式刨冰燈箱 | `shaved-ice-light-box` | 55 | 7 | Yes |
| 波浪棋盤磁吸相框 | `wavy-magnetic-photo-frame` | 3 | 7 | — |
| 波浪造型鏡子 | `wavy-wall-mirror` | 2 | 6 | — |
| 星座時鐘 | `zodiac-wall-clock` | 7 | 6 | — |

#### Maintaining layouts

1. Review the reference thumbnail and cut outlines before editing `packages/core/src/web/helpers/projectTemplates/assemblies.json`. Use zero-based path indices in document order across all Cut layers. The SHA-256 covers uncompressed BVG bytes. Positions are in mm with rotations in XYZW order. Only update the reference hash after checking that every part still matches.
2. Run `python3 tools/project-templates/map_assemblies.py` from the repository root. It verifies that all cuts in a part share the same translation, rotation and sheet, including the holes. Only assign submillimetre points or scraps verified in the reference drawing to `scraps`. The matching allowance of 0.02 mm accounts for coordinate rounding. This does not affect collision detection.
3. Run `BEAM_TEST_ALL_ASSEMBLIES=1 pnpm exec jest -c packages/core/jest.config.ts --runInBand projectTemplates/assembly.spec.ts`. Set `BEAM_ASSEMBLY_REPORT=1` to list part and contact counts for each layout. Open a representative layout in Preview, inspect the pose and test selection and recoloring. Retain ordinary import for any uncertain models or packing revisions.

## Matched preview colors, template details and scoring

| Field | Value |
| --- | --- |
| Status | Implemented and verified locally on simon, 2026-12-13 |
| Author | Codex for Simon |
| Created | 2026-12-13 |
| Target product | Desktop and web |
| Owner area | Template browser, Preview and layer parameters |
| Related code | `packages/core/src/web/app/components/{ProjectTemplates,beambox/PathPreview,beambox/RightPanel/ConfigPanel}`, `packages/core/src/web/helpers/{projectTemplates,layer/layer-config-helper.ts}` |

### Summary and background

The tiger kit has authored part colors. Previously, `ObjectPreview/index.tsx` kept only session colors by local mesh index, while `AssemblyLab/useProject.ts` persisted individual instance colors. `ProjectTemplates/TemplateDetail.tsx` always showed a photo. The old template score flag was set in `projectTemplates/assembly.ts` only after a successful assembly lookup. For the bamboo shade this can turn a 64.2 mm guide into a hole.

### Goals, scenarios and acceptance criteria

11. Open the tiger, enter 3D and switch canvases. The six parts have the same finishes as their assembled counterparts. Paint a cut layer, then one object. Verify the matching part in Assembly Lab, change it there, switch back, undo, reset and reopen the file. A copied instance stays independent. Match by the validated source path and kit identity, never by a common layer name across canvases.
12. Click a supported template card in Welcome or the editor. A floating 3D / Image selector defaults to an orbitable read-only assembly. Switch to the original photo and back. Closing, switching or failing to load must release the renderer and leave the current document untouched. A template without a verified layout or a machine example keeps the image view.
13. Under Advanced, toggle Score Only below Kerf. A closed outline on that layer becomes surface artwork in 3D and cannot create a solid in Assembly Lab. Test multiple layers, undo, modal Cancel and Save. New template imports initialize every Score layer, including templates without assemblies. A deliberate opt-out survives saving and reopening. This changes visualization only. Presets, laser settings, kerf and task path generation remain unchanged.
14. Verify five 2 mm bamboo walls, a top and a base at 72° spacing. For the forest shade verify complete panels and internal details on every machine drawing. Compare all original segment endpoints and controls with the restored panels. Confirm that no panel is divided between sheets or outside a work area.

### Must not change

- `ProjectTemplates/{TemplateDetail.tsx,EntryPreview.tsx,ProjectTemplates.module.scss}` — TemplateCard and the editor and welcome lists keep their open actions, photo framing, keyboard navigation and selected machine.
- `helpers/projectTemplates/{assembly.ts,assemblies.json,assemblyLayouts.json,fluxPicks.ts,openTemplate.ts}` — openTemplate and catalog consumers still verify exact scene bytes and preserve unsupported drawings. The forest scene files are the only manufacturing assets being repacked.
- `PathPreview/index.tsx` and `ObjectPreview/{index.tsx,types.ts,geometry.ts,snapshot.ts,paint.ts,PieceColors.tsx,materials.ts}` — ordinary art retains session-only color controls, path playback and camera stock stay independent. Mixed boundaries must not inherit another object's paint.
- `AssemblyLab/{types.ts,project.ts,recipeKit.ts,index.tsx,sources.ts,buildParts.ts,Library.tsx,view.ts}` — preserve old editable scenes, source validation, independent copies, joints, existing worker limits and cache invalidation. Generator previews keep their existing controls. Only the catalog detail hides the editing grid and uses a tighter camera. Center verified template coordinates before float conversion so placement on a large sheet does not change the fit. Preserve the collision threshold, ordinary multi-layer offsets and part identities.
- `RightPanel/ConfigPanel/AdvancedBlock.tsx`, `interfaces/ILayerConfig.d.ts`, `helpers/layer/layer-config-helper.ts`, `app/svgedit/text/paramsLabel.ts` — the panel, mobile items, modal and parameter label tools retain other keys and their effects. Score Only reuses the whitelisted layer flag and stays out of preset changes, time estimation and parameter labels.
- `app/lang/{en,zh-tw}.ts` and `interfaces/ILang.ts` — existing fallbacks remain available for other locales.

### Design, data contracts, performance and rollout

Reuse the existing per-layer boolean and versioned assembly data. Associate the exterior contour with its source, then resolve colors by individual override, layer override and original finish. Load the read-only preview on demand from the verified catalog drawing through the same assembly worker and view. Keep the image available during failures. Use `tools/project-templates/repair_forest_lampshade.py` to recover intact panels from the large-sheet reference before regenerating layout mappings. Do not infer connections across arbitrary open artwork.

- `ObjectPreview/linkedPaint.ts` maps the exterior path ID within the current canvas to a validated part. Runtime path IDs are not persisted. The original instance ID equals the part ID. A copied instance has a new ID and independent color. A saved v1 project can contain optional `layerColors`, a map of kit and page IDs to six-digit hex colors. Older projects omit it.
- `ProjectTemplates/previewAssembly.ts` checks the uncompressed scene digest and opens a detached SVG through the shared catalog worker. A modal retains its view while the photo is shown, preserving the orbit. Unmount aborts outstanding work and releases the renderer. The preview has no editor or history writes.
- When regenerating FLUX picks, keep the forest repair as a postprocessing step. Run `python3 tools/project-templates/repair_forest_lampshade.py --write` with the original large drawing available from Git or `--source`. Synchronize its printed checksums, layer lists and sheet counts with the revision 2 entry in `fluxPicks.ts`, then regenerate assembly mappings. Running the repair tool without `--write` verifies the current assets.

### Decisions and risks

1. ~~Should Score Only alter manufacturing settings?~~ 2026-12-13. It controls only the representation of a vector score in previews.
2. ~~Should signed template parts use temporary colors?~~ 2026-12-13. Save shared edits in the editable assembly project. Preserve the independent color of extra copies.

### Test plan

Use real compressed scenes for cases 11–14. Cover precedence, independent canvases, score classification and save validation in Jest. Check the detail view, inspector, toggles and mode switching in local Chrome. Inspect tight joints without relaxing collision tolerances.

### Verification on 2026-12-13

- Chrome loaded the three featured details with a 3D view and switched to Image and back. The tiger started with the authored finishes. A blue nose survived a red layer edit. A green nose edited in Assembly Lab appeared in 3D and persisted together with the red layer after saving and reopening a .beam.
- On the bamboo shade the 64.2 mm circle is a surface mark. The central 10.02 mm hole remains open. Toggling the selected Score layer off and undoing restored its flag. The preview uses 2 mm stock from the joints. The original catalog and laser presets still specify 3 mm. Across seven layouts 8 to 10 contact pairs remain per model, with a measured maximum overlap of about 0.026 mm. One upper tab is roughly 0.05 mm wider than its recess. These checks do not establish physical fit.
- The forest drawing now has four sides, a base and a top ring with 147 closed contours in all. Each repacked variant matches all 11,903 nonzero line and cubic segments including their control points, up to rotation, translation and path reversal. The beamo and beamo II variants use two sheets. The other five use one. All seven pass collision checks. A regression test covers a 100 mm part crossing x = 512 mm on a large sheet.

## Direct manipulation and additional kits (2026-12-13)

### Scenarios and acceptance

- Select a free part in Move. Red, green and blue arrows translate along world X, Y and Z. The three rings rotate about the same axes through that part's center. Zooming preserves handle size. A drag updates the linked subtree, ends in one undoable change and rolls back on Escape or lost capture. Selecting a joint child or viewing a template card shows no handles. Body drag still moves in XY. Shift-drag or an empty area still orbits.
- Move one small square end face close to another facing it. Equal, aligned faces within a short distance coincide. Show a contact marker. Hold Alt or turn snapping off to bypass it. Do not snap unrelated angles, unequal sizes, distant faces or members of the same moving subtree. A single-axis drag must keep the other coordinates fixed. No joint is created.
- Open the seasonal village, snowflake tree, drawer calendar, mandala clock, jungle bank and both car templates. Compare to the original image and check every available bed. Preserve cutouts, score marks, engraved detail and separate wheels. Show the clock dial without inventing a mechanism. Only verified template groups can stitch adjacent contour fragments or describe a curved living hinge. Keep the original design flat in the editor. Check that only Breakfast remains for the duplicate magnet art and the patterned yo-yo has no catalog entry.

### Design, contracts and regressions

- AssemblyLab/view.ts owns the overlay and pointer capture. Reuse kinematics.ts for the preview and original undo path. Derive candidate surfaces once per drag from real sheet dimensions. No gizmo or magnetic constraint is serialized.
- ObjectPreview/geometry.ts closedContours — normal ObjectPreview and editable open paths retain their existing behavior. Only template buildParts can stitch unambiguous loops. RecipeGenerator/types.ts and helpers/generator/recipeKit.ts — existing generator exports and unsigned paths work unchanged. Optional per-part stitch tolerance in mm and bend data are validated and restricted to templates.
- helpers/projectTemplates/{assembly.ts,assemblies.json,assemblyLayouts.json,fluxPicks.ts} — template open and detail views use the same checksum-verified mapping. Only repackage a drawing where misplaced geometry is recoverable. Catalog removal preserves user documents. Existing previews, layer parameters and laser output are unaffected by display transforms and paint.
- app/lang/{en,zh-tw}.ts and interfaces/ILang.ts — change only Assembly Lab controls and hints. Reuse the inspector and localized keyboard hints. Verify with geometry unit tests, per-machine kit checks and browser drags before publishing.

### Validation and limitations

The first 53 supported templates cover 323 verified machine files, including 42 files for the seven additions. The winter village has 47 pieces, snowflake trees 191, calendar 210, clock 1, bank 16, toy car 26 and sedan plus van 123. The clock contains a dial only. Trees use the stack height available on each trunk. The toy car stock is inferred from the slots. The bank uses a 36 mm radius with five-degree chord segments for the interference estimate. This is a visual model of a living hinge, not a material deformation calculation.

Snowflake base slots are restored from the intact HEXA sheet. Car sides and detached windows use mirror symmetry and door spacing. Unidentified accessory panels stay next to the vehicles. The village side slots, calendar drawer tabs and vehicle fittings still show interference in the original nominal sizes. Retain the existing collision threshold. The models have not been test cut.

Layer resynchronization in app/svgedit/layer/layer.ts must retain inline paint and typography on canvas switches. Preview navigation and the top bar must retain document settings, machine controls and keyboard order. The popout callers in app/pages/Welcome.tsx and app/components/welcome/MachineTemplates.tsx must keep the invoking list mounted. The editor opens projects in new tabs. Tools under tools/project-templates check the repaired bytes against the manifest before deployment.

## By project generator parity (2026-12-13)

### Scenarios and acceptance

Open each of the 52 projects in Generators. An actual kit opens in 3D and can also show Material and Cut paths. Change a dimension, switch pages, preview again, import, and open Assembly Lab. Every piece has the same outline, thickness, pose, color, transparency and engraving as in the generator. A one-piece project continues to open in Material without an assembly tab. The photo frame is a kit when the selected layout includes its backing. Controls remain usable while the plan is rebuilt or a layout stops being a kit.

- G05, G08, G15, G23 and G24 include fitted letters or stacked pieces, frame layers, interlocking decorations and a tube rack.
- G09, G10, G16, G17, G20 and G52 include the swivel box, dividers, display stand, phone stands, radius gauges and house. Hinges are shown about real holes without adding hardware.
- G37, G39–41 and G43–46 include standing signs, games, learning sets, covers and dividers. For display, use the project's stock value when present, 3 mm for otherwise unspecified boards and 0.5 mm for card dividers. Loose sets use a playable or storage arrangement.

### Design and regressions

- Generators/Projects/{ProjectDialog.tsx,Assembly.tsx,assemblyPreview.ts} — all 52 dialogs still support flat views, inputs, fit errors and one-step import. Reuse the assembly renderer and validate page assignments. Keep estimates separate from machine settings.
- Projects/{Workshop,LearningDesk,Market,DecorCraft,Lettering} builders and catalogs — all IDs stay stable, cut and engraving geometry remains the source of truth. Existing defaults, ranges, stock controls and work area handling stay available.
- dialogs/RecipeGenerator/exportToCanvas.ts and helpers/generator/recipeKit.ts — recipes, projects, the model slicer and layered cuts preserve their existing path placement, batch undo, selection and sheet visibility. When a project includes a kit, associate each engraving layer with its own kit UUID and page. No duplicated SVG geometry in saved records. Existing files without a mark binding still open.
- public/js/lib/svgeditor/sanitize.js and AssemblyLab/{recipeKit.ts,buildParts.ts} — preserve the group attribute data-recipe-marks through save. Read artwork only within the kit's canvas. Unrelated layers with matching localized names must not contribute marks. Templates, box kits and ordinary manual parts continue to use their own discovery rules.
- Test every default build plus alternate frame and stand modes. Compare the generator geometry to an imported and serialized drawing. Exercise actual controls, visible engraving, sheet switching, editing and collision checks. Physical tolerances and hardware are outside this preview.

## Featured kits with shared cuts and folds

| Field | Value |
| --- | --- |
| Status | Verified in Chrome and Jest, 2026-12-13. Physical fit remains untested. |
| Author | Codex |
| Created | 2026-12-13 |
| Target product | Beam Studio web and desktop |
| Owner area | Template detail and Assembly Lab |
| Related code | `packages/core/src/web/helpers/projectTemplates/assembly.ts`, `packages/core/src/web/app/components/beambox/PathPreview/AssemblyLab/recipeKit.ts`, `tools/project-templates/map_assemblies.py` |

### Summary and background

`helpers/projectTemplates/assembly.ts` maps a part to a disjoint set of complete paths. Some templates have a shared radial cut or a single scored box net. A closed-path extrusion alone cannot show either assembled object. Extend the verified catalog mapping for these cases and retire Mask ear savers.

### Goals, scenarios and acceptance criteria

- Open each of the fiddle leaf plant, animal door hangers, Christmas cards and box, four storage boxes, pizza set and mantel clock from Templates. The initial 3D view and Assembly Lab should show the same arrangement. Switch to Image for comparison. Check holes in both animal tags, raised letters, intersecting plant supports, carved openings and the clock dial.
- Open the card box and pizza set on small and large beds. Folded panels and adjoining slices must retain the supplied orientation, color and artwork. Move a slice, save and reopen. A modified source outline invalidates the preset. The original sheet remains editable and nested as before.
- Inspect the dog aperture on beamo and beamo II. It must stay on the same canvas and in the same relative location as on HEXA. Searching Templates for Mask ear savers returns no entry.

### Must not change

- `helpers/generator/recipeKit.ts` and `app/components/dialogs/RecipeGenerator/types.ts` — recipe and project generators keep their existing single-part records, page ownership, signatures and limits.
- `PathPreview/AssemblyLab/recipeKit.ts` — project reopen and preview keep ordinary kits and reject stale or incomplete sheets.
- `PathPreview/AssemblyLab/{view.ts,types.ts}` — the lab, template detail and project generator views keep their existing colors unless the template requests frosted engraving on acrylic. Only the three cards use the light engraving mask.
- `PathPreview/ObjectPreview/geometry.ts` — regular object preview leaves open cuts open. Only approved template parts request wider endpoint joins.
- `PathPreview/ObjectPreview/linkedPaint.ts` — changing an object's color in the sheet view updates all linked original panels. Independent copies keep their colors.
- `helpers/projectTemplates/{fluxPicks.ts,assembly.ts}` — template browsing and opening preserve all unaffected entries, exact checksum checks, Score layers and fallback to Image.

### Design, data contracts and rollout

Keep the disjoint cut partition and validate it before expanding a part. A template can carry bounded panel contours relative to the first cut's start in reference scene units, with individual millimeter poses. Restore the original sheet transform for texture sampling. Reuse the recipe record budget and give each panel its own stable identifier. Only the preview consumes this data. The storage boxes carry 422 paired stroke edges. The mapper verifies a unique counterpart on the source sheet and maps both edges together. The preview keeps the inner edge on five outside perimeters and the outer edge on the remaining apertures. No new SVG attributes or machine commands are needed.

Ship the catalog changes and machine layout repairs separately. Then enable the individual kits. Reapply `tools/project-templates/repair_animal_door_hangers.py --write` before mapping regenerated scenes.

### Open decisions and risks

1. ~~How many drawers should the storage cabinet show?~~ 2026-12-13. Show the single set of drawer pieces actually supplied. Mechanical clearances and fold behavior still require physical testing.

### Test plan

Run the catalog and recipe tests, exercise the real BVG files with `BEAM_TEST_ALL_ASSEMBLIES=1`, inspect the assembled views in Chrome and compare the mapped cuts with their reference variants. Check default stitch limits, changed source rejection, panel counts and color propagation independently.

### Verified coverage

The catalog has 111 entries after retirement. The 59 assembled designs cover 361 machine drawings. This batch adds 135 independently editable instances across 38 drawings.

| Template | Machine drawings | Instances | Interference pairs on HEXA |
|---|---:|---:|---:|
| Animal door hangers | 7 | 16 | 0 |
| Christmas tree cards and box | 6 | 13 | 0 |
| Fraction pizza set | 7 | 14 | 0 |
| Wooden fiddle leaf | 6 | 33 | 3 |
| Four carved storage boxes | 7 | 46 | 7 |
| Baroque mantel clock | 5 | 13 | 9 |

All six designs opened in Chrome in the default 3D detail view, switched to Image and back, and loaded in Assembly Lab. Moving Crust 4 by 25 mm in Chrome, undoing and redoing moved only that piece. The three interference-free designs passed on all supported beds. On the other drawings the plant reports 4–5 pairs, the boxes 15–21 and the clock 13–14. The clock crown tab spans 42.87 mm over a 42.75 mm opening. The original clock file has no hands. Keep the supplied silhouettes and the standard interference test. The results describe preview placement only.

## Slotted sculptures and organizers (2026-12-14)

The catalog now maps 63 designs across 384 machine drawings. The four additions use the same verified kit for the template detail and Assembly Lab. The reference poses show the drawers partly open. Symmetric cheeks, cabinet walls, dividers and shelves can reuse a single supplied outline in several preview positions. These instances do not add copies to the cutting sheets.

| Template | Machine drawings | Preview instances | Interference pairs on HEXA |
|---|---:|---:|---:|
| Cardboard deer head | 7 | 20 | 0 |
| Zigzag 3D cactus | 3 | 34 | 95 |
| Vanity organizer set | 6 | 68 | 103 |
| Workshop storage set | 7 | 82 | 109 |

The poses are visual estimates from the drawings and product photos. The interference test still reports overlaps, including at slots and fingers. These kits have not been test-cut.

The deer opens nearly front-on. Keep the antlers above the ears and align the transverse ribs with both cheeks. The workshop opens at a shallow angle with both drawer cabinets facing forward. The wide chest has a large drawer on the left and two small drawers on the right. The tall rack repeats the three drawer assemblies in a second column and uses a preview-only slotted center divider. The pulls follow the cut drawing, while the photo shows finger notches. These repeated parts and the divider do not add cuts to the drawing.

The deer shield slots use the HEXA drawing as their reference. Four smaller layouts had detached slots. The cactus drawings restore the quarter-circle bases and their radial slots from the tree2-02 pattern. The preview bridges the small perimeter gaps on the larger feet. Preserve these groups when repacking.

The dinosaur display stays in image mode. All seven drawings use the closed lid from the original dinosaur.svg with the existing engraving. Run `python3 tools/project-templates/repair_dinosaur_lid.py` to verify, or add `--write` after regenerating the clipped drawings. Run `tools/project-templates/map_assemblies.py` after any changes to a kit or its packed drawings.
