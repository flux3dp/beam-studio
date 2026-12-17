import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import { promarkModels } from '@core/app/actions/beambox/constant';
import Dialog from '@core/app/actions/dialog-caller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import progressCaller from '@core/app/actions/progress-caller';
import { openJobHistory } from '@core/app/components/JobHistory/open';
import { pickQueueCanvases } from '@core/app/components/JobHistory/pickQueueCanvases';
import DeviceConstants from '@core/app/constants/device-constants';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import { getDocumentGeneration } from '@core/helpers/browserCopies/signals';
import { checkBlockedSerial } from '@core/helpers/device/checkBlockedSerial';
import getDevice from '@core/helpers/device/get-device';
import { notifyPreviewMachineChange } from '@core/helpers/device/previewSelection';
import { escapeHtml } from '@core/helpers/device-error-handler';
import deviceMaster from '@core/helpers/device-master';
import i18n from '@core/helpers/i18n';
import { getDisplayName } from '@core/helpers/job-history/format';
import { createProductionQueue } from '@core/helpers/production-queue';

import { usePreparingJob } from '../GoButton/preparingJob';

import { getQueueCanvases, prepareCanvases } from './prepareCanvases';
import { QueueMessageError } from './QueueMessageError';

const id = 'upload-canvases';
const { ABORTED, COMPLETED, IDLE } = DeviceConstants.status;

// A storage transfer must never take over the machine, quit a job or start the laser.
export async function uploadCanvases(
  parent?: AbortSignal,
  previewUuid?: string,
  scope: 'all' | 'current' = 'all',
): Promise<void> {
  if (usePreparingJob.getState() || parent?.aborted || Dialog.isIdExist('monitor')) return;

  const { lang } = i18n;
  const t = lang.production_queue;
  const { activeCanvasId, canvases } = useCanvasesStore.getState();
  const { version } = useHistoryStore.getState();
  const title = scope === 'current' ? t.upload_current : t.add_to_queue;
  const generation = getDocumentGeneration();
  const controller = new AbortController();
  const { signal } = controller;
  const stop = () => controller.abort();
  const current = () => !signal.aborted && generation === getDocumentGeneration();
  const checkSource = () => {
    if (!current()) throw new DOMException('Cancelled', 'AbortError');

    const state = useCanvasesStore.getState();

    if (
      version !== useHistoryStore.getState().version ||
      activeCanvasId !== state.activeCanvasId ||
      canvases.length !== state.canvases.length ||
      canvases.some(({ id, name }, index) => id !== state.canvases[index].id || name !== state.canvases[index].name)
    ) {
      throw new QueueMessageError(t.document_changed);
    }
  };
  let sent = 0;
  let canvas = '';
  let uploading = false;
  let compiling = false;
  let progressOpen = false;
  let ownsGuard = true;

  parent?.addEventListener('abort', stop);
  usePreparingJob.setState(true);

  try {
    const { device } = await getDevice();

    if (!device || !current()) return;

    if (parent && previewUuid !== device.uuid) {
      notifyPreviewMachineChange();

      return;
    }

    if (device.source === 'swiftray' || promarkModels.has(device.model)) {
      throw new QueueMessageError(lang.message.unavailableWorkarea);
    }

    checkSource();

    const connection = deviceMaster.currentDevice;
    const queue = createProductionQueue(device, current);
    const choices = getQueueCanvases(scope === 'current' ? activeCanvasId : undefined);
    const eligible = new Set(choices.filter((item) => item.eligible).map((item) => item.id));

    if (scope === 'current' && !eligible.has(activeCanvasId)) throw new QueueMessageError(t.no_content);

    const selected =
      scope === 'current'
        ? [activeCanvasId]
        : await pickQueueCanvases({ activeCanvasId, canvases: choices, machineName: device.name, signal });

    if (!selected?.length) return;

    checkSource();

    const canvasIds = new Set(selected);

    if (selected.some((item) => !eligible.has(item))) {
      throw new QueueMessageError(t.document_changed);
    }

    if (deviceMaster.currentDevice !== connection) throw new QueueMessageError(t.upload_failed);

    if (!(await checkBlockedSerial(device.serial)) || !current()) return;

    checkSource();

    const report = await deviceMaster.getReport();

    checkSource();

    if (deviceMaster.currentDevice !== connection) throw new QueueMessageError(t.upload_failed);

    if (![ABORTED, COMPLETED, IDLE].includes(report?.st_id)) {
      throw new QueueMessageError(sprintf(lang.job_history.busy, device.name));
    }

    const name = getDisplayName(currentFileManager.getName() || '');
    const update = (index: number, total: number, ratio: number) => {
      if (!current()) return;

      const stage = uploading ? lang.beambox.popup.progress.uploading : lang.message.preparing_job;

      progressCaller.update(id, {
        caption: `${title} · ${index + 1} / ${total}`,
        message: escapeHtml(`${stage} · ${canvas}`),
        percentage: Math.floor((100 * (index + ratio)) / total),
      });
    };

    progressOpen = true;
    await progressCaller.openSteppingProgress({
      caption: title,
      id,
      message: escapeHtml(device.name),
      onCancel: stop,
      revealOnEsc: false,
    });

    checkSource();
    compiling = true;

    // Hand the shared Go guard to the compiler without yielding between the two.
    ownsGuard = false;
    usePreparingJob.setState(false);

    const count = await prepareCanvases(device, {
      canvasIds,
      checkSource,
      onJob: async (blob, label, index, total) => {
        canvas = label;
        uploading = true;
        update(index, total, 0.8);
        await queue.upload(blob, name, label, (ratio) => update(index, total, 0.8 + ratio * 0.2));
        sent++;
        update(index, total, 1);
        uploading = false;
      },
      onProgress: (label, index, total, percent) => {
        canvas = label;
        update(index, total, percent * 0.008);
      },
      signal,
    });

    if (!current()) throw new DOMException('Cancelled', 'AbortError');

    if (!count) throw new QueueMessageError(t.no_content);

    progressCaller.popById(id);
    progressOpen = false;
    MessageCaller.openMessage({
      content: sprintf(t.uploaded, sent),
      duration: 3,
      key: id,
      level: MessageLevel.SUCCESS,
    });
    await openJobHistory({ machine: device, tab: 'queue' });
  } catch (error) {
    const uploaded = sprintf(t.uploaded, sent);

    if (!current() || ((error instanceof Error || error instanceof DOMException) && error.name === 'AbortError')) {
      if (sent) MessageCaller.openMessage({ content: uploaded, duration: 4, key: id, level: MessageLevel.INFO });

      return;
    }

    const reason =
      error instanceof QueueMessageError
        ? error.message
        : compiling && !uploading
          ? lang.message.task_calculation_failed
          : t.upload_failed;

    alertCaller.popUpError({ message: escapeHtml([reason, canvas, sent ? uploaded : ''].filter(Boolean).join(' · ')) });
  } finally {
    parent?.removeEventListener('abort', stop);

    if (progressOpen) progressCaller.popById(id);

    if (ownsGuard) usePreparingJob.setState(false);
  }
}
