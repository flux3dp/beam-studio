import alertCaller from '@core/app/actions/alert-caller';
import MessageCaller from '@core/app/actions/message-caller';
import progressCaller from '@core/app/actions/progress-caller';
import { openJobHistory } from '@core/app/components/JobHistory/open';
import { checkBlockedSerial } from '@core/helpers/device/checkBlockedSerial';
import getDevice from '@core/helpers/device/get-device';
import { notifyPreviewMachineChange } from '@core/helpers/device/previewSelection';
import deviceMaster from '@core/helpers/device-master';
import type { IDeviceInfo, IReport } from '@core/interfaces/IDevice';

import { usePreparingJob } from '../GoButton/preparingJob';

import { prepareCanvases } from './prepareCanvases';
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
      ai_generate: { upload: { error: 'Transfer failed' } },
      path_preview: { send_empty_hint: 'No content' },
      popup: { progress: { uploading: 'Sending' } },
    },
    job_history: { busy: '%s busy' },
    message: { preparing_job: 'Preparing' },
    production_queue: { upload_all: 'Batch', uploaded: 'Sent %d' },
  },
}));

const mockUpload = jest.fn();

jest.mock('@core/helpers/production-queue', () => ({ createProductionQueue: () => ({ upload: mockUpload }) }));
jest.mock('./prepareCanvases', () => ({ prepareCanvases: jest.fn() }));

const device = { model: 'fbm2', name: 'Workshop', serial: 's', uuid: 'm' } as IDeviceInfo;
const job = new Blob(['task']);

beforeEach(() => {
  jest.clearAllMocks();
  usePreparingJob.setState(false);
  jest.mocked(getDevice).mockResolvedValue({ device });
  jest.mocked(checkBlockedSerial).mockResolvedValue(true);
  jest.mocked(deviceMaster.getReport).mockResolvedValue({ st_id: 0 } as IReport);
  mockUpload.mockImplementation(async (_blob, _doc, _label, progress) => progress(0.5));
  jest.mocked(prepareCanvases).mockImplementation(async (_, { onJob, onProgress, signal }) => {
    for (const [index, name] of ['Cover', '<Back>'].entries()) {
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');

      onProgress(name, index, 2, 50);
      await onJob(job, name, index, 2);
    }

    return 2;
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
