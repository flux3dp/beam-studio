import alertCaller from '@core/app/actions/alert-caller';
import MessageCaller from '@core/app/actions/message-caller';
import progressCaller from '@core/app/actions/progress-caller';
import { openJobHistory } from '@core/app/components/JobHistory/open';
import { pickQueueCanvases } from '@core/app/components/JobHistory/pickQueueCanvases';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import { checkBlockedSerial } from '@core/helpers/device/checkBlockedSerial';
import getDevice from '@core/helpers/device/get-device';
import { notifyPreviewMachineChange } from '@core/helpers/device/previewSelection';
import deviceMaster from '@core/helpers/device-master';
import type { IDeviceInfo, IReport } from '@core/interfaces/IDevice';

import { usePreparingJob } from '../GoButton/preparingJob';

import { getQueueCanvases, prepareCanvases } from './prepareCanvases';
import { uploadCanvases } from './uploadCanvases';

jest.unmock('zustand');
jest.mock('@core/app/actions/alert-caller', () => ({ popUpError: jest.fn() }));
jest.mock('@core/app/actions/beambox/constant', () => ({ promarkModels: new Set() }));
jest.mock('@core/app/actions/dialog-caller', () => ({ isIdExist: () => false }));
jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: jest.fn() },
  MessageLevel: { INFO: 'info', SUCCESS: 'success' },
}));
jest.mock('@core/app/actions/progress-caller', () => ({
  openSteppingProgress: jest.fn(),
  popById: jest.fn(),
  update: jest.fn(),
}));
jest.mock('@core/app/components/JobHistory/open', () => ({ openJobHistory: jest.fn() }));
jest.mock('@core/app/components/JobHistory/pickQueueCanvases', () => ({ pickQueueCanvases: jest.fn() }));
jest.mock('@core/app/svgedit/currentFileManager', () => ({ getName: () => 'Album.beam' }));
jest.mock('@core/helpers/browserCopies/signals', () => ({ getDocumentGeneration: () => 3 }));
jest.mock('@core/helpers/device/checkBlockedSerial', () => ({ checkBlockedSerial: jest.fn() }));
jest.mock('@core/helpers/device/get-device', () => jest.fn());
jest.mock('@core/helpers/device/previewSelection', () => ({ notifyPreviewMachineChange: jest.fn() }));
jest.mock('@core/helpers/device-error-handler', () => ({
  escapeHtml: (text: string) => text.replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
}));
jest.mock('@core/helpers/device-master', () => ({ getReport: jest.fn() }));
jest.mock('@core/helpers/i18n', () => ({
  lang: {
    beambox: {
      popup: { progress: { uploading: 'Sending' } },
    },
    job_history: { busy: '%s busy' },
    message: { preparing_job: 'Preparing', task_calculation_failed: 'Calculation failed' },
    production_queue: {
      add_to_queue: 'Batch',
      document_changed: 'Changed',
      no_content: 'No content',
      upload_current: 'Current',
      upload_failed: 'Transfer failed',
      uploaded: 'Sent %d',
    },
  },
}));

const mockUpload = jest.fn();

jest.mock('@core/helpers/production-queue', () => ({ createProductionQueue: () => ({ upload: mockUpload }) }));
jest.mock('./prepareCanvases', () => ({ getQueueCanvases: jest.fn(), prepareCanvases: jest.fn() }));

const device = { model: 'fbm2', name: 'Workshop', serial: 's', uuid: 'm' } as IDeviceInfo;
const job = new Blob(['task']);

const choices = [
  { eligible: true, id: 'a', name: 'Cover' },
  { eligible: false, id: 'b', name: 'Blank' },
  { eligible: true, id: 'c', name: '<Back>' },
];

beforeEach(() => {
  jest.clearAllMocks();
  usePreparingJob.setState(false);
  useCanvasesStore.setState({ activeCanvasId: 'c', canvases: choices });
  jest.mocked(getQueueCanvases).mockImplementation((only) => choices.filter(({ id }) => !only || id === only));
  jest.mocked(pickQueueCanvases).mockResolvedValue(['a', 'c']);
  jest.mocked(getDevice).mockResolvedValue({ device });
  jest.mocked(checkBlockedSerial).mockResolvedValue(true);
  jest.mocked(deviceMaster.getReport).mockResolvedValue({ st_id: 0 } as IReport);
  mockUpload.mockImplementation(async (_blob, _doc, _label, progress) => progress(0.5));
  jest.mocked(prepareCanvases).mockImplementation(async (_, { canvasIds, onJob, onProgress, signal }) => {
    const selected = choices.filter(({ id }) => canvasIds.has(id));

    for (const [index, { name }] of selected.entries()) {
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');

      onProgress(name, index, selected.length, 50);
      await onJob(job, name, index, selected.length);
    }

    return selected.length;
  });
});

it('shows aggregate preparation and transfer progress, then opens the target queue', async () => {
  await uploadCanvases();

  expect(mockUpload).toHaveBeenNthCalledWith(1, job, 'Album', 'Cover', expect.any(Function));
  expect(mockUpload).toHaveBeenNthCalledWith(2, job, 'Album', '<Back>', expect.any(Function));

  const updates = jest.mocked(progressCaller.update).mock.calls.map(([, props]) => props);

  expect(updates.map((props) => props.percentage)).toEqual([20, 40, 45, 50, 70, 90, 95, 100]);
  expect(updates[4]).toMatchObject({ caption: 'Batch · 2 / 2', message: 'Preparing · &lt;Back&gt;' });
  expect(updates[5].message).toBe('Sending · &lt;Back&gt;');
  expect(progressCaller.popById).toHaveBeenCalledWith('upload-canvases');
  expect(openJobHistory).toHaveBeenCalledWith({ machine: device, tab: 'queue' });
});

it('never uploads a preview with a different or missing machine identity', async () => {
  const { signal } = new AbortController();

  await uploadCanvases(signal, 'old');
  await uploadCanvases(signal);
  expect(notifyPreviewMachineChange).toHaveBeenCalledTimes(2);
  expect(prepareCanvases).not.toHaveBeenCalled();
  expect(usePreparingJob.getState()).toBe(false);
});

it('does not interrupt a running job or proceed on a blocked serial', async () => {
  jest.mocked(deviceMaster.getReport).mockResolvedValueOnce({ st_id: 16 } as IReport);
  await uploadCanvases();
  expect(alertCaller.popUpError).toHaveBeenCalledWith({ message: 'Workshop busy' });
  jest.mocked(checkBlockedSerial).mockResolvedValueOnce(false);
  await uploadCanvases();
  expect(deviceMaster.getReport).toHaveBeenCalledTimes(1);
  expect(prepareCanvases).not.toHaveBeenCalled();
});

it('only counts acknowledged files when cancelling during an upload', async () => {
  mockUpload.mockImplementationOnce(async () => {
    const [dialog] = jest.mocked(progressCaller.openSteppingProgress).mock.calls[0];

    dialog.onCancel?.();
  });
  await uploadCanvases();
  expect(mockUpload).toHaveBeenCalledTimes(1);
  expect(MessageCaller.openMessage).toHaveBeenCalledWith(expect.objectContaining({ content: 'Sent 1', level: 'info' }));
  expect(alertCaller.popUpError).not.toHaveBeenCalled();
  expect(openJobHistory).not.toHaveBeenCalled();
  expect(progressCaller.popById).toHaveBeenCalledTimes(1);
});

it('reports the failing canvas and how many files remain on the machine', async () => {
  mockUpload.mockResolvedValueOnce('ok').mockRejectedValueOnce(new Error('disconnected'));
  await uploadCanvases();
  expect(alertCaller.popUpError).toHaveBeenCalledWith({ message: 'Transfer failed · &lt;Back&gt; · Sent 1' });
  expect(openJobHistory).not.toHaveBeenCalled();
});

it('rejects a second batch while connecting and releases the guard if the picker is dismissed', async () => {
  jest.mocked(getDevice).mockResolvedValueOnce({ device: null });
  await Promise.all([uploadCanvases(), uploadCanvases()]);
  expect(getDevice).toHaveBeenCalledTimes(1);
  expect(prepareCanvases).not.toHaveBeenCalled();
  expect(usePreparingJob.getState()).toBe(false);
});

it('uploads only the current canvas without opening a picker', async () => {
  await uploadCanvases(undefined, undefined, 'current');
  expect(pickQueueCanvases).not.toHaveBeenCalled();
  expect(mockUpload).toHaveBeenCalledTimes(1);
  expect(mockUpload).toHaveBeenCalledWith(job, 'Album', '<Back>', expect.any(Function));
  expect(progressCaller.update).toHaveBeenLastCalledWith(
    'upload-canvases',
    expect.objectContaining({ caption: 'Current · 1 / 1' }),
  );
});

it('never falls back to other canvases for an empty current canvas', async () => {
  useCanvasesStore.setState({ activeCanvasId: 'b' });
  await uploadCanvases(undefined, undefined, 'current');
  expect(alertCaller.popUpError).toHaveBeenCalledWith({ message: 'No content' });
  expect(pickQueueCanvases).not.toHaveBeenCalled();
  expect(deviceMaster.getReport).not.toHaveBeenCalled();
  expect(prepareCanvases).not.toHaveBeenCalled();
});

it('sends the chosen subset and checks machine status only after the decision', async () => {
  jest.mocked(pickQueueCanvases).mockImplementationOnce(async () => {
    expect(deviceMaster.getReport).not.toHaveBeenCalled();

    return ['a'];
  });
  await uploadCanvases();
  expect(pickQueueCanvases).toHaveBeenCalledWith({
    activeCanvasId: 'c',
    canvases: choices,
    machineName: 'Workshop',
    signal: expect.any(AbortSignal),
  });
  expect(mockUpload).toHaveBeenCalledTimes(1);
  expect(mockUpload).toHaveBeenCalledWith(job, 'Album', 'Cover', expect.any(Function));
});

it('stops on cancellation, no selection, or closing preview during selection', async () => {
  const parent = new AbortController();

  jest
    .mocked(pickQueueCanvases)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce([])
    .mockImplementationOnce(async () => {
      parent.abort();

      return ['a'];
    });
  await uploadCanvases();
  await uploadCanvases();
  await uploadCanvases(parent.signal, device.uuid);
  expect(deviceMaster.getReport).not.toHaveBeenCalled();
  expect(prepareCanvases).not.toHaveBeenCalled();
  expect(usePreparingJob.getState()).toBe(false);
});

it('rejects stale selections and canvas changes while connecting', async () => {
  jest.mocked(pickQueueCanvases).mockImplementationOnce(async () => {
    useHistoryStore.setState(({ version }) => ({ version: version + 1 }));

    return ['a'];
  });
  await uploadCanvases();
  jest.mocked(getDevice).mockImplementationOnce(async () => {
    useCanvasesStore.setState({ activeCanvasId: 'a' });

    return { device };
  });
  await uploadCanvases(undefined, undefined, 'current');
  expect(alertCaller.popUpError).toHaveBeenCalledTimes(2);
  expect(prepareCanvases).not.toHaveBeenCalled();
});

it('displays localized calculation errors instead of underlying exceptions', async () => {
  jest.mocked(prepareCanvases).mockRejectedValueOnce(new Error('parser failed'));
  await uploadCanvases();
  expect(alertCaller.popUpError).toHaveBeenCalledWith({ message: 'Calculation failed' });
});
