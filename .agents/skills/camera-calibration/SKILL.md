---
name: camera-calibration
description: Camera calibration flows and camera data structures — fisheye parameter versions (V2/V3/V4), storage files, per-model dialog steps, SolvePnP and CheckPnP. Use when working on calibration dialogs under components/dialogs/camera/, on cameraCalibrationApi, or on Promark camera parameters and rotation (helpers/device/promark/camera-rotation.ts, webcam-helper getPicture).
---

# Camera Calibration & Camera Data

Location: `packages/core/src/web/app/components/dialogs/camera/`
Data types: `packages/core/src/web/interfaces/FisheyePreview.d.ts`
WS API: `packages/core/src/web/helpers/api/camera-calibration.ts` (`cameraCalibrationApi`)

## Overview

Each FLUX machine family calibrates its camera through a dedicated dialog. All dialogs share
the same shape: gather/produce a set of fisheye camera parameters, let the user align marker
points (SolvePnP), verify the result (CheckPnP), and persist the parameters. The parameter
**version (V2/V3/V4)** differs per machine.

## Camera data structures (`FisheyePreview.d.ts`)

`FisheyeCaliParameters` = `V2Cali | V3Cali | V4Cali` — the loose in-progress accumulator used
during calibration. Each has a "final" counterpart (`FisheyeCameraParametersV2/V3/V4`) with
required fields and a `v` tag, which is what gets saved.

| Version | Machines | Distinct fields | Height model |
|---|---|---|---|
| **V2** | Ador (`ado1`) | `refHeight`, `levelingData: Record<string,number>`, `source: 'device'\|'user'`, `rvec_polyfit`/`tvec_polyfit` | 2 heights (`dh1`,`dh2`) → `extrinsicRegression` → single polyfit |
| **V3** | laser-head fisheye (`fbb2`, `fhx2rf`), Promark (`fpm1`) | plain `rvec`/`tvec` | single height (`dh=0`) |
| **V4** | wide-angle (BB2/Hexa cam #2), Beamo2 (`fbm2`) | `rvec_polyfits`/`tvec_polyfits` **per `WideAngleRegion`** | 2 heights × 9 regions |

`WideAngleRegion` = `top|bottom|left|right|center|topLeft|topRight|bottomLeft|bottomRight`.
Common to all: `d` (distortion), `k` (intrinsics matrix), `rvec`/`tvec` (extrinsics), `is_fisheye`.

**Manual offset** (all versions, fluxghost ≥ 2.5.7): optional `offset: [x, y]` in mm, applied by
fluxghost to the bed-plane object points before `project_points` (+X/+Y moves the preview left/up).
V4 adds `region_offsets: Record<WideAngleRegion, [x, y]>`, picked by the region of the *unshifted*
point, falling back to `offset`. Storage rule (D7 in the PRD): `offset` = region preview,
`region_offsets` = wide-angle/full-area preview, nine equal values = "single" mode. The table also carries
`blend?: boolean` (absent = true, D8): fluxghost ramps the offsets across a band one third of a region wide
at each border instead of stepping, exact over the middle two thirds of each region — so iterate the table
with `REGIONS`, never `Object.values`. fluxghost 2.5.6 drops both keys silently, so saving against an old
backend is harmless; 2.5.7 before fluxghost #125 ignores `blend` and steps.

## Storage

`loadJson`/`uploadJson` (`helpers/device/jsonDataHelper.ts`) read/write the device `fisheye` dir:
- **`fisheye_params.json`** — active saved params (written by `setFisheyeConfig`). Default source for `getCheckpointData`.
- **`checkpoint.json`** — intermediate snapshot (`saveCheckPoint` in `AdorCalibration/utils.ts`); the `allowCheckPoint` fallback. Lets a slow computation be reused next run.
- **`wide-angle.json`** — V4 wide-angle params (WideAngle reads via `getData`, writes via `uploadJson`).
- **Promark** is different: params live in **localStorage** `promark-store` via `promarkDataStore.get/set(serial, 'cameraParameters')`, NOT on the device.
  The type is `PromarkCameraParameters` (`interfaces/Promark.d.ts`) = V3 + optional `rotate180`, see below.

`cameraCalibrationApi.updateData(data)` uploads params to the calibration backend (image remap);
`setFisheyeConfig(param, { clearPnc })` (`camera-calibration-helper`) writes the final `fisheye_params.json`.
`setFisheyeConfig` and `sendPictureThenSetConfig` (legacy `camera_offset`) clear the Print and Cut offset
(`camera_calib/pnc.json`) by default because a recalibration invalidates it; Manual Configuration passes
`{ clearPnc: false }` and clears it itself only when the user applies the Print and Cut toggle.

**Legacy `camera_offset`** (beamo / Beambox / HEXA, `BeamPreviewManager`): device setting string
`X Y R F SX SY` (`camera_offset`, `camera_offset_borderless` for open-lid). Firmware defaults to
`X0 Y0 R0 F1 S1 SX1 SY1` when no file exists and merges partial sets; `BeamPreviewManager` treats
`0,0` as "uncalibrated" and falls back to ideal `20/30/1.625`. X/Y are the camera position, so +X/+Y
move the preview right/down — the opposite sign of the fisheye `offset`.

## Entry point & modes

`calibrateCamera(device, opts)` (`camera/index.tsx`, also `eventEmitter.on('SHOW_CALIBRATE_CAMERA')`)
does `checkDeviceStatus` + `deviceMaster.select`, then routes by model to a `showXxx`:
`adorModels → showAdorCalibration` · `modelsWithWideAngleCamera → showWideAngleCameraCalibration`
(if `isWideAngle`) `/ showLaserHeadFisheyeCalibration` · `promarkModels → showPromarkCalibration`
· `fbm2 → showBeamo2Calibration` · else `showCameraCalibration` (legacy).

Modes (flags on the `showXxx`/component):
- **advanced** (`isAdvanced`) — full calibration from scratch: capture pattern (ChArUco/chessboard) → intrinsics, then engrave + SolvePnP for extrinsics.
- **basic** (default) — reuse existing params: load → upload → straight to put-paper/solve-PnP.
- **factory** (`factoryMode`, Ador only) — chessboard calibration with an optional skip-to-reuse button.

### Data-fetch-before-dialog architecture

The old in-dialog "CheckpointData" step was removed. Each `showXxx` now **fetches the params
up front** (before `addDialogComponent`) and passes them in as the **`currentData`** prop. Shared
helpers in `common/checkpointData.ts`:
- **`getCheckpointData({ allowCheckPoint, getData })`** → loads (`getData` or `fisheye_params.json`),
  normalizes V2/V3/V4, optional `checkpoint.json` fallback. Returns `{ data, isCheckPointData } | null`.
  Shows a **non-blocking `MessageCaller` LOADING toast** during the fetch.
- **`applyCheckpointData(data)`** → uploads to device (`cameraCalibrationApi.updateData`) under a
  **blocking** `progressCaller` progress. Callers seed their own ref via `updateParam` afterward.

No-data handling:
- LaserHead / Beamo2 basic mode, no params → alert (`#851 unable_to_load_camera_parameters`) with
  a **Cancel + "Calibrate Camera (Advanced)"** button that **self-calls** the show fn with `isAdvanced: true`. Dialog doesn't open.
- Ador basic mode, no params → `calibrateFromDevicePictures()` (`AdorCalibration/utils.ts`): if factory
  raw photos exist on the device (`ls camera_calib`), calibrate from them + `saveCheckPoint`, return param;
  else `#852 no_picture_found` alert (which uses `showCalibrateCamera`, not a self-call, to avoid a
  circular import). The param then opens the dialog at put-paper like stored data would.

## Per-dialog flows

**LaserHeadFisheyeCalibration** (V3, `fbb2`/`fhx2rf`): `[advanced]` PRE_CHESSBOARD → CHESSBOARD(ChArUco)
→ PUT_PAPER · `[basic]` starts at PUT_PAPER with `currentData` seeded → AUTO_SOLVE_PNP → CHECK_PNP →
`setFisheyeConfig`. `dh=0`. The manual SOLVE_PNP_INSTRUCTION → SOLVE_PNP remain for a backend without
the auto commands.

### Automatic solve step (`fbm2`, `fbb2`/`fhx2rf` laser head and wide-angle, `ado1`)

No dragging: after the engraving a `ProcessingDialog` step finds the marks and solves. PRD
`docs/prd/auto-solve-pnp.md`; matcher constants and their basis in fluxghost
`docs/api/camera-calibration.md` ("auto_pnp constants").

- **`common/autoLocateMarks.ts`** — shared: connect camera, optional `cameraIndex`, exposure rounds
  (a later round only after `NOT_ENOUGH_MARKS`; omit `exposureRounds` to take one photo and leave the
  exposure alone; the same happens when the exposure cannot be read, e.g. older `ado1` firmware), each photo → `autoPnPDetect`, all lists so far → `autoPnPMatch(refPoints, blobs, weak,
  rMax, tightTol)`, restore, disconnect. `onProgress(taken, total)` fires before the first photo and after each
  one; every dialog shows it as `openSteppingProgress` with `showTips`, and wires the bar's `onCancel` into
  `isCancelled` (a cancelled run is dropped even when it came back with marks). Returns `{ points, rms, highResidual }` or a failure reason; the caller
  solves. After `NOT_ENOUGH_MARKS` the failure also carries `initialPoints` when the backend could predict
  the missing marks (fluxghost 2.5.9, at least 4 found): found marks as found, missing ones as predicted.
  When an exposure cannot be set, that photo is taken as it is and is the last one; when auto exposure
  cannot be turned off, the exposure is not touched and one photo is taken. One photo is dropped after every exposure change (it still has the old exposure). Camera auto exposure is turned off first and back on **after** the exposure value is restored.
  `isCancelled` is checked before each photo, before and after the match, and before each of the four
  quadrant solves in `autoSolvePnP`: every dialog passes its unmounted flag (`helpers/hooks/useIsUnmounted`)
  and checks it again before applying or saving; `fbm2` also stops when the door poll (`DoorChecker.keepClosed`)
  sees the door open, then checks the door, relocates and captures again from the first exposure.
- `cameraCalibrationApi` sends one command at a time (`p-queue`, as `open-cv.ts`): every command swaps the
  shared reply handlers, so overlapping commands used to take each other's reply. A reply that never comes
  frees the queue after a timeout (2 min, 10 for the two calibrations), and the connection is replaced first
  (`connect()`, callbacks check `ws === this.ws`): replies have no request id, so a late one must not reach
  the next command, and uploaded parameters are gone with the old connection. A dead backend rejects at once
  through `onFatal`. Specs that drive the real api must wait a tick after calling it.
- The matcher uses `k`, `d` and the mark positions only, never the stored `rvec`/`tvec`, and assumes the
  image is not rotated by 90 / 180 degrees against the bed. Promark does not use it (ArUco tags, below).
- Per machine: `fbm2` 16 marks, own rounds, backend residual limit, four quadrant solves
  (`common/autoSolvePnP.ts`, shared with the wide-angle camera; `EXPOSURE_ROUNDS` in `Beamo2Calibration.tsx`); laser head 8 marks, `EXPOSURE_ROUNDS` / `R_MAX_MM` at the top of
  the dialog file, `cameraIndex: 0`; `ado1` 8 marks, own rounds, one automatic step per height; wide-angle
  16 marks through `autoSolvePnP` with `cameraIndex: 1` and the measured `dh`, once per height.
- **Exposure lists are measured, per camera, in more than one room light.** Room light moves the usable
  exposure: the `fhx2rf` wide-angle camera needed 10 under studio lights, 40 in a lit room and 160–640
  together in the dark, where no single photo has every mark. Where the window is narrow the list is a
  ladder (one photo per round, doubling, lowest first, stops at the first photo completing the marks):
  `HX2_EXPOSURE_ROUNDS` / `BB2_EXPOSURE_ROUNDS` in `WideAngleCamera/index.tsx`. Where it is wide (laser
  head, 8x) a short list starting where lit and dark overlap is enough. To sweep a camera, put every
  exposure in **one** round (all are shot whatever is found) and read fluxghost's `debug-imgs/`; it keeps
  only 8 photos, so no more than 8 per run. Details and numbers: PRD §7.3.2, §11.
- `fhx2rf` wide-angle is a pinhole model with `k1` fixed at 0 (`is_fisheye: false`): correct marks sit up
  to 2.5 mm off a bed-wide homography, so it passes `rMax` 2.5 / `tightTol` 5 (`HX2_R_MAX_MM`,
  `HX2_TIGHT_TOL_MM`) and needs fluxghost 2.5.9. `fbb2` wide-angle is a fisheye model and uses the backend
  defaults.
- Outcomes, same in the four dialogs (the wide-angle one returns to the instruction of the height instead of the engraving step): ok → next step · `UNSUPPORTED` (fluxghost without the commands;
  only `autoPnPDetect` reports it, any other error reply rejects) → the manual steps ·
  `NOT_ENOUGH_MARKS` → back to the engraving step, then `common/showNotEnoughMarksAlert.ts`: Cancel, or
  Calibrate Manually (primary), which enters the manual steps with `initialPoints` (`fbm2`: split by
  quadrant into `imgPoints1`; `ado1` and wide-angle: per height, and the second height stays automatic,
  see `isAutoSupported`; wide-angle lowers the platform again before the lower height's drag screens) · any other reason / a thrown error → alert, back to the engraving step ·
  `highResidual` (all marks found, residual over the limit) → `common/showHighResidualAlert.ts`: Continue
  Anyway, plus Calibrate Camera (Advanced) in basic mode (`onSwitchToAdvanced`) or Capture Calibration
  Pattern in advanced mode.
- The launchers key the element by mode (`key={isAdvanced ? 'advanced' : 'basic'}`): the switch to
  advanced reuses the dialog id, and without the key React keeps the mounted instance (step, stored
  `k` / `d`). `showAdorCalibration` needs `replaceOpenDialog` for it, since it refuses to open while its id
  exists and `isIdExist` still sees a dialog popped in the same tick.
- Set the step **before** opening an alert from inside a `ProcessingDialog` `process`: the alert can be
  dismissed with Esc, and `ProcessingDialog` re-runs `process` whenever its parent re-renders.

**Beamo2Calibration** (V4, `fbm2`): same advanced/basic split; CHESSBOARD → PUT_PAPER → AUTO_SOLVE_PNP
→ SOLVE_OTHER_PNP → CHECK_PNP. Polyfits faked from a single height. PRD `docs/prd/auto-solve-pnp.md`.

- CHECK_PNP's Back goes to PUT_PAPER when the pose came from the automatic step (`isAutoSolved`); same
  in the laser-head dialog.
- `fbm2` keeps the machine in raw mode with the motors held through the photos (the camera rides on the
  gantry), so PUT_PAPER can be re-entered in raw mode: its Next / Skip call `releaseMachine` first, and
  `releaseMachine` writes `getReport().st_id` into `currentDevice.info` — that field comes from the
  discovery broadcast and lags, and `checkDeviceStatus` would offer to kick our own finished raw mode.
  The laser-head and Ador dialogs release the machine before the photos and do not need this.

**WideAngleCamera** (V4, cam #2): always opens at PREPARE_MATERIALS; **Skip button** there (when
`currentData`) jumps to PUT_PAPER. Two heights (focus + lowered 40mm via `moveZRel`), each:
AUTO_SOLVE_PNP_x + SOLVE_OTHER_PNP + CHECK_PNP → SOLVE_EXTRINSIC_REGRESSION → `uploadJson(wide-angle.json)`.

- SOLVE_PNP_INSTRUCTION_1 is one line ("open the lid": engraving needs it closed, the photo open); its Next
  starts the automatic step. After an automatic first height CHECK_PNP_1's Next lowers the platform
  (`lowerPlatform`, which measures `dh2` again) and goes straight to AUTO_SOLVE_PNP_2.
- The platform must end where it started: leaving the lower height without a result goes through
  `backToInstruction(2)`, which raises it 40 mm first; Continue Anyway after a high residual lowers it again
  before CHECK_PNP_2. `index.spec.tsx` asserts the sequence of moves.
- The 4× SolvePnP drag steps per height remain for a backend without the commands. The AUTO steps sit at the
  **end** of the `Step` enum because the manual steps move with `step ± 1`.
- Titles count 5 steps, one number per height.

**AdorCalibration** (V2, `ado1`): initial step = advanced→PREPARE_CALIBRATION, factory→CALIBRATE, basic→PUT_PAPER.
- advanced → ChArUco (sets `d,k,rvec,tvec`); its `onNext` **also seeds `levelingData`(zeros)/`refHeight:0`/`source:'device'`** (matching CalibrateChessBoard, since ChArUco alone leaves them unset).
- factory → `CalibrateChessBoard` (sets those same fields); `onSkip` (when `currentData`) applies + jumps to PUT_PAPER.
- then PUT_PAPER → AUTO_SOLVE_PNP_1 (@dh1) → ELEVATED_CUT → AUTO_SOLVE_PNP_2 (@dh2) → `extrinsicRegression` → `setFisheyeConfig`. No CHECK_PNP: the preview is the only check. `handleFirstPose` / `handleSecondPose` are shared with the manual SOLVE_PNP_1 / SOLVE_PNP_2 (backend without the auto commands). A failure at the second height (marks, regression or save) returns to ELEVATED_CUT; the first pose is already a checkpoint. Specs: `AdorCalibration.spec.tsx`, `LaserHeadFisheyeCalibration.spec.tsx`, `beamo2Calibration/Beamo2Calibration.spec.tsx` mock the step components and drive the automatic step.

**PromarkCalibration** (V3, `fpm1`): params from localStorage (`promarkDataStore`), passed as `currentData`.
Starts at PRE_CHESSBOARD with a **Skip** button (when `currentData`) → PUT_PAPER. CALIBRATION(`Calibration`)
→ PUT_PAPER → AUTO_SOLVE_PNP → CHECK_PNP → `promarkDataStore.set`. Has a `with/without_promark_safe_plus`
toggle and supports an embedded `renderWrapper` (used by `InitializeMachine/Promark/InitCameraCalibration`;
the automatic step's `ProcessingDialog` shows as a modal over it). PRD `docs/prd/auto-solve-pnp-promark.md`.
- Marks are four inverted ArUco tags (`DICT_4X4_50`, ids 0 / 1 / 2 / 3 top-left / top-right / bottom-left /
  bottom-right), 20 mm, engraved bright on black card: dots show at 2 to 3 px on this camera, too small.
  `helpers/device/promark/calibration-tags.ts` holds the layout per field width (`TAG_LAYOUT`, 70/110/150/200/220),
  the tag paths in cell units, `buildTagScene` (the Swiftray scene; dark fill, Swiftray skips near-white fills),
  `getTagCorners`, `getTagOuterCorners` and `pairTags`. **Every layout stays symmetric about the field centre**:
  the burn spread grows each tag by about 0.3 mm per side and only a symmetric layout cancels it out of the
  pose (the spec checks it). PUT_PAPER engraves it via `loadCameraCalibrationTagTask(model, width)`
  (`helpers/device/promark/calibration.ts`); `getTagLayerParams` sets power / speed per laser source at a 0.03 mm
  fill interval (MOPA 100 W 60 % / 3000 mm/s measured; UV at its weakest output, `UV_FREQUENCY_LIMIT.max` /
  `UV_POWER_LIMIT.min`). `doPromarkCalibration` returns when the engraving has finished.
- AUTO_SOLVE_PNP: `webcamHelper.connectWebcam` → one `getPicture({ rotate180 })` → `end` →
  `cameraCalibrationApi.autoPnPTags` (fluxghost `auto_pnp_tags`, every tag with corners clockwise from its own
  top-left, undistorted) → `pairTags` → `solvePnPCalculate(0, 16 corners, nominal bed corners)` → CHECK_PNP.
  No old-backend branch (Promark is desktop only, which ships its fluxghost); rms is logged, not gated (a tag
  cannot be a stray, and the rms carries the burn spread and the `k` / `d` fit). The step is replaced in the
  step history, not pushed (`leaveAutoStep`), so Back never runs it again. Missing tag → PUT_PAPER +
  `showNotEnoughMarksAlert` (found of 4); repeated id → `auto_solve_pnp_duplicate_tags` (fresh sheet).
- The manual SOLVE_PNP and CHECK_PNP use the four outer tag corners. After a missing tag, `pairTags` returns
  `initialPoints` (found tags' outer corners as detected, a missing one from an affine fit to the found corners)
  and SolvePnP starts from them without corner finding — never let the corner finding run on a tag sheet: it
  snaps to screw holes, reflections and dark tag cells. `useCamera` hands `firstImageArgs` to the first picture
  on both the device and the USB path. Spec: `PromarkCalibration.spec.tsx`, `calibration-tags.spec.ts`.

**Calibration task files**: the PUT_PAPER tasks are pre-exported fcode in `assets/fcode/*.fc`, sent by
`deviceMaster.doCalibration` (which adds `IGNORE_AIR_ASSIST_WARNING` to v2+ FILE metadata at send time).
The source `.beam` files live in `resources/calibration-tasks/` (not bundled; its README maps each
one to its `.fc`): `bm2-calibration`, `bb2-calibration-wide-angle`, `hx2-calibration-wide-angle` (the
ones with A–D labels, single-line, air assist 0%) and the 8-mark `ador-calibration`, `bb2-calibration`,
`hx2-calibration`. Edit there and re-export.

### Promark camera rotation (`rotate180`)

Desktop/MOPA Promark webcams are mounted upside down, UV ones are not, and the laser source the user
picked is not reliable enough to decide it. So the 180° rotation is a calibration choice stored **with
the camera parameters** — d/k/rvec/tvec are computed on frames in that orientation, so the flag must
never change without recalibrating.

- `helpers/device/promark/camera-rotation.ts`: `isCameraRotated(params)` = `params.rotate180 ?? true`
  (parameters saved before the flag existed are old machines → rotate); `getInitialCameraRotation(serial)`
  = stored choice when calibrated, else `laserType !== UV`. No migration rewrites storage; never backfill
  the flag from the laser source.
- `PromarkCalibration`: `rotate180` state from `getInitialCameraRotation`; the checkbox
  (`calibration.rotate_image_180`) sits in the CALIBRATION step via `Calibration`'s `extra` slot; Skip
  resets it to `isCameraRotated(currentData)` (it reuses the old intrinsics); CHECK_PNP saves it in params.
- `WebCamConnection.getPicture({ rotate180 })` — the argument is required. `useCamera` `Options` is a
  `CameraSource` union: `{ source: 'usb'; rotate180: boolean }` or wifi without it; `SolvePnP` takes
  `cameraSource`, `Calibration`/`CheckPnP` take `cameraOptions`. The live `<video>` gets the
  `.rotate180` class in `Calibration.tsx` (no hard-coded CSS rotation).
- `PromarkPreviewManager.preview` rotates by `isCameraRotated(fisheyeParams)`. `check-camera.ts` passes
  `false` (only the picture size matters).

## Manual Configuration (`ManualConfiguration/`)

"手動輸入" at the bottom of the Calibration menu (`menuDeviceActions.tsx` → `showManualConfiguration`):
edit stored values directly, no engraving. Tabs: Camera, Modules (bm2/ado1/fuv1 module offsets), Print
and Cut (view/edit/clear the pnc offset). Zustand `store.ts` holds the per-tab saver (one footer Save)
and the shared pnc value, so a Print and Cut save updates the Camera tab's toggle immediately.

Camera tab per model: legacy → `LegacyCameraBlock` (X, Y, R in degrees, SX, SY; F flip on the normal row only: `getDeviceSetting` seeds `cameraNeedsFlip` from `camera_offset` alone, never from the open-lid setting; normal +
open-lid rows; any value saves, no range guard); fisheye → `FisheyeOffsetBlock` per params file via
`createParamsSource` (`offsetParams.ts`: load once, merge patches, write the whole file). fbm2 /
fhx2rf / fbb2 show two blocks — "局部預覽偏移" (`offset`) and "廣角預覽偏移" (`region_offsets`, single
or per-region `RegionOffsetGrid` with the "Blend between regions" switch above it); fbb2 probes `getWideAngleCameraData` first, fbm2 and fhx2rf always
show it. A single block is titled "預覽偏移" (ado1, Promark via `promarkDataStore`). UI caps the offset
at ±5 mm. The Print and Cut toggle on the region block disables the inputs, shows stored + pnc, and
on Save writes that sum and clears pnc.

## Shared step components (`common/`)

- **`ChArUco`** — capture ChArUco board at N positions → `updateParam({ d, k, rvec, tvec, ret, is_fisheye })`.
- **`Calibration`** — chessboard/charuco capture wrapper (Promark); `extra` renders below the exposure slider.
- **`SolvePnP`** — drag marker points → `onNext(rvec, tvec, point)`. `defaultPoints` (per model/region,
  hard-coded image points for a typical placement) feeds the dev-only Reset Points button and, with
  `initPoseWithDefaultPoints` (callers pass `isAdvanced`), seeds `rvec`/`tvec` via `solve_pnp_calculate`
  before the **first** step's find-corners — after ChArUco the stored pose is the hand-held board's, so
  corner detection would otherwise project from a random pose. Later steps reuse the previous step's solve.
- **`CheckPnP`** — overlay a grid using the params to verify alignment.
- **`Instruction`** — video + steps + `buttons: Array<{label,onClick,type?}>` (+ optional `renderWrapper`).
- **`ProcessingDialog`** — runs a `process()` with progress, then `onNext`. A throw shows "Failed to process" and leaves the spinner up: catch inside `process` and set a step.
- **`AdorCalibration/CalibrateChessBoard`** — chessboard intrinsics; optional `onSkip` prop renders a Skip button.

## Key files

- `camera/index.tsx` — `calibrateCamera` + `showLaserHeadFisheyeCalibration` / `showWideAngleCameraCalibration` / `showPromarkCalibration`
- `common/checkpointData.ts` — `getCheckpointData`, `applyCheckpointData`
- `AdorCalibration/{index,AdorCalibration,CalibrateChessBoard,utils}.tsx` (`utils.ts`: `calibrateWithDevicePictures`, `calibrateFromDevicePictures`, `saveCheckPoint`, `getMaterialHeight`)
- `common/autoLocateMarks.ts` (+ spec), `common/showHighResidualAlert.ts`
- `beamo2Calibration/{index,Beamo2Calibration}.tsx`, `common/autoSolvePnP.ts` (+ spec), `WideAngleCamera/index.tsx` (+ spec), `PromarkCalibration.tsx` (+ spec)
- `ManualConfiguration/{ManualConfiguration,CameraTab,FisheyeOffsetBlock,RegionOffsetGrid,LegacyCameraBlock,ModulesTab,PrintAndCutTab}.tsx`, `store.ts`, `offsetParams.ts` — PRD `docs/prd/manual-calibration-config.md`
- `interfaces/FisheyePreview.d.ts`, `helpers/api/camera-calibration.ts`, `helpers/device/jsonDataHelper.ts`, `helpers/device/promark/promark-data-store.ts`, `helpers/device/promark/camera-rotation.ts`, `helpers/device/promark/calibration-tags.ts` (+ spec), `helpers/device/promark/calibration.ts`, `helpers/webcam-helper.ts`

## Maintenance

Update this doc when the Promark rotation rule changes, or when: a parameter version changes (new `Vn`), the storage files/keys change, the
data-fetch-before-dialog pattern or the `getCheckpointData`/`applyCheckpointData`/`calibrateFromDevicePictures`
helpers change, a machine family's step flow/modes change (including the automatic solve step: its outcomes, exposure handling, and which machines have it), or the manual `offset` / `region_offsets`
contract (storage rule, sign, fluxghost fallback) or the `clearPnc` rule changes.
