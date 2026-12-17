# PCB Prototype

| Field | Value |
|---|---|
| Status | Three software stages implemented for local engineering review. Machine release pending. |
| Author | Codex with Astra engineering and independent EE reviewers |
| Created | 2026-12-16 |
| Target product | Beam Studio Web and Desktop, Promark UV and MOPA |
| Owner area | Editor, CAM and device integration |
| Related code | `packages/core/src/web/app/components/dialogs/PcbPrototype/`, `apps/app/src/node/menu/fileMenu.ts` |
| External references | [Opulo ViaGrid blank files](https://github.com/opulo-inc/viagrid/tree/56446a26878bbabb969bfab47fdfe811b1e40569/VIAGRID%20BLANK%20FILES) · [CERN OHL-W v2](https://github.com/opulo-inc/viagrid/blob/56446a26878bbabb969bfab47fdfe811b1e40569/LICENSE) |

## Summary

A dedicated File menu command opens one local CAM project containing the files, board frame, removal geometry, stock, drill decisions, fixture fit and review. A selected operation can be added to an eligible drawing. A portable ZIP carries all decisions with an explicit engineering-review status.

## Background and current state

The drawing importer in `app/actions/beambox/svgeditor-function-wrapper.ts` normally handles one file. The existing ZIP route also opens diagnostic reports. Manufacturing data requires multiple files at a shared origin. Resizing each layer independently changes the circuit. Tests of a deliberately shifted drill file exposed why a good fixture fit alone cannot validate a board.

## Goals and non-goals

- Support a designer preparing single or double-sided prototype artwork without writing a schematic editor.
- Make removal, existing foil, plating decisions and registration errors inspectable before handoff.
- Preserve the current document. Never send a job from PCB Prototype. Leave physical recipes, calibration, process authorization, electrical tests and machine start to qualified systems and operators.
- A UV proposal is a compensated engineering drawing. The actionable hole schedule uses external work at nominal size until process qualification. A drilled hole alone has no guaranteed electrical connection.

## Scenarios

1. A junior EE opens a manufacturing ZIP, checks layers, selects a single face and makes a copper removal drawing.
2. A senior EE evaluates a pre-plated blank, selects a flip, checks a three-point fit, and reviews both faces.
3. A lead routes a mix of pre-existing, external, excluded and proposed UV holes, checks both faces and hands off one traceable revision.

## Acceptance criteria

### A. Import and copper

1. In File → New PCB Prototype… select Try sample board, or drop a ZIP onto the editor. Expect a 36 × 24 mm chamfered board, five files and ten hole centers. The drawing underneath stays untouched. A standalone project may also be reopened with File → Open.
2. For a top-only set supply the sample top and outline. Confirm no holes in Holes. Expect no alignment step. For a bottom file, explicitly select the fixture direction.
3. Select Isolation, vary band width, use the two-corner protection tool or edit a rectangle in mm. Compare Source, Copper left and Removal, then undo. A rectangle that connects two isolated pads blocks output. A mechanical hole gets an actual foil opening even in isolation mode.
4. Ambiguous files require mapping. A drill file cannot be hidden as a reference. Reject open boundaries, contradictory origins, inner layers, unsupported negative file polarity, unsupported macro or drill syntax and missing job files. Report the offending file. Ordered clear exposures remain supported. Use Excellon for drills.

### B. Stock and registration

1. Select Sensor example in Board setup. Expect eight existing plated holes and two external mechanical holes. Selecting an incompatible template blocks approval. ZIP blank cutouts must contain no design material. CSV templates describe rectangular blanks. The Sensor panel is a synthetic test fixture.
2. For a real ViaGrid Standard design import the matching local 6034 or 9055 EAGLE file linked in the inspector. Check revision hash, dimensions, centers, diameters, intent and annuli. Inspect unused plated sites against retained copper on **both** faces. Suppress redrilling and protect bore and ring.
3. For drawings only select Assume ideal flip. For a measured fit choose three non-collinear references and enter fixture readings or import a CSV. Given a 36 mm board starting at X=0, left/right flip maps X=4 to X=32 once. Measured centers shifted by +3 mm should place this point at X=35. Show shift, angle and maximum residual. The review frame matches both removal SVGs, including translations. Reject wrong orientation, collinearity, excessive residuals and field overflow.
4. Changing an origin, board, lens, source or flip, or reopening a project, invalidates the prior fit and approval. Never infer automatic machine alignment from a nominal choice.

### C. Drilling and release

1. Use the plain sample. Assign the eight PTHs a connection method as a group, then inspect an individual exception. A changed intent or exclusion requires a reason. Unassigned intent, duplicates, overlapping swept slots and short annular margins block handoff. Excluding a duplicate requires an explicit explanation. Check that a +1.50 mm drill X offset reports eight PTH failures on each copper side.
2. On UV choose a circular proposal and enter +0.08 mm diameter correction on the 0.80 mm group. Review must show Ø0.880 mm and the chosen electrical method. Switching to MOPA removes UV proposals. Slots stay external. Inspection checks the larger of the nominal and proposal diameters.
3. Confirm review and export the ZIP. Compare the two removal SVGs, all decisions, external schedule, manifest and project with the standalone files. All digests must verify. Existing and excluded holes must never appear in the external schedule. A proposed UV hole appears once there at its original nominal diameter as an alternative. Use only one route per ID. For Sensor stock expect two external rows.
4. Make an edit. Prior approval expires. Review handoff notes again if present. Reopening a project preserves sources and edits, requests fresh registration and generates a new snapshot ID.
5. In a compatible Desktop Promark document, confirm Add to canvas. Expect one registered 1:1 compound path, a new layer and one undo step. A blocked check, incompatible machine, unavailable UV feature, nominal reverse face, rotary mode or work-area mismatch must prevent this action. Verify manually on the target desktop before deployment.

### D. Workspace and visual acceptance

1. Use a compact import dialog for an empty project. Offer local files, a sample board and reopening a saved project. Clearly indicate file drag, processing and errors.
2. At 1440 × 930, 1280 × 800 and 1024 × 680, keep project operations in the title bar, the numbered workflow on the left, the board in the center and the step inspector on the right. The active step, side, view mode, open check count and next action remain identifiable while editing. The five sample files fit in the compact rail at 1024 × 680. Keep file extensions visible. Narrower windows may move the workflow above the canvas.
3. Align the three workspace headers. Preserve Beam Studio theme colors, system typography, focus rings and Ant Design controls outside the dedicated dark preview. Check English and Traditional Chinese. Color is supplemental to labels and counts. Stage tools must remain accessible when a caption collapses.
4. Confirm a change made from the inspector can be undone and redone from the title bar. Use the issue list to jump to the affected field. After confirmation, the fixed footer offers Export handoff ZIP. Verify that the external schedule explicitly includes nominal alternatives to UV proposals, while the hole totals distinguish actual route selections.

## Must not change

Core paths below are relative to `packages/core/src/web`. The editor and popup use the existing Ant Design dialog, theme roles and control sizing. No shared canvas attributes, installed dependencies or device protocols change.

| Shared file | Caller and preserved behavior |
|---|---|
| `app/components/beambox/TopBar/useMenuData.ts` | Web top bar and Find menu snapshot — retain other command IDs, enabled states and shortcuts. Open and Import stay adjacent. |
| `app/components/beambox/TopBar/useMenuData.fileMenu.spec.ts` | Core Jest — keep the existing Open, Import, Welcome and Work Manager expectations. |
| `app/actions/beambox/menuActions.ts` | `helpers/menubar/AbstractMenu.ts` — dispatch all existing actions unchanged. Load the new dialog only on demand. |
| `app/actions/beambox/svg-editor.ts` | Editor file input and work area drop — retain ordinary artwork handling, selection, input reset and clearing the drag outline. |
| `app/actions/beambox/svgeditor-function-wrapper.ts` | Open and Import menu actions — preserve tab and cancellation checks, additive drawing import, existing ZIP diagnostics, and current canvas mode. |
| `app/pages/Welcome.tsx` | Welcome drop target — ordinary files still open via `setFileInAnotherTab`. Keep recent files, login and template flows unchanged. |
| `app/lang/en.ts` | English web and native File menus — preserve every existing label. |
| `app/lang/zh-tw.ts` | Traditional Chinese menus — preserve every existing label. |
| `helpers/designTokens/colourLiteralAllowances.json` | Core colour checks — keep per-file limits for the fixed board artwork, layer swatches, CAD viewport and exported document paint. |
| `helpers/svg-editor-helper.ts` | `transfer/index.ts` checks the initialized editor identity and attached canvas before adding a layer. `notifySVGEditorAttached` and `waitForSVGEditor` retain their existing readiness and delivery rules. |
| `interfaces/ILang.ts` | All locale objects — additional optional field with English menu fallback. |
| `apps/app/src/node/menu/fileMenu.ts` | Electron native menu builder — preserve existing accelerators, enabled states and callbacks. |
| `apps/app/src/node/menu/fileMenu.spec.ts` | Electron Jest — retain native menu ordering and accelerator coverage. |

## Design

- `entry.ts` recognizes PCB sets before the host consumes the first file. ZIP names are inspected without extracting an unrelated archive. `show.tsx` mounts one independent, lazy-loaded dialog. Changes to the PCB plan do not mutate the underlying drawing.
- `reader/` handles a bounded Gerber RS-274X/X2 subset, Job metadata and Excellon. It supports flashes, strokes, regions, multi-quadrant arcs, clear/dark operations, supported macros, step-repeat and straight routed slots. Reject unsupported constructs visibly. A reference layer never becomes a copper mask by accident.
- `geometry/` uses integer polygon clipping on a 1 nm computational grid. This is numerical resolution. There is no claim of physical precision. Subtract target copper and protection from board material. Isolation intersects the clearable foil with the expanded copper band and mechanical-hole openings. Bridge checks compare source islands with connected retained material. Netlist and continuity remain external checks.
- `alignment/` computes a single reflection, rotation and translation with no free scaling. Fixture input is manual or CSV. Top and corrected bottom share one frame centered on the nominal board center. `inspection.ts` renders the export transform. The design view permits measurement and overlays without editing artwork.
- `stock/` validates local blank templates. ZIP stock keeps its outline and cutouts. CSV and pinned Opulo inputs use rectangular nominal bounds. The 0.001 mm source matching allowance only reconciles exported CAD coordinates. Validate the physical blank independently.
- `drillEngine.ts` retains nominal hits, offset centers, corrected diameters and slot endpoints. The editable 0.10 mm initial margin and tolerance are planning inputs. Bottom checks include measured registration residual. Actual process uncertainty and finished hole quality need lab data.
- `transfer/` uses the host's existing capability checks, edit lock and undo APIs. Only a reviewed removal layer can transfer. No power, speed or profile is supplied. Existing visible artwork and output settings must be inspected separately.

## Data contracts

All design coordinates are top-view millimeters with Y up. SVG paths use Y down and physical mm dimensions. Drill CSV stays in the original CAD frame, with corrected XY, source positions and endpoints recorded. The optional registration CSV accepts three rows keyed F1–F3 with header `id,x_mm,y_mm`. A blank CSV has header `id,revision,width,height,x,y,diameter,pad,intent` and board-local coordinates. The portable `.beampcb` JSON contains source text, mappings, settings, stock and edits. Loading always clears measured trust. The engineering ZIP includes a human-readable summary, machine-readable manifest with production authorization false, source project, all-hole and external-only CSVs, one SVG per side, optional UV proposal and SHA-256 checksums. Revision numbers aid navigation. A UUID identifies the actual snapshot.

## Performance and packaging

Use the existing Clipper and JSZip dependencies. Artwork calculation and blank ZIP import run in Web Workers. The importer bounds archive size and expanded content to 10 MiB and 64 entries, verifies checksums and disallows unsafe member paths. Parsing has a 750,000-point and 50,000-operation budget. A stalled worker is terminated after 45 s. Previews and handoff generation still need large-board profiling before release.

## Rollout

1. Deliver the independent File command, reader, copper operations and SVG export.
2. Add local templates, double-sided fit, physical preview and conditional canvas transfer.
3. Add hole assignment, compensation drawings and review package. Keep live execution out of the planner until equipment qualification.

## Open decisions

1. Which material, foil and hole ranges qualify on each real laser and lens, with what exposure settings and process margins?
2. Which fixture and camera combinations provide repeatable readings and how will new calibration or reconnection invalidate a prior fit?
3. Which additional locales and fabrication dialects must be complete before release?

## Risks and follow-ups

Artwork geometry alone cannot certify electrical isolation, plated continuity or safe material processing. Verify against a real coupon, a known-good viewer and production artwork. Large jobs can still exhaust a worker budget. Some technical checks remain in English. Add process profiles, controlled machine integration and failure recovery only after validation.

## Test plan

Core Jest covers import routing, unsupported syntax, stock profiles, drill spacing and annuli, registration, worker lifecycle, signed output frame, archive integrity and simulated undo. Electron Jest covers the File menu. `apps/web/cypress/e2e/top-bar/pcb-prototype.spec.ts` exercises the real web UI, review invalidation and unchanged drawing. Independent EE walkthroughs use English and synthetic readings. Desktop save/reopen, machine accuracy, drilling, plating and safety qualification require separate acceptance.
