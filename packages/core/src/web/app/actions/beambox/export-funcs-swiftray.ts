import { shallow } from 'zustand/shallow';

import Alert from '@core/app/actions/alert-caller';
import {
  annotateCurveEngravingZSpeed,
  removeCurveEngravingZSpeedAnnotation,
} from '@core/app/actions/beambox/export/annotateCurveEngravingZSpeed';
import Progress from '@core/app/actions/progress-caller';
import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import { getAddOnInfo } from '@core/app/constants/addOn';
import AlertConstants from '@core/app/constants/alert-constants';
import { controlConfig } from '@core/app/constants/promark-constants';
import type { EngraveDpiOption } from '@core/app/constants/resolutions';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { BITMAP_USE } from '@core/app/svgedit/bitmapInstances/model';
import { hasDashedShapes } from '@core/app/svgedit/dashes/pattern';
import { KerfError } from '@core/app/svgedit/kerf/error';
import { hasKerfLayers } from '@core/app/svgedit/kerf/jobScene';
import { RotaryJobError } from '@core/app/svgedit/rotary/prepare';
import { preparePhotoPlaneElementsForExport } from '@core/app/svgedit/stl/photoPlane';
import { alertPhotoTo3dError } from '@core/app/svgedit/stl/photoTo3d';
import { PhotoTo3dCancelledError } from '@core/app/svgedit/stl/photoTo3d/runPhotoTo3d';
import workareaManager from '@core/app/svgedit/workarea';
import { getExportOpt } from '@core/helpers/api/svg-laser-parser';
import { swiftrayClient } from '@core/helpers/api/swiftray-client';
import { withTextDetail } from '@core/helpers/error/formatErrorDetail';
import { withErrorReportConsent } from '@core/helpers/error-report/consent';
import i18n from '@core/helpers/i18n';
import updateImagesResolution from '@core/helpers/image/updateImagesResolution';
import annotatePrintingColor from '@core/helpers/layer/annotatePrintingColor';
import convertBitmapToInfilledRect from '@core/helpers/layer/convertBitmapToInfilledRect';
import convertClipPath from '@core/helpers/layer/convertClipPath';
import convertShapeToBitmap from '@core/helpers/layer/convertShapeToBitmap';
import { tempSplitFullColorLayers } from '@core/helpers/layer/full-color/splitFullColorLayer';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import VersionChecker from '@core/helpers/version-checker';
import type { SwiftrayConvertType } from '@core/interfaces/IControlSocket';
import type { IDeviceInfo } from '@core/interfaces/IDevice';
import type { PrepareJobScene } from '@core/interfaces/ISVGCanvas';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';
import type { TaskMetaData } from '@core/interfaces/ITask';
import type { IBaseConfig, IFcodeConfig } from '@core/interfaces/ITaskConfig';
import type { IWrappedSwiftrayTaskFile } from '@core/interfaces/IWrappedFile';

import { adorModels, galvoModels } from './constant';
import { getAdorPaddingAccel } from './export/ador-utils';
import { annotateLayerBBox } from './export/annotateLayerBBox';
import { annotateLayerDpmm } from './export/annotateLayerDpmm';
import generateThumbnail from './export/generate-thumbnail';
import getPointCloudObjects from './export/getPointCloudObjects';
import getStlObjects from './export/getStlObjects';
import { normalizeBeamGoLayers } from './export/normalizeBeamGoLayers';
import { isCancellation, ParserFailureError, parserOperation, type PreviewProgress } from './export/parserOperation';
import { withTaskScene } from './export/withTaskScene';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

export const dpiTextMap: { [key in EngraveDpiOption]: number } = {
  detailed: 1016,
  high: 508,
  low: 127,
  medium: 254,
  ultra: 1016,
};

// A clip can cut off the beginning of a stroke. Preserve its original phase by clipping
// the expanded job copy for dashed scenes. Common-line eligibility also needs the original clips.
// Ordinary scenes retain their original clip pipeline.
const needsJobClip = () => {
  const roots = ['svgcontent', 'svg_defs'].map((id) => document.getElementById(id));

  return (
    roots.some((root) => root?.querySelector('[clip-path*="url"]')) &&
    roots.some(
      (root) =>
        root &&
        (hasDashedShapes(root) ||
          root.querySelector(BITMAP_USE) ||
          root.querySelector('g.layer[data-common-line="1"]') ||
          hasKerfLayers(root, workareaManager.model)),
    )
  );
};

const generateUploadFile = async (
  thumbnail: string,
  thumbnailUrl: string,
  {
    clipJob = false,
    pointCloudObjects,
    rotary,
    showProgress = true,
    signal,
    withStlObjects = true,
  }: {
    clipJob?: boolean;
    pointCloudObjects?: Record<string, string>;
    rotary?: PrepareJobScene;
    showProgress?: boolean;
    signal?: AbortSignal;
    withStlObjects?: boolean;
  } = {},
): Promise<IWrappedSwiftrayTaskFile> => {
  if (showProgress) {
    Progress.openNonstopProgress({
      id: 'retrieve-image-data',
      message: i18n.lang.beambox.bottom_right_panel.retreive_image_data,
      showTips: true,
    });
    Progress.popById('retrieve-image-data');
  }

  // the active canvas: it cannot change while a job is being prepared (withCanvasLocked)
  const sceneOptions = {
    canvasId: useCanvasesStore.getState().activeCanvasId,
    expandDashes: true as const,
    fixTopExpansion: true,
    signal,
  };
  const prepareJobScene = rotary
    ? async (scene: Element) => {
        if (clipJob) await convertClipPath(scene);

        await rotary(scene);
      }
    : clipJob
      ? convertClipPath
      : undefined;
  const svgString = await svgCanvas.getSvgString(prepareJobScene ? { ...sceneOptions, prepareJobScene } : sceneOptions);
  // inner engraving only: the meshes the `data-stl` placeholder rects in svgString refer to
  const stlObjects = withStlObjects ? await getStlObjects() : undefined;

  console.log('File Size', svgString.length);

  if (stlObjects) {
    console.log(
      'STL Objects',
      Object.entries(stlObjects).map(([id, data]) => `${id}: ${data.length}`),
    );
  }

  return {
    data: svgString,
    extension: 'svg',
    name: 'svgeditor.svg',
    pointCloudObjects,
    stlObjects,
    thumbnail: thumbnail.toString(),
    uploadName: thumbnailUrl.split('/').pop() ?? '',
  };
};

const popupError = (message: string): void => {
  if (message === 'cancel') {
    // Do nothing
  } else if (/busy/i.test(message)) {
    Alert.popUp({
      buttonType: AlertConstants.INFO,
      id: 'get-taskcode-error',
      message,
      type: AlertConstants.SHOW_POPUP_ERROR,
    });
  } else {
    Alert.popUp(
      withErrorReportConsent(
        {
          id: 'get-taskcode-error',
          message: withTextDetail(i18n.lang.message.task_calculation_failed, message),
          type: AlertConstants.SHOW_POPUP_ERROR,
        },
        { device: null, errorCode: '#806', scene: () => ({ content: svgCanvas.getSvgString(), name: 'output.bvg' }) },
      ),
    );
  }
};

type SwiftrayScene = {
  thumbnail: string;
  thumbnailBlobURL: string;
  uploadFile: IWrappedSwiftrayTaskFile;
};

export interface RetryInput {
  config?: IFcodeConfig;
  device: IDeviceInfo | null;
  scene: SwiftrayScene;
  shouldUseFastGradient: boolean;
}

type TaskResult = {
  fileTimeCost: number;
  metadata: TaskMetaData;
  taskCodeBlob: Blob;
  thumbnail: string;
  thumbnailBlobURL: string;
};

// Cancellation returns {}. A partial task must never reach the monitor or the save dialog.
type EmptyTaskResult = Partial<Record<keyof TaskResult, never>>;

const interrupt = () => swiftrayClient.interruptCalculation();

const uploadToParser = (
  uploadFile: IWrappedSwiftrayTaskFile,
  signal?: AbortSignal,
  onPreviewProgress?: PreviewProgress,
) =>
  parserOperation('swiftray', 'upload', { interrupt, onPreviewProgress, signal }, async (update) => {
    let error: string | undefined;
    const result = await swiftrayClient.loadSVG(
      uploadFile,
      {
        onError: (message) => {
          error ??= message;
        },
        onFinished: () => {},
        onProgressing: ({ message, percentage }) => update({ message, percentage: percentage * 100 }),
      },
      { model: workareaManager.model, rotaryMode: useDocumentStore.getState().rotary_mode },
    );

    if (error !== undefined || !result?.success) throw error ?? result?.error?.message ?? 'Swiftray upload failed';
  });

const getTaskCode = (
  codeType: SwiftrayConvertType,
  taskOptions: IBaseConfig & { isPromark: boolean },
  signal?: AbortSignal,
  onPreviewProgress?: PreviewProgress,
) =>
  parserOperation('swiftray', 'convert/' + codeType, { interrupt, onPreviewProgress, signal }, async (update) => {
    // The client calls onFinished or onError before its promise resolves. Keep only
    // the first callback, including when the transport also rejects.
    type Result = Pick<TaskResult, 'fileTimeCost' | 'metadata' | 'taskCodeBlob'>;

    let result: Result | undefined;
    let error: string | undefined;

    try {
      const response = await swiftrayClient.convert(
        codeType,
        {
          onError: (message) => {
            if (!result) error ??= message;
          },
          onFinished: (taskCodeBlob, fileTimeCost, metadata) => {
            if (error === undefined) {
              result ??= { fileTimeCost, metadata: metadata as unknown as TaskMetaData, taskCodeBlob };
            }
          },
          onProgressing: ({ message, percentage }) =>
            update({ message, percentage: percentage * 100, progressKey: message }),
        },
        { ...taskOptions, paddingAccel: taskOptions.paddingAccel ?? undefined, useActualWorkarea: true },
      );

      if (!result) throw error ?? response?.error?.message ?? 'Missing Swiftray result';
    } catch (cause) {
      throw error ?? cause;
    }

    if (
      (codeType !== 'preview' && !result.taskCodeBlob?.size) ||
      !Number.isFinite(result.fileTimeCost) ||
      result.fileTimeCost < 0
    ) {
      throw new Error('Invalid Swiftray result');
    }

    return result;
  });

// Canonical workareas in fluxclient's FCODE_VERSION_MAP. Unknown hardware must not inherit
// fluxclient's default beamo dimensions. 3D projections alone cannot represent a complete job.
const ghostModels = new Set(['fbm1', 'fbb1b', 'fbb1p', 'fhexa1', 'ado1', 'fbb2', 'fhx2rf', 'fbm2', 'fuv1']);

const fetchTaskCodeSwiftray = async (
  device: IDeviceInfo | null = null,
  opts: {
    fgGcode?: boolean;
    onPreviewProgress?: PreviewProgress;
    output?: 'fcode' | 'gcode';
    retry?: (input: RetryInput) => Promise<null | TaskResult>;
    signal?: AbortSignal;
  } = {},
): Promise<EmptyTaskResult | TaskResult> => {
  const { onPreviewProgress, signal } = opts;
  const model = workareaManager.model;
  const canvasId = useCanvasesStore.getState().activeCanvasId;
  const scene = await withTaskScene(
    svgCanvas,
    async (register, rotary, checkpoint) => {
      if (!onPreviewProgress) {
        Progress.update('fetch-task-code', {
          caption: i18n.lang.beambox.popup.progress.calculating,
          message: 'Generating Thumbnail',
        });
      }

      const { thumbnail, thumbnailBlobURL } = await generateThumbnail(onPreviewProgress ? 'preview' : 'monitor');

      // Playback only consumes the task bytes. The monitor owns the URL for a normal send.
      if (onPreviewProgress) register(() => URL.revokeObjectURL(thumbnailBlobURL));

      if (signal?.aborted) return null;

      let pointCloudObjects: Awaited<ReturnType<typeof getPointCloudObjects>>;

      try {
        pointCloudObjects = await getPointCloudObjects();
      } catch (error) {
        if (!signal?.aborted && !(error instanceof PhotoTo3dCancelledError)) alertPhotoTo3dError(error);

        return null;
      }

      if (signal?.aborted) return null;

      // Collect the cloud payload before substituting the temporary projection rectangles.
      register(preparePhotoPlaneElementsForExport());

      if (!onPreviewProgress) {
        Progress.update('fetch-task-code', {
          caption: i18n.lang.beambox.popup.progress.calculating,
          message: 'Splitting Full color layer',
        });
      }

      annotateLayerDpmm(device);
      register(removeCurveEngravingZSpeedAnnotation);
      annotateCurveEngravingZSpeed(device);

      if (model === 'fbg1') register(normalizeBeamGoLayers());

      const clipJob = needsJobClip();

      try {
        register(await updateImagesResolution());

        if (checkpoint) await checkpoint();

        if (signal?.aborted) return null;

        register(await convertShapeToBitmap());

        if (checkpoint) await checkpoint();

        register(annotatePrintingColor());
        register(await tempSplitFullColorLayers(!onPreviewProgress));

        if (signal?.aborted) return null;

        if (!clipJob) register(await convertClipPath());

        register(annotateLayerBBox());

        if (checkpoint) await checkpoint();

        if (!onPreviewProgress) {
          Progress.update('fetch-task-code', {
            caption: i18n.lang.beambox.popup.progress.calculating,
            message: 'Generating Upload File',
          });
        }

        const uploadFile = await generateUploadFile(thumbnail, thumbnailBlobURL, {
          clipJob,
          pointCloudObjects,
          rotary,
          showProgress: !onPreviewProgress,
          signal,
        });

        return { thumbnail, thumbnailBlobURL, uploadFile };
      } catch (error) {
        if (signal?.aborted || isCancellation(error) || error instanceof RotaryJobError) throw error;

        if (error instanceof KerfError) {
          error.reportOnce((message) => Alert.popUpError({ message }));
          throw error;
        }

        popupError(error instanceof Error ? error.message : String(error));

        return null;
      }
    },
    undefined,
    signal,
    onPreviewProgress,
  );

  if (!scene || signal?.aborted) return {};

  const { thumbnail, thumbnailBlobURL, uploadFile } = scene;
  const targetDevice = device || TopBarController.getSelectedDevice();
  const isPromark = galvoModels.has(model);
  const codeType = isPromark ? 'gcode' : (opts.output ?? 'fcode');
  const isNonFGCode = opts.output === 'gcode' && !opts.fgGcode;
  let config: IFcodeConfig | undefined;
  let doesSupportDiodeAndAF = true;
  const preference = useGlobalPreferenceStore.getState();
  const documentState = useDocumentStore.getState();
  let shouldUseFastGradient = preference.fast_gradient !== false;
  let supportPwm: boolean | undefined;
  let supportJobOrigin: boolean | undefined;
  let supportAccOverrideV1: boolean | undefined;

  if (device) {
    const vc = VersionChecker(device.version);
    const isAdor = adorModels.has(device.model);

    doesSupportDiodeAndAF = vc.meetRequirement('DIODE_AND_AUTOFOCUS');
    shouldUseFastGradient = shouldUseFastGradient && (device.model === 'fbg1' || vc.meetRequirement('FAST_GRADIENT'));
    supportPwm = vc.meetRequirement(isAdor ? 'ADOR_PWM' : 'PWM');
    supportJobOrigin = vc.meetRequirement(isAdor ? 'ADOR_JOB_ORIGIN' : 'JOB_ORIGIN');
    supportAccOverrideV1 = vc.meetRequirement('BEAMO_ACC_OVERRIDE');
  }

  try {
    await uploadToParser(uploadFile, signal, onPreviewProgress);

    // Settings can require a device query. Keep the canvas covered while it is pending,
    // but never classify a failed read as a parser failure.
    const addOnInfo = getAddOnInfo(model);
    let cancelled = false;

    if (onPreviewProgress) {
      onPreviewProgress('plan');
    } else {
      Progress.openNonstopProgress({
        caption: i18n.lang.beambox.popup.progress.calculating,
        id: 'task-settings',
        onCancel: () => {
          cancelled = true;
        },
        showTips: true,
      });
    }

    let taskConfig: IBaseConfig & { isPromark: boolean };

    try {
      taskConfig = {
        device: targetDevice,
        enableAutoFocus: doesSupportDiodeAndAF && documentState['enable-autofocus'] && addOnInfo.autoFocus,
        enableDiode: doesSupportDiodeAndAF && documentState['enable-diode'] && addOnInfo.hybridLaser,
        isPromark,
        model,
        paddingAccel: await getAdorPaddingAccel(targetDevice, !onPreviewProgress),
        shouldMockFastGradient: isNonFGCode,
        shouldUseFastGradient: shouldUseFastGradient && !isNonFGCode,
        supportAccOverrideV1,
        supportJobOrigin,
        supportPwm,
        travelSpeed: model === 'fbg1' ? 2000 : isPromark ? controlConfig.travelSpeed : 100,
      };

      if (cancelled || signal?.aborted) return {};

      config = (await getExportOpt(taskConfig, undefined, !onPreviewProgress)).config;

      if (cancelled || signal?.aborted) return {};
    } finally {
      if (!onPreviewProgress) Progress.popById('task-settings');
    }

    const task = await getTaskCode(codeType, { ...taskConfig, ...config }, signal, onPreviewProgress);

    if (isNonFGCode && !isPromark) {
      const preview = await getTaskCode(
        'preview',
        {
          ...taskConfig,
          ...config,
          ...(shouldUseFastGradient ? { fg: true, mfg: false } : {}),
        },
        signal,
        onPreviewProgress,
      );

      task.fileTimeCost = preview.fileTimeCost;
    }

    return { ...task, thumbnail, thumbnailBlobURL };
  } catch (error) {
    if (signal?.aborted || isCancellation(error)) return {};

    if (!(error instanceof ParserFailureError)) throw error;

    if (
      opts.retry &&
      !/busy/i.test(error.message) &&
      ghostModels.has(model) &&
      workareaManager.model === model &&
      canvasId === useCanvasesStore.getState().activeCanvasId &&
      shallow(documentState, useDocumentStore.getState()) &&
      shallow(preference, useGlobalPreferenceStore.getState()) &&
      (!targetDevice || (targetDevice.source !== 'swiftray' && ghostModels.has(targetDevice.model))) &&
      !uploadFile.stlObjects &&
      !uploadFile.pointCloudObjects &&
      !/\sdata-stl(?:-|=)/.test(uploadFile.data) &&
      !config?.inner_engraving
    ) {
      return (await opts.retry({ config, device: targetDevice, scene, shouldUseFastGradient })) ?? {};
    }

    popupError(error.message);

    return {};
  }
};

// Promark only
const fetchFramingTaskCode = async (hull: boolean): Promise<null | string> => {
  if (!swiftrayClient.checkVersion(hull ? 'PROMARK_HULL' : 'PROMARK_CONTOUR')) {
    return null;
  }

  const uploadFile = await withTaskScene(
    svgCanvas,
    async (register, rotary) => {
      Progress.update('fetch-task-code', {
        caption: i18n.lang.beambox.popup.progress.calculating,
        message: 'Simplifying bitmap',
      });

      register(preparePhotoPlaneElementsForExport());
      register(convertBitmapToInfilledRect());

      Progress.update('fetch-task-code', {
        caption: i18n.lang.beambox.popup.progress.calculating,
        message: 'Calculating clip path',
      });

      const clipJob = needsJobClip();

      if (!clipJob) register(await convertClipPath());

      Progress.update('fetch-task-code', {
        caption: i18n.lang.beambox.popup.progress.calculating,
        message: 'Generating Upload File',
      });

      // Framing only needs the outline of the projection rects, never the meshes themselves.
      try {
        return await generateUploadFile('', '', { clipJob, rotary, withStlObjects: false });
      } catch (error) {
        if (isCancellation(error) || error instanceof RotaryJobError) throw error;

        popupError(error instanceof Error ? error.message : String(error));

        return null;
      }
    },
    { hull },
  );

  if (!uploadFile) return null;

  try {
    await uploadToParser(uploadFile);

    const { fileTimeCost, taskCodeBlob } = await getTaskCode(hull ? 'hull' : 'contour', {
      isPromark: true,
      model: 'fpm1',
      travelSpeed: controlConfig.travelSpeed,
    });

    if (fileTimeCost === 0) return null;

    return await taskCodeBlob.text();
  } catch (error) {
    if (error instanceof ParserFailureError) popupError(error.message);
    else if (!isCancellation(error)) console.error('Error reading task code blob:', error);

    return null;
  }
};

export { fetchFramingTaskCode, fetchTaskCodeSwiftray };
