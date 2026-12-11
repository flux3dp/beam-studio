# PRD: Print and Cut — ArUco alignment marks

| | |
|---|---|
| **Status** | Shipped — dot and coded-square (ArUco) marks; found on beamo II full-area shots and beamo regional sweeps. Open: decode rate on the other machines, repeatability against dots (§9), and the follow-ups in §10 |
| **Author** | Software team (with Claude Code) |
| **Created** | 2026-12-09 |
| **Target product** | Beam Studio desktop and web (web needs a fluxghost with `detect_tags`) |
| **Owner area** | Print and Cut dialog, fluxghost `/ws/opencv` |
| **Related code** | `packages/core/src/web/app/components/dialogs/PrintAndCut/` (`constants.ts`, `store.ts`, `utils/layout.ts`, `utils/markSvg.ts`, `utils/exportPdf.ts`, `CanvasManager.ts`, `utils/markBase.ts`, `utils/align/detectMarks.ts`, `utils/align/smartMarkSweep.ts`, `utils/align/refineMarkPatches.ts`, `steps/StepPaper.tsx`), `packages/core/src/web/helpers/api/open-cv.ts`, `packages/core/src/web/helpers/device/promark/calibration-tags.ts`, `packages/core/src/web/app/svgedit/autoAlign/imageContourDetection.ts` |
| **External repos** | `../fluxghost` #132 (`fluxghost/api/opencv.py`, `fluxghost/utils/camera/auto_pnp.py`, `docs/api/opencv.md`, `tools/ws_smoke.py`) |
| **Depends on** | beam-studio #1086 (mark base color in app storage, `utils/markBase.ts`) |

---

## 1. Summary

Print and Cut locates the printed sheet by four black dots, one outside each corner of the layout. A dot carries no identity: the camera sees "a dark round blob of about the right size", and anything else on the bed that looks like one (a screw hole, a dark spot in the artwork, a honeycomb cell under a transparent sheet) is a candidate. The fit then has to try every assignment of blobs to marks, and because the mark rectangle is 180° symmetric it has to guess the orientation.

This PRD adds a second mark type, **ArUco tags** (DICT_4X4_50, ids 0–3), selectable per sheet. A tag is rejected unless its bit pattern decodes, and it reports which corner of the sheet it is, so false positives and the orientation guess both go away. The four tag drawings already exist in the repo for the Promark camera calibration and are reused as they are.

Dots stay the default. The base color setting (#1086) applies to both mark types.

Decisions already made (2026-12-09): ArUco only, no AprilTag; start with a 12 mm tag; the base color is shared; the base color ships first as its own PR.

---

## 2. Background & current state

### 2.1 Marks today

- Size: `MARK_DIAMETER_MM = 6` dot on a `MARK_BASE_DIAMETER_MM = 12` base disc (`constants.ts:38-47`).
- Placement: `computeMarkPositions` (`utils/layout.ts:103`) puts one mark outside each corner of the grid box, offset by `markBaseRadiusPx`, in the order top-left, top-right, bottom-left, bottom-right.
- Paper: `getContentBBox` (`utils/layout.ts:149`) inflates the layout by `markBaseRadiusPx` around every mark; `StepPaper.tsx:48` warns `paper_too_small` when that box plus `PRINT_MARGIN_MM` does not fit.
- Drawing: two places build the same two circles — `utils/exportPdf.ts:80-84` (PDF) and `CanvasManager.setMarks` (`CanvasManager.ts:246`, preview).
- Base: `utils/markBase.ts` reads `{ color, enabled }` from app storage (`pnc-mark-base`); `getMarkBaseColor()` returns null when the base is off.

### 2.2 Detection today

- `detectMarkBlobs` (`utils/align/detectMarks.ts:24`) sends the image to fluxghost `detect_blobs` with an area window of 0.7–1.3 × the printed dot area and `min_circularity: 0.7`.
- `findAlignment` (`detectMarks.ts:84`) tries every 4-subset of the blobs against every permutation of the expected marks (up to C(20,4) × 24 Kabsch fits), keeps the fits within tolerance and picks the smallest rotation.
- `smartMarkSweep.ts` (regional machines) builds hypotheses from unlabeled blobs: a pair whose distance matches an expected mark pair, or a single blob assumed to be a given mark at near-0° rotation, then confirms them with targeted captures.
- `refineMarkPatches.ts` retakes a tile centred on each mark and keeps a `REFINE_PATCH_SIZE_PX` square (`constants.ts:54`, 12 mm).

### 2.3 ArUco pieces that already exist

- `helpers/device/promark/calibration-tags.ts`: `TAG_PATHS` holds ids 0–3 of DICT_4X4_50 as SVG path data in cell units (`TAG_CELLS = 6`: 4 × 4 data cells plus a one-cell border). The path covers the tag's **black** cells. The id order top-left, top-right, bottom-left, bottom-right (`CORNER_IDS`, line 21) is the same order `computeMarkPositions` returns.
- fluxghost `auto_pnp.detect_tags(img, k, d, is_fisheye)` (`utils/camera/auto_pnp.py:65`): ArUco detection for the Promark calibration. Not usable as it is: it expects **inverted** tags (engraved bright on black card, `detectInvertedMarker = True`), a raw camera frame, and undistorts the corners with `k` / `d`. Print and Cut prints normal (black on light) tags and searches the already rectified preview image. Its only caller is `cmd_auto_pnp_tags` (`api/camera_calibration.py:435`).
- fluxghost `/ws/opencv` (`api/opencv.py`) already hosts the one-shot `detect_blobs` and `image_contour` commands; `open-cv.ts` has the matching client methods and `checkOpenCvSupport` (line 253), which probes a command with a 1 × 1 image.

---

## 3. Goals & non-goals

**Goals**

1. A per-sheet mark type, `dot` (default) or `aruco`, chosen before printing and remembered with the sheet.
2. ArUco tags printed in the PDF and drawn in the preview from the existing `TAG_PATHS`.
3. Camera alignment that matches tags by id: no assignment search, no orientation guess, no false blobs.
4. The base color setting keeps working for both types.
5. An old backend degrades cleanly: the option is unavailable, dots still work.

**Non-goals**

- AprilTag or any other dictionary.
- Changing the offset calibration flow (`calibration/`): its vernier sheet keeps dots.
- Using the tag's four corners for a better fit, or its pose for the sweep (see §10).
- A user-adjustable tag size.
- Changing dot detection.

---

## 4. Scenarios

1. **Print with tags.** A user whose bed or material produces false dots picks ArUco, exports, prints, and aligns.
2. **Repeat run.** The file is saved after Finish; reopening it and choosing *Continue to Alignment* aligns the already printed sheet with the mark type it was printed with.
3. **Old file.** A `.beam` saved before this feature resumes with dots.
4. **Old backend.** On web with a fluxghost that lacks `detect_tags`, the ArUco option cannot be picked.
5. **Sheet rotated 180°.** With tags, the sheet aligns in the orientation it was actually placed in.

### 4.1 Acceptance criteria

**S1 — Print with tags**

- Operate: open Print and Cut on a file with a UV Print layer → step 2 (paper) → set *Mark type* to ArUco → step 3 → Export PDF.
- Done when:
  - Step 2 preview shows four tags, ids 0–3 at top-left, top-right, bottom-left, bottom-right, each 12 mm wide with its black border intact.
  - The PDF, printed at 100 %, measures 12 mm across each tag (± 0.2 mm) and each decodes with a stock ArUco detector (DICT_4X4_50) to the expected id.
  - Step 4 *Align* finds four marks and the overlay lands on the photographed sheet within the existing tolerance readout.
- Edge cases:
  - Switching the type changes the mark footprint: on a fixed paper size the `paper_too_small` warning appears or clears accordingly; on *fit* the paper grows.
  - Base off: tags print with no base square. Base on with a color: a base square in that color under each tag, the same color in the step 3 preview.
  - A base color darker than the threshold shows the same warning as with dots.
  - Grid copies: still four tags around the whole grid, not per copy.

**S2 — Repeat run**

- Operate: Finish, save, reopen, *Continue to Alignment*.
- Done when: the resume screen draws tags (not dots) and alignment searches for tags.
- Edge case: the user changed nothing else; the frozen `markPositions` are used as saved.

**S3 — Old file**

- Operate: open a `.beam` finished before this feature, *Continue to Alignment*.
- Done when: dots are drawn and searched for; no error.

**S4 — Old backend**

- Operate: web build against a fluxghost without `detect_tags`, open step 2.
- Done when: the ArUco option is disabled with a hint that the backend must be updated; dots work as before.
- Edge case: a file saved with tags is resumed on such a backend → alignment fails with a message naming the backend, not a generic "marks not found".

**S5 — Rotated sheet**

- Operate: print with tags, place the sheet rotated 180°, Align.
- Done when: the overlay is rotated 180° with the sheet. (With dots the same placement fits at ~0° and the cut is wrong; that behaviour is unchanged.)

**Detection failures (all types)**

- Fewer than four expected ids found: alignment fails as "marks not found" does today, and the log records which ids were seen.
- An expected id found more than once (every sheet prints the same four ids, so an offcut or the previous sheet on the bed does this): each choice of one copy per id is fitted against the printed rectangle. Exactly one choice within tolerance aligns; none, or more than one (two whole sheets, or a stray copy within tolerance of the sheet's own tag), fails the same way. The full-image search and the regional sweep follow the same rule.

---

## 5. Must not change

| Shared file / function | Caller — behaviour that must stay |
|---|---|
| fluxghost `auto_pnp.detect_tags` | `cmd_auto_pnp_tags` (`api/camera_calibration.py:435`) — same tags, same undistorted corners, same rejected count for the Promark calibration frames |
| fluxghost `api/opencv.py` `cmd_mapping` | `upload`, `sharpen`, `detect_blobs`, `image_contour` — names, params and replies unchanged |
| `helpers/api/open-cv.ts` | Sharpen dialog — upload / sharpen flow unchanged; `computeContourPathD` — `imageContour` unchanged; `detectMarkBlobs` — `detectBlobs` unchanged; `PrintAndCut/index.tsx:32`, `calibration/index.tsx:21` — `checkOpenCvSupport('imageContour')` probe unchanged |
| `helpers/device/promark/calibration-tags.ts` | `PromarkTagFigure.tsx`, `buildTagScene`, `pairTags` — read only, the file is not edited |
| `interfaces/ILang.ts` + 23 lang files | additive keys only |
| `ResumeConfig` (`.beam` miscData `pnc`) | files saved before this feature — resume with dots; the shape only gains an optional-by-default field |
| Print and Cut with `markType: 'dot'` | every existing flow — mark positions, PDF, preview, detection window, sweep, refine patch size and tolerances identical to today |
| `svgedit/autoAlign/imageContourDetection.ts` (gains `setPaused`) | `autoAlign/index.ts` — snap-to-object reads `contours` / `isEnabled()` as before; outside a Print and Cut dialog the detection still runs whenever a preview batch ends, the preview is cleared, or the preference is switched on. While a dialog holds the store nothing runs; one run follows when it lets go, and only if the preview changed |
| `PrintAndCut/store.ts` `init` / `initFromConfig` / `reset` | every dialog entry (fresh run, resume, offset calibration) — pauses on entry, resumes on `reset`; a dialog that never resets would leave snap-to-object without new contours |
| `calibration/` (offset calibration) | `exportCalibrationPdf.ts`, `alignByCamera({ applyCalibration: false })` — vernier sheet keeps 6 mm dots and dot detection |

---

## 6. Design

### 6.1 Mark geometry

| | Dot | ArUco |
|---|---|---|
| Mark | 6 mm disc | 12 mm square tag (6 cells × 2 mm) |
| Base (footprint) | 12 mm disc | 16 mm square (one-cell quiet zone per side) |
| Half footprint | 6 mm | 8 mm |
| Reference point (`markPositions`) | disc centre | tag centre |

The quiet zone is not optional: the detector finds a tag by the contrast between its black border and what surrounds it. The footprint is reserved whether or not the base is printed, so the artwork and the paper edge never touch the border.

`constants.ts` gains one lookup, and every place that reads `markBaseRadiusPx` for layout reads it instead:

```ts
export type MarkType = 'aruco' | 'dot';
/** Half of the footprint a mark reserves on the sheet, in canvas px */
export const getMarkHalfSizePx = (markType: MarkType): number => ...
```

Consumers: `computeMarkPositions` and `getContentBBox` (`utils/layout.ts`), `zoomToMarks` (`CanvasManager.ts:238`), the workarea-bounds and tile-containment checks in `smartMarkSweep.ts:178-192`, `REFINE_PATCH_SIZE_PX` (`refineMarkPatches.ts`, 12 mm today; a tag needs its whole 16 mm footprint plus slack — 24 mm).

### 6.2 State

`markType: MarkType` goes in `SheetSetupState` (`store.ts:74`), default `'dot'`. That puts it in `ResumeConfig` for free, and `initFromConfig`'s `{ ...initialState, ...config }` makes an old config resume as `'dot'`.

Unlike the base color, the mark type belongs to the sheet: a printed sheet can only be aligned with the detector that matches what is on it. So it is persisted with the file, not in app storage.

`setMarkType` goes through `withFullBBox`, because the footprint moves the marks.

### 6.3 Drawing

One builder replaces the two hand-written circle pairs:

```ts
/** SVG markup of a sheet's marks (base, then mark), in canvas px */
export const buildMarksSvg = (marks: MarkPosition[], markType: MarkType, baseColor: null | string): string
```

- dot: the two `<circle>`s of today.
- aruco: optional base `<rect>` (16 mm), then `<path d={TAG_PATHS[index]} fill="#000">` with `translate(cx - 6 mm, cy - 6 mm) scale(2 mm)`. The white cells are simply not drawn: they show the base, or the paper.

`exportPdf.ts` embeds the string; `CanvasManager.setMarks` assigns it to `marksGroup.innerHTML`. The mark index is the tag id.

White cells showing the base means a dark base lowers the tag's contrast exactly as it does for a dot, so the existing luma warning needs no change.

### 6.4 UI

A *Mark type* row in **step 2 (paper)**, not next to the base switch in step 3: the type changes the footprint, and step 2 is where the paper-fit warning lives. Changing it in step 3 could push the layout off a paper the user already confirmed.

The options read *Dot* and *Coded Square* (zh-tw 圓點 / 定位方塊): "ArUco" means nothing to a user who has not met it, so the name says what it looks like and what it is for.

The coded-square option is enabled by `checkOpenCvSupport('detectTags')`, probed when step 2 mounts. A sheet already saved with tags keeps the option selected on a backend without the command, so resuming it does not silently turn it into dots.

### 6.5 fluxghost: `detect_tags`

New one-shot command on `/ws/opencv`, same upload flow as `detect_blobs`:

```
→ detect_tags 152833 {"tag_size": 120}
← {"status": "continue"}
→ <binary>
← {"status": "ok", "tags": [{"id": 0, "corners": [[x, y], [x, y], [x, y], [x, y]]}, ...]}
```

- Image decoded like `detect_blobs` (PIL → RGB → BGR). Dictionary DICT_4X4_50, normal polarity, `CORNER_REFINE_SUBPIX`, no undistortion: corners are in the uploaded image's own px, clockwise from the tag's own top-left.
- Optional json params: `tag_size`, the tag's side in px of the uploaded image. With it the adaptive threshold windows run from one to three cells in three passes. OpenCV's defaults (3 / 13 / 23 px) are smaller than the 20 px cell of a 120 px tag: on a beamo II refined shot the mottled black of two tags broke up and no quad was found; with `tag_size` the same image gives all four, also scaled down to 0.35.
- Every tag found is returned, repeated ids included; filtering is the client's job (same contract as `auto_pnp.detect_tags`).
- Implementation: split the detector call out of `auto_pnp.detect_tags` into a helper that returns raw corners, parameterised by polarity and ignored margin; `auto_pnp.detect_tags` keeps its signature and adds the undistortion on top. The Promark value `TAG_IGNORED_MARGIN = 0.33` is there for burn spread and is not carried over: printed tags use the OpenCV default.

### 6.6 beam-studio: detection and matching

`open-cv.ts`: `detectTags(blob, { tag_size })` and `'detectTags'` in `ProbeableCommand`; the three upload commands share one private `uploadCommand`.

`utils/align/detectMarks.ts`:

- `detectMarkPoints(blob, ratio, markType)` → `DetectedMark[]` (`Point` plus an optional `id`) for both types. Tags: `tag_size = TAG_SIZE_MM × dpmm × ratio`, ids above 3 dropped, centre = mean of the four corners (the preview image is rectified, so the mean is the centre).
- Matching by id: expected mark *i* ↔ tag id *i*. All four present exactly once → one `fitRigidTransform` call, checked against the same tolerance. An id missing → no fit. An id present more than once → every choice of one copy per id is fitted (at most `MAX_TAG_CHOICES`), and the fit counts only when it is the single one within tolerance. `detectedCount` is the number of expected ids seen.
- `detectFromBackground` branches on `markType`; its return type (`MarkSearch`) is unchanged, so `capture.ts` and `alignByCamera.ts` need no new branches beyond passing the type down.

`smartMarkSweep.ts`: the hypothesis machinery stays. With tags each point comes with its mark index, so the pair lock only considers the pair the two ids name, and the single anchor skips its priority list. Rotation limits (`MAX_SMART_ANGLE_RAD`) no longer apply to an id-matched fit. A hypothesis picks the copy of an id that lies where it predicts; when the sweep has seen an id twice (`hasRepeatedId`), the marks it confirmed are only returned if `findAlignment` over everything seen agrees there was a single choice.

A tag only decodes whole, and on a small tile (beamo: about 45 mm) it often lies across two. For tags each tile is searched together with a tag's width (`2 × markReachPx`) of what its neighbours already stamped; dots keep the tile-only search, a blob cut by the tile edge being filtered as before.

The sweep stamps one tile at a time and the snap-to-object detection took each for a finished batch (a "detecting objects" toast per tile). The store pauses it for as long as a dialog is open (§5).

`alignLog`: `run` records `markType`; `detect` records the ids seen.

---

## 7. Data contracts

- **`.beam` miscData `pnc`** (`ResumeConfig`): `+ markType: 'aruco' | 'dot'`. Absent = `'dot'`.
- **fluxghost `/ws/opencv`**: `+ detect_tags <file_length> [<json_params>]` (`tag_size`, optional) → `{status: 'ok', tags: [{id: number, corners: [[number, number] × 4]}]}`. Documented in `../fluxghost/docs/api/opencv.md`; covered by `tools/ws_smoke.py`.
- **Tag ↔ mark mapping**: id 0 top-left, 1 top-right, 2 bottom-left, 3 bottom-right — the index into `markPositions`. Fixed; a printed sheet depends on it.
- **i18n**: `print_and_cut.mark_type`, `mark_type_dot`, `mark_type_aruco`, `mark_type_unsupported`, `alignment.refine_failed`, `alignment.duplicate_marks` (shown instead of `detect_failed` when several sets of tags fit).

---

## 8. Rollout — PR plan

1. **fluxghost #132** — `detect_tags` command with `tag_size`, the shared `find_tags` helper, `docs/api/opencv.md`, a `ws_smoke.py` check with a generated tag sheet. Its release decides the minimum backend.
2. **beam-studio** — one PR, reviewed commit by commit: layout by mark type, drawing and the step 2 selector, detection and id matching, `tag_size`, the padded tile search, the detection pause, skill update (`.agents/skills/print-and-cut/SKILL.md`).

---

## 9. Open decisions

1. **Tag size.** 12 mm (2 mm cells). Measured 2026-12-10: all four tags found on a beamo II full-area shot and on a beamo regional sweep (tags about 119–120 px wide at 10 px/mm). Still to confirm: decode rate on a regional preview and on a full-area shot at the bed corners, per supported machine. If full-area shots fail, either grow the tag or rely on the existing dual-mode fallback to the regional sweep.
2. ~~**Where the selector goes.**~~ Step 2 (§6.4), named *Coded Square* / 定位方塊 (2026-12-10).
3. **Remember the last mark type.** Proposed: no — default `dot` every fresh run. A user who always needs tags would pick it every time; storing the last choice in app storage (like the base) is a small follow-up if asked for.
4. **Centre vs corners.** Proposed: fit on the four tag centres, so tolerance and the fit readout mean the same for both types. Whether tag centres are as repeatable as blob centroids at 12 mm is unmeasured; compare against the offset-calibration repeatability before calling ArUco equal in accuracy.
5. ~~**Detector parameters.**~~ Threshold windows follow `tag_size` (§6.5, 2026-12-10); the defaults failed the other way round from what was expected: too small for a 120 px tag, not too large. The Promark cell margin (`perspectiveRemoveIgnoredMarginPerCell = 0.33`) is deliberately not carried over (agreed 2026-12-10): it compensates for burn spread, and on a 2 mm cell it would leave too few pixels to read. `find_tags` keeps it as a parameter; it is the first thing to try if a printer's ink bleed lowers the decode rate.

---

## 10. Risks & follow-ups

- **Smaller features than a dot.** A 2 mm cell is a third of the dot's diameter. Printers that bleed, or UV prints on textured material, may merge cells. Dots remain the fallback, and the selector says so.
- **Transparent material over a dark bed with the base off.** The white cells become the bed colour and the tag does not decode. The base is on by default; no extra guard planned.
- **Follow-up: pose from one tag.** A single tag's corners give position and rotation, which could place all other marks after the first sweep tile. Not in this scope: the sweep already locks on after two marks.
- **Follow-up: 16-point fit.** Using all corners averages camera noise further; changes what the residual means, so it needs its own tolerance review.
- **Follow-up: tags on the offset calibration sheet.**
- **A failed second detection no longer reads as a perfect fit.** After the refine patches are retaken the marks are detected again; if that fails, `alignByCamera` falls back to the first pass. It used to report success with an error of 0 (the located marks fitted onto themselves); seen on beamo II before `tag_size`, with two of four tags lost in the patches. Now the store's `isRefineFailed` puts a warning in the align step, the success toast is skipped and the readout shows the redetection that was turned down. Applies to dots as well. Machines that skip the refinement still read 0 there.
- **Resuming a tag sheet on a backend without `detect_tags`**: `alignByCamera` probes the command first and shows `mark_type_unsupported` instead of running the camera into "marks not found".
- **A stored Print and Cut offset moves the overlay off the photo by design.** It shows where the laser will land. On machines that keep the offset in app storage (beamo), a stale value looks exactly like a detection error: all four marks off by the same amount; the `calibration-offset` log line tells them apart.
- **Follow-up: half-pixel conventions (both mark types, not part of this feature).** Two constant offsets were measured while testing the tags, each from mixing OpenCV's pixel-centre coordinates with a canvas that counts from the pixel's corner. They point in opposite directions and must be fixed together, in their own PR:
  - *Mark detection*: `detectMarkPoints` (`utils/align/detectMarks.ts`) uses the centre fluxghost returns as a canvas coordinate, so every mark sits 0.5 px (0.05 mm at 10 px/mm) up and left of where the image shows it. A tag drawn on pixels 200–320 is reported with its centre at 259.5.
  - *Fisheye dewarp*: `build_grid_map` (fluxghost `utils/camera/corner_detection/apply_points.py`) puts bed position x mm on output pixel index x × 5, and the preview draws that image from canvas (0, 0), so the full-area and region previews of fisheye machines sit about 0.1 mm right and down. Measured with a synthetic pinhole camera and an area-sampled square: +0.08 mm in x, +0.10 mm in y, size unchanged. Not measured with real fisheye parameters. Machines whose preview is a photo centred on the camera position (beamo, Beambox) are not affected: their camera calibration absorbs a constant.
  - On a fisheye machine the two partly cancel (about 0.05 mm right and down); fixing only the detection would double it. The Print and Cut offset calibration and a hand-tuned camera offset both absorb whatever is there today, so a fix shifts every calibrated machine by the same amount and needs a release note asking for a recalibration. Nudging the overlay by 0.05 mm on a beamo sheet was barely visible (2026-12-10), so this waits for its own PR.

---

## 11. Test plan

Maps onto §4.1.

- **Unit (beam-studio)**: `computeMarkPositions` / `getContentBBox` per mark type; `buildMarksSvg` per type and base state; id matching (all four, one missing, a stray copy, two copies that both fit, two whole sheets, foreign ids ignored, 180° placement); `initFromConfig` with a config lacking `markType`; existing dot specs unchanged.
- **fluxghost**: `ws_smoke.py` — generated image with tags 0–3 returns four ids with corners within 1 px; an image with no tag returns an empty list; `ALL PASS`. Promark `auto_pnp_tags` fixtures give identical output before and after the helper split.
- **Manual**: S1–S5 on one regional machine and one full-area machine; printed size check with a ruler; base on / off / gray; grid 2 × 2; paper *fit* and A4 at the fit boundary.
- **Hardware matrix for decision 1**: decode rate of 12 mm tags per machine and preview mode, recorded in this PRD when measured.
