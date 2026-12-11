import alertCaller from '@core/app/actions/alert-caller';
import { dpmm } from '@core/app/actions/beambox/constant';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import workareaManager from '@core/app/svgedit/workarea';
import { checkOpenCvSupport } from '@core/helpers/api/open-cv';
import getDevice from '@core/helpers/device/get-device';
import deviceMaster from '@core/helpers/device-master';
import i18n from '@core/helpers/i18n';

import type { PncOffset } from '../../calibration/offsetStore';
import { fetchPncOffset } from '../../calibration/offsetStore';
import { usePrintAndCutStore } from '../../store';
import { getMarkBaseColor } from '../markBase';
import type { Point, RigidTransform } from '../rigidTransform';
import { centroid, fitRigidTransform, getMatchTolerance } from '../rigidTransform';

import { fitSummary, logAlign, logAlignError, mm, pointMm, saveFailureImage } from './alignLog';
import { reportAlignProgress } from './alignProgress';
import { captureWorkareaImage } from './capture';
import { detectFromBackground } from './detectMarks';
import { endPreviewMode } from './previewSession';
import { refineMarkPatches } from './refineMarkPatches';

/**
 * Shift the fit by the machine's calibrated print-and-cut offset: the laser
 * lands `offset` (sheet frame, mm) away from the print, so the cut moves by
 * its negation, rotated into the canvas frame
 */
const correctByCalibration = (transform: RigidTransform, offset: PncOffset): RigidTransform => {
  const { angle, tx, ty } = transform;
  const dx = -offset.x * dpmm;
  const dy = -offset.y * dpmm;

  logAlign('calibration-offset', { offsetMm: offset });

  return {
    ...transform,
    tx: tx + Math.cos(angle) * dx - Math.sin(angle) * dy,
    ty: ty + Math.sin(angle) * dx + Math.cos(angle) * dy,
  };
};

/** Log the fitted alignment for the bug report; the user only sees a success message */
const logAlignmentResult = (expected: Point[], transform: RigidTransform): void => {
  const { angle, tx, ty } = transform;
  // mean mark displacement: R·centroid(expected) + t − centroid(expected)
  const c = centroid(expected);
  const dx = Math.cos(angle) * c.x - Math.sin(angle) * c.y + tx - c.x;
  const dy = Math.sin(angle) * c.x + Math.cos(angle) * c.y + ty - c.y;

  logAlign('aligned', { ...fitSummary(transform), movedMm: [mm(dx), mm(dy)] });
};

/** Everything a failed run needs to be diagnosed from the bug report */
const logRunContext = (expected: Point[]): void => {
  const { contourSource, fullBBox, gridColumns, gridGapMm, gridRows, markType, offsetDistance, orientation, paperKey } =
    usePrintAndCutStore.getState();
  const device = deviceMaster.currentDevice?.info;
  const tolerance = getMatchTolerance(expected);

  logAlign('run', {
    device: device && { model: device.model, serial: device.serial, version: device.version },
    expectedMarksMm: expected.map(pointMm),
    fullBBoxMm: fullBBox && [mm(fullBBox.x), mm(fullBBox.y), mm(fullBBox.width), mm(fullBBox.height)],
    sheet: {
      contourSource,
      gridColumns,
      gridGapMm,
      gridRows,
      // the current setting: a resumed sheet may have been printed with another
      markBaseColor: getMarkBaseColor(),
      markType,
      offsetDistance,
      orientation,
      paperKey,
    },
    toleranceMm: pointMm(tolerance),
    workareaMm: [mm(workareaManager.width), mm(workareaManager.modelHeight)],
  });
};

/**
 * The whole camera alignment: capture the sheet and locate its marks, refine
 * each mark with a centered retake, redetect, and fit the rigid transform
 * mapping the designed mark positions onto the printed ones. Handles arbitrary
 * placement (shift + rotation); the sheet is assumed face up in roughly its
 * printed orientation (the mark rectangle cannot distinguish a 180° flip).
 * Publishes the camera image, the located marks and the fit to the dialog
 * store as it goes; ends preview mode. Nothing on the canvas is modified — the
 * caller applies the transform.
 * @param applyCalibration resolve the machine (selector / auto-connect) and
 * shift the fit by its stored print-and-cut offset (off while the calibration
 * measures it)
 * @param onNoDevice called when no machine was chosen; nothing is captured
 * @returns the fitted transform, or null when the flow failed or was stopped
 */
export const alignByCamera = async ({
  applyCalibration = true,
  onNoDevice,
}: { applyCalibration?: boolean; onNoDevice?: () => void } = {}): Promise<null | RigidTransform> => {
  const t = i18n.lang.print_and_cut.alignment;
  const { markPositions, markType, setAlignmentFit, setCameraImageUrl, setDetectedMarkCenters, setIsRefineFailed } =
    usePrintAndCutStore.getState();
  const expected: Point[] = markPositions.map(({ cx, cy }) => ({ x: cx, y: cy }));

  if (expected.length === 0) return null;

  // a sheet saved with tags, resumed on a backend that cannot read them: say so before the camera runs,
  // not with the "marks not found" a failed detection would end in
  if (markType === 'aruco' && !(await checkOpenCvSupport('detectTags'))) {
    alertCaller.popUpError({ message: i18n.lang.print_and_cut.mark_type_unsupported });

    return null;
  }

  let offset: PncOffset | undefined;

  if (applyCalibration) {
    // the machine is chosen here (selector or auto-connect), not on entering
    // the step: resolve it before reading its serial-specific offset, so the
    // offset belongs to the machine that captures. The preview setup below
    // finds it selected and connected and does not prompt again. (The
    // calibration dialog, which passes applyCalibration: false, holds its own
    // machine already.)
    const { device } = await getDevice();

    if (!device) {
      onNoDevice?.();

      return null;
    }

    // read the machine's stored offset before the capture: the control socket
    // is still free here, while preview mode may hold it in raw mode
    offset = await fetchPncOffset(device.serial);
  }

  logRunContext(expected);
  setIsRefineFailed(false);

  try {
    // 1. capture + locate: the sweep is shown progressively while it runs
    const capture = await captureWorkareaImage({ expectedMarks: expected, markType, onProgress: setCameraImageUrl });

    if (!capture) return null;

    setCameraImageUrl(capture.url);

    if (capture.stopped) return null;

    // Fit info displayed in StepAlign
    setAlignmentFit(capture.closestFit);

    if (!capture.detectedMarks) {
      logAlign('detect-failed', {
        closestFit: capture.closestFit && fitSummary(capture.closestFit),
        isAmbiguous: Boolean(capture.isAmbiguous),
      });
      await saveFailureImage();
      alertCaller.popUpError({ message: capture.isAmbiguous ? t.duplicate_marks : t.detect_failed });

      return null;
    }

    const markCenters = capture.detectedMarks;

    // Zoom to marks in canvas
    setDetectedMarkCenters(markCenters);

    // 2. refine each mark up close, then redetect on the patched image
    let transform: null | RigidTransform = null;
    let isRefineFailed = false;

    if (await refineMarkPatches(markCenters, markType, setCameraImageUrl)) {
      // reported after `refine` so the tail phases stay in ascending order
      reportAlignProgress('completing');

      const refined = await detectFromBackground(expected, 'refined', markType);

      setCameraImageUrl(refined.url);
      transform = refined.transform;

      if (!transform) {
        logAlign('refined-detect-failed', { closestFit: refined.closest && fitSummary(refined.closest) });
        isRefineFailed = true;
        // the readout shows the redetection that was turned down: the fallback below fits the located marks
        // onto themselves, an error of 0 that says nothing
        setAlignmentFit(refined.closest);
      }
    }

    // 3. fit: the redetected marks, else the located ones as they are
    transform ??= fitRigidTransform(expected, markCenters);

    if (!isRefineFailed) setAlignmentFit(transform);

    setIsRefineFailed(isRefineFailed);

    if (offset) transform = correctByCalibration(transform, offset);

    logAlignmentResult(expected, transform);

    // a failed refine is reported by the step's own warning, which stays; a success toast would contradict it
    if (!isRefineFailed) {
      MessageCaller.openMessage({ content: t.success, duration: 3, level: MessageLevel.SUCCESS });
    }

    return transform;
  } catch (error) {
    logAlignError('align', error);
    await saveFailureImage();
    alertCaller.popUpError({ message: t.detect_failed });

    return null;
  } finally {
    // alignment is the end of the camera flow: close the mode here (covers
    // early returns too), waited for so the caller only resumes device access
    // (e.g. reading exposure settings) once teardown has fully finished
    await endPreviewMode();
  }
};
