import React, { useCallback, useRef, useState } from 'react';

import { match } from 'ts-pattern';

import alertCaller from '@core/app/actions/alert-caller';
import progressCaller from '@core/app/actions/progress-caller';
import { adorPnPPoints } from '@core/app/constants/fisheyeCameraConstants';
import { cameraCalibrationApi } from '@core/helpers/api/camera-calibration';
import { setFisheyeConfig } from '@core/helpers/camera-calibration-helper';
import checkDeviceStatus from '@core/helpers/check-device-status';
import deviceMaster from '@core/helpers/device-master';
import useIsUnmounted from '@core/helpers/hooks/useIsUnmounted';
import useI18n from '@core/helpers/useI18n';
import type { FisheyeCameraParametersV2, FisheyeCameraParametersV2Cali } from '@core/interfaces/FisheyePreview';

import styles from '../Calibration.module.scss';
import autoLocateMarks from '../common/autoLocateMarks';
import ChArUco from '../common/ChArUco';
import { applyCheckpointData } from '../common/checkpointData';
import { downloadCalibrationFile } from '../common/downloadCalibrationFile';
import Instruction from '../common/Instruction';
import ProcessingDialog from '../common/ProcessingDialog';
import showHighResidualAlert from '../common/showHighResidualAlert';
import showNotEnoughMarksAlert from '../common/showNotEnoughMarksAlert';
import SolvePnP from '../common/SolvePnP';

import CalibrateChessBoard from './CalibrateChessBoard';
import StepElevate from './StepElevate';
import { getMaterialHeight, prepareToTakePicture, saveCheckPoint } from './utils';

/* eslint-disable perfectionist/sort-enums */
const enum Step {
  PREPARE_CALIBRATION = 2,
  CALIBRATE = 3,
  PUT_PAPER = 4,
  SOLVE_PNP_INSTRUCTION_1 = 5,
  SOLVE_PNP_1 = 6,
  ELEVATED_CUT = 7,
  SOLVE_PNP_2 = 8,
  FINISH = 9,
  // out of sequence on purpose: onNext / onBack step through the manual steps by number
  AUTO_SOLVE_PNP_1 = 10,
  AUTO_SOLVE_PNP_2 = 11,
}
/* eslint-enable perfectionist/sort-enums */

const PROGRESS_ID = 'fisheye-calibration-v2';
/**
 * Residual limit of the automatic steps for the 8 marks, mm. A homography through 8 points absorbs most of one
 * wrong mark: correct matches measured 0.04 to 0.05 on one unit, one mark off by 1 mm gives 0.15 to 0.31.
 */
const R_MAX_MM = 0.2;
/** best contrast first, then one below and one above; all 8 marks are found from 100 to 450 (see the PRD) */
const EXPOSURE_ROUNDS = [[250], [125, 450]];

interface Props {
  currentData?: FisheyeCameraParametersV2Cali | null;
  factoryMode?: boolean;
  isAdvanced?: boolean;
  onClose: (completed?: boolean) => void;
  /** close this dialog and start over in advanced mode */
  onSwitchToAdvanced: () => void;
}

const AdorCalibration = ({
  currentData,
  factoryMode = false,
  isAdvanced = false,
  onClose,
  onSwitchToAdvanced,
}: Props): React.JSX.Element => {
  const calibratingParam = useRef<FisheyeCameraParametersV2Cali>(!factoryMode ? (currentData ?? {}) : {});
  const lang = useI18n();
  const tCali = lang.calibration;
  const [step, setStep] = useState<Step>(
    isAdvanced ? Step.PREPARE_CALIBRATION : factoryMode ? Step.CALIBRATE : Step.PUT_PAPER,
  );
  const onBack = useCallback(() => setStep((prev) => prev - 1), []);
  const onNext = useCallback(() => setStep((prev) => prev + 1), []);
  const updateParam = useCallback((param: FisheyeCameraParametersV2Cali) => {
    calibratingParam.current = { ...calibratingParam.current, ...param };
  }, []);
  // whether the first pose came from the automatic step: decides the step after ELEVATED_CUT and its Back
  const isAutoSolved = useRef(false);
  // false once the backend turned out not to know the automatic commands: the second height then skips them too
  const isAutoSupported = useRef(true);
  // per height: where the manual step starts from when it is chosen after the automatic one came up short
  const manualInitialPoints = useRef<Array<Array<[number, number]> | undefined>>([]);
  const isUnmounted = useIsUnmounted();

  const handleFirstPose = async (rvec: number[][], tvec: number[][]) => {
    progressCaller.openNonstopProgress({ id: PROGRESS_ID, message: lang.device.processing });

    try {
      updateParam({ heights: [calibratingParam.current.dh1!], rvec, rvecs: [rvec], tvec, tvecs: [tvec] });
      await cameraCalibrationApi.updateData(calibratingParam.current);
      await saveCheckPoint(calibratingParam.current);
      console.log('calibratingParam.current', calibratingParam.current);
    } finally {
      progressCaller.popById(PROGRESS_ID);
    }

    setStep(Step.ELEVATED_CUT);
  };

  /** resolves to whether the parameters were saved (the dialog is closed then) */
  const handleSecondPose = async (rvec: number[][], tvec: number[][]): Promise<boolean> => {
    const heights = [calibratingParam.current.heights![0], calibratingParam.current.dh2!];
    const rvecs = [calibratingParam.current.rvecs![0], rvec];
    const tvecs = [calibratingParam.current.tvecs![0], tvec];

    updateParam({ heights, rvecs, tvecs });

    const { data, success } = await cameraCalibrationApi.extrinsicRegression(rvecs, tvecs, heights);

    if (!success) {
      alertCaller.popUpError({ message: 'Failed to do extrinsic regression.' });

      return false;
    }

    updateParam(data!);
    console.log('calibratingParam.current', calibratingParam.current);

    if (isUnmounted.current) return false;

    const param: FisheyeCameraParametersV2 = {
      d: calibratingParam.current.d!,
      k: calibratingParam.current.k!,
      levelingData: calibratingParam.current.levelingData!,
      refHeight: calibratingParam.current.refHeight!,
      rvec: calibratingParam.current.rvec!,
      rvec_polyfit: calibratingParam.current.rvec_polyfit!,
      source: calibratingParam.current.source,
      tvec: calibratingParam.current.tvec!,
      tvec_polyfit: calibratingParam.current.tvec_polyfit!,
      v: 2,
    };
    const res = await setFisheyeConfig(param);

    if (res.status === 'ok') {
      alertCaller.popUp({ message: tCali.camera_parameter_saved_successfully });
      onClose(true);

      return true;
    }

    alertCaller.popUpError({
      message: `${tCali.failed_to_save_camera_parameter}:<br />${JSON.stringify(res)}`,
    });

    return false;
  };

  /**
   * One automatic solve at a height.
   */
  const renderAutoSolve = ({
    dh,
    engraveStep,
    heightIndex,
    manualStep,
    onSolved,
  }: {
    dh: number;
    /** where to go to engrave again */
    engraveStep: Step;
    /** 0 for the first height, 1 for the raised one */
    heightIndex: number;
    /** the manual step, for a backend without the auto commands or when the user chooses it after missing marks */
    manualStep: Step;
    /** false when it could not finish: the step then returns to the engraving step instead of spinning on */
    onSolved: (rvec: number[][], tvec: number[][]) => Promise<boolean | void>;
  }) => (
    <ProcessingDialog
      onClose={onClose}
      onNext={() => {}}
      process={async () => {
        // the progress dialog's Cancel: the capture stops before its next photo, and nothing is saved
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

          let located: Awaited<ReturnType<typeof autoLocateMarks>>;
          let pose: Awaited<ReturnType<typeof cameraCalibrationApi.solvePnPCalculate>> | undefined;

          try {
            located = await autoLocateMarks({
              exposureRounds: EXPOSURE_ROUNDS,
              isCancelled: () => isUnmounted.current || cancelled,
              onProgress: (taken, total) => progressCaller.update(PROGRESS_ID, { percentage: (taken / total) * 100 }),
              params: calibratingParam.current,
              refPoints: adorPnPPoints,
              rMax: R_MAX_MM,
            });

            if (located.success) pose = await cameraCalibrationApi.solvePnPCalculate(dh, located.points, adorPnPPoints);
          } finally {
            progressCaller.popById(PROGRESS_ID);
          }

          if (isUnmounted.current) return;

          // also when the marks were found already: nothing of this run is kept
          if (cancelled) {
            setStep(engraveStep);

            return;
          }

          if (!located.success) {
            // backend without the commands: the manual steps still work
            if (located.reason === 'UNSUPPORTED') {
              isAutoSolved.current = false;
              isAutoSupported.current = false;
              setStep(manualStep);

              return;
            }

            setStep(engraveStep);

            if (located.reason === 'NOT_ENOUGH_MARKS') {
              showNotEnoughMarksAlert({
                found: located.matched ?? 0,
                onManual: () => {
                  if (isUnmounted.current) return;

                  if (heightIndex === 0) isAutoSolved.current = false;

                  manualInitialPoints.current[heightIndex] = located.initialPoints;
                  setStep(manualStep);
                },
                total: adorPnPPoints.length,
              });
            } else {
              alertCaller.popUpError({ message: `${tCali.failed_to_calibrate_with_pictures} (${located.reason})` });
            }

            return;
          }

          if (!pose?.success) throw new Error('solvePnPCalculate failed');

          const { rvec, tvec } = pose.data;
          const applyResult = async () => {
            if (isUnmounted.current) return;

            isAutoSolved.current = true;

            if ((await onSolved(rvec, tvec)) === false) setStep(engraveStep);
          };

          if (!located.highResidual) {
            await applyResult();

            return;
          }

          // rest on the engraving step before the alert opens (see showHighResidualAlert)
          setStep(engraveStep);
          showHighResidualAlert({
            isAdvanced,
            onContinue: applyResult,
            onRecapture: () => setStep(Step.PREPARE_CALIBRATION),
            onSwitchToAdvanced,
          });
        } catch (error) {
          // never leave this step spinning: the engraving step can start it again
          console.error('Auto solve pnp failed', error);
          alertCaller.popUpError({ message: tCali.failed_to_calibrate_with_pictures });
          setStep(engraveStep);
        }
      }}
    />
  );

  return match(step)
    .with(Step.PREPARE_CALIBRATION, () => {
      return (
        <Instruction
          animationSrcs={[
            { src: 'video/ador-calibration/calibrate.webm', type: 'video/webm' },
            { src: 'video/ador-calibration/calibrate.mp4', type: 'video/mp4' },
          ]}
          buttons={[
            {
              label: tCali.next,
              onClick: onNext,
              type: 'primary',
            },
          ]}
          onClose={onClose}
          steps={[tCali.put_charuco_bm2_1, tCali.put_charuco_bm2_2]}
          title={tCali.put_charuco}
        >
          <div className={styles.link} onClick={() => downloadCalibrationFile('assets/charuco-15-10.pdf')}>
            {tCali.download_calibration_pattern}
          </div>
        </Instruction>
      );
    })
    .with(Step.CALIBRATE, () => {
      if (isAdvanced) {
        return (
          <ChArUco
            calibrationThresholds={{ average: 3, good: 2 }}
            isVertical
            onClose={onClose}
            onNext={() => {
              // ChArUco only sets the intrinsics; seed the flat-board leveling values that
              // PUT_PAPER and the final param expect, matching CalibrateChessBoard.
              updateParam({
                levelingData: { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0, G: 0, H: 0, I: 0 },
                refHeight: 0,
                source: 'device',
              });
              onNext();
            }}
            onPrev={onBack}
            steps={[
              { key: 'left', name: tCali.charuco_position_left },
              { key: 'center', name: tCali.charuco_position_center },
              { key: 'right', name: tCali.charuco_position_right },
            ].map(({ key, name }) => ({
              imageUrl: `core-img/calibration/ador-charuco-${key}.jpg`,
              key,
              name,
            }))}
            updateParam={updateParam}
          />
        );
      }

      return (
        <CalibrateChessBoard
          onBack={() => onClose(false)}
          onClose={onClose}
          onNext={async () => {
            progressCaller.openNonstopProgress({ id: PROGRESS_ID, message: lang.device.processing });
            await saveCheckPoint(calibratingParam.current);
            progressCaller.popById(PROGRESS_ID);
            setStep(Step.PUT_PAPER);
          }}
          onSkip={
            currentData
              ? async () => {
                  if (await applyCheckpointData(currentData)) {
                    updateParam(currentData);
                    setStep(Step.PUT_PAPER);
                  }
                }
              : undefined
          }
          updateParam={updateParam}
        />
      );
    })
    .with(Step.PUT_PAPER, () => {
      const handleNext = async (doCutting = true) => {
        const deviceStatus = await checkDeviceStatus(deviceMaster.currentDevice!.info);

        if (!deviceStatus) {
          return;
        }

        progressCaller.openNonstopProgress({
          id: PROGRESS_ID,
          message: tCali.getting_plane_height,
        });
        try {
          const height = await getMaterialHeight();
          const dh = height - calibratingParam.current.refHeight!;

          console.log('height', height);
          calibratingParam.current.dh1 = dh;

          progressCaller.update(PROGRESS_ID, { message: tCali.drawing_calibration_image });

          if (doCutting) {
            await deviceMaster.doAdorCalibrationV2();
          }

          progressCaller.update(PROGRESS_ID, { message: tCali.preparing_to_take_picture });
          await prepareToTakePicture();
          setStep(Step.AUTO_SOLVE_PNP_1);
        } catch (err) {
          console.error(err);
        } finally {
          progressCaller.popById(PROGRESS_ID);
        }
      };

      return (
        <Instruction
          animationSrcs={[
            { src: 'video/ador-calibration/paper.webm', type: 'video/webm' },
            { src: 'video/ador-calibration/paper.mp4', type: 'video/mp4' },
          ]}
          buttons={[
            { label: tCali.cancel, onClick: () => onClose(false) },
            // { label: lang.global.skip, onClick: () => handleNext(false) },
            { label: tCali.start_engrave, onClick: () => handleNext(true), type: 'primary' },
          ]}
          onClose={() => onClose(false)}
          steps={[tCali.put_paper_step1, tCali.put_paper_step2, tCali.put_paper_step3]}
          title={tCali.put_paper}
        />
      );
    })
    .with(Step.SOLVE_PNP_INSTRUCTION_1, () => (
      <Instruction
        animationSrcs={[
          { src: 'video/ador-calibration/align.webm', type: 'video/webm' },
          { src: 'video/ador-calibration/align.mp4', type: 'video/mp4' },
        ]}
        buttons={[
          { label: tCali.back, onClick: () => setStep(Step.PUT_PAPER) },
          { label: tCali.next, onClick: onNext, type: 'primary' },
        ]}
        onClose={() => onClose(false)}
        steps={[tCali.solve_pnp_step1, tCali.solve_pnp_step2]}
        title={tCali.solve_pnp_title}
      />
    ))
    .with(Step.SOLVE_PNP_1, () => (
      <SolvePnP
        dh={calibratingParam.current.dh1!}
        hasNext
        initialPoints={manualInitialPoints.current[0]}
        onBack={() => setStep(Step.SOLVE_PNP_INSTRUCTION_1)}
        onClose={onClose}
        onNext={handleFirstPose}
        params={calibratingParam.current}
        refPoints={adorPnPPoints}
      />
    ))
    .with(Step.ELEVATED_CUT, () => {
      const handleNext = async () => {
        const deviceStatus = await checkDeviceStatus(deviceMaster.currentDevice!.info);

        if (!deviceStatus) {
          return;
        }

        progressCaller.openNonstopProgress({
          id: PROGRESS_ID,
          message: tCali.getting_plane_height,
        });
        try {
          const height = await getMaterialHeight();

          console.log('height', height);

          const dh = height - calibratingParam.current.refHeight!;

          console.log('dh', dh);
          calibratingParam.current.dh2 = dh;
          progressCaller.update(PROGRESS_ID, { message: tCali.drawing_calibration_image });
          await deviceMaster.doAdorCalibrationV2();
          progressCaller.update(PROGRESS_ID, { message: tCali.preparing_to_take_picture });
          await prepareToTakePicture();
          setStep(isAutoSupported.current ? Step.AUTO_SOLVE_PNP_2 : Step.SOLVE_PNP_2);
        } catch (err) {
          console.error(err);
        } finally {
          progressCaller.popById(PROGRESS_ID);
        }
      };

      return (
        <StepElevate
          onBack={() => setStep(isAutoSolved.current ? Step.PUT_PAPER : Step.SOLVE_PNP_1)}
          onClose={onClose}
          onNext={handleNext}
        />
      );
    })
    .with(Step.AUTO_SOLVE_PNP_1, () =>
      renderAutoSolve({
        dh: calibratingParam.current.dh1!,
        engraveStep: Step.PUT_PAPER,
        heightIndex: 0,
        manualStep: Step.SOLVE_PNP_INSTRUCTION_1,
        onSolved: handleFirstPose,
      }),
    )
    .with(Step.AUTO_SOLVE_PNP_2, () =>
      renderAutoSolve({
        dh: calibratingParam.current.dh2!,
        engraveStep: Step.ELEVATED_CUT,
        heightIndex: 1,
        manualStep: Step.SOLVE_PNP_2,
        onSolved: handleSecondPose,
      }),
    )
    .otherwise(() => (
      <SolvePnP
        dh={calibratingParam.current.dh2!}
        initialPoints={manualInitialPoints.current[1]}
        onBack={() => setStep(Step.ELEVATED_CUT)}
        onClose={onClose}
        onNext={async (rvec, tvec) => {
          await handleSecondPose(rvec, tvec);
        }}
        params={calibratingParam.current}
        refPoints={adorPnPPoints}
      />
    ));
};

export default AdorCalibration;
