# Infill and dashed vector outlines

| Field | Value |
|---|---|
| Status | Implemented in the worktree. Browser acceptance and physical cut checks pending. |
| Author | Codex for the Beam Studio product team |
| Created | 2026-12-12 |
| Target product | Beam Studio desktop and web, including mobile layout |
| Owner area | Element Options, SVG import and vector job preparation |
| Related code | `packages/core/src/web/app/components/beambox/RightPanel/OptionsPanel.tsx`, `packages/core/src/web/app/svgedit/svgcanvas.ts`, `packages/core/src/web/app/svgedit/operations/import/importSvg/`, `packages/core/src/web/app/actions/beambox/export-funcs{,-swiftray}.ts` |
| External repos | FLUXGhost and its FluxSVG dependency provide the existing layer divider. The converter wire format stays SVG. |

## Summary

Place the paint bucket, Infill label and switch together. Add a second row for dashed outlines. Keep outlines editable as SVG stroke styles and send the converter a path with a separate move for each cut.

## Background and current state

References here are relative to `packages/core/src/web/` unless otherwise indicated. At the branch base, `app/components/beambox/RightPanel/OptionsBlocks/InFillBlock.tsx:42–82` reads per-element fill and applies the existing fill commands. `app/svgedit/svgcanvas.ts:2107–2318` checks closed paths and groups and records fill, opacity and stroke in history. `app/svgedit/selection/SelectionManager.ts:181–215` puts multi-selected elements in a temporary group.

The drawing defaults already include dash arrays (`app/svgedit/svgcanvas.ts:279`, `app/svgedit/interaction/mouse/index.ts:408`). A non-scaling stroke uses viewport distances. Zoom sets the displayed width and height of the work area at `app/svgedit/workarea.ts:319–326`. The bed uses ten scene units per mm (`helpers/units.ts:10–17`).

Import divides first and wraps each returned piece as an SVG symbol (`app/svgedit/operations/import/importSvg/index.tsx:263–268`, `app/svgedit/operations/parseSvg.ts:62–100`). Both divide commands in FLUXGhost's `fluxghost/api/svgeditor_toolpath.py:69–116` call FluxSVG. In FluxSVG 2.7.8, `surface.py:464–468` multiplies dash lengths and phase by the import scale (254/72) **in addition** to the transform carried by the returned path. A local call to both actual divider functions with a CSS class, source array 2 1 and transform scale(2), on a 40 mm wide SVG with viewBox width 40, returned array 7.055556 3.527778 and matrix(20,0,0,20,0,0). The intended bed array is 40 20. `helpers/symbol-helper/symbolMaker.ts:264–270` also forces wireframe stroke-dasharray to zero.

`app/actions/beambox/export-funcs.ts:129` and `export-funcs-swiftray.ts:80` serialize the active canvas for jobs. Swiftray contour and hull reuse the upload builder at line 497. `helpers/file/export/handlers/export.ts:92` also specifies a canvas for ordinary SVG export, so canvas selection alone cannot identify a converter job.

## Goals and non-goals

Support laser outlines on path, line, rectangle (including rounded corners), circle, ellipse, polygon and polyline. Support multi-selection of these shapes. Text, permanent groups, symbols, raster images, printing colour controls and 3D projections keep their existing editing controls. Imported vector symbols use the existing Disassemble action to expose editable leaves.

## Scenarios

An operator alternates between engraving the interior of a shape and cutting a perforated outline. An illustrator imports a dashed design and expects its spacing to survive division into layers. A production operator previews, estimates and frames the same geometry that the converter will receive.

## Acceptance criteria

1. Select a closed rectangle on desktop and mobile. The bucket and translated Infill text appear beside a switch. Toggle twice and undo. The fill and outline return in reverse order. A partly filled selection shows the partial bucket and a mixed control. One click clears the selection's fills.
2. Select an outline and enable Dashed line. Choose a preset and edit dash length, gap and signed offset. At a 2 mm dash and 1 mm gap, a 30 mm line shows ten repeats at either zoom. Switch units and read the same dimensions in inches. An open path or line offers dashes even when it has no Infill control. On a dashed rectangle, turn on Infill to remove the pattern. Undo restores the previous pattern. On a filled rectangle, enable Dashed line directly. Infill turns off and the fill color becomes the stroke in the same undo step. Check mixed selections and redo.
3. Select two shapes with different patterns or offsets. The differing fields show a mixed value. Changing a single field preserves the other values on each element. Undo reverts the whole selection in one step.
4. Enable dashes on a selection containing a path with 1,001 nodes. Show one informational warning. Exactly 1,000 nodes and selections of many small paths do not trigger it. Count each moveto and drawing endpoint, including implicit repeated commands. Exclude close commands and Bézier controls.
5. Import an SVG with dashed attributes, inline CSS and a stylesheet class via layer, colour and single-layer import. Disassemble, select the paths, check physical size and phase, save and reopen. Imported odd-length lists repeat twice. Preserve longer arrays and round caps. A laser dot has a short, nonzero cutting length.
6. Preview, estimate, frame and export the same line. Verify gaps between cuts, no connecting cuts across moves, phase restart after each moveto and continuity through rectangle corners. Non-uniform transforms and parent transforms must be applied before measuring distance. Save the editable file after export and verify the original geometry and stroke attributes. Compare an ordinary solid job byte for byte to its prior serialization.

- Add a valid rectangle and a line with an excessively dense dash pattern in a hidden, reference or zero-repeat layer. Preview and output must succeed. Move the line or its symbol instance into an active layer and verify the density error.

## Must not change

- `dashes/jobScene.ts` → `svgcanvas.ts`, `PathPreview/localVectors.ts` and `expandGeneratedScene` — preserve the source, active symbols and the density limit.

| Shared entry point | Caller and regression contract |
|---|---|
| InFillBlock and its stylesheet | OptionsPanel — same eligibility, tutorial target and fill history. |
| InFillBlock | TextOptions — preserve ordinary text and independently labelled text/path fill controls. The first build broke this (the bucket, label and switch row squeezed into the font row); since 2026-12-12 every text call site passes `variant="text"`, which renders the original controls: the bucket button alone on desktop, the labelled switch on a text path, the panel item on mobile (`InFillBlock.spec.tsx`, "text variant"). |
| OptionsPanel | ObjectPanel — leave colour, variable text, image, group and 3D options available in their current cases. |
| svgcanvas.setElementFill | setElemsFill and colour operations — preserve fill colour/opacity and restore all changed attributes on undo. |
| Job serialization | Go / Export FLUX Task — use the active canvas and the same thumbnail, layer identities and machine parameters. |
| Job serialization | Path Preview / Time Estimate — use the same paths as Go. |
| Job serialization | Frame / contour / hull — retain each mode's existing interpretation of the supplied geometry. |
| Job serialization | Save, autosave, BVG and plain SVG — retain editable stroke attributes. |
| Import preprocessing | Colour, layer and single-layer import — retain layer naming, colours, bitmaps and vector positions. |
| Symbol display | Imported artwork — preserve the wireframe, full-colour and image-symbol rendering of solid shapes. |
| Work area zoom | Canvas resize and fit — change only the display of dashed artwork. |
| Locale dictionaries and ILang | Existing label consumers — preserve all existing keys and strings. |
| `svgcanvas.convertToPath` | Shape-to-path action — carry the dash array, offset and cap to the new path. Ordinary shapes use the existing drawing defaults. |
| `svgcanvas.convertToPath` | CodeGenerator and the path helper — retain ordinary rectangle conversion and existing command grouping. |
| `svgcanvas.svgToString` / `ISVGCanvas.getSvgString` | File export and project save — keep the normal path formatter and editable attributes. Only newly segmented job paths use their full-precision command string directly. |
| `export-funcs.prepareFileWrappedFromSvgStringAndThumbnail` | Beam Easy converter — receive the same dashed geometry as a normal job, with its existing thumbnail and filename. |
| `export-funcs.getFcodeFromSvgString` | Print and Cut scratch calibration — pass its generated SVG through unchanged for solid marks. |
| `convertClipPath` | Swiftray task calculation — measure phase on the uncut path, then apply the clip. The legacy clip/revert path still handles solid documents. |
| `convertClipPath` | Swiftray contour and convex hull — clip the same detached scene before upload and preserve fallback behavior for unsupported clips. |
| `importSvg/index.tsx` / `processOutputData` | SVG file import — prepare all parts before inserting layers, with one import history and the existing bitmap step. |
| `importSvgString` | Box generator — retain unit scaling and layer names for its generated strings. |
| `importSvgString` | Code generator — retain barcode and QR code geometry. |
| `importSvgString` | Puzzle generator — retain its layer and parent undo command. |
| `symbolMaker.makeSymbol` | SVG and DXF imports — preserve full-colour styles and local definition references. |
| `symbolMaker.makeImageSymbol` | Clipboard paste, SVG/DXF import and re-render — keep cached previews for ordinary symbols. Dashed laser symbols use vector rendering so resizing preserves the physical pitch. |
| `Workarea.tsx` and `workarea.zoom` | Reset view, fit, manual zoom and canvas switches — keep the current viewport, pan and selection. The scale variable lives on the outer HTML container. |

## Design

Store normalized SVG stroke-dasharray and stroke-dashoffset in scene units. A missing array, none or an all-zero list denotes solid. A positive phase advances into the repeating pattern, negative wraps backwards. Each subpath starts with that phase. Keep cap presentation in editable SVG. Laser output follows the centreline. For zero-length painted entries use a short cut inside the following gap, keeping the pitch.

Read attributes from the selected elements, commit changes through one history batch, and observe them for undo/redo. Desktop stacks the rows. Mobile uses the same order within its horizontally scrolling options bar. Keep controls reachable when expanded. Draw non-scaling outlines with a zoom-adjusted display pattern separate from the stored value.

Expand only converter geometry. Retain element IDs, positions, transforms, clipping and layer membership. Measure progress along the transformed curve in bed coordinates, emit each interval in the element's coordinate system and keep its transform. Never split the live element for output.

## Data contracts

- `stroke-dasharray` stores nonnegative lengths in bed units (10/mm). An odd list repeats to become even. An all-zero list uses the solid path. The UI stores the signed `stroke-dashoffset` in the same units. A change in display units never rewrites the attributes.
- A preset sets the array. Typing a length edits just that entry. Imported dash-dot and longer arrays display as Custom and expose every pair, four entries per page. For different-length arrays in a selection, edit the common entries or choose a preset to replace every array. A mixed on/off switch clears all selected patterns on the first click, matching Infill.
- Imported outlined artwork retains its SVG cap. Zero-length painted entries borrow up to 0.1 mm and at most half the following gap. Line caps remain a presentation property. Changing cap does not extend the machine's travel.
- Divide results already contain numeric resolved CSS. For similarity transforms apply the uniform scale to the pattern and phase. For anisotropic transforms or skew, map each local dash boundary onto the bed curve, expressing the result as physical intervals. Separate compound subpaths when their physical arrays differ. If the by-layer divider returns a fill and dashed stroke on the same shape, keep the filled interior and a separately editable outline in that layer. Printing imports retain the existing colour pipeline.
- Each eligible job element becomes one path. Preserve transforms and the ID. Keep only the centreline, move through every gap and continue a single cut across a painted corner or closing seam. Repeated instances of an imported symbol can need different geometry at different scales. Preserve references inside the job copy. A period that would create over two million intervals on one subpath returns a translated error before constructing that output.
- Persistence uses the existing SVG attributes. `packages/core/public/js/lib/svgeditor/sanitize.js` already whitelists array, offset and cap for all seven supported tags. A round-trip check through the production sanitizer preserved all three attributes on all seven tags. No file-format revision or converter protocol change is required.

### Converter entry points

Paths in the table are under `packages/core/src/web/`. Line numbers in Background refer to the branch base.

| Entry point | Geometry route |
|---|---|
| Go / Start | `app/actions/beambox/export/GoButton/exportTask.ts` → `uploadFcode` → selected engine |
| Export FLUX Task | `app/actions/beambox/menuActions.ts` → `exportFcode` → selected engine |
| Path Preview | `app/components/beambox/PathPreview/PathPreview.tsx` → `getFcode`, `getGcode` or `getFastGradientGcode` → selected engine |
| Time Estimate | `app/components/beambox/SvgEditor/TimeEstimationButton.tsx` → `estimateTime` → selected engine |
| Frame | `helpers/device/framing.ts` → `getMetadata` for the existing bounding-box mode, or Swiftray `fetchFramingTaskCode(false/true)` for contour/hull |
| Beam Easy | `helpers/api/beam-easy-api.ts` → `prepareFileWrappedFromSvgStringAndThumbnail` → FLUXGhost upload builder |
| Generated Print and Cut scratch SVG | `app/components/dialogs/PrintAndCut/calibration/scratchTask.ts` → `getFcodeFromSvgString` → raw SVG expansion |
| Save and ordinary SVG/BVG export | `helpers/file/export/handlers/{save,export}.ts` and `helpers/file/export/utils/beam.ts` retain the editable scene |

Fixed calibration files and precomputed G-code or F-code already contain their own geometry. Both selected engines opt in through their SVG upload builder. Swiftray clips the detached DOM before the same serializer formats all siblings.

## Performance and packaging

Measured on an Apple M2 with Node 24.16.0 and the installed Paper.js 0.12.18. Each input is one continuous path with one cubic per four edges and three straight edges, using a 20/10 bed-unit pattern. Each result is the median of five complete conversions after one warmup, including SVG parsing, interval placement and writing the path data. Sizes below are ASCII path-data bytes. They exclude browser DOM cloning, backend conversion and upload time.

| Input nodes | Flatten + JS walk | Paper curve walk | Flattened bytes | Curve bytes |
|---:|---:|---:|---:|---:|
| 1,000 | 6.1 ms | 1.4 ms | 85,291 | 15,348 |
| 10,000 | 69.2 ms | 12.3 ms | 945,057 | 178,942 |
| 100,000 | 761.2 ms | 148.4 ms | 10,397,003 | 2,059,718 |

Both candidates use the installed SVG parser. The flattening candidate approximates curves to 0.01 bed units (0.001 mm), then walks line segments in JavaScript. The chosen algorithm walks transformed Paper curves once, inverts arc length only at interval boundaries, and emits slices of the original cubic. At 100,000 nodes it took about one fifth of the flattening time and emitted about one fifth as many bytes.

Reproduce from the repository root:

```sh
TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node","esModuleInterop":true}' node -r ts-node/register/transpile-only packages/core/src/benchmarks/dashed-lines.ts
```

Native SVG `getPointAtLength` requires a browser geometry engine. Node and jsdom do not provide it. Sampling transformed curves that way also requires mapping screen/local distances and reconstructing curves or polylines between samples. A browser timing is still open. WASM would require a compiler and build targets, a parser or geometry bridge, packaging for web and Electron, and timing buffer transfers plus final SVG emission. There is no measured WASM speedup. The existing JavaScript dependency wins the measured comparison without adding a binary. Revisit a worker or WASM if representative production documents exceed the interaction budget.

## Rollout

1. Land the labelled Infill row and its behavioural tests.
2. Land editable dash data, import, canvas display and converter segmentation together. Validate one actual import per division mode and compare preview with the exported task during integration.

## Open decisions

1. ~~What happens to dashes on fill?~~ 2026-12-12. Clear them in the same history operation. Undo brings back the exact values.
2. ~~Should the warning interrupt editing?~~ 2026-12-12. Inform once per enable gesture and apply immediately.
3. ~~Which presets ship?~~ 2026-12-12. Dashed (2 mm / 1 mm) and dotted (0.1 mm / 1 mm). Preserve custom lists and expose their entries for editing.
4. ~~Which geometry engine ships?~~ 2026-12-12. Use the curve-preserving Paper.js walk based on the measurements above.
5. Physical machine evaluation of 0.1 mm dots remains open. Working default is a finite centreline cut independent of the SVG cap.

## Risks and follow-ups

Machine spot size and material affect the appearance of short cuts. Long paths and short periods increase output size even with a fast geometry engine. The 100,000-node fixture took 148 ms on the Node benchmark before serialization of the surrounding document. Test interaction latency on lower-powered mobile hardware. The physical import normalization depends on the observed FluxSVG divider contract and should be rerun on backend upgrades. Transformed imports, cached symbol previews and mobile space are integration checks.

## Test plan

Exercise direct and symbol-based inactive geometry in the dash suite.

| Acceptance criteria | Verification |
|---|---|
| 1–2 | `InFillBlock.spec.tsx`, `DashOptions.spec.tsx` and `OptionsPanel.spec.tsx` check desktop/mobile layout order, accessible names, state, unit inputs and the fill dependency. |
| 2–3 | `display.spec.ts` checks the external zoom rule and unmodified SVG. `workarea.spec.ts` checks the zoom value on fit. `DashOptions.spec.tsx` applies and unapplies a real mixed-selection history command. |
| 4 | The UI tests exercise two selected paths at 1,000 and 1,001 endpoints and check that one warning appears at the upper boundary. The production SVG path-segment parser also passed the boundary check with implicit line coordinates, cubic controls and a close command. |
| 5 | Ran 36 real divider combinations across both divide commands, three style forms and unitless/px/pt/mm/in/% input. `processOutputData.spec.ts` checks all three frontend division modes and aborting before insertion. `geometry.spec.ts` checks actual Cairo output, inherited matrices, signed phase and non-uniform scaling. |
| 6 | `geometry.spec.ts` checks lines, curves, shapes, subpath restart, seam merging, transformed symbol instances, solid-string identity, and detached scene integrity. `convertClipPath.spec.ts` checks clipping after division into cuts. Nearby save, export, preview, framing, history and panel suites exercise existing consumers. An offline pass through the actual FLUXGhost fluxclient converter on a 30 mm line yielded ten powered spans, each 2 mm long at 3 mm pitch. Its G-code contained no powered travel across the gaps. |

**Worktree verification.** All 173 nearby Jest suites passed in band (1,415 tests, 232 snapshots). Changed-file ESLint passed on all 56 TypeScript, TSX and SCSS files. The core TypeScript project reports the same 1,123 diagnostics as the branch base.

**Integration checks pending.** In a browser, inspect both layouts, the narrowest mobile toolbar in a long-label language, switch focus and zoom at two scales. Import an attribute/inline/class fixture, disassemble, save and reopen it. Compare the same known 30 mm perforation in both converter previews and exported jobs. Check a physical dotted cut for spot size and material response.
