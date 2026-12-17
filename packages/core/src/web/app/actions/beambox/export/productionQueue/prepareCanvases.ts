import { getConvertEngine } from '@core/app/actions/beambox/export-funcs';
import previewModeController from '@core/app/actions/beambox/preview-mode-controller';
import Dialog from '@core/app/actions/dialog-caller';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { isPreparingPreviewScene } from '@core/app/stores/canvas/previewNavigation';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { isCanvasSwitchLocked, withCanvasLocked } from '@core/app/svgedit/canvases/canvasLock';
import { prepareCanvasChange } from '@core/app/svgedit/canvases/canvasManager';
import { getCanvasLayerSelector } from '@core/app/svgedit/canvases/scope';
import { dashShapes } from '@core/app/svgedit/dashes/pattern';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { ORIGINAL_LAYER_ATTR } from '@core/app/svgedit/layer/layerNames';
import selectionManager from '@core/app/svgedit/selection';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { getDocumentGeneration } from '@core/helpers/browserCopies/signals';
import checkOldFirmware from '@core/helpers/device/checkOldFirmware';
import i18n from '@core/helpers/i18n';
import { hasVariableText } from '@core/helpers/variableText';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { checkExportBlockers } from '../GoButton/checkExportBlockers';
import { checkModuleCalibration } from '../GoButton/checkModuleCalibration';
import { warnJobOrigin } from '../GoButton/exportTask';
import { handleExportAlerts } from '../GoButton/handleExportAlerts';
import { usePreparingJob } from '../GoButton/preparingJob';
import type { PreviewProgress } from '../parserOperation';

import { usePinnedPreviewCanvas } from './previewCanvas';
import { QueueMessageError } from './QueueMessageError';

interface BatchOptions {
  canvasIds: ReadonlySet<string>;
  checkSource: () => void;
  onJob: (blob: Blob, canvasName: string, index: number, total: number) => Promise<void>;
  onProgress: (canvasName: string, index: number, total: number, percentage: number) => void;
  signal: AbortSignal;
}

const hasArtwork = ({ id }: { id: string }) => {
  const layers = document.querySelectorAll(
    `#svgcontent > g.layer${getCanvasLayerSelector(id)}:not([display="none"]):not([data-repeat="0"])`,
  );
  const artwork = `:is(${dashShapes},image,text,use):not(defs *,symbol *,mask *,clipPath *)`;

  if (Array.from(layers).some((layer) => layer.querySelector(artwork))) return true;

  if (id !== useCanvasesStore.getState().activeCanvasId) return false;

  // Multi-selection parks the artwork outside its layer until prepareCanvasChange.
  // Inspect the original owners without disturbing selection if the picker is cancelled.
  const group = document.querySelector('#svgcontent > g[data-tempgroup="true"]');

  if (!group) return false;

  const owners = new Set(Array.from(layers, (layer) => layer.querySelector(':scope > title')?.textContent));

  return Array.from(group.children).some((element) => {
    const owner = element.getAttribute(ORIGINAL_LAYER_ATTR);

    return owner && owners.has(owner) && (element.matches(artwork) || element.querySelector(artwork));
  });
};

export const getQueueCanvases = (onlyId?: string) =>
  useCanvasesStore
    .getState()
    .canvases.filter(({ id }) => onlyId === undefined || id === onlyId)
    .map((canvas) => ({ ...canvas, eligible: hasArtwork(canvas) }));

const checkContinue = (signal: AbortSignal, accepted = true) => {
  if (signal.aborted || !accepted) throw new DOMException('Cancelled', 'AbortError');
};

const stages = { plan: [35, 64], prepare: [0, 20], render: [99, 0], upload: [20, 15] } as const;

async function compile(device: IDeviceInfo, { canvasIds, onJob, onProgress, signal }: BatchOptions) {
  const { lang } = i18n;
  const { canvases } = useCanvasesStore.getState();
  const jobs = canvases.filter((canvas) => canvasIds.has(canvas.id) && hasArtwork(canvas));
  const total = jobs.length;

  if (total !== canvasIds.size) throw new QueueMessageError(lang.production_queue.document_changed);

  if (!total) return 0;

  const generation = getDocumentGeneration();
  const { version } = useHistoryStore.getState();
  const validate = (id?: string) => {
    checkContinue(signal);

    if (
      generation !== getDocumentGeneration() ||
      version !== useHistoryStore.getState().version ||
      (id && layerManager.getActiveCanvasId() !== id)
    ) {
      throw new QueueMessageError(lang.production_queue.document_changed);
    }
  };

  const activate = (id: string) => {
    validate();

    if (!layerManager.setActiveCanvas(id)) {
      throw new QueueMessageError(lang.beambox.right_panel.canvas_panel.switch_busy);
    }
  };

  // Check every scene before writing the first file. Variable data needs
  // Dashboard input at run time and cannot be represented by one static job.
  for (const { id } of jobs) {
    activate(id);

    if (hasVariableText({ visibleOnly: true })) throw new QueueMessageError(lang.production_queue.variable_text);

    checkContinue(signal, await checkExportBlockers(device, lang));
  }
  checkContinue(signal, await checkOldFirmware(device.version));
  await warnJobOrigin(device, lang);

  const { convertEngine } = getConvertEngine(device);

  for (const [index, { id, name }] of jobs.entries()) {
    activate(id);
    onProgress(name, index, total, 0);
    checkContinue(signal, await handleExportAlerts(device, lang));
    await checkModuleCalibration(device, lang);
    validate(id);

    let last = 0;
    const onPreviewProgress: PreviewProgress = (stage, percentage = 0) => {
      const [start, weight] = stages[stage];
      const value = start + (weight * Math.min(100, percentage)) / 100;

      if (!signal.aborted && value > last) {
        last = value;
        onProgress(name, index, total, value);
      }
    };

    // Use fresh scenes (including the embedded PNG) even for the displayed
    // canvas. A preview may be a local simulation or a partially played path.
    const result = await convertEngine(device, { onPreviewProgress, output: 'fcode', signal });

    validate(id);

    if (!result?.taskCodeBlob.size) throw new QueueMessageError(lang.message.task_calculation_failed);

    onProgress(name, index, total, 100);
    checkContinue(signal);
    await onJob(result.taskCodeBlob, name, index, total);
  }

  return total;
}

export async function prepareCanvases(device: IDeviceInfo, options: BatchOptions): Promise<number> {
  checkContinue(options.signal);

  const { mode } = useCanvasStore.getState();

  if (
    usePreparingJob.getState() ||
    isCanvasSwitchLocked() ||
    isPreparingPreviewScene() ||
    Dialog.isIdExist('monitor') ||
    isInnerEngravingActive() ||
    (mode !== CanvasMode.Draw && mode !== CanvasMode.PathPreview)
  ) {
    throw new QueueMessageError(i18n.lang.beambox.right_panel.canvas_panel.switch_busy);
  }

  return withCanvasLocked(async () => {
    usePreparingJob.setState(true);
    try {
      if (previewModeController.isPreviewMode) await previewModeController.end();

      checkContinue(options.signal);
      options.checkSource();

      const generation = getDocumentGeneration();
      const original = layerManager.getActiveCanvasId();
      const current = layerManager.getCurrentLayerName();
      const layers = layerManager.getSelectedLayers();
      const selection = [...selectionManager.getSelectedElements(true)];

      usePinnedPreviewCanvas.setState(original);
      try {
        prepareCanvasChange();

        return await compile(device, options);
      } finally {
        if (generation === getDocumentGeneration() && layerManager.setActiveCanvas(original)) {
          const surviving = selection.filter((element) => element.isConnected);

          if (surviving.length) selectionManager.multiSelect(surviving);

          layerManager.setSelectedLayers(layers, current);
        }
      }
    } finally {
      usePinnedPreviewCanvas.setState(null);
      usePreparingJob.setState(false);
    }
  });
}
