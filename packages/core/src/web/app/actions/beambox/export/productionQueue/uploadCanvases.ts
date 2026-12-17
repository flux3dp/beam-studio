import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import { promarkModels } from '@core/app/actions/beambox/constant';
import Dialog from '@core/app/actions/dialog-caller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import progressCaller from '@core/app/actions/progress-caller';
import { openJobHistory } from '@core/app/components/JobHistory/open';
import DeviceConstants from '@core/app/constants/device-constants';
import currentFileManager from '@core/app/svgedit/currentFileManager';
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

import { prepareCanvases } from './prepareCanvases';

const id = 'upload-canvases';
const { ABORTED, COMPLETED, IDLE } = DeviceConstants.status;

// A storage transfer must never take over the machine, quit a job or start the laser.
export async function uploadCanvases(parent?: AbortSignal, previewUuid?: string): Promise<void> {
  if (usePreparingJob.getState() || parent?.aborted || Dialog.isIdExist('monitor')) return;

  const { lang } = i18n;
  const t = lang.production_queue;
  const generation = getDocumentGeneration();
  const controller = new AbortController();
  const { signal } = controller;
  const stop = () => controller.abort();
  const current = () => !signal.aborted && generation === getDocumentGeneration();
  let sent = 0;
  let canvas = '';
  let uploading = false;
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
      throw new Error(lang.message.unavailableWorkarea);
    }

    if (!(await checkBlockedSerial(device.serial)) || !current()) return;

    const report = await deviceMaster.getReport();

    if (!current()) return;

    if (![ABORTED, COMPLETED, IDLE].includes(report?.st_id)) {
      throw new Error(sprintf(lang.job_history.busy, device.name));
    }

    const queue = createProductionQueue(device, current);
    const name = getDisplayName(currentFileManager.getName() || '');
    const update = (index: number, total: number, ratio: number) => {
      if (!current()) return;

      const stage = uploading ? lang.beambox.popup.progress.uploading : lang.message.preparing_job;

      progressCaller.update(id, {
        caption: `${t.upload_all} · ${index + 1} / ${total}`,
        message: escapeHtml(`${stage} · ${canvas}`),
        percentage: Math.floor((100 * (index + ratio)) / total),
      });
    };

    progressOpen = true;
    await progressCaller.openSteppingProgress({
      caption: t.upload_all,
      id,
      message: escapeHtml(device.name),
      onCancel: stop,
      revealOnEsc: false,
    });

    if (!current()) return;

    // Hand the shared Go guard to the compiler without yielding between the two.
    ownsGuard = false;
    usePreparingJob.setState(false);

    const count = await prepareCanvases(device, {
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

    if (!count) throw new Error(lang.beambox.path_preview.send_empty_hint);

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

    const reason = uploading
      ? lang.beambox.ai_generate.upload.error
      : error instanceof Error
        ? error.message
        : lang.message.task_calculation_failed;

    alertCaller.popUpError({ message: escapeHtml([reason, canvas, sent ? uploaded : ''].filter(Boolean).join(' · ')) });
  } finally {
    parent?.removeEventListener('abort', stop);

    if (progressOpen) progressCaller.popById(id);

    if (ownsGuard) usePreparingJob.setState(false);
  }
}
