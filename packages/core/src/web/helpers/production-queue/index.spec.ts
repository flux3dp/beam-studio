import Control from '@core/helpers/api/control';
import { checkBlockedSerial } from '@core/helpers/device/checkBlockedSerial';
import deviceMaster from '@core/helpers/device-master';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { createProductionQueue } from './index';

jest.mock('@core/helpers/device/checkBlockedSerial', () => ({ checkBlockedSerial: jest.fn(async () => true) }));
jest.mock('@core/helpers/rsa-key', () => ({}));
jest.mock('@core/helpers/websocket', () => ({}));
jest.mock('@core/helpers/device-master', () => ({ goFromFile: jest.fn() }));
jest.mock('@core/helpers/i18n', () => ({ lang: { production_queue: { folder: 'Job Queue' } } }));
jest.mock('@core/helpers/version-checker', () => () => ({ meetRequirement: () => true }));
jest.mock('@core/helpers/maintenance/runTracker', () => ({ beginRun: jest.fn() }));
jest.mock('@core/helpers/device/jobRunInfo', () => ({ setJobRunInfo: jest.fn() }));

const mockAccept = jest.fn();
const mockFail = jest.fn();

jest.mock('@core/helpers/job-history/dashboardCapture', () => ({
  stageMachineFileStart: async () => ({ accept: mockAccept, fail: mockFail }),
}));

const device = { model: 'fbm2', serial: 's', uuid: 'u' } as IDeviceInfo;
const job = { completed: false, fileName: '一_Canvas.fc' };
const file = new Blob(['123']);

const setup = (entries = { directories: [] as string[], files: [job.fileName] }) => {
  const root = { directories: ['Job_Queue'], files: [] as string[] };
  const control = {
    addTask: (action: () => Promise<unknown>) => action(),
    connection: {},
    deleteFile: jest.fn().mockResolvedValue({ status: 'ok' }),
    fileInfo: jest.fn().mockResolvedValue([job.fileName, { TIME_COST: '21' }]),
    getMode: () => '',
    isConnected: true,
    ls: jest.fn(async (path: string) => (path === 'SD' ? root : entries)),
    mkdir: jest.fn(),
    quit: jest.fn(),
    report: jest.fn().mockResolvedValue({ device_status: { st_id: 0 } }),
    rmdir: jest.fn(),
    setOriginX: jest.fn(),
    setOriginY: jest.fn(),
    uploadFCode: jest.fn(),
  };

  deviceMaster.currentDevice = { control, info: device } as unknown as typeof deviceMaster.currentDevice;
  jest.mocked(deviceMaster.goFromFile).mockImplementation(async (_path, _name, _current, beforeSelect) => {
    await beforeSelect?.();

    return { status: 'ok' };
  });

  return { control, queue: createProductionQueue(device), root };
};

beforeEach(() => jest.clearAllMocks());

it('quotes the entire upload path and sends the payload only after continue', async () => {
  const control = new Control('test');
  const send = jest.fn();

  Object.assign(control, { ws: { send } });

  const upload = control.uploadFCode(file, 'SD/Job_Queue/一_Canvas.fc');

  expect(send).toHaveBeenCalledWith('upload application/fcode 3 "SD/Job_Queue/一_Canvas.fc"');
  expect(send).toHaveBeenCalledTimes(1);
  control.emit('command-message', { status: 'continue' });
  expect(send.mock.calls[1][0]).toBeInstanceOf(Blob);
  control.emit('command-message', { status: 'ok' });
  await upload;
});

it('creates only on upload, uses underscores, and skips case-insensitive collisions and orphan markers', async () => {
  const { control, queue, root } = setup({ directories: ['A_B_C_(2).fc.done'], files: ['a_b_c.fc'] });

  root.directories = [];
  await expect(queue.list()).resolves.toEqual([]);
  expect(control.mkdir).not.toHaveBeenCalled();
  await expect(queue.upload(file, 'A/B', 'C')).resolves.toBe('A_B_C_(3).fc');
  expect(control.mkdir).toHaveBeenCalledWith('SD/Job_Queue');
  expect(control.uploadFCode).toHaveBeenCalledWith(file, 'SD/Job_Queue/A_B_C_(3).fc');
  expect(deviceMaster.goFromFile).not.toHaveBeenCalled();
});

it('lists valid jobs only and obtains the preview and time from machine metadata', async () => {
  const { control, queue } = setup({ directories: [], files: [job.fileName, '../other.fc', 'file.txt'] });

  await expect(queue.list()).resolves.toEqual([job]);
  control.fileInfo.mockResolvedValue([job.fileName, {}, file, { TIME_COST: '42' }]);
  await expect(queue.details(job)).resolves.toEqual({ duration: 42, incompatible: false, thumbnail: file });
});

it('retains the FC until explicit removal, then removes its empty marker', async () => {
  const entries = { directories: [] as string[], files: [job.fileName] };
  const { control, queue } = setup(entries);

  await queue.complete(job);
  expect(control.mkdir).toHaveBeenCalledWith('SD/Job_Queue/一_Canvas.fc.done');
  expect(control.deleteFile).not.toHaveBeenCalled();
  entries.directories.push('一_Canvas.fc.done');
  await expect(queue.remove(job)).rejects.toThrow();
  await expect(queue.start(job)).rejects.toThrow();
  expect(control.deleteFile).not.toHaveBeenCalled();

  const [done] = await queue.list();

  expect(done.completed).toBe(true);
  await queue.remove(done);
  expect(control.deleteFile).toHaveBeenCalledWith('"SD/Job_Queue/一_Canvas.fc"');
  expect(control.rmdir).toHaveBeenCalledWith('SD/Job_Queue/一_Canvas.fc.done');
});

it('rejects absent files, traversal, and an in-flight machine change', async () => {
  const { control, queue } = setup();

  for (const fileName of ['absent.fc', '../other.fc']) {
    await expect(queue.remove({ ...job, fileName })).rejects.toThrow();
  }

  control.ls.mockImplementationOnce(async () => {
    control.connection = {};

    return { directories: ['Job_Queue'], files: [] };
  });
  await expect(queue.remove(job)).rejects.toThrow();
  expect(control.deleteFile).not.toHaveBeenCalled();
});

it('records only a confirmed idle start', async () => {
  const { control, queue } = setup();

  control.report.mockResolvedValueOnce({ device_status: { st_id: 16 } });
  await expect(queue.start(job)).rejects.toThrow();
  expect(mockFail).toHaveBeenCalledTimes(1);
  expect(control.setOriginX).not.toHaveBeenCalled();
  await queue.start(job);
  expect(control.setOriginY).toHaveBeenCalledWith(0);
  expect(mockAccept).toHaveBeenCalledTimes(1);
});

it('does not send bytes after cancellation during a folder lookup', async () => {
  const { control } = setup();
  let current = true;
  const queue = createProductionQueue(device, () => current);

  control.ls.mockImplementationOnce(async () => {
    current = false;

    return { directories: ['Job_Queue'], files: [] };
  });
  await expect(queue.upload(file, 'A', 'B')).rejects.toThrow();
  expect(control.uploadFCode).not.toHaveBeenCalled();
});

it('rejects a second simultaneous write to the same machine', async () => {
  const { control, queue } = setup();

  await Promise.all([
    expect(queue.upload(file, 'A', 'B')).resolves.toBe('A_B.fc'),
    expect(queue.upload(file, 'A', 'B')).rejects.toThrow('Queue busy'),
  ]);
  expect(control.uploadFCode).toHaveBeenCalledTimes(1);
});

it('blocks an incompatible file before selecting it', async () => {
  const { control, queue } = setup();

  control.fileInfo.mockResolvedValue([job.fileName, { VERSION: '1' }]);
  await expect(queue.start(job)).rejects.toThrow('Incompatible file');
  expect(deviceMaster.goFromFile).not.toHaveBeenCalled();
});

it('clears the upload progress handler on machine refusal', async () => {
  const control = new Control('test');
  const progress = jest.fn();

  Object.assign(control, { ws: { send: jest.fn() } });
  control.setProgressListener(progress);

  const upload = control.uploadFCode(file, 'SD/Job_Queue/test.fc');

  control.emit('command-message', { sent: 2, status: 'uploading' });
  control.emit('command-error', { status: 'error' });
  await expect(upload).rejects.toMatchObject({ status: 'error' });
  control.emit('command-progress', { step: 3, total: 3 });
  expect(progress).toHaveBeenCalledTimes(1);
});

it('rejects a disconnected upload and retires a silent transfer before the next command', async () => {
  jest.useFakeTimers();

  try {
    const control = new Control('test');
    const close = jest.fn();

    Object.assign(control, { ws: { close, send: jest.fn() } });

    const upload = control.uploadFCode(file, 'SD/Job_Queue/test.fc');

    control.emit('close', 'disconnected');
    await expect(upload).rejects.toBe('disconnected');

    const timeout = control.uploadFCode(file, 'SD/Job_Queue/test.fc');

    jest.advanceTimersByTime(60000);
    await expect(timeout).rejects.toMatchObject({ error: 'TIMEOUT' });
    expect(close).toHaveBeenCalledTimes(1);
    await expect(control.addTask(control.report)).rejects.toMatchObject({ error: 'TIMEOUT' });
  } finally {
    jest.useRealTimers();
  }
});

it('checks the serial before a start and does not select a blocked machine file', async () => {
  const { queue } = setup();

  jest.mocked(checkBlockedSerial).mockResolvedValueOnce(false);
  await expect(queue.start(job)).rejects.toThrow();
  expect(deviceMaster.goFromFile).not.toHaveBeenCalled();
});

it('verifies idle again after dismissing a completed run for the next confirmed start', async () => {
  const { control, queue } = setup();

  control.report
    .mockResolvedValueOnce({ device_status: { st_id: 64 } })
    .mockResolvedValueOnce({ device_status: { st_id: 16 } });
  await expect(queue.start(job)).rejects.toThrow('Machine busy');
  expect(control.quit).toHaveBeenCalledTimes(1);
  expect(control.setOriginX).not.toHaveBeenCalled();
});

it('preserves ordinary long names and leaves room for completion on a UTF-8 filesystem', async () => {
  const { queue } = setup();
  const title = 'Finished pieces for the holiday market';

  expect(await queue.upload(file, title, 'Cards')).toBe('Finished_pieces_for_the_holiday_market_Cards.fc');

  const name = await queue.upload(file, '盒'.repeat(150), '🎁'.repeat(150));

  expect(Buffer.byteLength(name + '.done')).toBeLessThanOrEqual(255);
  expect(name).toMatch(/^盒+_🎁+\.fc$/u);
});

it('uses the on-device name verbatim for a spaced project and canvas', async () => {
  const { control, queue } = setup();

  await expect(queue.upload(file, '日光 咖啡', '杯墊 01')).resolves.toBe('日光_咖啡_杯墊_01.fc');
  expect(control.uploadFCode).toHaveBeenCalledWith(file, 'SD/Job_Queue/日光_咖啡_杯墊_01.fc');
});
