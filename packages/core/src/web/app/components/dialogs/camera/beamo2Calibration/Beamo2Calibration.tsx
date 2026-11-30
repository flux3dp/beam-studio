import React, { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';

import { match } from 'ts-pattern';

import alertCaller from '@core/app/actions/alert-caller';
import DoorChecker from '@core/app/actions/camera/preview-helper/DoorChecker';
import progressCaller from '@core/app/actions/progress-caller';
import {
  bm2FullAreaPerspectiveGrid,
  bm2PnPPoints,
  getRegionalPoints,
} from '@core/app/constants/fisheyeCameraConstants';
import { cameraCalibrationApi } from '@core/helpers/api/camera-calibration';
import { setFisheyeConfig } from '@core/helpers/camera-calibration-helper';
import checkDeviceStatus from '@core/helpers/check-device-status';
import deviceMaster from '@core/helpers/device-master';
import useIsUnmounted from '@core/helpers/hooks/useIsUnmounted';
import i18n from '@core/helpers/i18n';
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
import downloadCalibrationFile from '../common/downloadCalibrationFile';
import Instruction from '../common/Instruction';
import moveLaserHead from '../common/moveLaserHead';
import ProcessingDialog from '../common/ProcessingDialog';
import showHighResidualAlert from '../common/showHighResidualAlert';
import showNotEnoughMarksAlert from '../common/showNotEnoughMarksAlert';
import SolvePnP from '../common/SolvePnP';

/* eslint-disable perfectionist/sort-objects */
const Steps = {
  PRE_CHESSBOARD: 1,
  CHESSBOARD: 2,
  PUT_PAPER: 3,
  SOLVE_PNP_INSTRUCTION: 4,
  SOLVE_PNP_TL: 5,
  SOLVE_PNP_TR: 6,
  SOLVE_PNP_BL: 7,
  SOLVE_PNP_BR: 8,
  SOLVE_OTHER_PNP: 9,
  CHECK_PNP: 10,
  // out of sequence on purpose: next() / prev() step through the manual steps 5 to 10 by number
  AUTO_SOLVE_PNP: 11,
} as const;
/* eslint-enable perfectionist/sort-objects */

export type StepsType = (typeof Steps)[keyof typeof Steps];

interface Props {
  currentData?: FisheyeCameraParametersV4Cali;
  isAdvanced: boolean;
  onClose: (completed?: boolean) => void;
  /** close this dialog and start over in advanced mode; the machine is released before it is called */
  onSwitchToAdvanced: () => void;
}

/**
 * Exposure rounds. The lighting sits below the work area, so no single exposure shows every mark on every
 * unit: the first round covers the units measured (one needs 75 alone, one needs 75 + 200), the second is only
 * taken when marks are still missing and reaches both ways. 50 is the camera's minimum; on the units measured
 * nothing above 500 found a mark the lower values missed, 800 is there for a unit with weaker lighting.
 */
const EXPOSURE_ROUNDS = [
  [75, 200],
  [50, 125, 350, 500, 800],
] as const;

const DEFAULT_POINTS_TL: Array<[number, number]> = [
  [884, 1490],
  [1948, 1481],
  [1171, 2099],
  [2082, 2090],
];

const DEFAULT_POINTS_TR: Array<[number, number]> = [
  [3005, 1467],
  [4078, 1458],
  [2986, 2081],
  [3903, 2076],
];

const DEFAULT_POINTS_BL: Array<[number, number]> = [
  [1384, 2558],
  [2179, 2550],
  [1545, 2920],
  [2255, 2910],
];

const DEFAULT_POINTS_BR: Array<[number, number]> = [
  [2971, 2543],
  [3772, 2543],
  [2961, 2905],
  [3671, 2905],
];

const Beamo2Calibration = ({ currentData, isAdvanced, onClose, onSwitchToAdvanced }: Props): ReactNode => {
  const PROGRESS_ID = 'fbm2-calibration';
  const { calibration: tCalibration, device: tDevice, global: tGlobal } = useI18n();
  const calibratingParam = useRef<FisheyeCameraParametersV4Cali>(currentData ?? {});
  const updateParam = useCallback((param: FisheyeCameraParametersV4Cali) => {
    calibratingParam.current = { ...calibratingParam.current, ...param };
  }, []);
  const [step, setStep] = useState<StepsType>(isAdvanced ? Steps.PRE_CHESSBOARD : Steps.PUT_PAPER);
  const next = useCallback(() => setStep((step) => (step + 1) as StepsType), []);
  const prev = useCallback(() => setStep((step) => (step - 1) as StepsType), []);
  const isUnmounted = useIsUnmounted();
  const doorChecker = useRef<DoorChecker | null>(null);
  // whether the quadrant poses came from the automatic step, to know where Back leads from CHECK_PNP
  const isAutoSolved = useRef(false);
  const releaseMachine = useCallback(async () => {
    if (deviceMaster.currentControlMode === 'raw') {
      progressCaller.openNonstopProgress({ id: PROGRESS_ID, message: i18n.lang.message.endingRawMode });
      try {
        await deviceMaster.rawLooseMotor();
        await deviceMaster.endSubTask();
        // info.st_id comes from the discovery broadcast and would still say raw for a moment: a status check
        // right after this (PUT_PAPER) must not take our own finished raw mode for a running task
        deviceMaster.currentDevice!.info.st_id = (await deviceMaster.getReport()).st_id;
      } catch {
        console.error('Failed to release machine');
      } finally {
        progressCaller.popById(PROGRESS_ID);
      }
    }
  }, []);

  useEffect(() => {
    doorChecker.current = new DoorChecker();

    return () => {
      doorChecker.current?.destroy();

      releaseMachine();
    };
  }, [releaseMachine]);

  return match(step)
    .with(Steps.PRE_CHESSBOARD, () => {
      return (
        <Instruction
          animationSrcs={[
            { src: 'video/bm2-calibration/1-charuco.webm', type: 'video/webm' },
            { src: 'video/bm2-calibration/1-charuco.mp4', type: 'video/mp4' },
          ]}
          buttons={[
            {
              label: tCalibration.next,
              onClick: async () => {
                const res = await moveLaserHead([180, 25]);

                if (res) setStep(Steps.CHESSBOARD);
              },
              type: 'primary',
            },
          ]}
          onClose={onClose}
          steps={[tCalibration.put_charuco_bm2_1, tCalibration.put_charuco_bm2_2]}
          title={tCalibration.put_charuco}
        >
          <div className={styles.link} onClick={() => downloadCalibrationFile('assets/charuco-15-10.pdf')}>
            {tCalibration.download_calibration_pattern}
          </div>
        </Instruction>
      );
    })
    .with(Steps.CHESSBOARD, () => {
      return (
        <ChArUco
          isVertical
          onClose={onClose}
          onNext={async () => {
            progressCaller.openNonstopProgress({ id: PROGRESS_ID, message: tCalibration.moving_laser_head });
            progressCaller.popById(PROGRESS_ID);
            console.log(calibratingParam.current);
            setStep(Steps.PUT_PAPER);
          }}
          onPrev={() => setStep(Steps.PRE_CHESSBOARD)}
          steps={[
            { key: 'left', name: tCalibration.charuco_position_left },
            { key: 'right', name: tCalibration.charuco_position_right },
          ].map(({ key, name }) => ({
            imageUrl: `core-img/calibration/bm2-charuco-${key}.jpg`,
            key,
            name,
          }))}
          updateParam={updateParam}
        />
      );
    })
    .with(Steps.PUT_PAPER, () => {
      const handleNext = async (doEngraving = true) => {
        // coming back from the solve or check steps the machine is still held in raw mode; the status check
        // below would take that for a running task and offer to abort it, which breaks the steps that follow
        await releaseMachine();

        const deviceStatus = await checkDeviceStatus(deviceMaster.currentDevice!.info);

        if (!deviceStatus) return;

        try {
          progressCaller.openNonstopProgress({
            id: PROGRESS_ID,
            message: tCalibration.drawing_calibration_image,
          });

          if (doEngraving) await deviceMaster.doBeamo2Calibration();

          setStep(Steps.AUTO_SOLVE_PNP);
        } catch (err) {
          console.error(err);
        } finally {
          progressCaller.popById(PROGRESS_ID);
        }
      };

      return (
        <Instruction
          animationSrcs={[
            { src: 'video/bm2-calibration/2-put-paper.webm', type: 'video/webm' },
            { src: 'video/bm2-calibration/2-put-paper.mp4', type: 'video/mp4' },
          ]}
          buttons={[
            isAdvanced
              ? { label: tCalibration.back, onClick: () => setStep(Steps.CHESSBOARD) }
              : {
                  label: tCalibration.cancel,
                  onClick: () => onClose(false),
                },
            { label: tGlobal.skip, onClick: () => handleNext(false) },
            { label: tCalibration.start_engrave, onClick: () => handleNext(), type: 'primary' },
          ]}
          onClose={onClose}
          steps={[
            tCalibration.put_paper_bm2_1,
            tCalibration.put_paper_bm2_2,
            tCalibration.put_paper_bm2_3,
            tCalibration.put_paper_bm2_4,
          ]}
          title={tCalibration.put_paper}
        />
      );
    })
    .with(Steps.AUTO_SOLVE_PNP, () => {
      return (
        <ProcessingDialog
          onClose={onClose}
          onNext={() => {}}
          process={async () => {
            try {
              const isDoorOpened = () => doorChecker.current?.keepClosed === false;
              // the progress dialog's Cancel: the capture stops before its next photo
              let cancelled = false;
              let res: Awaited<ReturnType<typeof autoSolvePnP>>;

              // a door opened during capture voids the whole capture: close it, relocate, shoot from the first exposure
              do {
                const moved = await doorChecker.current?.doorClosedWrapper(() =>
                  moveLaserHead(undefined, { shouldKeepPosition: true }),
                );

                if (isUnmounted.current) return;

                if (!moved) {
                  setStep(Steps.PUT_PAPER);

                  return;
                }

                progressCaller.openSteppingProgress({
                  id: PROGRESS_ID,
                  message: tCalibration.auto_solve_pnp_locating,
                  onCancel: () => {
                    cancelled = true;
                  },
                  showTips: true,
                });

                try {
                  res = await autoSolvePnP({
                    exposureRounds: EXPOSURE_ROUNDS,
                    isCancelled: () => isUnmounted.current || cancelled || isDoorOpened(),
                    onProgress: (taken, total) =>
                      progressCaller.update(PROGRESS_ID, { percentage: (taken / total) * 100 }),
                    params: calibratingParam.current,
                    points: bm2PnPPoints,
                  });
                } finally {
                  progressCaller.popById(PROGRESS_ID);
                }

                if (isUnmounted.current) return;
              } while (!cancelled && isDoorOpened());

              // also when the marks were found already: nothing of this run is kept
              if (cancelled) {
                setStep(Steps.PUT_PAPER);

                return;
              }

              if (res.success) {
                const { imgPoints, rvecs, tvecs } = res;
                const applyResult = () => {
                  if (isUnmounted.current) return;

                  isAutoSolved.current = true;
                  updateParam({
                    imgPoints1: imgPoints,
                    rvec: rvecs.bottomRight,
                    rvecs1: rvecs,
                    tvec: tvecs.bottomRight,
                    tvecs1: tvecs,
                  });
                  setStep(Steps.SOLVE_OTHER_PNP);
                };

                if (!res.highResidual) {
                  applyResult();

                  return;
                }

                // back to the paper step first, so that dismissing the alert does not leave this step spinning
                setStep(Steps.PUT_PAPER);
                showHighResidualAlert({
                  isAdvanced,
                  onContinue: applyResult,
                  onRecapture: () => setStep(Steps.PRE_CHESSBOARD),
                  onSwitchToAdvanced: async () => {
                    // awaited here: the unmount cleanup does not wait, and the advanced flow moves the head at once
                    await releaseMachine();
                    onSwitchToAdvanced();
                  },
                });

                return;
              }

              isAutoSolved.current = false;
              match(res.reason)
                // backend without the commands: the manual steps still work
                .with('UNSUPPORTED', () => setStep(Steps.SOLVE_PNP_INSTRUCTION))
                .with('NOT_ENOUGH_MARKS', () => {
                  setStep(Steps.PUT_PAPER);
                  showNotEnoughMarksAlert({
                    found: res.matched ?? 0,
                    onManual: () => {
                      if (isUnmounted.current) return;

                      // each quadrant's manual step starts from these, as it does when coming back to one
                      updateParam({ imgPoints1: res.imgPoints });

                      setStep(Steps.SOLVE_PNP_INSTRUCTION);
                    },
                    total: 16,
                  });
                })
                .otherwise((reason) => {
                  alertCaller.popUpError({ message: `${tCalibration.failed_to_calibrate_with_pictures} (${reason})` });
                  setStep(Steps.PUT_PAPER);
                });
            } catch (error) {
              // never leave this step spinning: the paper step can start it again
              console.error('Auto solve pnp failed', error);
              alertCaller.popUpError({ message: tCalibration.failed_to_calibrate_with_pictures });
              setStep(Steps.PUT_PAPER);
            }
          }}
        />
      );
    })
    .with(Steps.SOLVE_PNP_INSTRUCTION, () => {
      return (
        <Instruction
          animationSrcs={[
            { src: 'video/bm2-calibration/3-align.webm', type: 'video/webm' },
            { src: 'video/bm2-calibration/3-align.mp4', type: 'video/mp4' },
          ]}
          buttons={[
            { label: tCalibration.back, onClick: () => setStep(Steps.PUT_PAPER) },
            {
              label: tCalibration.next,
              onClick: async () => {
                const res = await doorChecker.current?.doorClosedWrapper(() =>
                  moveLaserHead(undefined, { shouldKeepPosition: true }),
                );

                if (!res) return;

                setStep(Steps.SOLVE_PNP_TL);
              },
              type: 'primary',
            },
          ]}
          onClose={() => onClose(false)}
          steps={[tCalibration.click_next, tCalibration.solve_pnp_bm2]}
          title={tCalibration.solve_pnp_title}
        />
      );
    })
    .with(Steps.SOLVE_PNP_BL, Steps.SOLVE_PNP_BR, Steps.SOLVE_PNP_TL, Steps.SOLVE_PNP_TR, (step) => {
      const { defaultPoints, exposure, interestArea, region, solvePnPStep } = match<
        typeof step,
        {
          defaultPoints?: Array<[number, number]>;
          exposure?: number;
          interestArea?: { height: number; width: number; x: number; y: number };
          region: keyof typeof bm2PnPPoints;
          solvePnPStep: number;
        }
      >(step)
        .with(Steps.SOLVE_PNP_TL, () => ({
          defaultPoints: DEFAULT_POINTS_TL,
          exposure: 350,
          interestArea: { height: 1300, width: 2900, x: 0, y: 1000 },
          region: 'topLeft',
          solvePnPStep: 0,
        }))
        .with(Steps.SOLVE_PNP_TR, () => ({
          defaultPoints: DEFAULT_POINTS_TR,
          exposure: 350,
          interestArea: { height: 1300, width: 2800, x: 2700, y: 1000 },
          region: 'topRight',
          solvePnPStep: 1,
        }))
        .with(Steps.SOLVE_PNP_BL, () => ({
          defaultPoints: DEFAULT_POINTS_BL,
          exposure: 100,
          interestArea: { height: 1000, width: 1600, x: 1200, y: 2100 },
          region: 'bottomLeft',
          solvePnPStep: 2,
        }))
        .otherwise(() => ({
          defaultPoints: DEFAULT_POINTS_BR,
          exposure: 100,
          interestArea: { height: 1000, width: 1600, x: 2800, y: 2100 },
          region: 'bottomRight',
          solvePnPStep: 3,
        }));

      return (
        <SolvePnP
          animationSrcs={[
            { src: 'video/bm2-calibration/4-drag-red-mark.webm', type: 'video/webm' },
            { src: 'video/bm2-calibration/4-drag-red-mark.mp4', type: 'video/mp4' },
          ]}
          currentStep={solvePnPStep}
          defaultPoints={defaultPoints}
          dh={0}
          doorChecker={doorChecker.current}
          hasNext
          initExposure={exposure}
          initialPoints={calibratingParam.current.imgPoints1?.[region]}
          initInterestArea={interestArea}
          initPoseWithDefaultPoints={isAdvanced && solvePnPStep === 0}
          label={['A', 'B', 'C', 'D'][solvePnPStep]}
          onBack={prev}
          onClose={onClose}
          onNext={async (rvec, tvec, point) => {
            progressCaller.openNonstopProgress({ id: PROGRESS_ID, message: tDevice.processing });
            updateParam({
              imgPoints1: { ...calibratingParam.current.imgPoints1, [region]: point },
              rvec,
              rvecs1: { ...calibratingParam.current.rvecs1, [region]: rvec },
              tvec,
              tvecs1: { ...calibratingParam.current.tvecs1, [region]: tvec },
            });
            progressCaller.popById(PROGRESS_ID);
            next();
          }}
          params={calibratingParam.current}
          refPoints={bm2PnPPoints[region]}
          steps={['A', 'B', 'C', 'D']}
        />
      );
    })
    .with(Steps.SOLVE_OTHER_PNP, () => {
      return (
        <ProcessingDialog
          onClose={onClose}
          onNext={next}
          process={async () => {
            progressCaller.openNonstopProgress({ id: PROGRESS_ID, message: tDevice.processing });

            const { imgPoints1: imgPoints } = calibratingParam.current;
            const regions = ['left', 'bottom', 'right', 'top', 'center'] as const;

            for (let i = 0; i < regions.length; i++) {
              const region = regions[i];
              const imgPoint = getRegionalPoints(region, imgPoints as Record<WideAngleRegion, Array<[number, number]>>);
              const refPoints = getRegionalPoints(region, bm2PnPPoints);
              const res = await cameraCalibrationApi.solvePnPCalculate(0, imgPoint, refPoints);

              if (res.success) {
                const { rvec, tvec } = res.data;

                updateParam({
                  rvecs1: { ...calibratingParam.current.rvecs1, [region]: rvec },
                  tvecs1: { ...calibratingParam.current.tvecs1, [region]: tvec },
                });
              }
            }
            console.log('Finished solving PnP for all regions', calibratingParam.current);

            progressCaller.popById(PROGRESS_ID);
          }}
        />
      );
    })
    .with(Steps.CHECK_PNP, () => {
      return (
        <CheckPnP
          dh={0}
          grid={bm2FullAreaPerspectiveGrid}
          onBack={() => setStep(isAutoSolved.current ? Steps.PUT_PAPER : Steps.SOLVE_PNP_BR)}
          onClose={onClose}
          onNext={async () => {
            const rvecPolyfits: Record<WideAngleRegion, number[][]> = {} as any;
            const tvecPolyfits: Record<WideAngleRegion, number[][]> = {} as any;

            for (const region of Object.keys(calibratingParam.current.rvecs1!) as WideAngleRegion[]) {
              const rvec = calibratingParam.current.rvecs1?.[region]!.flat()!;
              const tvec = calibratingParam.current.tvecs1?.[region]!.flat()!;

              rvecPolyfits[region] = [
                [0, 0, 0],
                [rvec[0], rvec[1], rvec[2]],
              ];
              tvecPolyfits[region] = [
                [0, 0, 0],
                [tvec[0], tvec[1], tvec[2]],
              ];
            }

            const param: FisheyeCameraParametersV4 = {
              d: calibratingParam.current.d!,
              k: calibratingParam.current.k!,
              ret: calibratingParam.current.ret!,
              rvec: calibratingParam.current.rvec!,
              rvec_polyfits: rvecPolyfits,
              tvec: calibratingParam.current.tvec!,
              tvec_polyfits: tvecPolyfits,
              v: 4,
            };

            await releaseMachine();

            const res = await setFisheyeConfig(param);

            if (res.status === 'ok') {
              alertCaller.popUp({ message: tCalibration.camera_parameter_saved_successfully });
              onClose(true);
            } else {
              alertCaller.popUpError({
                message: `${tCalibration.failed_to_save_camera_parameter}:<br />${JSON.stringify(res)}`,
              });
            }
          }}
          params={{
            d: calibratingParam.current.d!,
            k: calibratingParam.current.k!,
            rvecs: calibratingParam.current.rvecs1!,
            tvecs: calibratingParam.current.tvecs1!,
          }}
          points={[
            ...bm2PnPPoints.topLeft,
            ...bm2PnPPoints.topRight,
            ...bm2PnPPoints.bottomLeft,
            ...bm2PnPPoints.bottomRight,
          ]}
        />
      );
    })
    .otherwise(() => {
      return null;
    });
};

export default Beamo2Calibration;
