# PRD: Automatic solve-PnP for Promark (ArUco marks)

| | |
|---|---|
| **Status** | Draft. Decisions 1 to 7 settled; three test engravings measured on one MOPA 100 W unit (220 mm lens, 2026-11-27, §11); nothing implemented |
| **Author** | Beam Studio team |
| **Created** | 2026-11-27 |
| **Target product** | Beam Studio (desktop + web), fluxghost 2.5.9 (new `auto_pnp_tags` command; 2.5.9 is not released yet, so the tag is moved) |
| **Owner area** | Promark camera calibration dialog, fluxghost camera calibration API |
| **Related code** | Dialog: `packages/core/src/web/app/components/dialogs/camera/PromarkCalibration.tsx`, `camera/common/SolvePnP.tsx`, `camera/common/CheckPnP.tsx`, `camera/common/showNotEnoughMarksAlert.ts`; engraving task: `packages/core/src/web/helpers/device/promark/calibration.ts` (`loadCameraCalibrationTask`, `assets/fcode/promark-calibration-<width>.bvg`); webcam: `packages/core/src/web/helpers/webcam-helper.ts`, `helpers/device/promark/camera-rotation.ts`; constants: `packages/core/src/web/app/constants/fisheyeCameraConstants.ts` (`promarkPnPPoints`); API client: `packages/core/src/web/helpers/api/camera-calibration.ts` |
| **Companion PRD** | `docs/prd/auto-solve-pnp.md` (phases 1 and 2: `fbm2`, laser head, `ado1`, wide-angle). Its decision 12 records why the dot pattern does not work on Promark |
| **External repos** | fluxghost: `fluxghost/api/camera_calibration.py`, `fluxghost/utils/camera/auto_pnp.py` (`undistort_centers`), `docs/api/camera-calibration.md`, `tests/usage/`, `tools/ws_smoke.py` |
| **Playground** | `~/Desktop/experiment-data/auto-pnp/fpm1-220/tags/` (tag SVGs, `make_tags.py`, `detect_tags.py`, frames, `NOTES.txt`); not in the repo |

---

## 1. Summary

Promark (`fpm1`) camera calibration ends like the other models: engrave marks at known laser
coordinates, photograph them, pair each image point with its laser coordinate, solve the pose.
Today the user drags 8 points by hand. Phases 1 and 2 made that pairing automatic for the other
models with dot marks; on Promark the dots show as 2.3 to 3.2 px blobs, too small to tell from
dust and the red pointer (companion PRD, decision 12 and §11).

This phase replaces the dots with four ArUco tags (`DICT_4X4_50`, ids 8 / 9 / 6 / 4 at the top-left,
top-right, bottom-left and bottom-right). A tag carries its own identity, so there is nothing to
match: fluxghost finds the tags, Beam Studio pairs their corners with the layout and solves. The
user presses Start Engrave and lands on the check step. Promark engraves fast, which is what
makes the larger filled marks affordable.

## 2. Background & current state

- `PromarkCalibration.tsx` steps: `PRE_CHESSBOARD` (Skip reuses the stored intrinsics) →
  `CALIBRATION` (chessboard or ChArUco) → `PUT_PAPER` (engrave, or Skip) →
  `SOLVE_PNP_INSTRUCTION` → `SOLVE_PNP` (drag 8 points, `promarkPnPPoints[workareaWidth]`) →
  `CHECK_PNP` → `promarkDataStore.set(serial, 'cameraParameters', …)`. The same component runs
  inside the machine setup (`pages/InitializeMachine/Promark/InitCameraCalibration.tsx`,
  `renderWrapper`).
- The engraving is `assets/fcode/promark-calibration-<width>.bvg` for widths 70 / 110 / 150 / 200 /
  220 (one per lens), loaded into Swiftray by `loadCameraCalibrationTask`
  (`helpers/device/promark/calibration.ts`), 8 filled circles of 0.3 mm radius. Power by source:
  UV weakest output, MOPA 100 W 20 %, Desktop 50 W 40 %, else 100 %; speed 1000 mm/s; frequency
  and pulse width from `getDefaultConfig()` (27 kHz, 500 ns); fill interval default 0.01 mm.
- The camera is a USB webcam on the computer, not on the machine. `webcam-helper.ts` asks
  `getUserMedia` for 2400 × 1600 (`WebCamConnection` constructor, line 80); `getPicture({ rotate180 })`
  turns the frame 180° on a canvas when the stored flag says so (desktop / MOPA cameras are
  mounted upside down since the camera was changed, UV ones are not; `camera-rotation.ts`).
  Frames reach fluxghost already turned.
- Exposure: the webcam runs on its own auto exposure; Beam Studio sets none on Promark.
- The phase 1 / 2 automatic step (`common/autoLocateMarks.ts`) shoots through
  `deviceMaster.takeOnePicture` and sets the machine camera's exposure; neither applies to a
  webcam, so Promark gets its own capture.

## 3. Goals & non-goals

**Goals**
- G1. From Start Engrave to `CHECK_PNP` with no dragging, on every Promark lens.
- G2. One engraving, one photo in the normal case.
- G3. A failure says why and offers the manual steps, as phases 1 and 2 do (companion decision 4).

**Non-goals**
- The intrinsics step (chessboard / ChArUco) stays as it is.
- Native camera resolution: the webcam gives 3264 × 2448, but `k` / `d` live in the 2400 × 1600
  frame Chrome crops from it (§11.3); 2400 × 1600 already finds every tag.
- Exposure control on the webcam.
- Switching off the red pointer: it cannot be switched off and does not disturb the tags (§11.2).

## 4. Scenarios

- S1. Recalibrate, intrinsics kept: Skip at `PRE_CHESSBOARD` → `PUT_PAPER` → Start Engrave →
  automatic step → `CHECK_PNP` → Save.
- S2. Full calibration: chessboard / ChArUco, then as S1.
- S3. Machine setup (`InitCameraCalibration`): as S2 inside the setup wrapper.
- S4. A tag is not found (burnt, covered, out of view): message, then Cancel or Calibrate
  Manually.

## 5. Acceptance criteria

**A1 Automatic calibration (S1).** Promark with stored parameters, 220 mm lens, black card on the
bed. Calibration → Skip → Start Engrave. Expected: four tags engraved in the corners; a progress
message while locating; the dialog opens `CHECK_PNP` without a drag screen; the grid lines up with
the engraving; Save stores the parameters (`promark-store`, `cameraParameters`).

**A2 Every lens.** A1 on each lens fitted to the unit (70 / 110 / 150 / 200 / 220). Expected: the
same; the tags lie inside the field and inside the camera view.

**A3 Machine setup (S3).** Run the Promark setup to the camera step. Expected: A1 inside the setup
wrapper; finishing continues the setup.

**A4 Missing tag (S4).** Cover one tag with paper after the engraving (Skip the engraving on a
second run with the sheet in place). Expected: the alert names the number found (3 of 4) with
Cancel and Calibrate Manually; Cancel returns to `PUT_PAPER`; Calibrate Manually opens the manual
steps with the found corners already placed (decision 3).

**A6 Turned camera.** Run A1 with the rotation choice the unit was calibrated with, then a second
unit or a stored flag of the other kind if available. Expected: both solve; the check step grid
lines up (decision 6).

**A7 Retry paths.** (a) From `CHECK_PNP` press Back and run again: the second run uses its own
photo, never the first run's points. (b) Close the dialog while locating: nothing is solved or
saved afterwards. (c) A failure, then Start Engrave again: succeeds without leftovers.

Edge cases:

| Case | Expected |
|---|---|
| Red pointer in view | Ignored; it is a dot, not a tag |
| Old dot marks or an older tag sheet in view | A second tag with the same id: fail with `DUPLICATE_TAG`, never a guess (decision 7) |
| Webcam gives no frame | The existing `connectWebcam` timeout (5 s), then the failure alert |
| Over-exposed engraving | Found (§11.1: the engraving saturates at 253 and is still found in every frame) |
| Dust, old dots, text on the sheet | Never taken for a tag: a candidate must have the square border and decode to one of the four ids. Every frame of §11 had a few rejected candidates and no false tag |
| Skip at `PUT_PAPER` on a sheet engraved for another lens (one set, ids right, positions wrong) | Solves to a wrong pose without any error or high residual; the grid at `CHECK_PNP` does not line up with the engraving and the user goes back. The manual flow has the same case |

## 6. Must not change

| Shared code | Callers — expected behaviour |
|---|---|
| `helpers/device/promark/calibration.ts` | `PromarkSettings.tsx`, `ConnectionTest.tsx`, `ZAxisAdjustment.tsx` (`generateCalibrationTaskString`, `loadTaskToSwiftray`) — same tasks; only `loadCameraCalibrationTask`'s scene changes, and only for `PromarkCalibration` |
| `helpers/api/camera-calibration.ts` | every calibration dialog — one method added, the rest untouched |
| `constants/fisheyeCameraConstants.ts` | `promarkPnPPoints` removed with the dot engraving (its only users are `PromarkCalibration.tsx`'s `SOLVE_PNP` and `CHECK_PNP`); the other models' points untouched |
| `camera/common/SolvePnP.tsx`, `CheckPnP.tsx` | all dialogs — not changed; Promark passes other `refPoints` / `initialPoints` |
| `webcam-helper.ts` | preview, calibration — not changed |
| `PromarkCalibration.tsx` | `camera/index.tsx` (`showPromarkCalibration`), `InitCameraCalibration.tsx` — same props, same steps before `PUT_PAPER` |
| fluxghost `camera_calibration.py` | every dialog — one command added to `cmd_mapping` |

## 7. Design

### 7.1 Marks

- Dictionary `DICT_4X4_50`: the fewest cells (6 × 6 with the border), so the largest cell for a
  given tag size. Ids 8 (top-left), 9 (top-right), 6 (bottom-left), 4 (bottom-right).
- Inverted: the tag's black cells are engraved and show bright on black card; the bare card
  around the tag is its quiet zone. fluxghost detects with `detectInvertedMarker`.
- 20 mm tags on every lens, the same span on both axes (decision 1):

  | Lens (field) | Tag span, mm | Centres, mm | Gap between tags |
  |---|---|---|---|
  | 220 | 20–40, 180–200 | 30, 190 | 140 |
  | 200 | 20–40, 160–180 (to confirm) | 30, 170 | 120 |
  | 150 | 20–40, 110–130 | 30, 120 | 70 |
  | 110 | 10–30, 80–100 | 20, 90 | 50 |
  | 70 | 10–30, 40–60 | 20, 50 | 10 |

  A smaller lens brings the bed closer to the fixed camera, so a 20 mm tag has more px there
  than at 220, the case measured in §11.
- The scene is built at run time from constants, not stored as `.bvg` files, so the drawing and
  the solve cannot drift apart (decision 2): one SVG path `d` per id (the engraved cells of a
  20 mm tag, cells of a row merged into one rectangle, as `make_tags.py` writes them, in scene
  px at `constant.dpmm`), placed per lens with `transform="translate(x y)"` from the layout of
  the table above. The layer keeps the parameters `loadCameraCalibrationTask` sets today, apart
  from the fill interval (decision 8). Swiftray applies the `transform` of a path and of every
  ancestor group (`getNodeTransform` in `src/parser/mysvg/mysvg-helper.h`, used for `QSVG_PATH`
  nodes in `processMySVGNode`, `src/parser/mysvg/mysvg-functions.h`; since 2024), so the
  `translate` may sit on the path or on a wrapping `<g>`. The same function skips a filled path
  whose fill is near white (grey above 248), so the tags keep a dark fill such as the layer
  colour the `.bvg` files use.

### 7.2 Flow

`PUT_PAPER` → Start Engrave: the tag scene is engraved, then a new `AUTO_SOLVE_PNP` step: grab
one frame with `getPicture({ rotate180 })` → `auto_pnp_tags` → pair corners with the layout →
`solvePnPCalculate(0, imgPoints, refPoints)` → `CHECK_PNP`. There is no old-backend branch
(decision 4). Skip at `PUT_PAPER` (a sheet already engraved) goes to the same step. The manual
steps after a failure drag the four outer tag corners (decision 3). Cancellation is checked after the photo, after the
detection and before the solve (lesson of the #1063 reviews).

### 7.3 Pairing and solve

ArUco reports each tag's corners clockwise from the tag's own top-left, whatever way the photo is
turned. The bed coordinates of tag `id` with centre `(cx, cy)` and size `s` are
`(cx − s/2, cy − s/2)`, `(cx + s/2, cy − s/2)`, `(cx + s/2, cy + s/2)`, `(cx − s/2, cy + s/2)`.
All 16 corners go to the solve at their nominal 20 mm positions (decision 5). The burn spread
makes every tag about 0.3 mm larger per side, but with the four tags placed symmetrically about
the field centre the outward shifts cancel and the pose is the same as from the four centres
(§11.6). **Constraint:** the layout of every lens keeps the four tags symmetric about the field
centre; a one-sided layout would turn the spread into a scale error.

The residuals are logged, not gated: the corner rms carries the spread (about 0.5 mm on its
own), and both corner and centre rms carry how well the unit's `k` / `d` fit (0.55 mm of centre
rms on the measured unit). The gate of the dot flow existed to catch a stray blob taken for a
mark, which a tag cannot be. `CHECK_PNP` stays the check, as in the manual flow.

## 8. Data contracts

`auto_pnp_tags <file_length>` → `{"status": "continue"}` → binary upload of the frame →

```
← {"status": "ok", "tags": [{"id": 8, "corners": [[x, y], [x, y], [x, y], [x, y]]}, ...], "rejected": 3}
```

Corners undistorted into the same px space `solve_pnp_calculate` takes (`undistort_centers` in
`auto_pnp.py`, padded fisheye / pinhole by the stored `is_fisheye`). Every tag found is returned, a
repeated id included (a list, so that the frontend can tell `DUPLICATE_TAG`); picking ids is the
frontend's job. `rejected` (candidate squares that did not decode) is for the
log. Fails: `NO_DATA` without stored `k` (as `auto_pnp_detect`). Detector: `DICT_4X4_50`,
`detectInvertedMarker = True`, `cornerRefinementMethod = CORNER_REFINE_SUBPIX`,
`perspectiveRemoveIgnoredMarginPerCell = 0.33` (§11.1).

Frontend result: `{ success: true, points, rms: { corners, centres } }` (rms for the log) or
`{ success: false, reason: 'NOT_ENOUGH_MARKS' | 'DUPLICATE_TAG' | 'NO_IMAGE' | 'CANCELLED', found, initialPoints? }`.

## 9. Rollout

1. fluxghost: `auto_pnp_tags`, tests on the frames of §11, API doc, `ws_smoke`, still 2.5.9 (flux3dp/fluxghost branch `feat/auto-pnp-tags`).
2. Beam Studio, stacked on the wide-angle PR: layout + scene builder, `AUTO_SOLVE_PNP` step,
   manual option, 23 languages, CD to the moved fluxghost 2.5.9 tag, this PRD and the `camera-calibration`
   skill.

## 10. Open decisions

1. ~~**Tag size and place per lens.**~~ Settled 2026-11-27: 20 mm tags on every lens, placed
   as in the table of §7.1. The 220 mm lens puts the bed furthest from the fixed camera, so it is
   the worst case (3.1 to 3.3 px/mm native, 2.2 to 2.4 at 2400 wide); smaller lenses only add
   px. On 70 the tags are 10 mm apart, more than the 3.3 mm quiet zone a tag needs, and the
   corners still span 10 to 60 mm of the 70 mm field. Open: the 200 mm row, and one photo per
   lens (A2).
2. ~~**Scene source.**~~ Settled 2026-11-27: generated from constants, one path per id moved
   into place with `translate` (§7.1).
3. ~~**Manual fallback target.**~~ Settled 2026-11-27: the dots are not engraved any more, so
   the manual steps drag the four outer tag corners (`(20, 20)`, `(200, 20)`, `(20, 200)`,
   `(200, 200)` at 220): sharp and visible, unlike tag centres. Found tags place theirs
   (`initialPoints`); missing ones start at their nominal position projected with the stored
   pose if any. `CHECK_PNP` shows the same points.
4. ~~**Telling an old backend.**~~ Settled 2026-11-27: not needed. Promark runs only in the
   desktop app (the web version has no Swiftray), and the desktop app ships with its own
   fluxghost, so the backend always has `auto_pnp_tags`. No probe, no dot fallback.
5. ~~**Which points solve.**~~ Settled 2026-11-27: the 16 corners at their nominal positions.
   They spread over more of the field than the 4 centres (10 to 60 mm of 70 on the smallest
   lens, against 20 to 50), and the burn spread cancels in a symmetric layout (§11.6). The 4
   centres alone solve to the same pose but leave nothing over. Residuals are logged, not gated
   (§7.3).
6. ~~**Turned camera.**~~ Settled 2026-11-27: no check. Tags are found whichever way the frame
   is turned and each corner keeps its identity, so a wrong `rotate180` still solves (the
   rotation goes into `rvec`). A6 confirms the preview lives with it.
7. ~~**Duplicate ids.**~~ Settled 2026-11-27: two tags with one id (a sheet reused at another
   lens) fail with `DUPLICATE_TAG` rather than pick one; the user takes a fresh sheet.
8. **Engraving parameters.** Fill interval 0.03 mm, frequency and pulse width default. Time and
   energy per area both go with 1 / (speed × interval), so a source can go as much faster as it
   has power to spare. `loadCameraCalibrationTask` already sets the power per source for the
   dots (MOPA 100 W 20 %, Desktop 50 W 40 %, UV its weakest output, the rest 100 %), all at
   1000 mm/s; the sources at 100 % have nothing to spare.

   | Source | Power / speed | Four 20 mm tags | State |
   |---|---|---|---|
   | MOPA 100 W | 60 % / 3000 mm/s | about 13 s | Settled 2026-11-27 (§11.5) |
   | Desktop 50 W | 80 % / 2000 mm/s | about 20 s | Proposed, not engraved |
   | MOPA 20 W / 60 W, Desktop 20 W / 30 W | 100 % / 1000 mm/s | about 40 s | Proposed, not engraved |
   | UV | weakest output (frequency), 1000 mm/s | about 40 s | Not engraved; may lack contrast on black card |

   MOPA 100 W could reach 100 % / 5000 mm/s, but that leaves no margin for a weaker source of
   the same model or an ageing one. Open: one engraving per source.

## 11. Measurements

### 11.1 First engraving (220 mm lens, MOPA 100 W, black card, 2026-11-27)

20 mm tags at 20 %, 1000 mm/s, fill interval 0.03 mm, the rest default (27 kHz, 500 ns). Six
frames grabbed straight from the webcam (ffmpeg, 3264 × 2448, auto exposure, red pointer on),
detected at native size and scaled to 2400 wide.

| | Native | 2400 wide |
|---|---|---|
| px per mm | 3.1 to 3.3 | 2.2 to 2.4 |
| px per cell | 10 to 11 | 7.5 to 8 |
| Tags per frame, default detector | 4, 4, 3, 4, 4, 4 | 3, 3, 3, 2, 3, 4 |
| Tags per frame, `perspectiveRemoveIgnoredMarginPerCell` 0.33 | 4 in all six | 4 in all six |

- The engraving saturates (253) against 12 to 32 for the card. Bright cells spread into dark
  ones: a lone dark cell is about two thirds of a cell wide. Sampling only the middle of each
  cell (the margin parameter, default 0.13) is what makes every frame decode.
- Corner spread over the six frames: 0.13 to 0.22 px.
- The raw frame is turned 180° (id 4 at the top-left); detection does not care.

### 11.2 Red pointer

Cannot be switched off from Beam Studio. It sat at the field centre after the first engraving
and about 15 mm from a tag after the third (§11.5); it produced no false tag and hid no tag in
any frame.

### 11.3 Frame geometry

The 2400 × 1600 frame Beam Studio stored on 2026-11-19 against today's native frame (96 chassis
features, residual 0.79 px): uniform scale 1.346 (x) / 1.346 (y), offset (17, 147) px. So Chrome
crops the 4:3 sensor frame to 3:2 rather than squeezing it, but not exactly by the textbook
(1.36, offset (0, 136)): native-resolution points cannot be mapped into the `k` / `d` frame by a
formula. Hence the non-goal.

### 11.4 Simulation before the engraving

Synthetic tags pasted into the 2026-11-19 frame (2.36 px/mm, contrast 150 as measured on the
dots): 15 mm 15 to 20 of 20 found, 20 mm and up 20 of 20, corner rms 0.5 to 1.1 px. The real
engraving did better than the simulation at 2400 wide once the margin parameter was set.

### 11.5 Faster engravings (same unit and sheet, 2026-11-27)

Two more sets of the four tags on the same sheet, each moved inward to save paper, at the same
energy per area: 40 % / 2000 mm/s and 60 % / 3000 mm/s. Six frames of all twelve tags; every id
appears three times, which also makes the frames a fixture for `DUPLICATE_TAG` (decision 7).

| Set | Found, margin 0.33, native / 2400 | Found, default margin, 2400 | Engraved cell (median) | Bare cell | Bleed |
|---|---|---|---|---|---|
| 20 % / 1000 mm/s | 24 / 24 of 24 | 23 | 170 to 249 | 11 to 22 | 0.10 to 0.15 |
| 40 % / 2000 mm/s | 24 / 24 | 20 | 191 to 239 | 13 to 19 | 0.12 to 0.18 |
| 60 % / 3000 mm/s | 24 / 24 | 21 | 205 to 224 | 16 to 20 | 0.11 to 0.16 |

Bleed is the share of dark-cell pixels brighter than halfway between the engraved and bare
levels. The three sets look alike: the mark follows the energy per area, not the speed, so the
burn spread (and with it the outward shift of the corners) does not grow with the speed.

### 11.6 Burn spread and the solve (first engraving, fluxghost fixture `fpm1_220_tags.jpg`)

The fixture is the native frame turned 180° and cropped / scaled to 2400 × 1600 as Chrome does
(the textbook crop, scale 1.36, 136 px off the top, fits the stored `k` / `d` better than the
crop measured in §11.3: 0.552 against 0.591 mm of centre rms). `k` / `d` are the unit's stored
ones (same values as on 2026-11-19).

- Homography from the 16 corners to the bed: 0.545 mm rms at the nominal 20 mm, lowest
  (0.291 mm) with the tags 0.3 mm larger per side.
- Cancellation, against the tag centres (which the spread does not move): a fit through all 16
  corners puts the centres 0.03 to 0.09 mm off; through only the outer corner of each tag
  0.49 to 0.74 mm toward the field centre; through only the inner corner 0.59 to 1.06 mm away
  from it. A fit through the 4 centres puts every corner outward of its tag centre (0.08 to
  0.91 mm, sideways within about 0.2 mm), more along the line to the field centre (0.5 to
  0.9 mm) than across it (0.1 to 0.35 mm), which looks like lens distortion `k` / `d` leave
  (`d` has k1 = 0) or galvo field shape; symmetric about the field centre either way.
- PnP poses from 16 corners at 20 mm, at 20.6 mm and from the 4 centres put a 10 mm grid over
  the whole 220 mm field within 0.07 mm of each other.
- PnP with the stored `k` / `d`: 0.76 mm corner rms, 0.55 mm centre rms. Shifting one tag by
  2 mm in eight directions gives 0.17 to 1.22 mm of centre rms: a wrong point can lower the
  residual when the model already misses by that much, so the rms is no gate. The stored pose
  (a manual calibration after 2026-11-19) predicts the tags within 1.2 to 1.5 mm.

## 12. Risks & follow-ups

- Other lenses not measured (decision 1).
- One unit, one sheet, one light. A second unit, a lit room and the other sources are untested
  (decision 8); UV engraves at its weakest output and may give far less contrast on black card.
- The PRD's own lesson from #1063: second runs (Back, retry, a failed save) need their own tests.

## 13. Test plan

| # | What | Maps to |
|---|---|---|
| T1 | fluxghost unit test: the six frames of §11.1 (scaled to 2400 × 1600) give ids 8, 9, 6, 4 | §8 |
| T2 | fluxghost: a frame with one tag masked returns three; a frame with a tag copied returns both | A4, decision 7 |
| T3 | Jest: pairing turns ids and corners into the layout's bed points, also for a frame turned 180° | §7.3, A6 |
| T4 | Jest: dialog reaches `CHECK_PNP` without `SOLVE_PNP`; cancel after photo / detection / before solve sends nothing further | A1, A7b |
| T5 | Jest: Back from `CHECK_PNP` and a second run use the second run's points; a missing-tag run after a good one offers no stale points | A7a |
| T6 | Jest: the manual steps after a failure get the four outer corners as `refPoints` and the found ones as `initialPoints` | A4, decision 3 |
| T7 | Hardware: A1 to A4 on the 220 mm lens, then A2 per lens | A1–A4 |
