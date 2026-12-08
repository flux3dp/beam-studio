import React, { type ReactNode, useCallback, useMemo, useRef, useState } from 'react';

import { match } from 'ts-pattern';

import alertCaller from '@core/app/actions/alert-caller';
import { hexa2Models } from '@core/app/actions/beambox/constant';
import progressCaller from '@core/app/actions/progress-caller';
import {
  bb2FullAreaPerspectiveGrid,
  bb2WideAngleCameraPnpPoints,
  getRegionalPoints,
  hx2FullAreaPerspectiveGrid,
  hx2GalvoFullAreaPerspectiveGrid,
  hx2GalvoWideAngleCameraPnpPoints,
  hx2WideAngleCameraPnpPoints,
} from '@core/app/constants/fisheyeCameraConstants';
import { cameraCalibrationApi } from '@core/helpers/api/camera-calibration';
import checkDeviceStatus from '@core/helpers/check-device-status';
import getFocalDistance from '@core/helpers/device/camera/getFocalDistance';
import { uploadJson } from '@core/helpers/device/jsonDataHelper';
import deviceMaster from '@core/helpers/device-master';
import useIsUnmounted from '@core/helpers/hooks/useIsUnmounted';
import useI18n from '@core/helpers/useI18n';
import type {
  FisheyeCameraParametersV4,
  FisheyeCameraParametersV4Cali,
  WideAngleRegion,
} from '@core/interfaces/FisheyePreview';

import styles from '../Calibration.module.scss';
import autoSolvePnP from '../common/autoSolvePnP';
import ChArUco from '../common/ChArUco';
import CheckPnP from '../common/CheckPnP';
import { applyCheckpointData } from '../common/checkpointData';
import downloadCalibrationFile from '../common/downloadCalibrationFile';
import Instruction from '../common/Instruction';
import { moveZRel } from '../common/moveZRel';
import ProcessingDialog from '../common/ProcessingDialog';
import showHighResidualAlert from '../common/showHighResidualAlert';
import showNotEnoughMarksAlert from '../common/showNotEnoughMarksAlert';
import SolvePnP from '../common/SolvePnP';

const enum Step {
  PREPARE_MATERIALS,
  CALIBRATE_CHARUCO,
  PUT_PAPER,
  SOLVE_PNP_INSTRUCTION_1,
  SOLVE_PNP_TL_1,
  SOLVE_PNP_TR_1,
  SOLVE_PNP_BL_1,
  SOLVE_PNP_BR_1,
  SOLVE_OTHER_PNP_1,
  CHECK_PNP_1,
  SOLVE_PNP_INSTRUCTION_2,
  SOLVE_PNP_TL_2,
  SOLVE_PNP_TR_2,
  SOLVE_PNP_BL_2,
  SOLVE_PNP_BR_2,
  SOLVE_OTHER_PNP_2,
  CHECK_PNP_2,
  SOLVE_EXTRINSIC_REGRESSION,
  // last, so that next / prev of the manual steps keep their order
  AUTO_SOLVE_PNP_1,
  AUTO_SOLVE_PNP_2,
}

/**
 * fhx2rf, one unit: 10 with studio lights on, 40 in a lit room, 160 to 640 together with only the machine's own
 * light (the gantry shades the top row, no single photo has every mark). Twice the exposure per photo keeps every
 * mark in at least one; 5 and 1 are for a brighter room than measured, tried once the usual range has failed
 */
const HX2_EXPOSURE_ROUNDS = [[10], [20], [40], [80], [5, 1], [160], [320], [640], [1280], [2560]];
/**
 * fbb2, one unit: 80 in a lit room, 320 and 640 together with only the machine's own light. Below 40 the camera
 * no longer gets darker, and its fisheye calibration leaves 0.2 to 0.4 mm, well inside the backend limits
 */
const BB2_EXPOSURE_ROUNDS = [[40], [80], [160], [320], [640], [1280], [2560]];
/**
 * fhx2rf: the pinhole calibration fixes k1 at 0, which leaves about 1.5 mm to the bed-wide homography the matching
 * fits; the quadrant solves absorb it, so only the matching needs wider limits
 */
const HX2_R_MAX_MM = 2.5;
const HX2_TIGHT_TOL_MM = 5;

const heightKeys = {
  1: { dh: 'dh1', imgPoints: 'imgPoints1', rvecs: 'rvecs1', tvecs: 'tvecs1' },
  2: { dh: 'dh2', imgPoints: 'imgPoints2', rvecs: 'rvecs2', tvecs: 'tvecs2' },
} as const;

interface Props {
  currentData?: FisheyeCameraParametersV4Cali | null;
  onClose: (completed?: boolean) => void;
}

const WideAngleCamera = ({ currentData, onClose }: Props): ReactNode => {
  const PROGRESS_ID = 'wide-angle-camera-calibration';
  const { calibration: tCali, device: tDevice, global: tGlobal } = useI18n();
  const [step, setStep] = useState(Step.PREPARE_MATERIALS);
  const next = useCallback(() => setStep((cur) => cur + 1), []);
  const prev = useCallback(() => setStep((cur) => cur - 1), []);
  const deviceModel = useMemo(() => deviceMaster.currentDevice!.info.model, []);
  const isHexa2Series = useMemo(() => hexa2Models.has(deviceModel), [deviceModel]);
  /**
   * Each pattern is laid out for its own bed, so the points and the full-area grid go with the
   * fcode the PUT_PAPER step cuts: HEXA G's is 920x520, HEXA RF's 740x410, Beambox II's 600x375.
   */
  const { fullAreaGrid, solvePnPPoints } = useMemo(
    () =>
      match(deviceModel)
        .with('fhx2galvo', () => ({
          fullAreaGrid: hx2GalvoFullAreaPerspectiveGrid,
          solvePnPPoints: hx2GalvoWideAngleCameraPnpPoints,
        }))
        .with('fhx2rf', () => ({
          fullAreaGrid: hx2FullAreaPerspectiveGrid,
          solvePnPPoints: hx2WideAngleCameraPnpPoints,
        }))
        .otherwise(() => ({ fullAreaGrid: bb2FullAreaPerspectiveGrid, solvePnPPoints: bb2WideAngleCameraPnpPoints })),
    [deviceModel],
  );

  const calibratingParam = useRef<FisheyeCameraParametersV4Cali>({});
  // per height: whether its poses came from the automatic step, to know where Back leads from its CHECK_PNP
  const isAutoSolved = useRef<Record<1 | 2, boolean>>({ 1: false, 2: false });
  // false once the backend turned out not to know the automatic commands: the lower height then skips them too
  const isAutoSupported = useRef(true);
  // per height: where the manual steps start from when they are chosen after the automatic one came up short
  const manualInitialPoints = useRef<Partial<Record<1 | 2, Record<string, Array<[number, number]>>>>>({});
  const isUnmounted = useIsUnmounted();
  const handleClose = (res?: boolean) => {
    progressCaller.popById(PROGRESS_ID);
    onClose(res);
  };

  const updateParam = useCallback((param: FisheyeCameraParametersV4Cali) => {
    calibratingParam.current = { ...calibratingParam.current, ...param };
  }, []);

  /** to the lower height, measured again as the platform does not land on exactly the same spot every time */
  const lowerPlatform = async () => {
    progressCaller.openNonstopProgress({ id: PROGRESS_ID, message: tCali.moving_platform });

    try {
      await moveZRel(-40);
      updateParam({ dh2: await getFocalDistance() });
    } finally {
      progressCaller.popById(PROGRESS_ID);
    }
  };

  /** back to the instruction of a height; at the lower one the platform goes up first, as its Next lowers it */
  const backToInstruction = async (height: 1 | 2) => {
    if (height === 2) {
      progressCaller.openNonstopProgress({ id: PROGRESS_ID, message: tCali.moving_platform });

      try {
        await moveZRel(40);
      } finally {
        progressCaller.popById(PROGRESS_ID);
      }
    }

    setStep(height === 1 ? Step.SOLVE_PNP_INSTRUCTION_1 : Step.SOLVE_PNP_INSTRUCTION_2);
  };

  // one number per height: with the marks found automatically its align screens are never shown
  const title = useMemo(() => {
    const res = match<Step, null | { displayStep: number; text: string }>(step)
      .with(Step.PREPARE_MATERIALS, () => ({ displayStep: 1, text: tCali.title_prepare_materials }))
      .with(Step.CALIBRATE_CHARUCO, () => ({ displayStep: 2, text: tCali.title_capture_calibration_pattern }))
      .with(Step.PUT_PAPER, () => ({ displayStep: 3, text: tCali.title_engrave_marker_points }))
      .with(
        Step.SOLVE_PNP_INSTRUCTION_1,
        Step.SOLVE_PNP_TL_1,
        Step.SOLVE_PNP_TR_1,
        Step.SOLVE_PNP_BL_1,
        Step.SOLVE_PNP_BR_1,
        () => ({
          displayStep: 4,
          text: `${tCali.title_align_marker_points} (${tCali.at_focus_height})`,
        }),
      )
      .with(Step.CHECK_PNP_1, () => ({
        displayStep: 4,
        text: `${tCali.title_confirm_calibration_result} (${tCali.at_focus_height})`,
      }))
      .with(
        Step.SOLVE_PNP_INSTRUCTION_2,
        Step.SOLVE_PNP_TL_2,
        Step.SOLVE_PNP_TR_2,
        Step.SOLVE_PNP_BL_2,
        Step.SOLVE_PNP_BR_2,
        () => ({
          displayStep: 5,
          text: `${tCali.title_align_marker_points} (${tCali.at_lower_height})`,
        }),
      )
      .with(Step.CHECK_PNP_2, () => ({
        displayStep: 5,
        text: `${tCali.title_confirm_calibration_result} (${tCali.at_lower_height})`,
      }))
      .otherwise(() => null);

    if (!res) return undefined;

    let { displayStep, text } = res;

    return `${tCali.step} ${displayStep}/5 - ${text}`;
  }, [step, tCali]);

  return match<Step, ReactNode>(step)
    .with(Step.PREPARE_MATERIALS, () => {
      return (
        <Instruction
          animationSrcs={[
            { src: 'video/wide-angle-calibration/1-prepare-materials.webm', type: 'video/webm' },
            { src: 'video/wide-angle-calibration/1-prepare-materials.mp4', type: 'video/mp4' },
          ]}
          buttons={[
            { label: tCali.cancel, onClick: () => handleClose(false) },
            // Reuse the existing camera parameters on the device instead of re-capturing the pattern.
            currentData && {
              label: tGlobal.skip,
              onClick: async () => {
                if (await applyCheckpointData(currentData)) {
                  updateParam(currentData);
                  setStep(Step.PUT_PAPER);
                }
              },
            },
            { label: tCali.next, onClick: next, type: 'primary' },
          ].filter(Boolean)}
          onClose={() => handleClose(false)}
          steps={[
            tCali.materials_required,
            [tCali.material_a4_calibration_pattern, tCali.material_4_a4_paper],
            tCali.download_and_print_calibration_pattern,
          ]}
          title={title}
        >
          <div className={styles.link} onClick={() => downloadCalibrationFile('assets/charuco-15-10.pdf')}>
            {tCali.download_calibration_pattern}
          </div>
        </Instruction>
      );
    })
    .with(Step.CALIBRATE_CHARUCO, () => {
      return (
        <ChArUco
          cameraIndex={1}
          isFisheye={!isHexa2Series}
          onClose={handleClose}
          onNext={next}
          onPrev={prev}
          steps={[
            { key: 'topLeft', name: tCali.charuco_position_top_left },
            { key: 'topRight', name: tCali.charuco_position_top_right },
            { key: 'bottomLeft', name: tCali.charuco_position_bottom_left },
            { key: 'bottomRight', name: tCali.charuco_position_bottom_right },
            { key: 'center', name: tCali.charuco_position_center },
          ].map(({ key, name }) => ({
            imageUrl: `core-img/calibration/bb2-charuco-${key}.jpg`,
            key,
            name,
          }))}
          title={title}
          updateParam={updateParam}
        />
      );
    })
    .with(Step.PUT_PAPER, () => {
      const handleNext = async (doEngraving = true) => {
        const deviceStatus = await checkDeviceStatus(deviceMaster.currentDevice!.info);

        if (!deviceStatus) return;

        try {
          progressCaller.openNonstopProgress({
            id: PROGRESS_ID,
            message: tCali.getting_plane_height,
          });

          const height = await getFocalDistance();

          updateParam({ dh1: height });
          progressCaller.update(PROGRESS_ID, { message: tCali.drawing_calibration_image });

          if (doEngraving) {
            if (deviceModel === 'fhx2galvo') await deviceMaster.doHexaGCalibration('wide-angle');
            else if (isHexa2Series) await deviceMaster.doHexaRfCalibration('wide-angle');
            else await deviceMaster.doBB2Calibration('wide-angle');
          } else {
            await deviceMaster.enterRawMode();
            await deviceMaster.rawHome();
            await deviceMaster.endSubTask();
          }

          next();
        } catch (err) {
          console.error(err);
        } finally {
          progressCaller.popById(PROGRESS_ID);
        }
      };

      const videoName = `video/wide-angle-calibration/2-cut${isHexa2Series ? '-fhx2rf' : ''}`;

      return (
        <Instruction
          animationSrcs={[
            { src: `${videoName}.webm`, type: 'video/webm' },
            { src: `${videoName}.mp4`, type: 'video/mp4' },
          ]}
          buttons={[
            { label: tCali.cancel, onClick: () => handleClose(false) },
            { label: tGlobal.skip, onClick: () => handleNext(false) },
            { label: tCali.start_engrave, onClick: () => handleNext(), type: 'primary' },
          ]}
          onClose={() => handleClose(false)}
          steps={[
            tCali.put_paper_wide_angle_1,
            tCali.put_paper_wide_angle_2,
            tCali.perform_autofocus_bb2,
            tCali.put_paper_step3,
            tCali.put_paper_skip,
          ]}
          title={title}
        />
      );
    })
    .with(Step.SOLVE_PNP_INSTRUCTION_1, Step.SOLVE_PNP_INSTRUCTION_2, (step) => (
      <Instruction
        buttons={[
          { label: tCali.back, onClick: prev },
          {
            label: tCali.next,
            onClick: async () => {
              if (step === Step.SOLVE_PNP_INSTRUCTION_2) await lowerPlatform();

              setStep(step === Step.SOLVE_PNP_INSTRUCTION_1 ? Step.AUTO_SOLVE_PNP_1 : Step.AUTO_SOLVE_PNP_2);
            },
            type: 'primary',
          },
        ]}
        contentBeforeSteps={
          step === Step.SOLVE_PNP_INSTRUCTION_1 ? tCali.solve_pnp_open_the_lid : tCali.solve_pnp_move_platform
        }
        onClose={() => onClose(false)}
        title={title}
      />
    ))
    .with(
      Step.SOLVE_PNP_TL_1,
      Step.SOLVE_PNP_TR_1,
      Step.SOLVE_PNP_BL_1,
      Step.SOLVE_PNP_BR_1,
      Step.SOLVE_PNP_TL_2,
      Step.SOLVE_PNP_TR_2,
      Step.SOLVE_PNP_BL_2,
      Step.SOLVE_PNP_BR_2,
      (step) => {
        const { currentStep, interestArea, region } = match<
          typeof step,
          {
            currentStep: number;
            interestArea?: { height: number; width: number; x: number; y: number };
            region: keyof typeof solvePnPPoints;
          }
        >(step)
          .with(Step.SOLVE_PNP_TL_1, Step.SOLVE_PNP_TL_2, () => ({
            currentStep: 0,
            interestArea: isHexa2Series
              ? { height: 1632, width: 1632, x: 0, y: 0 }
              : { height: 1300, width: 2300, x: 500, y: 900 },
            region: 'topLeft',
          }))
          .with(Step.SOLVE_PNP_TR_1, Step.SOLVE_PNP_TR_2, () => ({
            currentStep: 1,
            interestArea: isHexa2Series
              ? { height: 1632, width: 1632, x: 1632, y: 0 }
              : { height: 1300, width: 2300, x: 2800, y: 900 },
            region: 'topRight',
          }))
          .with(Step.SOLVE_PNP_BL_1, Step.SOLVE_PNP_BL_2, () => ({
            currentStep: 2,
            interestArea: isHexa2Series
              ? { height: 1632, width: 1632, x: 0, y: 816 }
              : { height: 800, width: 1600, x: 1200, y: 2200 },
            region: 'bottomLeft',
          }))
          .otherwise(() => ({
            currentStep: 3,
            interestArea: isHexa2Series
              ? { height: 1632, width: 1632, x: 1632, y: 816 }
              : { height: 800, width: 1600, x: 2800, y: 2200 },
            region: 'bottomRight',
          }));

        const keys = match<
          typeof step,
          {
            dh: 'dh1' | 'dh2';
            imgPoints: 'imgPoints1' | 'imgPoints2';
            rvecs: 'rvecs1' | 'rvecs2';
            tvecs: 'tvecs1' | 'tvecs2';
          }
        >(step)
          .with(Step.SOLVE_PNP_TL_1, Step.SOLVE_PNP_TR_1, Step.SOLVE_PNP_BL_1, Step.SOLVE_PNP_BR_1, () => ({
            dh: 'dh1',
            imgPoints: 'imgPoints1',
            rvecs: 'rvecs1',
            tvecs: 'tvecs1',
          }))
          .otherwise(() => ({ dh: 'dh2', imgPoints: 'imgPoints2', rvecs: 'rvecs2', tvecs: 'tvecs2' }));

        return (
          <SolvePnP
            cameraIndex={1}
            currentStep={currentStep}
            dh={calibratingParam.current[keys.dh]!}
            hasNext
            initialPoints={manualInitialPoints.current[keys.dh === 'dh1' ? 1 : 2]?.[region]}
            initInterestArea={interestArea}
            label={['A', 'B', 'C', 'D'][currentStep]}
            onBack={async () => {
              if (step === Step.SOLVE_PNP_TL_2) {
                progressCaller.openNonstopProgress({ id: PROGRESS_ID, message: tCali.moving_platform });
                await moveZRel(40);
                progressCaller.popById(PROGRESS_ID);
              }

              prev();
            }}
            onClose={handleClose}
            onNext={async (rvec, tvec, point) => {
              progressCaller.openNonstopProgress({ id: PROGRESS_ID, message: tDevice.processing });
              updateParam({
                [keys.imgPoints]: { ...calibratingParam.current[keys.imgPoints], [region]: point },
                [keys.rvecs]: { ...calibratingParam.current[keys.rvecs], [region]: rvec },
                [keys.tvecs]: { ...calibratingParam.current[keys.tvecs], [region]: tvec },
                rvec,
                tvec,
              });
              console.log('calibratingParam.current', calibratingParam.current);
              progressCaller.popById(PROGRESS_ID);
              next();
            }}
            params={calibratingParam.current}
            refPoints={solvePnPPoints[region]}
            steps={['A', 'B', 'C', 'D']}
            title={title}
          />
        );
      },
    )
    .with(Step.SOLVE_OTHER_PNP_1, Step.SOLVE_OTHER_PNP_2, (step) => {
      const keys: {
        dh: 'dh1' | 'dh2';
        imgPoints: 'imgPoints1' | 'imgPoints2';
        rvecs: 'rvecs1' | 'rvecs2';
        tvecs: 'tvecs1' | 'tvecs2';
      } =
        step === Step.SOLVE_OTHER_PNP_1
          ? { dh: 'dh1', imgPoints: 'imgPoints1', rvecs: 'rvecs1', tvecs: 'tvecs1' }
          : { dh: 'dh2', imgPoints: 'imgPoints2', rvecs: 'rvecs2', tvecs: 'tvecs2' };

      return (
        <ProcessingDialog
          onClose={handleClose}
          onNext={next}
          process={async () => {
            progressCaller.openNonstopProgress({ id: PROGRESS_ID, message: tDevice.processing });

            const { [keys.dh]: dh, [keys.imgPoints]: imgPoints } = calibratingParam.current;
            const regions = ['left', 'bottom', 'right', 'top', 'center'] as const;

            for (let i = 0; i < regions.length; i++) {
              const region = regions[i];
              const imgPoint = getRegionalPoints(region, imgPoints as Record<WideAngleRegion, Array<[number, number]>>);
              const refPoints = getRegionalPoints(region, solvePnPPoints);
              const res = await cameraCalibrationApi.solvePnPCalculate(dh!, imgPoint, refPoints);

              if (res.success) {
                const { rvec, tvec } = res.data;

                updateParam({
                  [keys.rvecs]: { ...calibratingParam.current[keys.rvecs], [region]: rvec },
                  [keys.tvecs]: { ...calibratingParam.current[keys.tvecs], [region]: tvec },
                });
              }
            }
            console.log('Finished solving PnP for all regions', calibratingParam.current);

            progressCaller.popById(PROGRESS_ID);
          }}
        />
      );
    })
    .with(Step.CHECK_PNP_1, Step.CHECK_PNP_2, (step) => {
      const keys: {
        dh: 'dh1' | 'dh2';
        rvecs: 'rvecs1' | 'rvecs2';
        tvecs: 'tvecs1' | 'tvecs2';
      } =
        step === Step.CHECK_PNP_1
          ? { dh: 'dh1', rvecs: 'rvecs1', tvecs: 'tvecs1' }
          : { dh: 'dh2', rvecs: 'rvecs2', tvecs: 'tvecs2' };
      const {
        d,
        is_fisheye: isFisheye,
        k,
        [keys.dh]: dh,
        [keys.rvecs]: rvecs,
        [keys.tvecs]: tvecs,
      } = calibratingParam.current;

      return (
        <CheckPnP
          cameraOptions={{ index: 1 }}
          dh={dh!}
          grid={fullAreaGrid}
          hasNext
          onBack={() => {
            const height = step === Step.CHECK_PNP_1 ? 1 : 2;

            if (isAutoSolved.current[height]) backToInstruction(height);
            else setStep(height === 1 ? Step.SOLVE_PNP_TL_1 : Step.SOLVE_PNP_TL_2);
          }}
          onClose={onClose}
          onNext={async () => {
            // found automatically at the first height: nothing to explain before the second one
            if (step === Step.CHECK_PNP_1 && isAutoSupported.current) {
              await lowerPlatform();
              setStep(Step.AUTO_SOLVE_PNP_2);
            } else {
              next();
            }
          }}
          params={{ d: d!, is_fisheye: isFisheye, k: k!, rvecs: rvecs!, tvecs: tvecs! }}
          points={Object.values(solvePnPPoints).flat()}
          title={title}
        />
      );
    })
    .with(Step.AUTO_SOLVE_PNP_1, Step.AUTO_SOLVE_PNP_2, (step) => {
      const height = step === Step.AUTO_SOLVE_PNP_1 ? 1 : 2;
      const keys = heightKeys[height];

      return (
        <ProcessingDialog
          onClose={handleClose}
          onNext={() => {}}
          process={async () => {
            // the progress dialog's Cancel: the capture stops before its next photo
            let cancelled = false;

            try {
              progressCaller.openSteppingProgress({
                id: PROGRESS_ID,
                message: tCali.auto_solve_pnp_locating,
                onCancel: () => {
                  cancelled = true;
                },
                showTips: true,
              });

              let res: Awaited<ReturnType<typeof autoSolvePnP>>;

              try {
                res = await autoSolvePnP({
                  cameraIndex: 1,
                  dh: calibratingParam.current[keys.dh]!,
                  isCancelled: () => isUnmounted.current || cancelled,
                  onProgress: (taken, total) =>
                    progressCaller.update(PROGRESS_ID, { percentage: (taken / total) * 100 }),
                  params: calibratingParam.current,
                  points: solvePnPPoints,
                  // the HEXA RF values, for HEXA G too until its own are measured
                  ...(isHexa2Series
                    ? { exposureRounds: HX2_EXPOSURE_ROUNDS, rMax: HX2_R_MAX_MM, tightTol: HX2_TIGHT_TOL_MM }
                    : { exposureRounds: BB2_EXPOSURE_ROUNDS }),
                });
              } finally {
                progressCaller.popById(PROGRESS_ID);
              }

              if (isUnmounted.current) return;

              // also when the marks were found already: nothing of this run is kept
              if (cancelled) {
                await backToInstruction(height);

                return;
              }

              if (!res.success) {
                isAutoSolved.current[height] = false;

                // backend without the commands: the manual steps still work
                if (res.reason === 'UNSUPPORTED') {
                  isAutoSupported.current = false;
                  setStep(height === 1 ? Step.SOLVE_PNP_TL_1 : Step.SOLVE_PNP_TL_2);

                  return;
                }

                if (res.reason !== 'NOT_ENOUGH_MARKS') {
                  alertCaller.popUpError({ message: `${tCali.failed_to_calibrate_with_pictures} (${res.reason})` });
                  await backToInstruction(height);

                  return;
                }

                // rest on the instruction before the alert opens (see showHighResidualAlert)
                await backToInstruction(height);

                if (isUnmounted.current) return;

                showNotEnoughMarksAlert({
                  found: res.matched ?? 0,
                  onManual: async () => {
                    if (isUnmounted.current) return;

                    manualInitialPoints.current[height] = res.imgPoints;

                    try {
                      // the instruction's Next lowers the platform for the second height; so does this way in
                      if (height === 2) await lowerPlatform();

                      setStep(height === 1 ? Step.SOLVE_PNP_TL_1 : Step.SOLVE_PNP_TL_2);
                    } catch (error) {
                      console.error('Failed to lower the platform', error);
                      alertCaller.popUpError({ message: tCali.failed_to_calibrate_with_pictures });
                    }
                  },
                  total: 16,
                });

                return;
              }

              const { imgPoints, rvecs, tvecs } = res;
              const applyResult = () => {
                if (isUnmounted.current) return;

                isAutoSolved.current[height] = true;
                updateParam({
                  [keys.imgPoints]: imgPoints,
                  [keys.rvecs]: rvecs,
                  [keys.tvecs]: tvecs,
                  rvec: rvecs.bottomRight,
                  tvec: tvecs.bottomRight,
                });
                setStep(height === 1 ? Step.SOLVE_OTHER_PNP_1 : Step.SOLVE_OTHER_PNP_2);
              };

              if (!res.highResidual) {
                applyResult();

                return;
              }

              // rest on the instruction behind the alert (see showHighResidualAlert); the lower height goes up for it
              await backToInstruction(height);

              // closed while the platform went up: no warning
              if (isUnmounted.current) return;

              showHighResidualAlert({
                isAdvanced: true,
                onContinue: async () => {
                  // closed behind the warning: the platform stays up
                  if (isUnmounted.current) return;

                  // the check step photographs again: back down to where the marks were found
                  if (height === 2) {
                    progressCaller.openNonstopProgress({ id: PROGRESS_ID, message: tCali.moving_platform });

                    try {
                      await moveZRel(-40);
                    } finally {
                      progressCaller.popById(PROGRESS_ID);
                    }
                  }

                  applyResult();
                },
                onRecapture: () => setStep(Step.CALIBRATE_CHARUCO),
                onSwitchToAdvanced: () => {},
              });
            } catch (error) {
              console.error('Auto solve pnp failed', error);

              // closed meanwhile: no alert, and the platform stays where it is
              if (isUnmounted.current) return;

              // never leave this step spinning: the instruction step can start it again
              alertCaller.popUpError({ message: tCali.failed_to_calibrate_with_pictures });

              try {
                await backToInstruction(height);
              } catch (moveError) {
                console.error(moveError);
                setStep(height === 1 ? Step.SOLVE_PNP_INSTRUCTION_1 : Step.SOLVE_PNP_INSTRUCTION_2);
              }
            }
          }}
        />
      );
    })
    .with(Step.SOLVE_EXTRINSIC_REGRESSION, () => {
      return (
        <ProcessingDialog
          onClose={handleClose}
          onNext={() => onClose(true)}
          process={async () => {
            try {
              progressCaller.openNonstopProgress({ id: PROGRESS_ID, message: tDevice.processing });

              const { dh1, dh2, rvecs1, rvecs2, tvecs1, tvecs2 } = calibratingParam.current;
              const heights = [dh1!, dh2!];
              const regions = Object.keys(rvecs1!) as WideAngleRegion[];
              const rvecPolyfits: Partial<Record<WideAngleRegion, number[][]>> = {};
              const tvecPolyfits: Partial<Record<WideAngleRegion, number[][]>> = {};

              for (let i = 0; i < regions.length; i++) {
                const region = regions[i];
                const rvecs = [rvecs1![region]!, rvecs2![region]!];
                const tvecs = [tvecs1![region]!, tvecs2![region]!];
                const res = await cameraCalibrationApi.extrinsicRegression(rvecs, tvecs, heights);

                if (!res.success) throw new Error(`Failed to solve extrinsic regression for ${region}.`);

                const { rvec_polyfit, tvec_polyfit } = res.data!;

                rvecPolyfits[region] = rvec_polyfit;
                tvecPolyfits[region] = tvec_polyfit;
              }

              const res: FisheyeCameraParametersV4 = {
                d: calibratingParam.current.d!,
                is_fisheye: calibratingParam.current.is_fisheye,
                k: calibratingParam.current.k!,
                ret: calibratingParam.current.ret!,
                rvec: calibratingParam.current.rvec!,
                rvec_polyfits: rvecPolyfits as Record<WideAngleRegion, number[][]>,
                tvec: calibratingParam.current.tvec!,
                tvec_polyfits: tvecPolyfits as Record<WideAngleRegion, number[][]>,
                v: 4,
              };

              await uploadJson(res, 'fisheye', 'wide-angle.json');
              progressCaller.update(PROGRESS_ID, { message: tCali.moving_platform });
              await moveZRel(40);
              alertCaller.popUp({ message: tCali.camera_parameter_saved_successfully });
            } finally {
              progressCaller.popById(PROGRESS_ID);
            }
          }}
        />
      );
    })
    .otherwise(() => null);
};

export default WideAngleCamera;
