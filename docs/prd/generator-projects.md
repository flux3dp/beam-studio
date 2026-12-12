# Generator projects

| Field | Value |
| --- | --- |
| Status | G01–G50 implemented and verified locally on `simon`, 2026-12-12. Layout reviewed at desktop and phone sizes. Assembly verification pending. |
| Author | Codex |
| Created | 2026-12-12 |
| Target product | Beam Studio web and desktop |
| Owner area | Editor, Generators |
| Related code | Under `packages/core/src/web/app/components/`, `Generators/index.tsx`, `Generators/mobile/MobileGenerators.tsx`, `Generators/Projects/`, `dialogs/RecipeGenerator/exportToCanvas.ts` |

## Summary
Extend 20 original parametric projects to 50 across ten families. Preserve the existing quick tools. A two-column category selector and shared search keep the first level short.

## Background and current state
`Generators/generators.config.tsx` exposes eight desktop and seven mobile generators and a restricted inner engraving list. The [December sample](../cuttle-generator-opportunities.zh-TW.md) overrepresents seasonal products. [Cuttle's categories](https://cuttle.xyz/templates) mix recipients, occasions, materials and objects. Select by useful changing geometry, year-round demand and fit with Beam's two common operations. We weight repeat orders alongside gifts and workshop work. Cuttle provides evidence of jobs to do only. All outlines, controls, names, illustrations, defaults and compositions are authored here. Do not fetch or reproduce their files, screenshots, text, art or layouts.

## Goals and non-goals
See one small group at a time, find a finished item directly, edit dimensions, preview and import vectors. No new document format, external template service, machine settings or automatic production. Numbers are stable proposal references, not ranks. The first ten refine earlier ideas. This iteration prioritizes feasible constructions over replicating all proposed modes.

## Scenarios and acceptance criteria
At desktop and 360 × 760 open G01–G50 individually. Adjacent count and mm fields must share top and bottom edges, including when one label wraps or one field reports an error. Single-line controls are 36 px desktop and 44 px phone. Confirm G37 shows its first dimension pair above the pinned actions on a 360 × 760 phone in Traditional Chinese. Scroll to reach the last control. Reset still requires confirmation and its compact mobile button has a localized accessible name. Paired project descriptions align under wrapped titles.
Open Generators in a 2D document. Pick a project family, then a design. Search by name, synonym or ID to skip browsing. Changing the query clears previous results. Queries with more than eight project matches show the relevant families. Choosing one narrows the search to matching designs. Enter on a single result launches it. Escape clears a query before leaving its family. Closing or switching drawers or canvases while a dialog chunk loads must cancel the launch. A clear or back action recovers the original list. Keep the desktop and phone default lists at eight and seven tools respectively. The first five families contain four designs each and the new five contain six each. In inner engraving keep only the permitted tool.
For each ID below open its default preview, change one input, check that the geometry updates, and import. Match artwork, count and scale to the preview. Revert the insertion in one undo. Blank, invalid, overfull, unbuildable, missing-glyph and oversized inputs must never import a stale design. Cancel without writing. On a phone keep the action reachable.

| Family | Projects and observable changes |
| --- | --- |
| Names and signs | G01 bridged lettering with a supporting spine, G02 hanging family sign reflows names, G05 letter tile puzzle with matching openings, G11 address sign with mounting holes |
| Weddings and events | G03 batch place cards, G06 cake topper with integrated support, G12 drink markers with side opening, G13 notched tickets with variable numbering |
| Gifts and keepsakes | G04 personalized pet tag, G08 two-layer key tag with matching hole, G14 luggage tag with strap slot, G15 photo frame with configurable opening |
| Storage and display | G09 swivel lid box with paired pivot holes, G10 interlocking dividers, G16 earring display, G17 phone stand with fitted base |
| Workshop | G07 pencil jig, G18 slot gauge, G19 round blank jig, G20 radius templates |
| Home & decor | G21 clock dial with shaft opening and indexed marks, G22 vase flower grid, G23 slotted dimensional ornament, G24 propagation rack with vial openings, G25 cutout rosette with rotational repeats, G26 wall pennant with hanging slots and text |
| Craft & jewelry | G27 mirrored pierced earrings, G28 thread bobbin with winding notches, G29 circular weaving loom, G30 multi-hole embroidery floss organizer, G31 woven bracelet jig, G32 pendant with a fan of cutouts |
| Shop & packaging | G33 earring backing card, G34 retail hang tag with euro slot, G35 gift card carrier with corner slots, G36 loyalty punch card with stamp targets, G37 batch price signs with fitted bases, G38 ribbon threading gift wrap medallion |
| Play & learning | G39 complete domino set with variable maximum, G40 tic-tac-toe board and tokens, G41 fraction circle sectors, G42 pegboard grid with margins, G43 matching memory tiles in pairs, G44 adjustable counting rods |
| Desk & stationery | G45 matched punched notebook covers, G46 stepped index dividers, G47 page holder with thumb hole, G48 cord winder, G49 semicircular protractor with ticks, G50 bookmark with tassel opening and text |

For G21–G50 vary at least one functional dimension on each design. Check paired parts and count sequences, keep adjacent pieces separate and reject impossible fits. Defaults must fit the 300 × 210 mm work area. The [Cuttle catalog](https://cuttle.xyz/templates) lists decor, wearables, business, school, paper and toys as separate themes. Group by the item a Beam user wants to make. Use independent constructions. Avoid seasonal variants or copying existing visuals. No popularity rank is assigned to this group.

### Selection rationale
The [Cut / Popular list](https://cuttle.xyz/templates) is a snapshot. Four of the first five designs used family names on 12 December. Changing the occasion alone should not require another generator. Each project here changes a shape, physical arrangement or lettering layout. Keep the product taxonomy separate from the code modules shared by the builders.

| Family | Evidence | Design choice |
| --- | --- | --- |
| Names | Text at ranks 9 and 10, [name puzzles](https://cuttle.xyz/templates/toys-and-puzzles) | Build continuous joined lettering, a nonseasonal multi-name plaque, interchangeable tiles and a two-level street sign. |
| Events | [Weddings](https://cuttle.xyz/templates/weddings-and-parties), ranks 21, 29 and 31 | Use a line per guest and variable-width arches. Separate stem size, support length and ticket serials. |
| Keepsakes | Ranks 4 and 12, [bag tags](https://cuttle.xyz/templates/bag-tags), [photo frames](https://cuttle.xyz/templates/photo-frames) | Design around the ring, strap or opening that holds the object. |
| Storage | [Boxes](https://cuttle.xyz/templates/laser-cut-boxes) | Use a horizontal pivot, drawer inserts and tabbed bases. Leave the existing box tool unchanged. |
| Workshop | [Tools and testers](https://cuttle.xyz/templates/tools-and-testers) | Prioritize repeated alignment, stock tolerances and tracing over more power and speed grids. |

G01–G10 keep their original research references. The first build uses a supporting line without intersection scoring, family rows without a crossword, pasted names without CSV pagination, and tiles instead of loose letter outlines. G08–G10 are available by project, separate from the direct tools. Dimensions refer to flat layouts including the space between parts. No claims about physical fit are implied by the preview.

## Must not change
- `Generators/ResetToDefaultButton.tsx` — ProjectDialog keeps confirmation, focus restoration and defaults. Other generators keep their full text button.
- `Generators/GeneratorDialog.tsx` — ProjectDialog may opt into local sizing. All other callers keep the base dialog, keyboard viewport handling and draggable behavior.
- `Generators/index.tsx` — desktop drawer keeps tool order, keyboard activation, dismissal and inner engraving restrictions.
- `Generators/mobile/MobileGenerators.tsx` — FloatingPanel preserves anchors, dismissal and hides material test in normal 2D.
- `Generators/rememberedSettings.ts` — existing generator dialogs retain settings in the current tab only after successful insert.
- `dialogs/RecipeGenerator/exportToCanvas.ts` — RecipeGenerator preserves coaster and nameplate layer names, canvas lock, selection rollback, cut notice, one history entry and duplicate guard.
- `dialogs/RecipeGenerator/components/FontField.tsx` — CoasterFields keeps the default family and existing picker list.
- `dialogs/RecipeGenerator/components/FontField.tsx` — NameplateFields retains the same missing-glyph and retry behavior. Only the new ProjectDialog opts into bundled faces.
- `app/lang/en.ts` and `app/lang/zh-tw.ts` — createI18n and useI18n preserve existing strings. New UI strings cover English and Traditional Chinese with English fallback. The catalog carries paired labels for each design.
- `interfaces/ILang.ts` — language packs may omit the new optional section without affecting the original generator labels.
- `apps/web/cypress/support/commands.ts` — every `cy.landingEditor()` spec still waits for the Go control and the SVG canvas. The session setup waits for a visible button. Use the stable `#topbar-go` from `beambox/TopBar/GoButton.tsx` because the English label is now Go. Keep the original timeouts and session settings.
- No change to Tools menu dispatch, SVG engine, backed-up files or machine services.

## Design and data contracts
Use a drawer for discovery, a single generator dialog with a live 1:1 plan and short contextual assembly guidance, and the existing recipe import. No conversion from untrusted SVG. Build detached vector data only, outline user text with the selected font, limit inputs, and honor the current work area. The same build drives both the preview and the output. Keep physical dimensions in mm and convert paths once to 10 scene units per mm. Use the bundled Montserrat and Lobster files first for explicit selections so the same family in the online catalog cannot force a network request. Tie an asynchronous preview to its input revision. Use per-tab memory only.

## Performance and packaging
Lazy load dialog geometry. Use local fonts and SVG previews without a remote dependency. Bound batch counts and avoid importing during a rebuild.

## Rollout
Ship discovery, designs and tests together. Keep the existing tools available directly. Validate representative assemblies with physical samples before production release.

## Open decisions
1. Which additional languages will receive native terminology review before release?
2. Which fit and stock combinations should be recommended after real assembly tests?

## Risks and follow-ups
Kerf and stock tolerances vary. Show fit advice and never preset cut power. Font coverage, long translated labels, small screens, overlapping outlines and failed imports need explicit checks.

## Test plan
- 2026-12-12 layout pass on local Chrome, 1120 × 740 English and 360 × 760 Traditional Chinese. All 50 dialogs opened at both sizes. At each size, all 221 single-line fields matched target height, all seven text areas displayed multiple lines, and paired numeric controls aligned. All 50 default forms fit above the footer at these sizes. Ten category grids at each size showed aligned descriptions without horizontal overflow.
- G37 also passed invalid input, reset confirmation, editing and import at 375 × 680 and 390 × 844. Electron G24 showed six 36 px controls. `apps/web/cypress/e2e/left-panel/generator-projects.spec.ts` checks G24 before and after a validation error alongside search and G40 import and undo.
Measure both viewport sizes across the catalog. Exercise an out-of-range input next to a valid field, reset confirmation, keyboard access, mobile scrolling and import.
Check all fifty defaults and parameter changes with real geometry. Cover search, categories, no results, inner engraving, invalid and stale previews, failed imports and keyboard use. Run existing generator and import suites. Check web desktop, phone and desktop bundle against the same entry points.

Verify that each exact English and Traditional Chinese design name ranks first. With focus on a search result, Escape clears the query and focuses the search field. From a design card in a family, Escape returns focus to its family button. From a narrowed search, Escape restores the matching families and focuses the previous family. Leave Escape to the input method during composition. On mobile, selecting the last family should bring the navigation controls back into view.

### Local verification
- 34 related suites, 455 tests, 10 snapshots. The two tests in `apps/web/cypress/e2e/left-panel/generator-projects.spec.ts` passed. They cover G3 search and return, plus invalid and valid G40 changes, import and undo. Production TypeScript diagnostics for both targets match the previous 20-project build. Repository lint still reports 15 pre-existing formatting errors outside these changes.
- For G21–G50, the geometry sweep exercised all 113 numeric fields, text samples and 520 min/max combinations. Of 1,022 cases, 819 produced plans with closed cuts, no cut crossings and marks within material. The remaining 203 returned fit errors. All 30 default plans fit 300 × 210 mm and match the preview paths.
- Chrome imported all 50 defaults over the two iterations, checked cut and optional engrave layers and undid each placement. English and Traditional Chinese screens were checked at 1380, 1120, 390, 375 and 360 px widths. G37 was also edited to two rows and imported at phone sizes. Ivy was checked with the bundled fonts while external hosts were blocked.
- A macOS Electron renderer with an isolated profile displayed ten categories in two columns and imported the G40 board and ten tokens. The original four-name G03 batch was verified in the first iteration. No physical cutters, Windows runtime or assembly trials were used.
