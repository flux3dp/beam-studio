import currentFileManager from '@core/app/svgedit/currentFileManager';
import deviceMaster from '@core/helpers/device-master';
import dialog from '@core/implementations/dialog';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { savePreviewFile, taskFilename, uploadPreviewFile } from './jobOutput';

jest.mock('@core/app/actions/message-caller', () => ({
  MessageLevel: { ERROR: 'error', LOADING: 'loading', SUCCESS: 'success' },
  openMessage: jest.fn(),
}));
jest.mock('@core/app/svgedit/currentFileManager', () => ({ getName: jest.fn(() => 'Beam job.beam') }));
jest.mock('@core/helpers/device-master', () => ({
  currentDevice: { control: {}, info: { uuid: 'first' } },
  ls: jest.fn(),
  uploadToDirectory: jest.fn(),
}));
jest.mock('@core/implementations/dialog', () => ({ writeFileDialog: jest.fn() }));

const device = { uuid: 'first' } as IDeviceInfo;
const blob = new Blob(['FCx0001']);

beforeEach(() => {
  jest.clearAllMocks();
});

test('the time suffix is only added for partial files and works on Windows', () => {
  expect(taskFilename()).toBe('Beam job.fc');
  jest.mocked(currentFileManager.getName).mockReturnValueOnce('part:1.FC');
  expect(taskFilename('1:23:45')).toBe('part_1-1-23-45.fc');
});

test('saving uses the original blob and the native FC file filter without a machine', async () => {
  await savePreviewFile(blob, 'part.fc');

  expect(dialog.writeFileDialog).toHaveBeenCalledWith(expect.any(Function), expect.any(String), 'part.fc', [
    { extensions: ['fc'], name: expect.any(String) },
  ]);
  expect((jest.mocked(dialog.writeFileDialog).mock.calls[0][0] as () => Blob)()).toBe(blob);
  expect(deviceMaster.ls).not.toHaveBeenCalled();
});

test('storage avoids existing files and directories without starting the job', async () => {
  jest.mocked(deviceMaster.ls).mockResolvedValueOnce({ directories: ['BEAM_JOB-2.fc'], files: ['beam_job.FC'] });

  await uploadPreviewFile(blob, taskFilename(), device, new AbortController().signal);

  expect(deviceMaster.ls).toHaveBeenCalledWith('SD');
  expect(deviceMaster.uploadToDirectory).toHaveBeenCalledTimes(1);
  expect(deviceMaster.uploadToDirectory).toHaveBeenCalledWith(blob, 'SD', 'Beam_job-3.fc');
});

test('a machine change, unreadable listing or cancellation prevents any upload', async () => {
  const controller = new AbortController();
  const upload = () => uploadPreviewFile(blob, taskFilename(), device, controller.signal);

  await uploadPreviewFile(blob, taskFilename(), { ...device, uuid: 'other' }, controller.signal);
  expect(deviceMaster.ls).not.toHaveBeenCalled();

  jest.mocked(deviceMaster.ls).mockRejectedValueOnce(new Error('missing storage'));
  await upload();
  jest.mocked(deviceMaster.ls).mockImplementationOnce(async () => {
    controller.abort();

    return { directories: [], files: [] };
  });
  await upload();
  await upload();
  expect(deviceMaster.ls).toHaveBeenCalledTimes(2);
  expect(deviceMaster.uploadToDirectory).not.toHaveBeenCalled();
});

test.each([
  ["Simon's.fc", 'Simon_s.fc'],
  ["'part'.fc", '_part_.fc'],
])('normalizes protocol quotes in %s before checking directory collisions', async (source, target) => {
  jest.mocked(deviceMaster.ls).mockResolvedValueOnce({ directories: [], files: [target] });
  await uploadPreviewFile(blob, source, device, new AbortController().signal);
  expect(deviceMaster.uploadToDirectory).toHaveBeenCalledWith(blob, 'SD', target.replace('.fc', '-2.fc'));
});
