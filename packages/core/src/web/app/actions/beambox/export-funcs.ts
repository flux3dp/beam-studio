import { sprintf } from 'sprintf-js';

import Alert from '@core/app/actions/alert-caller';
import constant, { galvoModels, legacyBeamSeriesModels, promarkModels } from '@core/app/actions/beambox/constant';
import { fetchTaskCodeSwiftray, type RetryInput } from '@core/app/actions/beambox/export-funcs-swiftray';
import MonitorController from '@core/app/actions/monitor-controller';
import Progress from '@core/app/actions/progress-caller';
import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import { getAddOnInfo } from '@core/app/constants/addOn';
import AlertConstants from '@core/app/constants/alert-constants';
import { Mode } from '@core/app/constants/monitor-constants';
import type { PreviewTask, VariableTextTask } from '@core/app/contexts/MonitorContext';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { withCanvasLocked } from '@core/app/svgedit/canvases/canvasLock';
import { getActiveCanvasLabel } from '@core/app/svgedit/canvases/scope';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import { expandGeneratedScene } from '@core/app/svgedit/dashes/jobScene';
import { KerfError } from '@core/app/svgedit/kerf/error';
import { prepareRotaryJob } from '@core/app/svgedit/rotary/prepare';
import workareaManager from '@core/app/svgedit/workarea';
import svgLaserParser from '@core/helpers/api/svg-laser-parser';
import { hasSwiftray, swiftrayClient } from '@core/helpers/api/swiftray-client';
import { startOperation } from '@core/helpers/bug-report/trace';
import { getDocumentLensProfile } from '@core/helpers/device/promark/lens-profiles';
import deviceMaster from '@core/helpers/device-master';
import { withTextDetail } from '@core/helpers/error/formatErrorDetail';
import { withErrorReportConsent } from '@core/helpers/error-report/consent';
import { getLayerTimes } from '@core/helpers/fcode/getLayerTimes';
import { snapshotLegacyLayers } from '@core/helpers/fcode/snapshotLegacyLayers';
import { withExportChanges } from '@core/helpers/file/export/utils/withExportChanges';
import { getOS } from '@core/helpers/getOS';
import i18n from '@core/helpers/i18n';
import updateImagesResolution from '@core/helpers/image/updateImagesResolution';
import { getPreparedJobSource } from '@core/helpers/job-history/preparedJob';
import annotatePrintingColor from '@core/helpers/layer/annotatePrintingColor';
import convertShapeToBitmap from '@core/helpers/layer/convertShapeToBitmap';
import { tempSplitFullColorLayers } from '@core/helpers/layer/full-color/splitFullColorLayer';
import logMemory from '@core/helpers/log-memory';
import { convertAllTextToPath } from '@core/helpers/path/convertToPath';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import SymbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import type { VariableTextElemHandler } from '@core/helpers/variableText';
import {
  extractVariableText,
  hasVariableText,
  withVariableTextOnly,
  withVariableTextRemoved,
} from '@core/helpers/variableText';
import VersionChecker from '@core/helpers/version-checker';
import dialog from '@core/implementations/dialog';
import type { IDeviceInfo } from '@core/interfaces/IDevice';
import type { PrepareJobScene } from '@core/interfaces/ISVGCanvas';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';
import type { BackendProgressData, TaskMetaData } from '@core/interfaces/ITask';
import type { IWrappedTaskFile } from '@core/interfaces/IWrappedFile';

import { getAdorPaddingAccel } from './export/ador-utils';
import {
  annotateCurveEngravingZSpeed,
  removeCurveEngravingZSpeedAnnotation,
} from './export/annotateCurveEngravingZSpeed';
import { annotateLayerBBox } from './export/annotateLayerBBox';
import { annotateLayerDpmm } from './export/annotateLayerDpmm';
import generateThumbnail from './export/generate-thumbnail';
import {
  isCancellation,
  parserOperation,
  type PathEngine,
  type PreviewProgress,
  type TaskProgress,
} from './export/parserOperation';
import { showShortJobHint } from './export/shortJob';
import { withTaskScene } from './export/withTaskScene';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

const svgeditorParser = svgLaserParser({ type: 'svgeditor' });
const RETRY_CONNECT_TIMEOUT_MS = 30_000;

export type { TaskProgress };

const formatBackendProgress = ({ message, percentage, translation_key }: BackendProgressData): TaskProgress => {
  if (
    translation_key &&
    i18n.lang.message.backend_calculation[translation_key as keyof typeof i18n.lang.message.backend_calculation]
  ) {
    message = sprintf(
      i18n.lang.message.backend_calculation[translation_key as keyof typeof i18n.lang.message.backend_calculation],
      percentage * 100,
    );
  }

  return { message, percentage: percentage * 100 };
};

const handleProgress = (id: string, data: BackendProgressData) => {
  Progress.update(id, { caption: i18n.lang.beambox.popup.progress.calculating, ...formatBackendProgress(data) });
};

/** Wrap a scene (thumbnail data url + svg string) as the parser's upload file */
export const wrapUploadFile = async (
  thumbnail: string,
  svgString: string,
  uploadName: string,
): Promise<IWrappedTaskFile> => {
  const blob = new Blob([thumbnail, svgString], { type: 'application/octet-stream' });
  const reader = new FileReader();

  return new Promise<IWrappedTaskFile>((resolve, reject) => {
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read the export file'));
    reader.onabort = () => reject(new DOMException('Cancelled', 'AbortError'));
    reader.onload = () => {
      // not sure whether all para is needed
      resolve({
        data: reader.result!,
        extension: 'svg',
        index: 0,
        name: 'svgeditor.svg',
        size: blob.size,
        thumbnailSize: thumbnail.length,
        totalFiles: 1,
        type: 'application/octet-stream',
        uploadName,
      });
    };
    reader.readAsArrayBuffer(blob);
  });
};

const generateUploadFile = async (
  thumbnail: string,
  thumbnailUrl: string,
  rotary?: PrepareJobScene,
  showProgress = true,
  signal?: AbortSignal,
) => {
  if (showProgress) {
    Progress.openNonstopProgress({
      id: 'retrieve-image-data',
      message: i18n.lang.beambox.bottom_right_panel.retreive_image_data,
      showTips: true,
    });
    Progress.popById('retrieve-image-data');
  }

  // the active canvas: it cannot change while a job is being prepared (withCanvasLocked)
  let svgString: string;

  try {
    const options = {
      canvasId: useCanvasesStore.getState().activeCanvasId,
      expandDashes: true as const,
      fixTopExpansion: true,
      signal,
    };

    svgString = await svgCanvas.getSvgString(rotary ? { ...options, prepareJobScene: rotary } : options);
  } catch (error) {
    if (error instanceof KerfError) error.reportOnce((message) => Alert.popUpError({ message }));

    throw error;
  }

  console.log('File Size', svgString.length);
  logMemory('export: getSvgString done', svgString.length);

  return wrapUploadFile(thumbnail, svgString, thumbnailUrl.split('/').pop() ?? 'upload-file');
};

interface Scene {
  thumbnail: string;
  thumbnailBlobURL: string;
  uploadFile: IWrappedTaskFile;
}

/** Prepare the current canvas as the parser's upload file; null when the text conversion failed */
const prepareCanvasScene = (
  device: IDeviceInfo | null,
  signal?: AbortSignal,
  onPreviewProgress?: PreviewProgress,
): Promise<null | Scene> =>
  withTaskScene(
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

      if (!onPreviewProgress) {
        Progress.update('fetch-task-code', {
          caption: i18n.lang.beambox.popup.progress.calculating,
          message: 'Splitting Full color layer',
        });
      }

      annotateLayerDpmm(device);
      register(removeCurveEngravingZSpeedAnnotation);
      annotateCurveEngravingZSpeed(device);
      register(await updateImagesResolution());

      if (checkpoint) await checkpoint();

      if (signal?.aborted) return null;

      register(await convertShapeToBitmap());

      if (checkpoint) await checkpoint();

      register(annotatePrintingColor());
      register(await tempSplitFullColorLayers(!onPreviewProgress));

      if (signal?.aborted) return null;

      register(annotateLayerBBox());

      if (checkpoint) await checkpoint();

      if (!onPreviewProgress) {
        Progress.update('fetch-task-code', {
          caption: i18n.lang.beambox.popup.progress.calculating,
          message: 'Generating Upload File',
        });
      }

      const uploadFile = await generateUploadFile(thumbnail, thumbnailBlobURL, rotary, !onPreviewProgress, signal);

      return { thumbnail, thumbnailBlobURL, uploadFile };
    },
    undefined,
    signal,
    onPreviewProgress,
  );

interface ConversionOptions {
  fgGcode?: boolean;
  onPreviewProgress?: PreviewProgress;
  output?: 'fcode' | 'gcode';
  signal?: AbortSignal;
}

const fetchTaskCode = async (
  device: IDeviceInfo | null = null,
  opts: ConversionOptions & {
    /** Generated calibration scenes embed progress in their own dialog. */
    onProgress?: (progress: TaskProgress) => void;
    retry?: RetryInput;
    scene?: Scene;
  } = {},
) => {
  const { onPreviewProgress, onProgress, output = 'fcode', retry, signal } = opts;
  const scene = retry?.scene ?? opts.scene ?? (await prepareCanvasScene(device, signal, onPreviewProgress));

  if (!scene || signal?.aborted) return null;

  const { thumbnail, thumbnailBlobURL } = scene;
  const documentState = useDocumentStore.getState();
  const globalPreference = useGlobalPreferenceStore.getState();
  const model = workareaManager.model;
  const finishRetry = retry && startOperation('fluxghost', 'fallback/swiftray');
  // A parser socket owns one upload and one callback at a time. Isolate the retry so a
  // cancelled or disconnected session can neither receive nor supply another job's bytes.
  let disconnect!: (error: unknown) => void;
  const disconnected = new Promise<never>((_, reject) => {
    disconnect = reject;
  });
  let parser = svgeditorParser;
  let connectTimer: ReturnType<typeof setTimeout> | undefined;

  try {
    const uploadFile =
      'thumbnailSize' in scene.uploadFile
        ? scene.uploadFile
        : await wrapUploadFile(thumbnail, scene.uploadFile.data, scene.uploadFile.uploadName);

    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');

    if (retry) {
      // Failed handshakes reconnect silently. Only bound the wait for the first open.
      connectTimer = setTimeout(
        () => disconnect(new Error('FLUXGhost connection timed out')),
        RETRY_CONNECT_TIMEOUT_MS,
      );
      parser = svgLaserParser({
        onClose: () => disconnect(new Error('FLUXGhost disconnected')),
        onFatal: disconnect,
        onOpen: () => clearTimeout(connectTimer),
        type: 'svgeditor',
      });
    }

    const progress = {
      caption: retry ? i18n.lang.message.task_calculation_retry : undefined,
      interrupt: () => parser.interruptCalculation(),
      onPreviewProgress,
      onProgress,
      signal,
    };

    await parserOperation('fluxghost', 'upload', progress, async (update) => {
      const result = await Promise.race([
        disconnected,
        parser.uploadToSvgeditorAPI(uploadFile, {
          engraveDpi: globalPreference.engrave_dpi,
          model,
          onProgressing: (data) => update(formatBackendProgress(data)),
        }),
      ]);

      if (!result.res) throw result.message;
    });

    let doesSupportDiodeAndAF = true;
    let shouldUseFastGradient = globalPreference.fast_gradient !== false;
    let supportPwm: boolean;
    let supportJobOrigin: boolean;
    let supportAccOverrideV1: boolean;

    if (device) {
      const vc = VersionChecker(device.version);
      const isAdor = constant.adorModels.includes(device.model);

      doesSupportDiodeAndAF = vc.meetRequirement('DIODE_AND_AUTOFOCUS');
      shouldUseFastGradient = shouldUseFastGradient && vc.meetRequirement('FAST_GRADIENT');
      supportPwm = vc.meetRequirement(isAdor ? 'ADOR_PWM' : 'PWM');
      supportJobOrigin = vc.meetRequirement(isAdor ? 'ADOR_JOB_ORIGIN' : 'JOB_ORIGIN');
      supportAccOverrideV1 = vc.meetRequirement('BEAMO_ACC_OVERRIDE');
    }

    const targetDevice = retry ? retry.device : device || TopBarController.getSelectedDevice();

    onPreviewProgress?.('plan');

    const paddingAccel = retry?.config ? undefined : await getAdorPaddingAccel(targetDevice, !onPreviewProgress);
    const addOnInfo = getAddOnInfo(model);

    const getTaskCode = (codeType: 'fcode' | 'gcode') =>
      parserOperation('fluxghost', 'convert/' + codeType, progress, async (update) => {
        const mockGradient = codeType === 'gcode' && !opts.fgGcode;
        const preparedConfig = retry?.config && { ...retry.config };

        if (preparedConfig) {
          if (codeType === 'gcode') {
            preparedConfig.gc = true;
          } else if (output === 'gcode') {
            delete preparedConfig.mfg;

            if (retry?.shouldUseFastGradient) preparedConfig.fg = true;
          }
        }

        const task = new Promise<{
          fileTimeCost: number;
          metadata: TaskMetaData;
          rawSeconds: number;
          taskCodeBlob: Blob;
        }>((resolve, reject) => {
          const submitted = parser.getTaskCode([], {
            codeType,
            device: targetDevice,
            enableAutoFocus: doesSupportDiodeAndAF && documentState['enable-autofocus'] && addOnInfo.autoFocus,
            enableDiode: doesSupportDiodeAndAF && documentState['enable-diode'] && addOnInfo.hybridLaser,
            fileMode: '-f',
            model,
            onError: reject,
            onFinished: (taskCodeBlob, fileTimeCost, metadata, rawSeconds) =>
              resolve({ fileTimeCost, metadata, rawSeconds, taskCodeBlob }),
            onProgressing: (data) => update(formatBackendProgress(data)),
            paddingAccel,
            preparedConfig,
            shouldMockFastGradient: mockGradient,
            shouldUseFastGradient: shouldUseFastGradient && !mockGradient,
            showDeviceProgress: !onPreviewProgress,
            signal,
            supportAccOverrideV1,
            supportJobOrigin,
            supportPwm,
          });

          void Promise.resolve(submitted).catch(reject);
        });

        const result = await Promise.race([disconnected, task]);

        if (!result.taskCodeBlob?.size || !Number.isFinite(result.fileTimeCost) || result.fileTimeCost < 0) {
          throw new Error('Invalid FLUXGhost result');
        }

        return result;
      });

    const task = await getTaskCode(output);

    if (output === 'gcode' && !opts.fgGcode) task.fileTimeCost = (await getTaskCode('fcode')).fileTimeCost;

    finishRetry?.('ok');

    return { ...task, thumbnail, thumbnailBlobURL };
  } catch (error) {
    if (signal?.aborted || isCancellation(error)) {
      finishRetry?.('cancelled');

      return null;
    }

    finishRetry?.('failed', error);
    Alert.popUp(
      withErrorReportConsent(
        {
          id: 'get-taskcode-error',
          message: withTextDetail(
            i18n.lang.message.task_calculation_failed,
            error instanceof Error ? error.message : error,
          ),
          type: AlertConstants.SHOW_POPUP_ERROR,
        },
        { device: null, errorCode: '#806', scene: () => ({ content: svgCanvas.getSvgString(), name: 'output.bvg' }) },
      ),
    );

    return null;
  } finally {
    clearTimeout(connectTimer);

    if (parser !== svgeditorParser) parser.dispose();
  }
};

// Modified from fetchTaskCode
const fetchBeamo24CCalibrationTaskCode = async (limitPosition: string) => {
  let isCanceled = false;
  let modelId = 'upload-scene';

  Progress.openSteppingProgress({
    caption: i18n.lang.beambox.popup.progress.calculating,
    id: modelId,
    message: '',
    onCancel: async () => {
      svgeditorParser.interruptCalculation();
      isCanceled = true;
    },
    showTips: true,
  });

  const sceneArgsResp = await fetch('assets/bm2-4c-scene-args.txt');
  const sceneArgsString = await sceneArgsResp.text();
  const fileResp = await fetch('assets/bm2-4c-scene.txt');
  const scene = (await fileResp.text()).replaceAll(/\r\n/g, '\n');
  const data = Buffer.from(scene, 'utf8');
  const uploadRes = await svgeditorParser.uploadToSvgeditorAPI({ data, size: data.length } as any, {
    forceArgString: sprintf(sceneArgsString, data.length),
    model: 'fbm2',
    onProgressing: (data: BackendProgressData) => handleProgress(modelId, data),
  });

  if (isCanceled) return null;

  Progress.popById(modelId);

  if (!uploadRes.res) {
    Alert.popUp({
      buttonType: AlertConstants.INFO,
      id: 'get-taskcode-error',
      message: withTextDetail(i18n.lang.message.calibration_task_failed, uploadRes.message),
      type: AlertConstants.SHOW_POPUP_ERROR,
    });

    return null;
  }

  modelId = 'fetch-task';
  Progress.openSteppingProgress({
    id: modelId,
    message: '',
    onCancel: () => {
      svgeditorParser.interruptCalculation();
      isCanceled = true;
    },
    showTips: true,
  });

  let didErrorOccur = false;
  const taskArgsResp = await fetch('assets/bm2-4c-task-args.txt');
  const taskArgsString = await taskArgsResp.text();
  const taskCodeRes = await new Promise<null | {
    fileTimeCost: number;
    metadata: TaskMetaData;
    taskCodeBlob: Blob;
  }>((resolve) => {
    // Note: only contains black block, add -ico if black ink position is swapped
    svgeditorParser.getTaskCode([], {
      forceArgString: `${taskArgsString} -machine-limit-position ${limitPosition}`,
      onError: (message: string) => {
        Progress.popById(modelId);
        Alert.popUp({
          buttonType: AlertConstants.INFO,
          id: 'get-taskcode-error',
          message: withTextDetail(i18n.lang.message.calibration_task_failed, message),
          type: AlertConstants.SHOW_POPUP_ERROR,
        });
        didErrorOccur = true;
        resolve(null);
      },
      onFinished: (taskBlob: Blob, timeCost: number, metadata: TaskMetaData) => {
        Progress.update(modelId, { message: i18n.lang.message.uploading_fcode, percentage: 100 });
        resolve({ fileTimeCost: timeCost, metadata, taskCodeBlob: taskBlob });
      },
      onProgressing: (data: BackendProgressData) => handleProgress(modelId, data),
    } as any);
  });

  if (isCanceled || didErrorOccur) return null;

  Progress.popById(modelId);

  if (!taskCodeRes) return null;

  return taskCodeRes.taskCodeBlob;
};

// Send svg string calculate taskcode, output Fcode in default
const fetchTransferredFcode = async (gcodeString: string, thumbnail: string) => {
  let isErrorOccur = false;
  let isCanceled = false;
  const blob = new Blob([thumbnail, gcodeString], { type: 'application/octet-stream' });
  const arrayBuffer = await blob.arrayBuffer();

  Progress.openSteppingProgress({
    caption: i18n.lang.beambox.popup.progress.calculating,
    id: 'fetch-task',
    message: '',
    onCancel: () => {
      svgeditorParser.interruptCalculation();
      isCanceled = true;
    },
    showTips: true,
  });

  const { fileTimeCost, taskCodeBlob } = await new Promise<{
    fileTimeCost: null | number;
    taskCodeBlob: Blob | null;
  }>((resolve) => {
    const codeType = 'fcode';

    svgeditorParser.gcodeToFcode(
      { arrayBuffer, size: blob.size, thumbnailSize: thumbnail.length },
      {
        codeType,
        model: workareaManager.model,
        onError: (message: string) => {
          Progress.popById('fetch-task');
          Alert.popUp(
            withErrorReportConsent(
              {
                id: 'get-taskcode-error',
                message: withTextDetail(i18n.lang.message.task_calculation_failed, message),
                type: AlertConstants.SHOW_POPUP_ERROR,
              },
              {
                device: null,
                errorCode: '#806',
                scene: () => ({ content: svgCanvas.getSvgString(), name: 'output.bvg' }),
              },
            ),
          );
          isErrorOccur = true;
          resolve({
            fileTimeCost: null,
            taskCodeBlob: null,
          });
        },
        onFinished: (taskBlob: Blob, fileName: string, timeCost: number) => {
          Progress.update('fetch-task', { message: i18n.lang.message.uploading_fcode, percentage: 100 });
          resolve({ fileTimeCost: timeCost, taskCodeBlob: taskBlob });
        },
        onProgressing: (data: BackendProgressData) => handleProgress('fetch-task', data),
      },
    );
  });

  Progress.popById('fetch-task');

  if (isCanceled || isErrorOccur) {
    return {};
  }

  return {
    fcodeBlob: taskCodeBlob,
    fileTimeCost,
  };
};

const openTaskInDeviceMonitor = async (
  device: IDeviceInfo,
  taskInfo: {
    blob: Blob;
    metadata?: TaskMetaData;
    taskTime: number;
    thumbnailUrl: string;
  },
  {
    autoStart = false,
    jobKind = 'job',
    jobSource = getPreparedJobSource(jobKind),
    vtElemHandler,
    vtTaskTinfo,
  }: {
    autoStart?: boolean;
    /** job history: a remaining path from Path Preview is labeled and never started again from history */
    jobKind?: 'job' | 'remaining-path';
    jobSource?: PreviewTask['jobSource'];
    vtElemHandler?: VariableTextElemHandler;
    vtTaskTinfo?: VariableTextTask;
  } = {},
): Promise<void> => {
  const documentName = currentFileManager.getName() || i18n.lang.topbar.untitled;
  const canvasName = getActiveCanvasLabel();
  // a multi-canvas document names the canvas the job was prepared from beside the document
  const fileName = canvasName
    ? sprintf(i18n.lang.beambox.right_panel.canvas_panel.job_name, { canvas: canvasName, file: documentName })
    : documentName;
  const task: PreviewTask = {
    fcodeBlob: taskInfo.blob,
    fileName,
    jobSource,
    metadata: taskInfo.metadata ?? ({} as TaskMetaData),
    taskImageURL: taskInfo.thumbnailUrl,
    taskTime: taskInfo.taskTime,
  };

  await MonitorController.showMonitor(device, Mode.PREVIEW, task, autoStart, vtTaskTinfo, vtElemHandler);
};

export const getConvertEngine = (targetDevice?: IDeviceInfo, pinned?: PathEngine) => {
  const currentWorkarea = workareaManager.model;
  const isPromark = galvoModels.has(currentWorkarea);

  const requiresSwiftray =
    isPromark || targetDevice?.source === 'swiftray' || (targetDevice && galvoModels.has(targetDevice.model));
  const useSwiftray =
    requiresSwiftray ||
    (pinned
      ? pinned === 'swiftray'
      : hasSwiftray &&
        swiftrayClient.readyState === WebSocket.OPEN &&
        useGlobalPreferenceStore.getState()['path-engine'] === 'swiftray');
  const convertEngine = async (device: IDeviceInfo | null = null, opts: ConversionOptions = {}) => {
    let engine: PathEngine = useSwiftray ? 'swiftray' : 'fluxghost';
    const retry = (input: RetryInput) => {
      engine = 'fluxghost';

      return fetchTaskCode(device, { ...opts, retry: input });
    };
    const result = useSwiftray
      ? await fetchTaskCodeSwiftray(device, { ...opts, retry: pinned ? undefined : retry })
      : await fetchTaskCode(device, opts);

    return result?.taskCodeBlob ? { ...result, engine } : null;
  };

  return { convertEngine, useSwiftray };
};

const promarkTaskCache: Record<string, PreviewTask> = {};

export default {
  estimateTime: async () => {
    const model = workareaManager.model;
    const layers = legacyBeamSeriesModels.has(model) ? snapshotLegacyLayers() : undefined;
    const { convertEngine } = getConvertEngine();
    const res = await withCanvasLocked(() => convertEngine());

    if (!res?.taskCodeBlob) throw new Error('estimateTime: No task code blob');

    const { fileTimeCost, taskCodeBlob } = res;
    const layerTimes = galvoModels.has(model)
      ? undefined
      : await getLayerTimes(taskCodeBlob, layers && { layers, seconds: fileTimeCost });

    return { fileTimeCost, layerTimes };
  },
  exportFcode: async (device?: IDeviceInfo): Promise<void> => {
    const { convertEngine } = getConvertEngine();
    const res = await withCanvasLocked(() => convertEngine(device));

    if (!res?.taskCodeBlob) return;

    const { taskCodeBlob } = res;
    const defaultFCodeName = currentFileManager.getName() || 'untitled';
    const langFile = i18n.lang.topmenu.file;

    await dialog.writeFileDialog(() => taskCodeBlob, langFile.save_fcode, defaultFCodeName, [
      {
        extensions: ['fc'],
        name: getOS() === 'MacOS' ? `${langFile.fcode_files} (*.fc)` : langFile.fcode_files,
      },
      { extensions: ['*'], name: langFile.all_files },
    ]);
  },
  fetchBeamo24CCalibrationTaskCode,
  gcodeToFcode: async (
    gcodeString: string,
    thumbnail: string,
  ): Promise<null | {
    fcodeBlob: Blob;
    fileTimeCost: number;
  }> => {
    const { fcodeBlob, fileTimeCost } = await fetchTransferredFcode(gcodeString, thumbnail);

    if (!fcodeBlob) return null;

    return { fcodeBlob, fileTimeCost: fileTimeCost ?? 0 };
  },
  getCachedPromarkTask: (serial: string): PreviewTask | undefined => promarkTaskCache[serial],
  getFastGradientGcode: async (engine?: PathEngine, signal?: AbortSignal): Promise<Blob | null> => {
    const { convertEngine } = getConvertEngine(undefined, engine);
    const res = await convertEngine(null, { fgGcode: true, output: 'gcode', signal });

    if (!res) return null;

    return res.taskCodeBlob;
  },
  getFcode: async (
    signal?: AbortSignal,
    onPreviewProgress?: PreviewProgress,
  ): Promise<{ engine?: PathEngine; fcodeBlob?: Blob; fileTimeCost: number }> => {
    const { convertEngine } = getConvertEngine();
    const res = await convertEngine(null, { onPreviewProgress, signal });

    return { engine: res?.engine, fcodeBlob: res?.taskCodeBlob, fileTimeCost: res?.fileTimeCost || 0 };
  },
  /** Fcode of a generated scene for the selected device (fluxghost parser; the canvas is untouched) */
  getFcodeFromSvgString: async (
    svgString: string,
    uploadName: string,
    {
      onProgress,
      // the parser decodes the thumbnail as an image, so a 1×1 png stands in for a scene without one
      thumbnail = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
    }: { onProgress?: (progress: TaskProgress) => void; thumbnail?: string } = {},
  ): Promise<Blob | undefined> => {
    const uploadFile = await wrapUploadFile(thumbnail, await expandGeneratedScene(svgString), uploadName);
    const res = await fetchTaskCode(null, {
      onProgress,
      scene: { thumbnail, thumbnailBlobURL: thumbnail, uploadFile },
    });

    return res?.taskCodeBlob;
  },
  getGcode: async (
    engine?: PathEngine,
    signal?: AbortSignal,
    onPreviewProgress?: PreviewProgress,
  ): Promise<{
    fileTimeCost: number;
    gcodeBlob?: Blob;
    useSwiftray: boolean;
  }> => {
    const { convertEngine, useSwiftray } = getConvertEngine(undefined, engine);
    const res = await convertEngine(null, { onPreviewProgress, output: 'gcode', signal });
    const { fileTimeCost, taskCodeBlob } = res ?? {};

    return {
      fileTimeCost: fileTimeCost || 0,
      gcodeBlob: taskCodeBlob,
      useSwiftray: res ? res.engine === 'swiftray' : useSwiftray,
    };
  },
  getMetadata: async (device?: IDeviceInfo): Promise<TaskMetaData> => {
    const { convertEngine } = getConvertEngine();
    const res = await convertEngine(device);

    if (!res) throw new Error('getMetadata: No task code blob');

    return res.metadata;
  },
  openTaskInDeviceMonitor,
  prepareFileWrappedFromSvgStringAndThumbnail: () =>
    withExportChanges(async (register) => {
      const rotary = prepareRotaryJob();
      const { revert, success } = await convertAllTextToPath();

      register(revert);

      if (!success) return undefined;

      const { thumbnail, thumbnailBlobURL } = await generateThumbnail();

      register(await updateImagesResolution());

      const uploadFile = await generateUploadFile(thumbnail, thumbnailBlobURL, rotary);

      return { thumbnailBlobURL, uploadFile };
    }),
  uploadFcode: async (device: IDeviceInfo, autoStart?: boolean, signal?: AbortSignal): Promise<void> => {
    if (signal?.aborted) return;

    const { convertEngine } = getConvertEngine(device);
    const jobSource = getPreparedJobSource('job');
    const prepareTask = () => convertEngine(device, { signal });
    const res = await withVariableTextRemoved(prepareTask);

    if (!res || signal?.aborted) return;

    let { fileTimeCost, metadata, taskCodeBlob, thumbnail, thumbnailBlobURL } = res;

    if (!taskCodeBlob) return;

    let vtTaskTinfo: undefined | VariableTextTask;
    let vtElemHandler: undefined | VariableTextElemHandler;

    const variableText = hasVariableText({ visibleOnly: true });

    if (variableText) {
      // Update thumbnail with variable text placeholder
      SymbolMaker.switchImageSymbolForAll(false);

      try {
        const { revert, success } = await convertAllTextToPath();

        try {
          if (!success || signal?.aborted) return;

          ({ thumbnail, thumbnailBlobURL } = await generateThumbnail());
        } finally {
          revert();
        }
      } finally {
        SymbolMaker.switchImageSymbolForAll(true);
      }

      if (signal?.aborted) return;

      // Get variable text task info for initial total time estimation. The fields keep their
      // placeholder here, unlike the task the monitor actually runs, which bakes them.
      vtElemHandler = extractVariableText(false) ?? undefined;

      if (vtElemHandler) {
        vtTaskTinfo =
          ((await withVariableTextOnly(vtElemHandler, prepareTask, {
            bake: false,
          })) as null | VariableTextTask) ?? undefined;

        if (!vtTaskTinfo?.taskCodeBlob?.size || signal?.aborted) return;
      }
    }

    try {
      const selection = await deviceMaster.select(device);

      // select shows its own connection error; a failed or cancelled selection must not open the dashboard
      if (!selection?.success || signal?.aborted) return;

      if (galvoModels.has(device.model)) {
        promarkTaskCache[device.serial] = {
          fcodeBlob: taskCodeBlob,
          fileName: '',
          jobSource,
          // select applied the document's lens; a rerun from the dashboard must apply the same one
          lensProfileKey: promarkModels.has(device.model) ? getDocumentLensProfile(device.serial).key : undefined,
          metadata,
          taskImageURL: thumbnail,
          taskTime: fileTimeCost,
          vtTaskTime: vtTaskTinfo?.fileTimeCost,
        };
      }

      await openTaskInDeviceMonitor(
        device,
        { blob: taskCodeBlob, metadata, taskTime: fileTimeCost, thumbnailUrl: thumbnailBlobURL },
        { autoStart, jobSource, vtElemHandler, vtTaskTinfo },
      );

      void showShortJobHint({
        blob: taskCodeBlob,
        model: device.model,
        rotary: jobSource.rotary,
        seconds: 'rawSeconds' in res ? res.rawSeconds : fileTimeCost,
        signal,
        variableText,
      });
    } catch (errMsg) {
      if (signal?.aborted) return;

      console.error(errMsg);
      // TODO: handle err message
      Alert.popUp(
        withErrorReportConsent(
          {
            id: 'menu-item',
            message: withTextDetail(i18n.lang.message.task_open_failed, errMsg),
            type: AlertConstants.SHOW_POPUP_ERROR,
          },
          { device, errorCode: '#807' },
        ),
      );
    }
  },
};
