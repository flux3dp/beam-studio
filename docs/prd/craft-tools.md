# Fabrication tools for cut drawings

| Field | Value |
| --- | --- |
| Status | Implemented in the shared editor, browser-tested on ten laser models, pending physical trials |
| Author | Codex |
| Created | 2026-12-17 |
| Target product | Beam Studio desktop layout, web and Electron shared code |
| Owner area | Design, preview, material tests |
| Related code | packages/core/src/web/app/components/CraftTools, packages/core/src/web/app/svgedit/canvases/canvasManager.ts |

## Summary

Inspect cut parts, recognize shared cuts, preview selected repairs, resize local joints and test features at actual size. All measurements are in millimetres. Check cutouts defaults to a separate copy. The user can explicitly apply a batch to the active canvas and undo it in one step.

## Background and current state

The editor already has manual assembly in `app/components/beambox/PathPreview/AssemblyLab/index.tsx`, a preview in `PathPreview/ObjectPreview/index.tsx` and a parameter grid in `app/components/dialogs/MaterialTestGeneratorPanel/index.tsx`. This work adds entry points beside these operations. It shares the artwork checks in `MaterialTestGeneratorPanel/samples/geometry.ts`, machine limits in `app/components/CraftTools/sampleLimits.ts`, the matrix reader in `app/svgedit/text/curve/model.ts` and the primitives in `app/svgedit/dashes/geometry.ts`. Paths below use `packages/core/src/web` as root.

## Goals and non-goals

Work on actual document geometry, show the exact scope of a change and allow a human to decide fit. No change to device protocol, job generation, toolpaths or saved file schema. Material strength, thermal effects, arbitrary assembly solving and measured fit cannot be inferred from these previews.

## Scenarios and acceptance criteria

For a linked SVG, choose Make editable copy. The editor duplicates the canvas and then uses its existing Disassemble command on the imported objects in that copy. These are two independent history entries. The original linked artwork must survive. Test this entry from the selected object and from Preview.

1. Open a drawing of closed rectangular slots and protruding tabs. Select a part and choose Resize slots & tabs in Object, or use the canvas row menu for the whole sheet. Enter old thickness 3, new thickness 4, tolerance 0.1. A 3.0 mm mortise becomes 4.0 mm about its center. Toggling or excluding a feature changes the highlighted set. Before/after, zoom and the counts must agree. With two equal tabs around a long land, extend both tabs. For two recesses, deepen both. Do not move shared walls twice. Unsupported open shapes and square mortises are skipped. Reversed segments, crossings and out-of-bed results fail closed. A local edit leaves panel lengths and joint centers alone.
2. Open the pendant through Preview → Check cutouts or the canvas row menu or Object shortcut. With a 1.2 mm margin threshold, a 0.8 mm edge, 0.65 mm web and nested island produce three issues. Lift the main part, keep an island intentionally or join it, move the hole and review the draft. Undo within the draft or create a separate copy. An unresolved open, crossing or self-intersecting contour shows a location, contour ID and zoom. Open contours can show both ends. Excessive input can be checked as a read-only selection. Treat identical closed cuts as one boundary for measurement only. Point out all repeats without altering the source. Only separate contour gaps and directly nested islands are inspected.
3. The five-panel tray experiment is hidden. Assembly Lab continues to support manual placement. The workshop and every launch action expose only slots, inspection and artwork sampling.
4. On a flat laser job, open Layer → Material Test Generator → Sample artwork or use a finding in Check cutouts. Choose one layer, drag the window or type its bounds, review the actual-size layout and specify available stock. Three 18 × 10 mm windows with padding require 66 × 14 mm. Reject insufficient space, empty crops or clipped live text. Change one axis, power or speed. Create a test canvas and compare using the figure or list. Reversing orientation reverses the order. Confirm the physical sample and apply to a layer copy. Only the sampled setting changes on the target copy, the source remains untouched. Mixed operations or unsupported content allow a record only. Modifying the test geometry or original blocks reuse. A result can be recorded by renaming the coupon canvas. Retrying creates a fresh test. The draft and comparison belong to the current session. Honor the current laser module, bed, power and speed limits. Skip a whole oversized engraving layer with a notice rather than sample a subset. Rotary, open-lid, internal engraving and print-only jobs are excluded. The separate material grid retains its own library rules.
5. For each workflow, cancelling before creation does not edit the artwork. Creating a canvas is one undo step. Undo returns to the original and redo restores the generated content. An unavailable canvas operation keeps the editor's existing lock policy.
6. In Check cutouts, open sheet 1 of Christmas Countdown House on beamo II. Eight groups of identical cuts appear. Remove duplicates in one step to create an 86-contour copy of the 94-contour sheet. Alternatively, choose Preview, check the current location and cycle through all eight before confirming. Each group retains the first cut. Back returns to the same finding with no changes. Undo removes the copy. Never collapse different laser layers or merge merely nearby contours.
7. Inspect the second sheet of Acrylic Monstera Plant on beamo II. Preview the small crossing on Cut #7. Compare the magnified 0.07 mm loop before and after trimming. Back does not change the document. Apply creates a copy with all 11 contours, edits only #7 and keeps the original sheet. Reopen Check cutouts to verify the crossing is gone. Do not trim a loop at an open end, tangency, overlapping edge, multiple crossing or oversized loop.

8. Inspect a rectangle divided by one horizontal and one vertical cut. Recognize four bounded parts from three source paths. Do not add any cuts, mark a shared edge as an overlap or offer an edit for the virtual faces. Separately closed neighbours can meet on a side or at a point.
9. Inspect Jigsaw Coaster Set on beamo II. Compare two short overruns (0.01 and 0.07 mm) and a 0.06 mm gap. Apply just the gap and check that two proposals remain. Applying all three retains six paths and recovers four parts. Leave ambiguous junctions, unsupported open cuts and distant endpoints for manual review.
10. Open Wall Spice Rack on Beambox II, first sheet. Retain both pairs with boundary contact only. Preview moving Cut #14 by 3.52 mm out of Cut #15, locally or in full. Keep the shape, slots, 27 cutting paths and engraving layer. Reinspect the 14 parts. If the shift could move a grouped detail, overlap another object, leave its artwork behind or exceed the bed, do not propose it.
11. Select individual proposals independently of navigating between them. Selecting none disables both outputs. Choose two of eight repeated cuts in Christmas Countdown House and apply once. Six repeats remain. The main button creates a copy. Open the adjacent menu to edit the active canvas explicitly. Undo and redo the whole batch once in either mode. Do not write unselected edits or change layer parameters.

## Must not change

- `app/components/beambox/PathPreview/ObjectPreview/index.tsx` — preview callers retain 3D rendering, dimensions, material, rotary and transparency controls.
- `app/components/beambox/PathPreview/AssemblyLab/index.tsx` — manual part placement, drag, transforms and assembly history stay accessible.
- `app/components/dialogs/MaterialTestGeneratorPanel/index.tsx` — material menu, generator and layer callers retain the existing grid. Transitioning to artwork sampling uses the normal cancel path to remove transient previews and restore the view.
- `app/components/beambox/RightPanel/ConfigPanel/ConfigPanel.tsx` — the layer inspector still exposes original material selection, parameter editing and grid comparison.
- `app/components/beambox/RightPanel/ActionsPanel.tsx` — existing object commands remain available. Mobile, bitmap, text and 3D dispatch remain unchanged. The adjacent ActionsPanel snapshots cover the additional desktop actions.
- `app/pages/Beambox.tsx` — the editor, router and document initialization keep their existing behavior. The workshop loads only on request.
- `app/svgedit/canvases/canvasManager.ts` — addCanvas for the Canvases panel, chooser and other editor actions keeps the default first layer. duplicateCanvas for the canvas menu retains layer order, lock state, original group references and history navigation. switchCanvas, preview switching, existing locks and undo behavior remain unchanged. The adjacent canvasManager spec covers rollback and redo.

## Design and data contracts

CraftTools/scene.ts reads editable laser outlines, resolves transforms relative to svgcontent, and converts editor units to mm. Source identity, layer signatures, geometry and document generation protect the return path. The shape editors in Slots and Inspect use ToolProps from types.ts. Changes map source IDs to mm paths, with an empty string denoting a consumed contour. output.ts applies replacements only to a duplicate. Layouts and tests use addGeneratedCanvas in a single history transaction. No automatic machine actions. Sample.tsx and coupon.ts clip cut strokes without adding perimeter cuts and intersect filled art with the sample window. Sample results stay separate from kerf compensation.

Inspect/repair.ts prepares a transient repair plan for a complete inspection. It rechecks the serialized design in millimetres before enabling review. Removal keeps one exact contour per group, with an entire batch restricted to matching layers within each group. Compound paths are split at absolute moves and unedited siblings keep their commands. Inspect/microLoop.ts splits the two intersecting curves in source order. The local loop must be at most 0.10 mm in both axes, the retained contour must be larger and preserve winding, and the candidate must pass the full check. Special path metadata, ambiguous intersections, unsupported arcs in the repaired contour and incomplete selections disable automatic repair. Inspect/RepairPreview.tsx uses matched viewports. Only explicit confirmation or direct duplicate removal writes changes. Laser settings and repeat counts are unchanged.

Inspect/openCuts.ts splits the analysis curves at intersections and traces bounded faces. It rejects dangling edges and ambiguous junctions. The input is limited to 128 contours, 1,600 nodes and 512 network intersections. Unambiguous proposals bridge or trim at most 0.10 mm. Inspect/separation.ts proposes a rigid axis shift with 0.10 mm clearance only for an isolated cut, capped at the smaller of 10 mm or 20% of its extent in that direction. This clearance is geometric and does not model kerf. The preview collects subpath edits by source, checks the full proposal and rechecks a selected subset before applying it. Unselected issues may remain. original.ts validates active sources and uses a single native history batch for in-place edits.

## Performance and packaging

Lazy import from entry.tsx. No new packages or persistent attributes. A scene is bounded by path and object budgets. Inspection additionally limits contours, nodes and flattened segments. The analysis budget is 128 contours, 1,600 input segments, 150,000 path characters and 4,096 flattened vertices for distance measurements. Independent parts need no sampling. Keep source paths intact. Where possible, offer read-only inspection for a smaller selection. Traditional Chinese and English labels are included. Other locales currently use English.

## Rollout and open decisions

Land editor integration with scoped tests and check sample fit on a machine before release. Review locale coverage and additional joinery profiles for future updates.

1. Which material and thickness combinations have measured threshold guidance?
2. Should a saved document retain an editable comparison session across restarts?

## Risks and follow-ups

This is geometric guidance. Same-contour necks, curved joints and non-rectangular boxes remain outside the current model. The comparison flow cannot prove that a physical trial took place. Retain manual verification. Validate more SVG producers, scene complexity, large assemblies, alternate materials and native desktop packaging.

## Test plan

- Scenario 1 uses Slots/geometry.spec.ts and Slots/index.spec.tsx. Inspect adjusted outlines at normal zoom, including an SVG with a scale transform.
- Scenario 2 uses Inspect/geometry.spec.ts and Inspect/index.spec.tsx. Exercise both preview and design entries.
- Scenario 3 uses Workshop.spec.tsx and Assembly Lab regressions to guard visible entries. Retain detached tray tests for the hidden prototype.
- Scenario 4 uses sampleLimits.spec.ts, coupon.spec.ts and browser checks for sizing, drag stability, sample selection, stale input and layer copy.
- Scenario 5 uses canvases/canvasManager.spec.ts and editor undo after each creation. Repeat existing ActionsPanel, ConfigPanel, MaterialTestGeneratorPanel, AssemblyLab and ObjectPreview tests in band.
- Scenarios 6 and 7 use Inspect/repair.spec.ts, Inspect/microLoop.spec.ts, Inspect/RepairPreview.spec.tsx and Inspect/index.spec.tsx. Compare source, draft and copy. Check undo and redo, export and reopen the result, then inspect the copied canvas again.
- Scenarios 8–11 use Inspect/openCuts.spec.ts, Inspect/geometry.spec.ts, Inspect/repair.spec.ts, Inspect/index.spec.tsx, Inspect/RepairPreview.spec.tsx and original.spec.ts. Reopen exported copies and compare cut counts, engraving geometry and editable source paths.
