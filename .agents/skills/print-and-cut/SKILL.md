---
name: print-and-cut
description: Print and Cut dialog — print a design on paper, then camera-align and laser-cut it. Covers the step flow, stores (dialog + persisted config), contour tracing, mark alignment pipeline, resume/repeat runs, and .beam persistence. Use when working on components/dialogs/PrintAndCut/ or its fluxghost opencv commands. Also covers the offset-calibration modal under calibration/ (vernier sheet, scratch task, camera scale reading, PncOffset store) via references/calibration.md.
---

# Print and Cut

Location: `packages/core/src/web/app/components/dialogs/PrintAndCut/`

## Overview

FullWindowPanel dialog: the user prepares a design → exports a PDF with alignment
marks → prints it → places the sheet in the machine → the camera detects the marks
→ the cut geometry is aligned to the physical sheet and emitted as a cutting layer.
Supports repeat runs (cut many printed sheets from one preparation) and survives
save/reopen via `.beam` miscData.

The **main flow is stable** — UI polish and performance work should not change the
step sequence, the store contracts, or the persisted config shape.

## Step flow

Linear steps `printAndCutSteps = ['setup', 'paper', 'export', 'align']` plus a
virtual `'resume'` entry step (outside the array, shown when a saved config exists).

1. **setup** — choose `contourSource`: `'outline'` (trace design silhouette, offset
   by `offsetDistance`) or `'layer'` (use an existing layer as the contour).
2. **paper** — paper size (`'fit'` or a standard size), orientation, grid
   rows/columns/gap.
3. **export** — render design + marks to a 300 dpi PDF (contour NOT included).
4. **align** — one button: camera capture → mark detection → rigid fit; preview
   shows the design landing on the photographed sheet.
5. **Finish** (footer) — `generateAlignedCutLayer()`: one undoable BatchCommand
   (replace previous tagged cut layer, insert aligned contour geometry, hide
   ALL original layers — UV Print layers included: they yield no machine task
   but sit at the design position, misaligned next to the aligned cut layer),
   then save the reusable config. UV layers that were visible when Finish hid
   them are tagged `data-pnc-hidden` (`PRINT_AND_CUT_HIDDEN_ATTR`, set outside
   undo history). The tag means "hidden by Finish, still design content" and
   the flow reads tagged layers IN PLACE — `getContentsLayers` counts
   visible-or-tagged layers, the renderers (contour raster, PDF export,
   preview clone) strip `display` from their clones, and collection measures
   inside `measureWithLayersShown` — so Start Over never mutates the document
   and adds nothing to undo history. A layer the user hid carries no tag and
   stays excluded; a manual visibility toggle (`setLayerVisibility`) strips
   the tag as an undoable subcommand, so re-hiding a layer by hand excludes it
   from the next run. (An aligned-instead-of-hidden variant via a display-only
   `transform` on the UV layer groups was built and reverted 2026-08-26:
   editing content inside a transformed layer group misbehaves. An
   unhide-at-Start-Over variant — plain, then as an undoable BatchCommand —
   was replaced by read-in-place 2026-08-27.)

**Design content = UV Print layers that are visible or `data-pnc-hidden`-tagged**
(`data-module` = `LayerModule.UV_PRINT`, filtered in `getContentsLayers`): that
is what gets rasterized, exported to PDF and snapshotted. Entering a fresh run requires the
`enable-uv-print-file` preference: `startFreshRun` alerts with an
Open-Preferences button (settings modal → Editor tab, scrolls to
`#set-enable-uv-print-file`) when it is off, alerts `no_uv_layer` when no layer
has the UV Print module, and `no_content` when the UV layers are empty/hidden.
The resume path opens regardless (frozen config); a failed Start Over shows the
matching alert and closes the dialog (config kept).

**Resume**: reopening with a saved config lands on the resume screen (canvas shows
the printed sheet: paper + marks + contour + snapshot-verified artwork).
*Continue to Alignment* → step 4 directly (align's Back returns to resume);
*Start Over* → `startFreshRun()` + `clearResumeConfig()`.

## File structure

```
PrintAndCut/
├── index.tsx                # showPrintAndCut() entry: resume-vs-fresh branching
├── PrintAndCut.tsx          # Dialog shell: step match, sidebar, shared footer
├── Canvas.tsx               # Store→CanvasManager effect bindings
├── CanvasManager.ts         # EmbeddedCanvasManager subclass (preview rendering)
├── store.ts                 # Dialog zustand store (ephemeral; withFullBBox action helper)
├── resumeConfigStore.ts     # Persisted ResumeConfig store (survives dialog)
├── constants.ts             # Steps, paper sizes, mark sizes, tolerances, CUT_COLOR
├── steps/                   # StepSetup / StepPaper / StepExport / StepAlign / StepResume + RemainingTime
└── utils/
    ├── startFreshRun.ts     # preference + UV-layer guards → collect → clearRasterCache → init
    ├── collectContents.ts   # Visible design elements + bbox + element snapshots
    ├── contentsLayers.ts    # getContentsLayers (UV Print layers only; excludes data-pnc-cut + hidden), getGeneratedCutLayers
    ├── printingContentsSnapshot.ts  # Snapshot capture + matchPrintingContents (resume check)
    ├── contourElements.ts   # Layer-mode contour readers (frozen markup or live layer)
    ├── computeContourPathD.ts  # Raster → fluxghost image_contour → ClipperOffset → d
    ├── layout.ts            # Pure sheet geometry: computeFullBBox, marks, grid, content bbox, paper
    ├── measure.ts           # getPathBBox, measureWithLayersShown
    ├── exportPdf.ts         # jsPDF export (marks from utils/markSvg.ts, base from utils/markBase.ts)
    ├── markSvg.ts           # buildMarksSvg: the one drawing of the marks, for the PDF and the preview
    ├── rigidTransform.ts    # L0 pure math: Point/RigidTransform, 2D Kabsch fit (+ per-axis residual, diagnostic scale), match tolerance
    ├── align/               # Camera alignment, layered (each file imports only lower layers)
    │   ├── alignByCamera.ts     # L3 orchestrator: alignByCamera() = capture → refine → redetect → fit → calibration offset
    │   ├── capture.ts           # L2 captureWorkareaImage: full-area shot / smart sweep / region sweep → mark centers
    │   ├── smartMarkSweep.ts    # L2 mark-seeking regional sweep (stops when 4 marks found)
    │   ├── refineMarkPatches.ts # L2 per-mark centered retake, patch kept
    │   ├── detectMarks.ts       # L1 detectMarkPoints (fluxghost blobs or tags) + findAlignment + detectFromBackground
    │   ├── previewSession.ts    # L1 supportsRegionPreview / ensurePreviewMode / ensureRegionPreview / endPreviewMode
    │   ├── alignProgress.ts     # reporter: phases → store alignProgress
    │   └── alignLog.ts          # leaf: Logger('print-and-cut') events + one failure-image slot → bug report section
    └── generateCutLayer.ts  # Finish: cutting layer + config save
└── calibration/             # Vernier offset calibration modal — see references/calibration.md
```

## State model

Two stores, deliberately separate:

- **`store.ts` (`usePrintAndCutStore`)** — ephemeral; `reset()` on dialog unmount.
  `combine` pattern. Type hierarchy: `ContourState` (cut geometry) ⊂
  `SheetSetupState` (+ grid/marks/paper/offset + printingContentsElements
  snapshots — everything the persisted config shares verbatim with the dialog
  state, so a config spreads straight into the store on resume) ⊂ `CanvasState`
  (+ fullBBox nullable, printingContentsBBox/ElementIds, step/resume flags);
  `State = AlignState & CanvasState`.
- **`resumeConfigStore.ts` (`useResumeConfigStore`)** — `ResumeConfig extends
  SheetSetupState` adding only `fullBBox: BBox` (non-null: Finish only saves once
  a layout exists); written by Finish, serialized into `.beam` miscData (`pnc` key),
  restored on load (`config: data.pnc ?? null` — explicit null so other files
  clear it), cleared by `clearScene` (svg-editor.ts) on New file.
  `setResumeConfig` also marks the file unsaved.

Key naming (post-2026-07-30 rename — keep consistent):

- `printingContents~` = the artwork that gets printed (`printingContentsBBox`,
  `printingContentsElements` snapshots, `printingContentsElementIds`,
  `isPrintingContentsChanged`).
- `contour~` = the cut geometry (`contourSource: 'outline' | 'layer'`,
  `contourPathD`, `contourLayerName`, `contourElements` frozen markup).
- `fullBBox` = the box the sheet is laid out around — **the contour's extent**,
  not the design layers' bbox (an image's transparent padding inflates its element
  bbox; the traced path hugs opaque pixels). Computed by `computeFullBBox`:
  outline mode → `getPathBBox(contourPathD)` (contents bbox stands in pre-trace;
  a negative `offsetDistance` unions the contents bbox in, since the artwork
  then overhangs the cut);
  layer mode → contents ∪ `getContourLayerBBox`.
- "cut" is reserved for the laser output: `CUT_COLOR`, `data-pnc-cut`
  (`PRINT_AND_CUT_LAYER_ATTR`), `generateCutLayer`, `cutting_layer_name`.

### Layout invariant

Every change to what gets cut or how it is arranged goes through
`withFullBBox(state, patch)` (store-internal): it recomputes `fullBBox` and
`markPositions` together via `utils/layout.ts`. Marks sit `markBaseRadiusPx`
outside the grid box corners — **no extra offset term**: the traced path already
includes the contour offset. `setOffsetDistance` is a plain set; marks move when
the re-traced path arrives via `setContourPathD`. All other geometry
(`getGridBBox` / `getGridOffsets` / `getContentBBoxFromState` /
`getPaperDimensionsMm` / `getPaperRect`, `MarkPosition`) lives in
`utils/layout.ts` — pure functions over the state, no store access; store.ts
holds only state, actions, `withFullBBox` and the `isContourCurrent` predicate.

## Contour tracing (outline mode)

`computeContourPathD(printingContentsBBox, offsetDistance)`:
raster all design layers at 1px = 1 canvas unit (`switchSymbolWrapper` for image
symbols; box = contents bbox padded by half of `getMaxStrokeWidth` (symbol-helper),
since getBBox ignores strokes; contours come back as boundary pixel indices, mapped
to their CENTRES in canvas coords: `rasterBBox.x + px + 0.5`) → fluxghost `image_contour` (`min_area: 1`, alpha/luminance silhouette,
RETR_EXTERNAL — no holes) → **contours cached as a promise per dialog run**
(`cachedContours`, cleared by `clearRasterCache` in `startFreshRun`) → one
`ClipperOffset` pass with jtRound, by `offsetDistance` + 0.5 px (findContours
traces boundary pixel CENTERS, half a px inside the edge — without it a 5 mm
square cuts at 4.9 mm on offset 0): outward (delta > 0, offset 0 included) uses
**etClosedLine**, NOT etClosedPolygon (spikes at small deltas), and the
orientation filter drops the inner band/holes; inward (delta <= 0, UI range −3…20 mm,
for bleed) must use **etClosedPolygon** — a band around a line has no inside to
shrink — and erodes parts narrower than 2·|offset| → `buildSvgPathD`.
An inset that erases the whole design returns `null` (StepSetup warns
`offset_swallows_design`). Setup cannot be left (button AND `nextStep`) until
`isContourCurrent`: in outline mode a non-null path whose `contourPathOffset` (the
offset it was traced with, ephemeral) equals the current `offsetDistance` — an
offset change leaves the old path stale while the re-trace is pending, and
StepSetup drops a result whose offset is no longer the input. Fallback on any other failure: `fallbackRectD` (rounded rect around
bbox + offset, or a plain inset rect / null for inward).
StepSetup drives it through a remeda `funnel` (300 ms, leading+trailing) with a
`runIdRef` guard against out-of-order completion.

## Alignment pipeline (step 4)

One entry point, `alignByCamera({ applyCalibration })` in `utils/align/`,
called by StepAlign and by the calibration dialog. It writes `cameraImageUrl`,
`detectedMarkCenters` and `alignmentFit` to the store as it goes, so the
callers only reset state, call, and apply the returned transform. Layers:

1. **capture** — `captureWorkareaImage({expectedMarks, onProgress})` returns
   the located mark centers (or null) plus the image: clears the background
   drawer, `ensurePreviewMode` (setup awaited, so a full-area machine's own
   capture is not raced), then
   - regional machine: `runSmartMarkSweep` (serpentine tiles + per-tile
     `detectMarkPoints` + pair-lock/single-anchor hypotheses + targeted confirm
     captures, budget 10, ESC/Stop stops it); a sweep that never locked on
     degrades to a plain `previewRegion` and `detectFromBackground` on the
     whole bed;
   - full-area machine: one shot, `detectFromBackground` → `findAlignment`
     (all C(N,4)×4! assignments, Kabsch fit, per-axis residual within
     `getMatchTolerance(expected)` — each axis max(2 mm, 2 % of the mark
     rectangle's side along that axis), residuals measured in the sheet frame
     so camera distortion on large designs widens the tolerance rather than
     failing — smallest |angle| wins; the rectangle is 180°-symmetric);
   - dual-mode fallback (fbm2, wide-angle BB2/HEXA II): blobs seen
     (`detectedCount > 0`) but no fit → `ensureRegionPreview` and the regional
     sweep above; zero blobs still fail fast (sheet missing / exposure).
   Preview mode stays running whenever `supportsRegionPreview()`; the
   lowest-residual fit of a failed detection comes back as `closestFit` for
   the readout.
2. **refine** — `refineMarkPatches`: `ensureRegionPreview` (switches a
   dual-mode machine out of FULL_AREA), then per mark a centered retake of
   which only a `getRefinePatchSizePx(markType)` patch is kept; machines without region
   previews skip it. Then `detectFromBackground` again on the patched image.
3. **fit** — the redetected fit, else `fitRigidTransform(expected, marks)`
   on the located centers; stored as `alignmentFit` (rotation / scale / fit
   error x / y mm in StepAlign, red over tolerance; `scale` is the similarity
   best-fit, diagnostic only — the applied transform stays rigid); then
   `correctByCalibration` (machine-stored offset, see below) unless
   `applyCalibration: false`. `endPreviewMode` in `finally`.
4. `setAlignmentTransform` → CanvasManager `setContentTransform` moves
   design+marks overlay over the fixed camera image.

Frames: everything in the pipeline is the machine frame — canvas px with the
top expansion at negative y (the editor's element coordinates, the store's
`markPositions`, the camera canvas mapped from the machine origin with
`ratio = image px / workareaManager.width`, and thus the fitted transform).
No consumer shifts by `minY` except an svg string handed to the task parser,
which wants the 0-based export frame (`buildScratchSvg`'s
`translate(0, -minY)`, same as `getSvgString({ fixTopExpansion: true })`).
Do not move that shift into `alignByCamera`: the canvas overlay,
`generateCutLayer` and `measureReading` all consume the machine frame directly.

Diagnostics: every stage calls `logAlign(event, data)` (alignLog.ts; mm units,
also mirrored to the console) — `run` (device, sheet setup, expected marks,
tolerance), `exposure` (from ExposureControl), `detect` (per searched image:
blobs, closest fit, matched), `smart-sweep` / `sweep` / `dual-mode-fallback`,
`refine`, `aligned`, `detect-failed`, `error`. A failed run also keeps ONE
downscaled JPEG of the background (`saveFailureImage`, ~200 KB base64,
overwritten by the next failure). `output-error.ts` emits both as the
`======::print-and-cut::======` section; the automatic S3 upload passes
`includeImages: false` so a photo of the bed only leaves with a deliberate
report.

Progress: reporters call `reportAlignProgress(phase, {current, total, stoppable})`
(`alignProgress.ts` phases: preparing/capture/locate/detect/refine/completing →
% ranges; `completing` is the post-refine redetect, the flow's last step —
reported inside the refinement branch so the tail phases stay in ascending order
and `refine` keeps advancing the bar);
store clamps the percentage **monotonically** (phases legally revisit).
`AlignProgress` stays language-free — it carries `phase`/`current`/`total`, and
the view builds the label (`buildMessage` in StepAlign, where `completing` reuses
the `detecting` label so the message does not flip). StepAlign renders an antd
`Progress` in the sidebar; `clearAlignProgress` in `finally`.
`steps/RemainingTime.tsx` owns the countdown: it restarts from each new
`remainingSeconds` estimate (average pace since phase start) and ticks down
locally in between, showing `calculating` until an estimate exists and
`completing` during the wrap-up phase instead of a time.
`isProcessing` disables the shared footer (owned by PrintAndCut.tsx).

## Offset calibration (`calibration/`)

Separate menu item (`CALIBRATE_PRINT_AND_CUT`) that measures the machine's
systematic print-to-laser offset with a vernier sheet and stores it as
`PncOffset {x, y}` (machine `camera_calib/pnc.json`, else local storage by
serial). **Read `references/calibration.md` (same folder as this file) before
touching anything under `calibration/`** — it covers the sheet geometry, scratch
task, camera scale reading and its fixtures, and the offset store. What the main
dialog needs to know:

- The calibration modal borrows `usePrintAndCutStore` (`init` with
  `getCalibrationBBox()`, `reset()` on unmount); each entry point refuses to
  open while the other is up (both dialog ids live in `constants.ts`).
- `alignByCamera` fetches the offset BEFORE the capture and applies it after
  the fit via `correctByCalibration`; the calibration modal passes
  `applyCalibration: false` so the offset is not applied while measuring it.
- `clearPncOffset` runs after every camera calibration write — a new camera
  write path must call it too.

## Preview canvas

`PrintAndCutCanvasManager extends EmbeddedCanvasManager`; constructed once per
dialog with `{printingContentsElementIds, isResume}` read via `getState()`.
`renderContent` deep-clones live `#svgcontent` (display-only: pointer-events
none), removes generated cut layers, filters to snapshot ids (resume), force-shows
hidden layers (resume), then wraps everything in
`contentGroup { designGroup(+contourPathElem+contourLayerGroup), copiesGroup, marksGroup }`
so `setContentTransform` moves design+marks as one unit while the camera `<image>`
stays fixed. `setBackgroundRect` sets the viewport (white rect = paper);
`setGridOffsets` renders `<use>` copies. Canvas.tsx binds store → manager with
effects; background is per-step (`setup` padded content, `paper/export/resume`
paper rect, `align` whole workarea). The align flow feeds the canvas through
store state (`cameraImageUrl`, `detectedMarkCenters` — the latter zooms via
`zoomToMarks` while the marks are refined). (A manager-in-the-store variant
with direct imperative calls was tried and rolled back 2026-08-27: grid/mark
syncing needed a second mount-time path because `initFromConfig` runs before
the canvas exists.)

## Resume correctness rules

- Frozen at Finish, never re-read live: `contourPathD` / `contourElements`
  (markup `outerHTML`), `fullBBox`, `markPositions`, grid/paper settings,
  `printingContentsElements` snapshots. A resumed Finish passes the frozen
  snapshot through unchanged.
- Snapshot match = id AND tag AND rounded bbox (ids get recycled via draw.js
  `releaseId`, so id alone is unsafe). Any mismatch ⇒ `isPrintingContentsChanged`
  ⇒ artwork suppressed in preview (empty id set) + `design_changed` Alert. Match
  runs inside `measureWithLayersShown` (getBBox is zero inside `display:none`).
- Repeat Finish **replaces** the previous `data-pnc-cut` layer inside the same
  BatchCommand (`deleteLayerByName` + `identifyLayers` resync before createLayer).
- The resume entry bypasses the startFreshRun guards (preference may have been
  turned off, or content hidden, since the finish); Start Over does not — on
  failure the alert shows, the dialog closes, and the config is kept.
- Resume previews and snapshot matching tolerate the fully hidden design:
  `renderContent` force-shows cloned layers when `isResume`, and the match
  runs inside `measureWithLayersShown`.

## Gotchas

- `getBBox()` returns zeros inside a `display:none` subtree — wrap DOM
  measurement of possibly-hidden layers in `measureWithLayersShown` (measure.ts).
- Layer-mode caveats (accepted): serialized `<use>` needs its symbol alive in
  live defs; `cloneLayerConfig` reads the LIVE source layer's machine params on
  the first Finish only — a repeat Finish clones the config from the replaced
  cut layer's detached group instead, preserving the user's tuning.
- The generated cut layer is excluded everywhere design content is gathered
  (`getContentsLayers`, raster, PDF, preview clone) — always via
  `PRINT_AND_CUT_LAYER_ATTR`, never by name.
- `image_contour` / `detect_blobs` / `detect_tags` command strings are string-matched against
  fluxghost `cmd_mapping` — never rename unilaterally; after backend changes run
  `uv run python tools/ws_smoke.py` in ../fluxghost (must end ALL PASS).
- Mark type (`markType: 'dot' | 'aruco'`, `SheetSetupState`, picked in step 2,
  default `'dot'`): unlike the base it belongs to the SHEET — a printed sheet
  is only found by its own detector — so it is saved in the `.beam` config;
  a config without the field resumes as `'dot'`. Spec:
  `docs/prd/print-and-cut-aruco-marks.md`.
  - `'aruco'` prints a 12 mm DICT_4X4_50 tag (`TAG_SIZE_MM`) with a one-cell
    quiet zone (`TAG_QUIET_ZONE_MM`), drawn from the Promark calibration's
    `TAG_PATHS` (black cells only: the white ones show the base or the
    paper). Mark index = tag id (0 TL, 1 TR, 2 BL, 3 BR); printed sheets
    depend on that mapping.
  - Geometry reads the type through `getMarkHalfSizePx` (footprint: layout,
    paper fit), `getMarkReachPx` (what a camera tile must contain) and
    `getRefinePatchSizePx`; `computeMarkPositions` / `getContentBBox` default
    to `'dot'` for the calibration sheet, which keeps dots.
  - Detection: `detectMarkPoints` calls fluxghost `detect_tags` and returns
    centers with `id`; `findAlignment` then fits the one assignment the ids
    name (a missing or repeated id fails) — no orientation guess, so a sheet
    turned 180° aligns turned. In the smart sweep a tag can only be the mark
    it names and the upright-sheet angle limit is off.
  - Step 2 disables the option until `checkOpenCvSupport('detectTags')`
    passes (older fluxghost).
- Marks: 6 mm black dot on a 12 mm base disc. The disc is a setting of the
  user's printer, not of one sheet (some UV printers print nothing for pure
  white), so it lives in the app storage, NOT in the dialog store or the
  `.beam` config: key `pnc-mark-base` = `{ color, enabled }`, default white
  and on, read and written only through `utils/markBase.ts`. The next run and
  the next file start with the last setting, and `color` survives switching
  the base off. StepExport edits it: a switch, then a color row with gray
  presets from white down to `MARK_BASE_MIN_LUMA`, the darkest base the blob
  detector is trusted on (untested on hardware); a darker pick only warns.
  The PDF prints the disc; the dialog preview draws it in the export step
  only — over the align step's camera image it would hide the photographed
  mark. The align log records the current setting, which a resumed sheet may
  not have been printed with. `getContentBBox` inflates by the BASE radius so
  'fit' paper doesn't clip it. `PRINT_MARGIN_MM = 10` guards printer
  unprintable borders.
- Old dev `.beam` files saved before the 2026-07-30 config-key rename
  (`designBBox`/`cutSource: 'contour'` era) will not resume — re-Finish rewrites
  them.
- jsPDF swaps format dimensions against orientation — exportPdf derives
  orientation from the computed dimensions instead of state.

## Safe vs load-bearing for future work

- **Safe to change**: step sidebar UI, progress presentation, canvas styling,
  paper size list, mark sweep heuristics/budgets, contour cache strategy.
- **Load-bearing (coordinate before changing)**: `ResumeConfig` shape
  (persisted in .beam), `data-pnc-cut` and `data-pnc-hidden` attrs,
  `ContourState` semantics, the frozen-at-Finish rules above, fluxghost
  command names/params, the single-BatchCommand undo contract of
  `generateAlignedCutLayer`.
