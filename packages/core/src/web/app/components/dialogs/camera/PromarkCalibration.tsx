import React, { useCallback, useMemo, useRef, useState } from 'react';

import { Checkbox, Segmented } from 'antd';

import alertCaller from '@core/app/actions/alert-caller';
import progressCaller from '@core/app/actions/progress-caller';
import alertConstants from '@core/app/constants/alert-constants';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { cameraCalibrationApi } from '@core/helpers/api/camera-calibration';
import checkDeviceStatus from '@core/helpers/check-device-status';
import { applyLensProfile, getJobLens } from '@core/helpers/device/promark/apply-lens-profile';
import { loadCameraCalibrationTagTask } from '@core/helpers/device/promark/calibration';
import { getTagOuterCorners, pairTags } from '@core/helpers/device/promark/calibration-tags';
import { getInitialCameraRotation, isCameraRotated } from '@core/helpers/device/promark/camera-rotation';
import promarkDataStore from '@core/helpers/device/promark/promark-data-store';
import deviceMaster from '@core/helpers/device-master';
import useIsUnmounted from '@core/helpers/hooks/useIsUnmounted';
import useI18n from '@core/helpers/useI18n';
import webcamHelper from '@core/helpers/webcam-helper';
import type { FisheyeCameraParametersV3Cali } from '@core/interfaces/FisheyePreview';
import type { IDeviceInfo } from '@core/interfaces/IDevice';
import type { PromarkCameraParameters } from '@core/interfaces/Promark';

import styles from './Calibration.module.scss';
import Calibration from './common/Calibration';
import CheckPnP from './common/CheckPnP';
import downloadCalibrationFile from './common/downloadCalibrationFile';
import Instruction from './common/Instruction';
import ProcessingDialog from './common/ProcessingDialog';
import showNotEnoughMarksAlert from './common/showNotEnoughMarksAlert';
import SolvePnP from './common/SolvePnP';
import Title from './common/Title';
import type { RenderWrapper } from './common/types';
import PromarkTagFigure from './PromarkTagFigure';

/* eslint-disable perfectionist/sort-enums */
enum Steps {
  PRE_CHESSBOARD = 1,
  CALIBRATION = 2,
  PUT_PAPER = 3,
  SOLVE_PNP_INSTRUCTION = 4,
  SOLVE_PNP = 5,
  CHECK_PNP = 6,
  AUTO_SOLVE_PNP = 7,
}
/* eslint-enable perfectionist/sort-enums */

interface Props {
  currentData?: PromarkCameraParameters;
  device: IDeviceInfo;
  onBack?: () => void;
  onClose: (completed?: boolean) => void;
  renderWrapper?: (props: Parameters<RenderWrapper>[0], stepBack: () => void) => React.JSX.Element;
}

const PROGRESS_ID = 'promark-calibration';
const PromarkCalibration = ({
  currentData,
  device: { model, serial },
  onBack,
  onClose,
  renderWrapper,
}: Props): React.JSX.Element => {
  const lang = useI18n();
  const tCali = lang.calibration;
  // should be the same though, just make it look better
  const { height: workareaHeight, width: workareaWidth } = useMemo(() => getWorkarea(model), [model]);
  const calibratingParam = useRef<FisheyeCameraParametersV3Cali>({});
  const [withSafe, setWithSafe] = useState(false);
  // the parameters are computed on frames in this orientation, so it is only chosen while calibrating from scratch
  const [rotate180, setRotate180] = useState(() => getInitialCameraRotation(serial));
  const [steps, setSteps] = useState<Steps[]>([Steps.PRE_CHESSBOARD]);
  const updateParam = useCallback((param: FisheyeCameraParametersV3Cali) => {
    calibratingParam.current = { ...calibratingParam.current, ...param };
  }, []);
  const step = useMemo(() => steps[steps.length - 1], [steps]);
  const setStep = useCallback((newStep: Steps) => setSteps((prev) => [...prev, newStep]), []);
  // the automatic step runs once on mount, so it never stays in the history: Back from what follows returns to
  // the paper step instead of shooting again
  const leaveAutoStep = useCallback(
    (next?: Steps) => setSteps((prev) => [...prev.slice(0, -1), ...(next ? [next] : [])]),
    [],
  );
  const isUnmounted = useIsUnmounted();
  const outerCorners = useMemo(() => getTagOuterCorners(workareaWidth), [workareaWidth]);
  // where the manual steps start, set when they are chosen after a tag was missing
  const manualInitialPoints = useRef<Array<[number, number]> | undefined>(undefined);
  const handleStepBack = useCallback(() => {
    const newSteps = [...steps];

    newSteps.pop();

    if (newSteps.length === 0) {
      (onBack ?? onClose)();

      return;
    }

    setSteps(newSteps);
  }, [steps, onBack, onClose]);

  const wrapStep: RenderWrapper | undefined = renderWrapper
    ? (props) => renderWrapper(props, handleStepBack)
    : undefined;

  if (step === Steps.PRE_CHESSBOARD) {
    const handleDownloadChessboard = () => {
      downloadCalibrationFile(
        withSafe ? 'assets/charuco-15-10.pdf' : 'assets/promark-chessboard.pdf',
        withSafe ? tCali.download_calibration_pattern : tCali.download_chessboard_file,
        withSafe ? 'Calibration Pattern' : 'Chessboard',
      );
    };

    return (
      <Instruction
        animationSrcs={
          withSafe
            ? [
                { src: 'video/promark-calibration/1-charuco.webm', type: 'video/webm' },
                { src: 'video/promark-calibration/1-charuco.mp4', type: 'video/mp4' },
              ]
            : [
                { src: 'video/promark-calibration/1-chessboard.webm', type: 'video/webm' },
                { src: 'video/promark-calibration/1-chessboard.mp4', type: 'video/mp4' },
              ]
        }
        buttons={[
          { label: tCali.back, onClick: handleStepBack },
          currentData && {
            label: lang.global.skip,
            onClick: async () => {
              await cameraCalibrationApi.updateData(currentData);
              updateParam(currentData);
              setRotate180(isCameraRotated(currentData));
              setStep(Steps.PUT_PAPER);
            },
          },
          {
            label: tCali.next,
            onClick: () => setStep(Steps.CALIBRATION),
            type: 'primary' as const,
          },
        ].filter(Boolean)}
        contentBeforeSteps={
          <div className={styles.tab}>
            <Segmented
              block
              onChange={(v) => setWithSafe(v === 1)}
              options={[
                { label: tCali.without_promark_safe_plus, value: 0 },
                { label: tCali.with_promark_safe_plus, value: 1 },
              ]}
            />
          </div>
        }
        onClose={onClose}
        renderWrapper={wrapStep}
        steps={
          withSafe
            ? [tCali.put_charuco_promark_desc_1, tCali.put_charuco_promark_desc_2]
            : [tCali.put_chessboard_promark_desc_1, tCali.put_chessboard_promark_desc_2]
        }
        title={<Title link={tCali.promark_help_link} title={tCali.put_charuco} />}
      >
        <div className={styles.link} onClick={handleDownloadChessboard}>
          {withSafe ? tCali.download_calibration_pattern : tCali.download_chessboard_file}
        </div>
      </Instruction>
    );
  }

  if (step === Steps.CALIBRATION) {
    return (
      <Calibration
        cameraOptions={{ rotate180, source: 'usb' }}
        charuco={[15, 10]}
        chessboard={[18, 18]}
        description={[
          tCali.put_chessboard_promark_1,
          withSafe ? tCali.put_charuco_promark_2 : tCali.put_chessboard_promark_2,
        ]}
        extra={
          <Checkbox checked={rotate180} onChange={(e) => setRotate180(e.target.checked)}>
            {tCali.rotate_image_180}
          </Checkbox>
        }
        onBack={handleStepBack}
        onClose={onClose}
        onNext={() => setStep(Steps.PUT_PAPER)}
        renderWrapper={wrapStep}
        title={<Title link={tCali.promark_help_link} title={tCali.camera_calibration} />}
        updateParam={updateParam}
      />
    );
  }

  if (step === Steps.PUT_PAPER) {
    const handleNext = async (skip = false) => {
      const deviceStatus = await checkDeviceStatus(deviceMaster.currentDevice!.info);

      if (!deviceStatus) {
        return;
      }

      try {
        if (!skip) {
          progressCaller.openNonstopProgress({
            id: PROGRESS_ID,
            message: tCali.drawing_calibration_image,
          });

          const taskTime = await loadCameraCalibrationTagTask(model, workareaWidth);

          // the image must be marked with the document's lens, whatever was sent to the machine last
          const device = deviceMaster.currentDevice!.info;

          if (!(await applyLensProfile(deviceMaster, device))) {
            throw new Error('LENS_REJECTED');
          }

          // and again with the start, which Swiftray applies in the same request
          await deviceMaster.doPromarkCalibration(getJobLens(device), taskTime);
        }

        setStep(Steps.AUTO_SOLVE_PNP);
      } catch (err) {
        console.error(err);

        if (err && (err as any)[1] === 'DOOR_OPENED') {
          await deviceMaster.stop();
          alertCaller.popUp({
            buttonType: alertConstants.RETRY_CANCEL,
            id: 'DOOR_OPENED',
            message: lang.monitor.HARDWARE_ERROR_DOOR_OPENED,
            onRetry: handleNext,
            type: alertConstants.SHOW_POPUP_ERROR,
          });
        }
      } finally {
        progressCaller.popById(PROGRESS_ID);
      }
    };

    return (
      <Instruction
        animationSrcs={
          withSafe
            ? [
                { src: 'video/promark-calibration/2-cut-with-safe.webm', type: 'video/webm' },
                { src: 'video/promark-calibration/2-cut-with-safe.mp4', type: 'video/mp4' },
              ]
            : [
                { src: 'video/promark-calibration/2-cut.webm', type: 'video/webm' },
                { src: 'video/promark-calibration/2-cut.mp4', type: 'video/mp4' },
              ]
        }
        buttons={[
          {
            label: tCali.back,
            onClick: handleStepBack,
          },
          { label: lang.global.skip, onClick: () => handleNext(true) },
          { label: tCali.start_engrave, onClick: () => handleNext(), type: 'primary' },
        ]}
        onClose={() => onClose(false)}
        renderWrapper={wrapStep}
        steps={[tCali.put_paper_promark_1, tCali.put_paper_promark_2]}
        title={<Title link={tCali.promark_help_link} title={tCali.put_paper_promark} />}
      />
    );
  }

  if (step === Steps.AUTO_SOLVE_PNP) {
    return (
      <ProcessingDialog
        onClose={onClose}
        onNext={() => {}}
        process={async () => {
          try {
            progressCaller.openNonstopProgress({ id: PROGRESS_ID, message: tCali.auto_solve_pnp_locating });

            let pose: Awaited<ReturnType<typeof cameraCalibrationApi.solvePnPCalculate>> | undefined;
            let failure: undefined | { found: number; initialPoints?: Array<[number, number]>; reason: string };

            try {
              await cameraCalibrationApi.updateData(calibratingParam.current);

              const webcam = await webcamHelper.connectWebcam();
              let imgBlob: Blob | undefined;

              try {
                imgBlob = await webcam?.getPicture({ rotate180 });
              } finally {
                webcam?.end();
              }

              if (isUnmounted.current) return;

              const detected = imgBlob ? await cameraCalibrationApi.autoPnPTags(imgBlob) : undefined;

              if (isUnmounted.current) return;

              if (!detected?.success) {
                failure = { found: 0, reason: detected?.reason ?? 'NO_IMAGE' };
              } else {
                const paired = pairTags(detected.tags, workareaWidth);

                console.log('[auto solve pnp] promark', {
                  rejected: detected.rejected,
                  tags: detected.tags.map(({ id }) => id),
                });

                if (paired.success) {
                  pose = await cameraCalibrationApi.solvePnPCalculate(0, paired.imgPoints, paired.refPoints);
                  console.log('[auto solve pnp] promark corner rms', pose.data?.rms);
                } else {
                  failure = paired;
                }
              }
            } finally {
              progressCaller.popById(PROGRESS_ID);
            }

            if (isUnmounted.current) return;

            if (failure) {
              // rest on the paper step before the alert opens (see showNotEnoughMarksAlert)
              leaveAutoStep();

              if (failure.reason === 'NOT_ENOUGH_MARKS') {
                const { initialPoints } = failure;

                showNotEnoughMarksAlert({
                  found: failure.found,
                  onManual: () => {
                    if (isUnmounted.current) return;

                    // from the found tags; without them the manual steps find the corners themselves
                    manualInitialPoints.current = initialPoints;
                    setStep(Steps.SOLVE_PNP_INSTRUCTION);
                  },
                  total: outerCorners.length,
                });
              } else if (failure.reason === 'DUPLICATE_TAG') {
                alertCaller.popUpError({ message: tCali.auto_solve_pnp_duplicate_tags });
              } else {
                alertCaller.popUpError({ message: `${tCali.failed_to_calibrate_with_pictures} (${failure.reason})` });
              }

              return;
            }

            if (!pose?.success) throw new Error('solvePnPCalculate failed');

            updateParam({ rvec: pose.data.rvec, tvec: pose.data.tvec });
            leaveAutoStep(Steps.CHECK_PNP);
          } catch (error) {
            console.error('Auto solve pnp failed', error);

            if (isUnmounted.current) return;

            // never leave this step spinning: the paper step can start it again
            alertCaller.popUpError({ message: tCali.failed_to_calibrate_with_pictures });
            leaveAutoStep();
          }
        }}
      />
    );
  }

  if (step === Steps.SOLVE_PNP_INSTRUCTION) {
    return (
      <Instruction
        buttons={[
          { label: tCali.back, onClick: handleStepBack },
          { label: tCali.next, onClick: () => setStep(Steps.SOLVE_PNP), type: 'primary' },
        ]}
        // stands in for the dot animation of the former flow until a tag one exists
        contentAfterAnimation={<PromarkTagFigure width={workareaWidth} />}
        onClose={() => onClose(false)}
        renderWrapper={wrapStep}
        steps={[tCali.promark_align_corners_step, tCali.solve_pnp_step2]}
        title={tCali.promark_align_corners_title}
      />
    );
  }

  if (step === Steps.SOLVE_PNP) {
    return (
      <SolvePnP
        cameraSource={{ rotate180, source: 'usb' }}
        dh={0}
        hasNext
        initialPoints={manualInitialPoints.current}
        instruction={tCali.promark_align_corners_step}
        onBack={handleStepBack}
        onClose={onClose}
        onNext={async (rvec, tvec, imgPoints) => {
          progressCaller.openNonstopProgress({ id: PROGRESS_ID, message: lang.device.processing });
          // Back from the check step returns to the points as corrected, not as first placed
          manualInitialPoints.current = imgPoints;
          updateParam({ rvec, tvec });
          console.log('calibratingParam.current', calibratingParam.current);
          progressCaller.popById(PROGRESS_ID);

          setStep(Steps.CHECK_PNP);
        }}
        params={calibratingParam.current}
        refPoints={outerCorners}
        renderPointIndicator={({ currentIndex, onSelect }) => (
          <PromarkTagFigure onSelect={onSelect} selectedIndex={currentIndex} width={workareaWidth} />
        )}
        renderWrapper={wrapStep}
        title={tCali.promark_align_corners_title}
        titleLink={tCali.promark_help_link}
      />
    );
  }

  if (step === Steps.CHECK_PNP) {
    const params: PromarkCameraParameters = {
      d: calibratingParam.current.d!,
      k: calibratingParam.current.k!,
      rotate180,
      rvec: calibratingParam.current.rvec!,
      tvec: calibratingParam.current.tvec!,
      v: 3,
    };

    return (
      <CheckPnP
        cameraOptions={{ rotate180, source: 'usb' }}
        dh={0}
        grid={{ x: [0, workareaWidth, 10], y: [0, workareaHeight, 10] }}
        onBack={handleStepBack}
        onClose={onClose}
        onNext={async () => {
          promarkDataStore.set(serial, 'cameraParameters', params);
          alertCaller.popUp({ message: tCali.camera_parameter_saved_successfully });
          onClose(true);
        }}
        params={params}
        points={outerCorners}
        renderWrapper={wrapStep}
      />
    );
  }

  onClose();

  return <></>;
};

export default PromarkCalibration;
