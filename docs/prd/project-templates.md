# Project templates

| Field | Value |
| --- | --- |
| Status | Partly implemented on branch simon, 2026-12-10 — awaiting product-owner review. On branch `simon-welcome-templates` (2026-12-11): the **FLUX picks** — FLUX Design Market projects re-laid out per machine as multi-canvas files and listed in grouped sections with an in-season row: the Welcome 30 per model, then every cut-and-assemble or layered project of good or ok file quality (decision 10), 114 projects in 696 per-machine variants — beamo 79, beamo II 89, Ador 83, Beambox 105, Beambox Pro 113, Beambox II 113, HEXA 114, of which the off-season ones are hidden on any one day; shipped as *unverified* (decision 7), settings from the material presets, no QA cut yet. Built: the catalog, Welcome > Templates and Elements > Templates with the machine examples that ship today, the shared detail view, the independent project launch (new desktop tab, new browser tab, Welcome hand-off) and the catalog publication check; since 2026-12-11 machine example cards and details show a picture of the example, drawn from its file and cached (decision 6). Not built: the two authored pilot templates (Leaf bookmark, Geometric gift tag), which need artwork rights and a machine QA sign-off per model and material; the catalog takes them as data (see Implementation status). |
| Author | Product design (Codex, UI/UX designer role) |
| Created | 2026-12-10 |
| Target product | Beam Studio Welcome and 2D editor, Electron and web including phone |
| Owner area | Welcome, Elements and FLUX design content, with application engineering and machine QA |
| Related code | `packages/core/src/web/app/pages/Welcome.tsx`, `packages/core/src/web/app/components/welcome/StartSection.tsx`, `packages/core/src/web/helpers/menubar/exampleFiles.ts`, `packages/core/src/web/app/components/dialogs/ElementPanel/ElementPanelContent.tsx`, `apps/app/public/examples/`; built: `packages/core/src/web/helpers/projectTemplates/` (catalog, launch, open, publication check; example previews: `renderExampleThumbnail.ts`, `thumbnailCache.ts`, `exampleThumbnails.ts`), `packages/core/src/web/app/components/ProjectTemplates/` (browser, list, card, detail, `EntryPreview.tsx`, Welcome and drawer entries), `packages/core/src/web/app/components/dialogs/ElementPanel/SectionTabs.tsx`; FLUX picks: `helpers/projectTemplates/fluxPicks.ts` (generated), `seasons.ts`, `packages/core/src/web/assets/assets/project-templates/`, `apps/web/webpack.prod.js` (precache exclusion) |
| Source finding(s) | [40-M1, Elements](../../uiux_analytics/40-elements-library.md), [10-M1, Welcome](../../uiux_analytics/10-welcome-page.md), [21-6, menus](../../uiux_analytics/21-main-menu-and-shortcuts.md), [81-4(a), opportunities](../../uiux_analytics/81-missing-features-and-opportunities.md), [implementation index](../../uiux_analytics/00-all-findings.md) |
| Companion PRDs | [Beginner generators](beginner-generators.md) for parameterized artwork, [Favorites and My Assets](favorites-and-my-assets.md) for personal artwork in the same drawer |
| External repos | None for a bundled catalog. Content design and physical validation are release dependencies. |

## Summary

A person who wants to make a bookmark should see its finished size, material and layer operations before opening it. Offer one machine-filtered project catalog in Welcome and the editor's Elements drawer. A template opens a separate editable project. Ship a gallery of existing machine examples first, then two FLUX-authored templates as their material and machine combinations pass review.

## Background & current state

Code references were checked at `5e5168a7e` on `r5/prd`. Core paths below are relative to `packages/core/src/web/`.

| Finding | What the branch currently does | What this design adds |
| --- | --- | --- |
| 40-M1 (confidence 60, cost L) | `app/components/dialogs/ElementPanel/GridContent.tsx` builds icon tiles. `app/components/dialogs/ElementPanel/utils/importElement.tsx` inserts a shape in the current drawing. The index leaves project templates for content production. | A complete project, including scale, separate layers and a reviewed material configuration. Clicking a template never inserts a thumbnail as artwork. |
| 10-M1 | Since `96a851ae1`, `app/components/welcome/StartSection.tsx:43` resolves one starter for the preference model and offers **Open an Example**. `helpers/menubar/exampleFiles.ts:41` explicitly omits unsupported models/sources. | Preserve the one-action starter. Welcome > Templates is the place to compare projects and see materials. |
| 21-6 | Since `a28fee0b0`, `app/components/beambox/TopBar/useMenuData.ts` filters the web examples tree by work area. `helpers/menubar/exampleList.ts` holds file mappings and some blank paths. The File menu still includes tests and machine-specific submenus. | Give projects a short visual route while leaving service, calibration and material-test commands at their familiar addresses. |
| 81-4(a) | `app/pages/Welcome.tsx` has the starter, My Cloud, FLUX 101 and an external Design Market link, without a Templates tab. The index groups the starter part with 10-M1. | Use the same catalog on both surfaces. The first increment can ship independently of new artwork. 81-4(b), a marketplace and entitlement system, is separate. |

In `apps/app/public/examples/badge.bvg` the actual layer titles are Cutting and Engraving. In `apps/app/public/examples/beambox_2_example.bvg` they are Cut, Text Engrave and Path Engrave. Both contain power and speed data. A layer name and a number in a legacy file establish neither a tested material nor a physical result. Label those cards **Machine example** until someone qualifies them as a template.

`helpers/menubar/exampleFiles.ts` reads bundled examples in Electron and uses an S3 URL on web. For .bvg it localizes certain layer names, and for certain Promark files it applies source-specific settings. It clears previous document identity after import. `helpers/fileImportHelper.ts` supports an example key across Welcome/editor navigation. Catalog cards can therefore launch existing examples through the same route.

## Goals & non-goals

- Let a beginner open an editable design with a physical outcome, understand its size and stock, and identify the cutting and engraving layers before normal machine setup.
- Publish an authored variant only for the model, module and material combination someone actually validated. Make an unsupported model an understandable empty state.
- Defer a searchable marketplace, paid files, uploaded templates, personalization forms, ratings and a 20–30 item content commitment. A small catalog can fit in one list, and the launch depends on actual production capacity.

## Scenarios

| ID | Situation |
| --- | --- |
| P1 | A teacher with a beamo wants a bookmark for a class. They have selected the machine model but the machine is off. |
| P2 | A Beambox II owner is editing a customer's order and wants to try the geometric gift tag without disturbing that order. |
| P3 | A tablet user skipped connection setup. They want to browse, understand an unsupported model or open a project while offline. |
| P4 | A content designer changes a contour or a material instruction. QA must be able to tell exactly which files can appear as tested templates. |

## Acceptance criteria

**P1 — Welcome to an editable project**

1. With a qualified beamo variant installed, open Welcome > Templates signed out. Find **Leaf bookmark** with 120 × 30 mm and 3 mm plywood on the card. Select the card. The detail shows both operations, the same dimensions, model and stock, and one Open action.
2. Open the project. Measure the 120 × 30 mm cutting outline and select the engraved leaf design independently. The work area is beamo. The document has a localized name and no previous disk or cloud destination. Changing the pattern and saving makes a personal file.
3. Reopen the template. It has the original geometry and reviewed parameters. No task runs. The existing Welcome starter still opens its original example in one activation.
4. In an examples-only build, find the machine example, open it and compare it with File > Examples. It has the same artwork and parameters. The card makes no tested-stock claim.
5. Open Welcome > Templates (or Elements > Templates) without having opened any example. Within a moment the machine example card shows a small picture of the example's design, cropped to the design rather than the whole bed, and **View example** shows the same picture larger. Until the picture is drawn, the frame shows a soft light passing over a file icon (still with reduced motion) and the detail says **Loading preview…**. Reopen the catalog, or the app: the picture appears at once, without being drawn again. Edge cases: switching the model filter draws the new model's example the same way; a file that cannot be read (web offline, nothing cached yet) or drawn leaves the file icon on the card and **Preview unavailable** in the detail — never a broken image, an empty box or a sweep that does not end; the open document, its selection and undo history are untouched throughout.

**P2 — browse from a work in progress**

1. Open a modified Beambox II project. Choose Elements > Templates > Geometric gift tag. Back out once. The original selection, drawing, dirty state and undo history are intact.
2. Reopen details and activate **Open in new tab** twice quickly. One new native editor tab or browser tab opens with a 70 × 40 mm tag, a hanging hole and an engraving layer. Return to the original tab and undo the most recent customer edit successfully.
3. Try with desktop at its tab limit or the browser preventing a new tab. Show the reason and retain the detail view. Never replace the active order as a fallback. If a project file fails validation, keep the original intact and offer Retry or Back.
4. Open More icons from a stamp slot. The browser still selects an icon into the slot and closes. It has no project actions.

**P3 — model, connectivity and small screens**

1. At 375 and 768 px with no connected device, choose Templates. Use the configured model if available. With no known model, choose beamo from **Machine model**. Browsing a model changes only the catalog filter.
2. Select a model with no authored entries. If a valid starter exists, offer it in Machine examples and explain the empty Templates section. With neither, offer Choose another model. Show zero false-compatible designs.
3. Load the web catalog online, then disconnect. Open a packaged template whose bytes are available locally. If only the manifest/preview is available, keep the detail and offer Retry after reconnecting. On Electron the installed authored templates work offline. Account state has no effect. A machine example's picture drawn while online still shows offline; one never drawn shows the file icon and **Preview unavailable**, and the example's Open keeps its existing download retry.
4. Switch models while details are loading. A previous response cannot replace the new model's results. Open a supported starter for the second model. Verify its name and work area in the destination, then return to the original project and verify its machine, bed and settings.

**P4 — publish and retire content**

1. Present QA with a candidate file for just beamo. Compare dimensions in the card, detail and canvas. Check the actual cut and engraved sample against the approved stock, machine/module, layer settings and preview.
2. Mark that variant approved. It appears for beamo only. A draft, missing thumbnail, missing source, duplicate ID, unsupported operation or geometry mismatch fails the catalog build for authored content.
3. Change the source bytes after approval. The old sign-off cannot publish the new bytes. Remove a variant in an update. Existing user-saved .beam copies open with their own contents.

**P5 — FLUX picks (decision 7)**

1. Choose beamo in Welcome > Templates on 11 December. Each model in the **Machine model** filter shows its silhouette (`MachineModelIcon`, the same as Document Settings). No note about the settings sits above the sections, and on the web neither does the browser-copies notice (keep copies / restore a draft), which belongs to Recent Files. The first section is **In season: Christmas** on a soft festive wash, then **Quick start**, **Layered art**, **Decorations**, **Lamps and lights**, **Home and storage**, **Toys and games**, **Accessories**, **Learning**, each with its one-line note; then Machine examples. A section of 13 or more projects shows its first 10 and **Show all N**; it then reads **Show fewer**, and stays open while a card's detail is open and after Back (focus returns to that card); choosing another model folds every section again. Cards show a 4:3 photo, the title, a one-line pitch and `N sheets · stock · operations`; a project of more than one sheet has an **N sheets** badge on its photo. Edge cases: on 3 March no season is active and the In-season section is absent (no empty heading); on 20 November both Thanksgiving and Christmas picks show under **In season: Thanksgiving, Christmas**; a model with no picks (Promark, Miro UV, Lazervida) shows its machine example and the existing "No project templates for %s yet." line.
2. Select **Cutout earring charms**, **Puppy jigsaw puzzle**, **Tree of life coasters** and (from 25 January, or on a model without the season filter in a test) the **Valentine puzzle gift box**: their photos are the redrawn lifestyle scenes (decision 8), not the listing photos. So are the six-bottle carrier (six plain, unlabelled bottles), the grabber arm (a child's hand, no face), the mix-and-match clock, the lattice night light, the mask ear savers, the botanical hoops, the carved heart box, the cow coaster holder, the garden plant markers, the Valentine's heart puzzle, the wedding paper-cut set and, in season, the moonlit snow village and the swinging tree card: every card in every section is a daylight photo of the finished object, none a vector drawing or flat sheets. Open any card: the detail shows the pitch, **Sheets** (`1 sheet`, or `3 sheets, each within 300 × 210 mm` on beamo), **Largest piece**, **Material** (primary stock with thickness, then other stocks), **Machine model** (with its silhouette) and **Layers** (each operation once, in execution order: engrave, score, cut, as chips), and for several sheets "Opens as N canvases, one for each sheet." under the Open button. Nothing in the list or the detail cautions about the settings. Layout: where the detail is at least 720 px wide (Welcome), the photo is on the left and the kind, title, pitch, a full-width **Open project**, what opening does, and the facts are on the right; narrower (the Elements drawer, a small window) it is one column with the photo cropped to at most 300 px high and **Open project** right under the pitch, never over the photo.
3. Open a multi-sheet pick from beamo while the document is on Beambox II. The editor switches to beamo, the document holds N canvases named after the sheets, every canvas fits the bed, the layer list runs engraving before scoring before cutting, and layers carry the beamo plywood (or the material's) preset power and speed. The document has the localized title, no path and nothing unsaved. Edge cases: a scene file that fails to inflate or whose content does not match the catalog checksum shows "Couldn't open this project." and leaves the open document alone; a server that already inflated the `.gz` (Content-Encoding: gzip) still opens it; on the web build offline, a scene never opened before shows the open-failed message with Retry (thumbnails are precached, scenes are not).

4. From Welcome or Elements, choose HEXA RF and open Acrylic Monstera Plant. Choose a wattage in the receiving editor. Both sheets open on HEXA RF with acrylic settings for that wattage. Repeat with HEXA RF as the preferred model and a wattage saved for the selected RF device. The editor skips the question. A missing or invalid value, another model or an unconfigured device always requires a choice. Cancel at either prompt to leave the document and wattage untouched.
5. Open Cardboard Deer Head or Acrylic Periodic Table on HEXA RF. The editor names the operations without matching presets before import. Continue to open those layers at 0% power and choose settings manually. Verify that Score Only and the assembly still work.

## Must not change

| Planned existing shared touchpoint | Caller — regression contract |
| --- | --- |
| `app/pages/Welcome.tsx`, add a menu key and content | `app/router.tsx` — preserve current platform-specific landing choice, Open/New, the model-specific starter, embedded FLUX 101 and retained Beamy state. |
| `app/components/dialogs/ElementPanel/ElementPanel.tsx`, enable catalog navigation for the canvas | `app/components/beambox/SvgEditor/SvgEditor.tsx` — ordinary icon selection, insertion, close/focus policy and the 3D icon flow keep their current behavior. |
| `app/components/dialogs/ElementPanel/ElementPanelContent.tsx`, optional canvas sections | `ElementPanel.tsx` — default to Icons. Search, categories, close, keyboard grid and phone sheet still work without visiting Templates. |
| Same content component | `app/widgets/ElementPicker/index.tsx` — the right-side generator browser remains icon-only and returns a shape key to its caller. |
| `helpers/fileImportHelper.ts`, add ID-only template request to its dispatch | `app/components/beambox/SvgEditor/SvgEditor.tsx` — an explicit Welcome open is consumed once, including ordinary file and example requests. |
| Same request dispatch | `app/actions/tabController.ts` — native tab IPC still imports one requested file after the target view opens. |
| Same helper, tab handoff | `app/pages/Welcome.tsx` — a file drop still opens the dropped file. |
| Same helper, tab handoff | `app/components/welcome/GridFileLocal.tsx` — opening a path from desktop recents keeps the existing recent-menu update behavior. |
| Same helper, tab handoff | `app/actions/beambox/svgeditor-function-wrapper.ts` — Open still honors the picker and tab limit. |
| Same helper, tab handoff | `helpers/api/cloudFile.ts` — a cloud open keeps its UUID and subsequent Save destination. |
| Same helper, tab handoff | `helpers/menubar/exampleFiles.ts` — the starter and File menu retain their per-model selection, download retry and existing names. |
| Same helper, tab handoff | `apps/app/src/main.ts` — an OS file-open request still opens a native editor tab for that path. |
| `app/components/beambox/SvgEditor/SvgEditor.tsx`, consume explicit gallery launch on fresh web entry | `app/pages/Beambox.tsx` — ordinary editor startup, explicit file handoff and reload recovery keep their precedence. Consume a gallery launch once after initialization. |
| `helpers/fileImportHelper.ts`, tab handoff | `apps/app/src/implementations/recentMenuUpdater.ts` — an existing desktop recent opened from Welcome still reaches another tab. |
| `interfaces/ILang.ts` and `app/lang/*.ts` | `app/lang/createI18n.ts` — existing menu and example labels resolve in all supported locales. |
| `helpers/menubar/exampleFiles.ts`, optional `{ workarea }` on `loadExampleFile` (built 2026-12-10) | `app/components/welcome/StartSection.tsx` — Open an Example still opens the preference model's starter in one activation. `helpers/menubar/AbstractMenu.ts` — File > Examples still resolves the file against the document's work area, keeps its retry and its names. `helpers/fileImportHelper.ts` — an `example` request still opens unchanged. Without the option nothing changes; with it, the work area changes only once the bytes have arrived. |
| `helpers/menubar/exampleFiles.ts`, the example address moved into an exported `getExampleFileUrl` (built 2026-12-11) | `loadExampleFile`, through `StartSection.tsx`, `AbstractMenu.ts`, `fileImportHelper.ts` and `openTemplate.ts` — downloads the same address as before: the bundled `examples/…` path on desktop, the FLUX S3 bucket on web; retry, names and work-area handling unchanged. `helpers/projectTemplates/exampleThumbnails.ts` — reads the same address for the preview. |
| `app/components/dialogs/ElementPanel/ElementPanelContent.tsx`, optional `sections` (built 2026-12-10) | `app/widgets/ElementPicker/index.tsx` passes none: no tabs, the existing DOM and snapshots unchanged. |
| `app/pages/Welcome.tsx` snapshots | `app/pages/__snapshots__/Welcome.spec.tsx.snap` gains the Templates menu item only. |
| `ProjectTemplates/TemplateCard.tsx`, `TemplateDetail.tsx`, `TemplateList.tsx` and `TemplateBrowser.tsx` (2026-12-12) | `EditorTemplates.tsx`, `WelcomeTemplates.tsx` and `MachineTemplates.tsx` keep their lists mounted. Each card opens the shared preview dialog. Back, close and Escape restore focus to the invoking card without scrolling. Only Show all navigates to the Templates tab from Recent Files. |
| `app/pages/Welcome.tsx`, Start / banners / machine templates by tab and audience (2026-12-11); no browser-copies notice on Templates (2026-12-12) | The web still lands on Recent Files once there is a draft or copies are kept (`useBrowserCopiesLanding`), and a tab picked this session still comes back; the desktop still lands on Recent Files; Help > FLUX 101 still opens its tab. `WelcomeNotice` (keep copies / restore a draft) still shows on Recent Files and My Cloud as before. |
| `helpers/projectTemplates/openTemplate.ts`, a `.bvg.gz` scene is inflated before its checksum (FLUX picks, 2026-12-11) | `openTemplateInCurrentTab` from Welcome, the drawer and a new tab — a `.bvg` or `.beam` scene and every machine example open exactly as before: same read, same checksum over the bytes, same work-area change and fresh named copy. |
| `helpers/projectTemplates/catalog.ts`, `CatalogView.sections` and the `unverified` status (FLUX picks) | `TemplateBrowser.tsx`, `TemplateList.tsx`, `resolveLaunchRequest` in `launch.ts`/`openTemplate.ts` — ungrouped approved templates still list under Project templates and machine examples under Machine examples; a draft is still neither listed nor resolved. |
| `apps/web/webpack.prod.js`, Workbox `exclude` (FLUX picks) | The web service worker precaches everything it did before (Workbox's defaults `\.map$` and `^manifest.*\.js$` are restated); only `assets/project-templates/**/*.bvg.gz` is left out. |
| `helpers/designTokens/colourLiteralAllowances.json`, the ProjectTemplates stylesheet's count 12 → 22 (FLUX picks colours, named once at the top of the file) | `colourLiterals.spec.ts` — every other file's allowance unchanged. |
| `interfaces/ILang.ts` `project_templates` and all 23 `app/lang/*.ts` | Existing keys and strings unchanged; new keys added in every locale. `formatOperations` with `' · '` (detail) still joins with the dot. |

For HEXA RF, `app/stores/canvas/canvasStore.ts` records the remembered device and document generation of a template choice. `app/contexts/CanvasContext.tsx` preserves that choice if discovery reports the remembered device after import. A different machine, a different work area or a replacement document restores normal device selection. No other canvas store fields or defaults change.

For web startup, evaluate an explicit gallery request alongside the existing pending-file handoff. A valid explicit request takes precedence over a draft suggestion, and a stale request never deletes a draft. As built, `SvgEditor.tsx` turns the address request into `window.importingFile` (`takeTemplateLaunchFromLocation`) right before the existing hand-off runs, so whatever decides on a draft suggestion at editor start can treat both the same way; the request never touches stored drafts.

The catalog supplies its own metadata, loading and UI. Reuse `getStarterExampleKey`, `getExampleLabel` and the ordinary scene reader as consumers. No changes are required to legacy source files, native File menus, machine dispatch or the generator dialogs. As built, the one change to an existing helper is the optional work area of `loadExampleFile`, listed above; the example files and the File menu are untouched.

## Design

### Choose a project

Welcome has a **Templates** tab beside the work-oriented destinations. In the standalone Elements drawer the first-level sections are **Icons**, **Templates**, and **My Assets** when shipped. Tabs appear only for delivered sections. On a phone the same sections sit above the list in its sheet. Scope icon search and category controls to Icons. The picker embedded by generators never renders these tabs.

```text
Templates                          Machine model [beamo v]
Project templates
[leaf preview] Leaf bookmark        120 × 30 mm
               3 mm plywood        Cut + Engrave
Machine examples
[badge preview] Example of beamo    [View example]
```

The card opens a centred dialog above the current list. Welcome, Recent Files and the Elements drawer use the same preview. Show artwork and project details side by side on a wide screen. Stack them on a narrow screen and keep the action reachable in short windows. Keep keyboard focus in the dialog. Back, close and Escape return focus to the same card while preserving the filter, expanded sections and scroll position. Show the actual reviewed design, including its engraving and any holes. The caption supplies the dimensions without relying on image scale.

```text
[Back]  Leaf bookmark
[finished bookmark preview]
Finished size        120 × 30 mm
Material             3 mm plywood
Machine model        beamo
Layers               Engrave · Cut
Check the material and layer settings before starting a job.
                                           [Open project]
```

1. First visit uses the current 2D document work area in the editor, or the preference model on Welcome. If unknown, prompt to choose. Offer the Beam Studio model list, including models without a current item, and allow a return to the actual document model. Browsing a different model never switches an open project's work area.
2. For legacy content show the starter returned for the selected model/platform/source. If the model differs from the current project, show **This project opens in the %s work area.** The Open action accepts that destination. Show no starter for unknown or unsupported source configurations. Use the starter mapping to exclude probes, printing tests and MOPA test swatches even when the base example map contains a path.
3. For new authored templates, Open project from Welcome creates a project in the web editor or a fresh desktop tab. From an editor always say Open in new tab. On web, launch a same-origin editor on the user's activation with an allowlisted catalog ID/variant. Consume the launch once and remove the launch parameter before enabling editing so existing exact-hash editor checks and Reload continue to work. On Electron use the tab handoff with the tab-count guard. Web examples opened from the drawer use a fresh tab with their allowed example key and matching model as well.
4. Initialize the fresh destination document to the selected work area before calling the example loader, which resolves filenames against the target document. Use the document-local work area contract in `app/svgedit/operations/changeWorkarea.ts` and `app/stores/documentStore.ts`. The originating canvas, global preference model and physical machine selection stay intact. For authored files validate bytes, revision and variant before setting project identity. If embedded work area and manifest disagree, show the load error. Keep ordinary importer compatibility prompts for the machine features that need them. After success initialize as a fresh, named local copy with no original path, remote UUID or cloud binding. Treat it like a newly opened example until edited.
5. Show the saved layers and settings in the normal editor. The gallery never starts a job. A user can still use the approved file as a design starting point with different stock, after reviewing its settings.

### Example previews

The legacy machine examples ship without a picture, so their preview is drawn from the example file itself (decision 6). The same picture serves the card and the detail (`app/components/ProjectTemplates/EntryPreview.tsx`); an authored template keeps its static, reviewed thumbnail and asks for nothing to be drawn.

1. **When.** A card asks for its picture once it scrolls within 120 px of the view (`IntersectionObserver`); the detail asks at once. Each example path is asked for once per session (`requestExampleThumbnail`); examples are read and drawn one at a time, in the order asked, and the drawing waits for an idle moment (`requestIdleCallback`, at most 1 s).
2. **How** (`helpers/projectTemplates/renderExampleThumbnail.ts`). The file is read from the address the example's Open uses (`getExampleFileUrl`). It is parsed apart from the editor and drawn as an `<img>` of an SVG data URL onto a canvas — an isolated document: nothing in it runs, it loads nothing external, its ids cannot collide with the canvas and the open document is never touched. Before drawing: scripts and `foreignObject` are removed; `use` elements that point at an `_image` preview symbol (its blob URL died with the session that saved it) point back at their vector symbol; `clip-path`, `filter` and `mask` references to ids the file does not hold (the editor's `scene_mask`, layer-colour filters) are dropped; a text with a PostScript name and no family is drawn in that family; every stroke is drawn as a hairline, as on the canvas. A first pass draws the whole work area at 1024 px on its long side to find the design (every non-transparent pixel); the design plus a 6% margin is then drawn again from the vectors at 112 px (the 56 px card frame at 2x) and 640 px (the detail) on the long side, so a hairline stays one pixel thin in both. PNG.
3. **Cache** (`helpers/projectTemplates/thumbnailCache.ts`, contract under Data contracts). IndexedDB, shared by all tabs on desktop and by the origin on web. One record per example path; it is shown at once on the next visit, then the file is read again and hashed: the same sha-256 keeps it, other bytes (an updated example on S3 or in a release) or a raised render version draw it again and replace the picture in place. Offline, a cached picture keeps showing.
4. **States.**

| State | Card frame (56 px, decorative) | Detail preview | When |
| --- | --- | --- | --- |
| Loading | File icon at half strength under a slow, soft light sweep (no motion with reduced motion) | The same, with **Loading preview…**, `aria-busy` | Not drawn yet, being read or drawn |
| Ready | The picture, fading in over 0.24 s (no fade with reduced motion) | The larger picture, alt text = project title | Drawn this session or cached |
| Failed | File icon, still | File icon and **Preview unavailable** | File unreadable with nothing cached, not an SVG drawing, draws nothing, or the picture itself fails to load |

The card's **View example** label and the detail's Open action are the same in every state: a preview that is loading or failed never blocks opening the example. Opening an example does not refresh its picture; the picture is always of the file as shipped, not of a user's edits.

### Launch content brief

| Proposed item | Deliverable for content design | Release evidence |
| --- | --- | --- |
| Leaf bookmark | 120 × 30 mm rounded outline and engraved leaf motif, flat 3 mm plywood. No separate text font needed. | One named variant per tested model, cut separates cleanly, engraving visible, one closed cut boundary, preview matches finished sample. |
| Geometric gift tag | 70 × 40 mm outline, internal 4 mm hanging hole and geometric engraving on 3 mm plywood. | Outer/hole paths cut once each, hole opens, artwork is editable, no duplicate path or hidden job layer. |

Target beamo and Beambox II first. The dimensions and stock specify the design brief. Each physical result still needs verification. QA and content design supply measured results, module and approved parameters per model. Published variants may be fewer than four. Use project-native geometry, independent named engraving and cutting layers, and a tested execution order. No universal power/speed promise.

### FLUX picks

The first authored content comes from FLUX's own Design Market files rather than new artwork (decision 7). Of 187 products, each was measured and evaluated per machine; on a smaller bed a product qualifies when its largest piece fits, and its pieces are then laid out again over as many sheets as needed (3 mm margin and gap, 90° rotation). The picks were scored (appeal 45%, ease 25%, file completeness 30%, with penalties for many sheets, no photo, untested materials and year-specific artwork) and 30 chosen per model across fixed group quotas, plus the top three of each season. A second round (decision 10) added, after those, every cut-and-assemble or layered-art product whose file quality is good or ok and that the machine can make, best score first. The result: 114 projects in 696 per-machine variants — beamo 79, beamo II 89, Ador 83, Beambox 105, Beambox Pro 113, Beambox II 113, HEXA 114, of which the off-season ones are hidden on any one day.

1. **Files.** One multi-canvas scene per model and project (`docs/prd/multi-canvas.md`, data version 1): one canvas per sheet, named in English, sentence case, for the part it holds ("Brush box", "Lid (acrylic)", "Layer 2 (3 mm)"), with " · 2/3" added when one board is split across sheets, and a bare "1/2" when the whole project is one design spread over sheets. The source boards' own names (Chinese, Illustrator artboards such as "未命名-1 已復原-03", file names such as "boxes_01" or "Lesson3-4fin") were replaced in all 226 multi-canvas scenes on 2026-12-12, with the checksums updated to match; the FLUX picks tool must emit the same names, or regenerating brings the old ones back. Layers Engrave, Score and Cut per canvas, Engrave first in execution order, with the same three names on every canvas: off the first canvas a layer's title is its logical name `Cut@@<canvas id>` and the group carries `data-layer-verbal-name="Cut"` (`app/svgedit/layer/layerNames.ts`). Until 2026-12-12 the layers were numbered by canvas ("Cut 8" on the eighth), which the layer list showed as is; the 411 multi-canvas scenes and the variants' `layers` lists in `fluxPicks.ts` were changed that day. Power and speed come from the material presets of `app/constants/presets.ts` for that model (beamo II plywood presets, Ador's 20 W module, the 1064 nm module for metal); rubber and fabric use cut values that need a material test. Path data is rounded to 0.1 scene unit (0.01 mm) and the file gzipped (`.bvg.gz`); embedded photos over 300 KB are re-encoded as JPEG. `data-workarea` is the variant's model.
2. **Groups.** In this order: In season, Quick start, Layered art, Decorations, Lamps and lights, Home and storage, Toys and games, Accessories, Learning. A product takes its rater's group, except: a seasonal product whose occasion has no window (weddings, birthdays) goes to Decorations; a lamp (燈 / lamp / light in its title, from Decorations or Home and storage) goes to Lamps and lights; any other layered-art product goes to Layered art. Learning, Quick start and Accessories keep their products. A section of 13 or more shows 10 cards and Show all. A seasonal pick is listed only inside its window (`seasons.ts`: Lunar New Year 1 Jan–20 Feb, Valentine's Day 25 Jan–14 Feb, Mother's Day 10 Apr–14 May, Summer Jun–Aug, Halloween 20 Sep–31 Oct, Thanksgiving November, Christmas 15 Nov–31 Dec), and the In-season heading names the seasons shown. Within a group, entries follow the variant's `rank`. Ungrouped templates (the future QA pilot) stay under Project templates.
3. **Cards.** Grouped templates are photo cards: 4:3 photo (`object-fit: cover`), sheet badge when more than one, title, pitch, and the summary `N sheets · stock[, other stocks] · operations`, which is also the button's accessible description. Hover lifts the card with the bright `#4096ff` edge, as the row cards do.
4. **Detail.** For `sizeOf: 'largest-part'` the facts are Sheets (with the bed size when more than one) and Largest piece instead of Finished size; Layers lists each operation once in execution order. A multi-sheet one says it opens as N canvases. No variant carries a caution about its settings (decision 7).
5. **Photos.** The Design Market listing photo; 640 × 480 JPEG under 95 KB. Seventeen picks show a lifestyle photo drawn with an image model from their cut files instead (decision 8): four whose listing photo was replaced, and the thirteen that had no usable photo, so that no card shows a vector rendering or flat sheets any more. Those thirteen are the projects whose listing photo cannot be used (a drinks brand's bottles, a presenter's portrait), whose listing is no longer public, or whose stored rendering was empty, faint or a flat vector drawing. One listing photo (a third-party ad) is never used.
6. **Generation.** `fluxPicks.ts`, the scenes, thumbnails and the en/zh-TW `items`/`pitches` are written by the FLUX picks tool kept with the content work (`flux-tools/build_catalog.py`, outside this repository) from the evaluation and selection data. Edit the selection there and regenerate; do not edit `fluxPicks.ts` by hand.

### HEXA RF (2026-12-17)

`helpers/projectTemplates/catalog.ts` derives an unverified `hexa-rf` variant for each Beambox II FLUX pick. The 113 variants share the original scene, checksum, layout and artwork. Launch requests still carry IDs only. The starter example remains separate.

The receiving editor uses `helpers/device/deviceStore.ts` for available wattages and the selected machine’s saved setting. An explicit choice applies to this tab only. After checksum validation, `helpers/projectTemplates/hexaRf.ts` resolves each layer by its own preset key against `app/constants/presets.ts` for the chosen wattage, including secondary materials on other sheets. Layers without a matching preset (including Score and unkeyed paper layers) require a warning and remain at zero power until configured. No additional scene assets ship.

### States, accessibility and bilingual copy

| English | Traditional Chinese |
| --- | --- |
| Elements / Icons / Templates / My Assets | 元素／圖示／範本／我的素材 |
| Project templates / Machine examples / Machine example | 專案範本／機型範例／機型範例 |
| Machine model / Choose a machine model / Choose another model | 機型／選擇機型／選擇其他機型 |
| Leaf bookmark / Geometric gift tag | 葉紋書籤／幾何吊牌 |
| Finished size / Material / Layers | 成品尺寸／材質／圖層 |
| 3 mm plywood / Engrave / Cut / Cut + Engrave | 3 mm 合板／雕刻／切割／切割與雕刻 |
| View example / Open example / Open project / Open in new tab | 查看範例／開啟範例／開啟專案／在新分頁開啟 |
| Check the material and layer settings before starting a job. | 開始工作前，請確認材質與圖層參數。 |
| No project templates for %s yet. / This project opens in the %s work area. | 目前沒有適用於 %s 的專案範本。／此專案將在 %s 的工作範圍中開啟。 |
| Loading projects… / Opening project… / Loading preview… | 正在載入專案⋯／正在開啟專案⋯／正在載入預覽… |
| Preview unavailable / This project isn't available offline yet. | 無法顯示預覽／此專案尚無法離線開啟。 |
| Couldn't open this project. / Allow a new tab to open this project. | 無法開啟此專案。／請允許開啟新分頁以開啟此專案。 |
| Tab count limit reached / Example of beamo | 已達開啟分頁上限／beamo 範例 |
| Back / Retry / Close | 返回／重試／關閉 |

Localize existing example names via `helpers/menubar/exampleLabels.ts`. Give each card one focusable button named for the project, with size, stock and type as its description. Decorative previews have empty alt text when the card supplies the same information. Tabs support arrows/Home/End, buttons Enter/Space. On drill-down, focus the title. Esc returns to the list before closing the drawer. Announce loading and completion once. Keep Back active on failure. Wrap action rows at 375 px, keep primary action visible above the phone safe area and retain focus when rotating the tablet.

Loading shows reserved rows. A legacy example's preview is drawn from its file, with the loading and failed states of Example previews; until then, or if it cannot be drawn, the card shows its name and a generic file icon. A failed load retains the selected item and offers Retry. A signed-out or disconnected user sees the full locally eligible catalog. In an inner-engraving canvas omit Templates. Welcome can still start a separate 2D project. Marketplace links and generator shortcuts stay at their existing entries to keep this list about whole projects.

## Data contracts

| Manifest field (proposed) | Authoring/publishing rule |
| --- | --- |
| id, revision, kind | Stable item ID, integer content revision, machine example or authored template. Existing example entries reference an allowlisted example key. |
| titleKey, thumbnail, summaryKey | Localized title, static preview and concise description, with the same ID on both surfaces. No HTML or arbitrary launch URLs. |
| widthMm, heightMm, stock, thicknessMm, operations | Finished geometry bounds in mm, stock key and thickness, ordered layer operations. Required for an authored variant. Omit unknown values on legacy examples. |
| variants | Explicit work area/model, module, scene asset, content checksum, layer-role mapping and reviewed settings for that combination. Publish only approved combinations. |
| content record | Maintainer, artwork provenance/reuse permission, sample and QA sign-off tied to the scene checksum, stock and module. Internal sign-off stays out of the customer UI. |
| launch request | Item ID + revision + variant ID, or eligible existing example key. Destination resolves local manifest again. Unknown/retired requests fail closed with Back. |
| FLUX picks fields (built 2026-12-11) | `group` (one of `templateGroups`: seasonal, quick_start, layered_art, decor_light, lighting, home_storage, toys_games, accessories, learning — the order of the sections), `season` (required when the group is seasonal), `pitchKey` (`project_templates.pitches`), `otherStocks`, `sizeOf: 'largest-part'` (width/height are the largest piece); per variant `rank`, `sheets` (positive integer, one canvas each) and `status: 'unverified'` (listed and opened while `SHOW_UNVERIFIED_TEMPLATES` is true, skips the sign-off checks; checksum, bundled-only and operation checks still apply). |
| `.bvg.gz` scene | A gzip of the BVG text. `checksum` is sha-256 of the inflated scene, so it holds whether the browser receives the gzip or a server inflated it; the reader inflates only bytes that start with the gzip magic. The publication check reads it inflated. |
| example preview cache (built 2026-12-11) | IndexedDB database `beam-studio-example-thumbnails`, store `thumbnails`, key = example path (`examples/badge.bvg`; models sharing a file share its record). Value `{ card: Blob, detail: Blob, checksum, renderVersion, usedAt }`: PNGs at 112 and 640 px on the long side, sha-256 (hex) of the example bytes they were drawn from, `THUMBNAIL_RENDER_VERSION` of the renderer, last time shown (ms). A record is used only when its render version is current, and kept only while the file's checksum matches. At most 16 records, least recently shown evicted first; a record over 1 MiB is not stored. Derived data only: no user content, safe to delete at any time. |

Bundle authored vector scenes without external fonts/images, scripts, cloud references, machine IDs or saved task state. Each user project contains its geometry and settings and can outlive its template version. Never update users' copies from the catalog.

### Receiving tab during an open (2026-12-13)

`helpers/projectTemplates/openTemplate.ts` captures the receiving document revision supplied by `app/svgedit/currentFileManager.ts`. Both this path and machine examples in `helpers/menubar/exampleFiles.ts` use `helpers/file/applyProject.ts`. A later edit, open, or save while loading assets (including Retry) invalidates that authorization. Ask again for new unsaved changes, or cancel automatically if a clean replacement is already open. Retry against the same revision without repeating the prompt. When either scene reader returns false, undo the provisional work area and preserve the previous file identity. A missing optional assembly chunk must still mark Score layers in BVG templates. Existing successful opens still create a fresh local copy.

## Performance / packaging

Use the shared assets copy already configured in `apps/app/webpack.config.js` and `apps/web/webpack.config.js` for the pilot. Load only manifest and visible card thumbnails when browsing, and one scene on Open. Budget 2 MiB for the pilot’s compressed scenes and thumbnails combined, with 100 KiB per thumbnail. Check actual build outputs and web precache impact (`apps/web/webpack.prod.js`). Desktop assets ship in the release. A web install can use available cached assets. First-time web access requires the app and catalog bytes. Legacy web examples retain their existing download path. A machine example's preview reads that same file once per session (a desktop file read, or a web download the browser can usually serve from its cache) and draws it at most once per file version: in Jest's DOM, preparing the eight starter files takes 0.4–17 ms each and serialising them for the three draws 0.3–26 ms, and finding the design on a 1024 × 683 scan about 1 ms; the image decoding and drawing itself is measured only in a browser. The cache holds about 8 records of tens of KiB.

FLUX picks, measured 2026-12-11 after the second round: 696 scenes, 54.8 MB gzipped (4.2 MB for beamo up to 10.0 MB for HEXA; largest single file 1.55 MB, the 24-drawer advent calendar's engraving); 114 thumbnails, 3.54 MB (2.75 MB before the 13 lifestyle photos of decision 8). The desktop release grows by about 58.3 MB (the first round alone was 19.5 MB). On the web the thumbnails are precached and the scenes are not (`apps/web/webpack.prod.js` excludes `assets/project-templates/**/*.bvg.gz`): a scene is downloaded when it is opened. This is far over the pilot's 2 MiB budget above; decision 9.

## Rollout (PR plan)

1. Welcome gallery for existing model starters with preview cards and accurate **Machine example** labeling. Ship without waiting for material validation. Keep the existing starter card.
2. Ship the first approved authored variant, shared detail view, independent project launch and Elements entry together. Prove copy/save/undo isolation before enabling the drawer entry.
3. Add the second subject and qualified machine variants in content-only revisions. Collect observed first-project completion time and where users stop in a moderated trial before committing to a larger catalog.

## Open decisions

1. **Content capacity.** Fund two pilot subjects on beamo/Beambox II, or commission the audit's 20–30 at once. Recommend two, adding only combinations with signed-off samples. A late expansion affects localization, previews, physical tests and release size. Still open: engineering built a catalog that takes any number of variants as data; no subject is funded or drawn yet.
2. **Publication owner.** Give FLUX content design responsibility for the manifest and require machine QA sign-off per variant, or give one team both duties. Recommend named content and QA owners. Delaying assignment leaves no one accountable for retesting revised stock or files. Still open: the manifest records a maintainer and a QA sign-off per variant, but who fills them is not decided.
3. ~~**Where a web launch request travels.**~~ Built 2026-12-10; the product owner has not confirmed it yet. In the editor hash (`#/studio/beambox?template-example=…&template-workarea=…`, or `template-id`/`template-revision`/`template-variant`), taken and removed with `history.replaceState` when the editor starts, before any exact-hash check runs. Not in the page query: the web service worker precaches the bare page URL only, so a query string would break an offline launch.
4. ~~**Geometry mismatch in the publication check.**~~ Built 2026-12-10; the product owner has not confirmed it yet. The check compares the card's finished size with QA's measured sample (±0.5 mm) and requires a layer for every operation on the card. Reading bounds out of the scene itself is left to QA's card/detail/canvas comparison in P4.1.
5. ~~**Desktop tab limit.**~~ Built 2026-12-10; the product owner has not confirmed it yet. The detail view says "Tab count limit reached" in place, instead of the generic alert `checkTabCount` raises, and keeps the detail open.
6. ~~**Where machine example previews come from.**~~ Decided and built 2026-12-11; the product owner has not confirmed it yet. The owner suggested rendering and caching an example's thumbnail once it has been opened. Built instead: the card draws the example from its own file, off-screen, without opening it, and caches the picture (Example previews). Every card has a picture on the first visit instead of only after each example has been opened once; a picture taken from the canvas after opening would race with the user's first edits and would show the editor's view rather than the file. The capture after open was not added on top: there is one example per model, so the off-screen drawing already costs one file read per model.

7. ~~**List FLUX picks before QA has cut them.**~~ Decided by the product owner 2026-12-11 ("integrate them into the Beam Studio templates first"). The picks ship with `status: 'unverified'`. `SHOW_UNVERIFIED_TEMPLATES` in `catalog.ts` turns them all off for a release without touching the data. A variant becomes `approved` only with a sign-off, as before. Decision 1 stays open for the QA-cut pilot. Amended by the product owner 2026-12-12: the picks are files FLUX made and their settings are tested ones, so the amber notes in the list and the detail and "Check the material and layer settings" are gone, with their strings; `unverified` now only means no sign-off record in the catalog.
8. ~~**Lifestyle photos for 17 picks.**~~ Decided by the product owner 2026-12-11: the earrings (the 77 cut-out charms), the puppy jigsaw and the tree-of-life coasters got new lifestyle photos drawn from their cut files, and later that day the Valentine heart puzzle with its filigree box (情人節心型拼圖). Later still, the owner asked for daylight lifestyle photos for every pick that showed only a vector rendering or its cut sheets, so that none does: botanical hoops, grabber arm, carved heart box, cow coaster holder, garden plant markers, lattice night light, mask ear savers, mix-and-match clock, moonlit snow village, six-bottle carrier, swinging tree card, Valentine's heart puzzle and wedding paper-cut set. Those 13 were art-directed by an image model (gpt-6.2-astra at xhigh, its imagegen tool) from each file's sheets, rendered large, in the style of the first four. Soft window daylight, the finished object assembled and in use, no faces, logos or labels; lettering only where the file has it, spelled as there. The two listing photos still public (the grabber arm's presenter, the carrier's branded bottles) guided the assembled shape only; the other 11 listings are no longer public. At least two candidates were drawn for each (32 in all) and the one closest to the file and clearest at card size was chosen. Some fine openings differ from the cut file; they illustrate, the detail's facts describe. The FLUX picks tool writes the thumbnails, so it must keep all 17 photos when it regenerates.
9. **Bundle size.** 58.3 MB for the picks on desktop, 3.54 MB of thumbnails precached on web. Recommend keeping it bundled for offline desktop use and revisiting once usage shows which picks are opened; the alternative is downloading scenes from the FLUX CDN on Open, as web examples already are. Still open.
10. ~~**Which products beyond the Welcome 30.**~~ Decided by the product owner 2026-12-11: every cut-and-assemble (切割組裝) and layered-art (多層疊圖) product whose file was rated good or ok, on every machine that can make it, categorised into the groups above (Layered art and Lamps and lights were added for them; Decor and lighting became Decorations). Left out, with the reason: products that need the Ador printer and have no laser file (7), a 2023 calendar, a protective cover for the Lazervida machine, one with an artist's tour name, and three whose printed artwork is what makes them while the laser file has only the outlines (the corner-shop outlet cover, the mini cat laptop, the retro birthday music box).

## Risks & follow-ups

No cut, stock, module compatibility, content rights, staffing or live example URL was verified for the proposed items. A store integration would separately need catalog/search, entitlement verification, licensed download and revocation from Design Market. There is no such dependency in this release. If trial participants need a size or name field before opening the file, route that evidence to the beginner generator brief.

The FLUX picks' settings are FLUX's tested ones (decision 7, 2026-12-12); a beginner on a different stock than the listed one may still need to adjust them, as with any project. HEXA RF shares the Beambox II drawings. Promark, Miro UV and Lazervida still have no picks.

## Implementation status (2026-12-11)

| Item | State | Where |
| --- | --- | --- |
| Catalog: machine examples from `getStarterExampleKey`, authored variants by model, launch request resolution that fails closed | Built | `helpers/projectTemplates/catalog.ts`, `catalog.spec.ts` |
| Publication check (draft, missing thumbnail/source, duplicate id, unsupported operation, size mismatch, changed bytes, no sign-off, external references) | Built; runs on the shipped catalog in `catalog.spec.ts` | `helpers/projectTemplates/validateCatalog.ts`, `validateCatalog.spec.ts` |
| Welcome > Templates (after My Cloud), model filter, cards, detail, Open example | Built | `app/components/ProjectTemplates/`, `TemplateBrowser.spec.tsx`, `entryPoints.spec.tsx`, `app/pages/Welcome.spec.tsx` |
| Elements > Icons / Templates tabs on the canvas drawer and the phone sheet; none in the generators' picker or an inner engraving document | Built | `ElementPanel/SectionTabs.tsx`, `ElementPanelContent.spec.tsx`, `ElementPanel.spec.tsx`, `SectionTabs.spec.tsx`, `widgets/ElementPicker/index.spec.tsx` |
| Launch: Welcome hand-off (web same tab, desktop new tab), editor → new desktop tab with tab-count guard, editor → new browser tab with blocked-tab message, double-activation guard | Built | `helpers/projectTemplates/launch.ts`, `launch.spec.ts` |
| Destination: resolve again, set the selected work area once the bytes are in, fresh named copy without path or cloud link; authored scenes checked against their checksum | Built | `helpers/projectTemplates/openTemplate.ts`, `openTemplate.spec.ts`, `helpers/menubar/exampleFiles.spec.ts`, `helpers/fileImportHelper.spec.ts` |
| Machine example previews: drawn off-screen from the example file when a card comes into view, cropped to the design, cached by path and file checksum in IndexedDB; loading, ready and failed states shared by card and detail | Built 2026-12-11 | `helpers/projectTemplates/renderExampleThumbnail.ts`, `thumbnailCache.ts`, `exampleThumbnails.ts` and their specs, `app/components/ProjectTemplates/EntryPreview.tsx`, `TemplateBrowser.spec.tsx` |
| Leaf bookmark and Geometric gift tag artwork, thumbnails, `project_templates.items` titles, QA sign-offs | Not built: needs artwork rights and a physical test per model/material | add entries to `projectTemplates` in `catalog.ts` and files to `packages/core/src/web/assets/assets/project-templates/` |
| FLUX picks: 114 projects for beamo, beamo II, Ador, Beambox, Beambox Pro, Beambox II and HEXA as unverified multi-canvas scenes; nine grouped sections with Show all, in-season row, photo cards, sheets/largest-piece detail, gz scenes, precache exclusion | Built 2026-12-11 on `simon-welcome-templates` | `helpers/projectTemplates/fluxPicks.ts`, `seasons.ts`, `catalog.ts`, `text.ts`, `openTemplate.ts`, `assets.ts` and their specs; `app/components/ProjectTemplates/TemplateList.tsx`, `TemplateCard.tsx`, `TemplateDetail.tsx`, `ProjectTemplates.module.scss`, `TemplateBrowser.spec.tsx` |
| Welcome > Recent Files: **Templates for <model>** — the first four projects for the preference model (the model set when the machine was added, `InitializeMachine/.../finishWithDevice.ts`) under the user's files, once Start is no longer shown (a machine has been added); a card previews the project in a dialog over Recent Files; **Show all N** opens the tab. Start shows only to someone with no machine and no files; Start and promotions are gone from every other tab | Built 2026-12-11 | `app/components/welcome/MachineTemplates.tsx`, `useWelcomeAudience.ts` and their specs; `app/pages/Welcome.tsx`, `Welcome.spec.tsx`; `TemplateCard.tsx`, `TemplateDetail.tsx`, `TemplateBrowser.spec.tsx` |
| Reserved loading rows, "This project isn't available offline yet." | Not built: the catalog is bundled and synchronous, so nothing loads; machine examples keep their existing download path and retry alert | — |
| Moderated trial (rollout step 3) | Not built: product research | — |

Acceptance criteria that need the authored pilot (P1.1–P1.3, P2.1–P2.2 as written, P4.1) can only be checked once a variant ships; their machine-example counterparts (P1.4, P2.3–P2.4, P3, P4.2–P4.3 through the check) are covered by the specs above.

## Test plan

| Criteria | Verification |
| --- | --- |
| P1 | Compare legacy starter from Welcome card, gallery and menu. Compare every new variant with its signed-off dimensions, layers and stock. Save/edit/reopen twice. |
| P2 | Modified local and cloud-bound originals, new/blocked/max tabs, double activation, read failure, canceled mode switch, ordinary Elements insert and embedded keychain/stamp picker. Compare original identity, selection and undo stack. |
| P3 | No connected device, skipped setup, model changed mid-read, unsupported model/Promark source, published/unpublished variants, cold and warm offline web, offline desktop. Check keyboard and screen-reader navigation at 375/768/1440 px in en/zh-TW. |
| P1.5 (example previews) | Unit: `renderExampleThumbnail.spec.ts` (preparation of every shipped starter file, crop and sizes), `exampleThumbnails.spec.ts` (once per session, one at a time, cache hit, changed bytes, older renderer, offline with and without a cached picture, undrawable file), `thumbnailCache.spec.ts` (bound and eviction), `TemplateBrowser.spec.tsx` (card and detail in each state, broken image). In a browser, on desktop and web: each model's starter picture against the opened example (design, crop, text font, raster images of Beambox II, HEXA RF and Promark), the time to the first picture with an empty cache, the sweep with and without reduced motion, a second visit and a reload served from the cache, web offline with and without a cached picture. |
| P5 (FLUX picks) | Unit: `catalog.spec.ts` (sections, order, seasons, unverified listed and resolved; every shipped scene has its model's work area and one canvas per sheet; the shipped catalog passes the publication check), `seasons.spec.ts`, `validateCatalog.spec.ts`, `openTemplate.spec.ts` (gzip inflated then checked, already inflated, corrupt, changed), `TemplateBrowser.spec.tsx` (photo card, badge, pitch, detail facts and notes; a section of 13 shows 10 and Show all, which stays open through a detail and Back). In a browser: Welcome > Templates on beamo, Ador and HEXA in en and zh-TW at 1440 and 375 px; open a one-sheet and a multi-sheet pick and check work area, canvases, layer order and presets. Physical: none yet (decision 7). |
| P4 | Build fixtures with ambiguous model, missing artwork, bad checksum and incorrect bounds. Retest physical samples per revision. Open an earlier saved user copy after removing its source from the new catalog. |

HEXA RF coverage includes catalog and launch round trips, multi-sheet preset conversion, missing presets and cancellation in the project template tests. Verify scenarios 4 and 5 on desktop and web.
