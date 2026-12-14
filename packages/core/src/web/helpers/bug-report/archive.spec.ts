import { File as NodeFile } from 'node:buffer';
import { DecompressionStream } from 'node:stream/web';
import { TextDecoder, TextEncoder } from 'util';

import JSZip from 'jszip';

import type { Selection } from './firmware';

const mockPreferences = jest.fn();
const mockSelect = jest.fn();
const mockControl = jest.fn();
const mockDevices = jest.fn();
const mockDownload = jest.fn();
const mockSwift = jest.fn();
const mockCreate = jest.fn();
const mockWeb = jest.fn();
const mockHardware = jest.fn();

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: () => mockSelect(),
}));
jest.mock('@core/helpers/device-master', () => ({
  getAvailableDevices: () => mockDevices(),
  getLogControl: (uuid: string) => mockControl(uuid),
}));
jest.mock('@core/helpers/api/control', () => jest.fn((uuid: string) => mockCreate(uuid)));
jest.mock('@core/helpers/api/swiftray-client', () => ({
  swiftrayClient: { downloadLog: (...args: unknown[]) => mockSwift(...args), version: '1.5.2' },
}));
jest.mock('@core/helpers/i18n', () => ({ getActiveLang: () => 'zh-tw' }));
jest.mock('@core/helpers/getOS', () => ({ getOS: () => 'MacOS' }));
jest.mock('@core/helpers/is-web', () => () => mockWeb());
jest.mock('@core/implementations/os', () => ({
  arch: () => 'arm64',
  diagnostics: () => mockHardware(),
  networkInterfaces: () => ({
    en0: [
      { address: '192.0.2.1', internal: false, mac: 'hidden-mac' },
      { address: '127.0.0.1', internal: true },
    ],
  }),
  release: () => '23.4.0',
}));
jest.mock('@core/implementations/storage', () => ({ get: () => mockPreferences() }));

import { createArchive } from './archive';
import { collectFirmware, firmwareNames } from './firmware';
import { beginProgress, closeProgress, observeProgress } from './jobProgress';
import { cleanText } from './redact';
import { readReport } from './review';
import { recentOperations, startOperation } from './trace';

const selected = {
  alive: true,
  ipaddr: '192.0.2.33',
  model: 'fbb2',
  source: 'lan',
  st_id: 0,
  uuid: 'A',
  version: '6.0.0',
} as Selection;
const control = {
  addTask: async (run: () => Promise<unknown>) => run(),
  connect: jest.fn(),
  connection: { close: jest.fn() },
  downloadLog: mockDownload,
  getMode: () => '',
  isConnected: true,
  killSelf: jest.fn(),
};

const save = jest.fn(async (name: string, blob: Blob) => ({ bytes: blob.size, name, status: 'saved' as const }));

const fromBlob = (blob: Blob) =>
  new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = reject;
    reader.readAsArrayBuffer(blob);
  });

beforeAll(() => {
  Object.assign(global, { DecompressionStream, TextDecoder, TextEncoder });

  if (!Blob.prototype.text) {
    Blob.prototype.text = async function () {
      return new TextDecoder().decode(await fromBlob(this));
    };
  }
});

beforeEach(() => {
  jest.clearAllMocks();
  mockPreferences.mockReturnValue({ 'path-engine': 'swiftray' });
  mockDevices.mockReturnValue([]);
  mockCreate.mockReturnValue(control);
  control.connect.mockImplementation(async (signal: AbortSignal) => {
    signal.addEventListener('abort', () => control.connection.close(false), { once: true });
  });
  mockControl.mockReturnValue(control);
  mockSelect.mockReturnValue({ ...selected, plaintext_password: 'do-not-export', serial: 'hidden-serial' });
  mockWeb.mockReturnValue(false);
  mockHardware.mockResolvedValue({ cpu: 'Test CPU', totalMemoryBytes: 2048 });
  mockDownload.mockImplementation(async (name) => [name, new Blob(['token=not-for-export\nfirmware log'])]);
});

afterEach(() => {
  jest.useRealTimers();
});

it('packages a legacy text report, an allowlisted manifest and the eight menu logs', async () => {
  beginProgress('A', 'private-job-id', 1234);
  observeProgress('A', 'private-job-id', 'running', 'discovery', 0.917, 4234);

  const finish = startOperation('fluxghost', 'convert/fcode');

  finish('failed', new Error('failure /Users/alice/project'));
  finish('ok');

  const text =
    '======::devices::======\n[]\n======::storage::======\nbeambox-preference={"path-engine":"swiftray"}\n======::generic::======\n[]';
  const data = await fromBlob(await createArchive(text, jest.fn()));
  const archive = await JSZip.loadAsync(data);
  const reopened = await readReport(new NodeFile([new Uint8Array(data)], 'manual.zip') as unknown as File);

  expect(reopened.jobProgress?.samples).toEqual([{ at: 4234, percent: 91.7, source: 'discovery', status: 'running' }]);
  closeProgress('A', 'private-job-id');
  expect(reopened.device?.model).toBe('fbb2');
  expect(reopened.system.cpu).toBe('Test CPU');
  expect(reopened.events.at(-1)?.engine).toBe('fluxghost');
  expect(reopened.firmware.filter((file) => file.status === 'saved')).toHaveLength(8);
  expect(reopened.logs.get('firmware/fluxnetworkd.log')).toContain('firmware log');

  const manifest = await archive.file('manifest.json')!.async('string');
  const parsed = JSON.parse(manifest);

  expect(parsed).toMatchObject({
    app: { platform: 'desktop', swiftrayVersion: '1.5.2' },
    device: selected,
    engine: { preference: 'swiftray' },
    format: 'beam-studio-bug-report',
    system: { arch: 'arm64', cpu: 'Test CPU', ips: ['192.0.2.1'] },
    version: 2,
  });
  expect(parsed.engine.events.at(-1)).toMatchObject({ engine: 'fluxghost', status: 'failed' });
  expect(manifest).not.toMatch(/private-job-id|do-not-export|hidden-serial|hidden-mac|127\.0\.0\.1|alice/);
  expect(mockControl).toHaveBeenCalledWith('A');
  expect(parsed.firmware).toHaveLength(8);
  expect(await archive.file('bug_report.txt')!.async('string')).toEqual(text);
  for (const name of firmwareNames(selected.version)) {
    expect(await archive.file('firmware/' + name)!.async('string')).toBe('token=[hidden]\nfirmware log');
  }
});

it('omits job progress after history has been disabled or a different machine is selected', async () => {
  beginProgress('A', 'private-job-id', 5678);
  mockPreferences.mockReturnValueOnce({ work_manager_max_files: 0 });

  const manifest = async () => {
    const archive = await JSZip.loadAsync(await fromBlob(await createArchive('text', jest.fn())));

    return JSON.parse(await archive.file('manifest.json')!.async('string'));
  };

  expect((await manifest()).jobProgress).toBeUndefined();
  mockSelect.mockReturnValue({ ...selected, uuid: 'B' });
  expect((await manifest()).jobProgress).toBeUndefined();
  closeProgress('A', 'private-job-id');
});

it('omits hardware probes and machine access on web with no selected machine', async () => {
  mockWeb.mockReturnValue(true);
  mockSelect.mockReturnValue(null);

  const archive = await JSZip.loadAsync(await fromBlob(await createArchive('text', jest.fn())));
  const manifest = JSON.parse(await archive.file('manifest.json')!.async('string'));

  expect(manifest).toMatchObject({ app: { platform: 'web' }, device: null, firmware: [] });
  expect(mockControl).not.toHaveBeenCalled();
  expect(mockHardware).not.toHaveBeenCalled();
});

it('keeps an older player and other files when one fetch fails and the selector changes', async () => {
  mockDownload.mockImplementationOnce(async () => {
    mockControl.mockReturnValue({ ...control, downloadLog: jest.fn() });
    throw new Error('forbidden');
  });

  const logs = await collectFirmware({ ...selected, version: '3.2.0' }, save, jest.fn());

  expect(logs[0].status).toBe('failed');
  expect(logs[5].name).toBe('fluxplayerd.log');
  expect(mockDownload).toHaveBeenCalledTimes(8);
  expect(save).toHaveBeenCalledTimes(7);
});

it('opens and closes only a temporary connection for the chosen device', async () => {
  mockControl.mockReturnValue(undefined);
  await collectFirmware(selected, save, jest.fn());
  expect(mockCreate).toHaveBeenCalledWith('A');
  expect(control.connect).toHaveBeenCalled();
  expect(control.killSelf).not.toHaveBeenCalled();
  expect(control.connection.close).toHaveBeenCalledWith(false);
});

it('never borrows the foreground socket or its queue when it is connected', async () => {
  const interactive = { ...control, addTask: jest.fn(), downloadLog: jest.fn() };
  const progress = jest.fn();

  mockControl.mockReturnValue(interactive);
  await collectFirmware(selected, save, progress);
  expect(mockCreate).toHaveBeenCalledWith('A');
  expect(interactive.addTask).not.toHaveBeenCalled();
  expect(interactive.downloadLog).not.toHaveBeenCalled();
  expect(progress.mock.calls.map(([, percentage]) => percentage)).toEqual([0, 12.5, 25, 37.5, 50, 62.5, 75, 87.5]);
});

it.each([16, 32, -1, -10])('does not collect logs in active device state %i', async (state) => {
  const logs = await collectFirmware({ ...selected, st_id: state }, save, jest.fn());

  expect(logs.every(({ reason }) => reason === 'busy')).toBe(true);
  expect(mockCreate).not.toHaveBeenCalled();
  expect(mockSwift).not.toHaveBeenCalled();
});

it('stops if the originally selected device starts work halfway through collection', async () => {
  mockDownload.mockImplementationOnce(async () => {
    mockDevices.mockReturnValue([
      { ...selected, st_id: 16 },
      { ...selected, uuid: 'B' },
    ]);

    return ['ok', new Blob(['one'])];
  });

  const logs = await collectFirmware(selected, save, jest.fn());

  expect(logs[0].status).toBe('saved');
  expect(logs.slice(1).every(({ reason }) => reason === 'busy')).toBe(true);
  expect(mockDownload).toHaveBeenCalledTimes(1);
});

it('ignores a device with an occupied command queue', async () => {
  mockControl.mockReturnValue({ ...control, hasPendingTasks: true });

  const logs = await collectFirmware(selected, save, jest.fn());

  expect(logs.every(({ reason }) => reason === 'busy')).toBe(true);
  expect(mockCreate).not.toHaveBeenCalled();
});

it('targets the selected Swiftray port even if the shared connection has changed', async () => {
  mockControl.mockReturnValue(undefined);
  mockSwift.mockResolvedValue(new Blob(['data']));
  await collectFirmware({ ...selected, source: 'swiftray' }, save, jest.fn());
  expect(mockSwift).toHaveBeenCalledTimes(8);
  expect(mockSwift).toHaveBeenLastCalledWith('gradient_telnet_bridge.log', 'A', 10000);
  expect(mockCreate).not.toHaveBeenCalled();
});

it('does not interrupt busy devices or borrow another control', async () => {
  mockControl.mockReturnValue({ ...control, getMode: () => 'raw' });

  const logs = await collectFirmware(selected, save, jest.fn());

  expect(logs.every(({ reason }) => reason === 'busy')).toBe(true);
  expect(mockDownload).not.toHaveBeenCalled();
  expect(mockCreate).not.toHaveBeenCalled();
});

it('closes a pending private socket without sending a kick or reading logs', async () => {
  jest.useFakeTimers();

  control.connect.mockImplementationOnce(
    (signal: AbortSignal) =>
      new Promise<void>(() => {
        signal.addEventListener('abort', () => control.connection.close(false), { once: true });
      }),
  );
  mockControl.mockReturnValue(undefined);

  const pending = collectFirmware(selected, save, jest.fn());

  await jest.advanceTimersByTimeAsync(11000);
  expect((await pending)[0].reason).toBe('connection-unavailable');
  expect(control.connection.close).toHaveBeenCalledWith(false);
  expect(control.connection.close).toHaveBeenCalledTimes(1);
  expect(control.killSelf).not.toHaveBeenCalled();
  expect(mockDownload).not.toHaveBeenCalled();
});

it('terminates a stalled transfer and accounts for every missing log', async () => {
  jest.useFakeTimers();
  mockDownload.mockReturnValueOnce(new Promise(() => {}));

  const pending = collectFirmware(selected, save, jest.fn());

  await jest.advanceTimersByTimeAsync(12000);

  const logs = await pending;

  expect(logs).toHaveLength(8);
  expect(logs[0]).toMatchObject({ reason: 'timeout', status: 'failed' });
  expect(logs[7].status).toBe('skipped');
  expect(mockDownload).toHaveBeenCalledTimes(1);
  expect(control.killSelf).not.toHaveBeenCalled();
});

it('bounds observation history and preserves snapshots of unfinished work', () => {
  for (let i = 0; i < 32; i += 1) startOperation('wasm', 'divide')('ok');

  const finish = startOperation('swiftray', 'upload');
  const snapshot = recentOperations();

  finish('cancelled');
  expect(snapshot).toHaveLength(30);
  expect(snapshot.at(-1)?.status).toBe('pending');
  expect(recentOperations().at(-1)?.status).toBe('cancelled');
});

it('scrubs common credential forms in raw logs', () => {
  expect(
    cleanText(
      'Authorization: Bearer xyz\npassword=xyz\n{"plaintext_password":"xyz"}\n-----BEGIN PRIVATE KEY-----\nxyz\n-----END PRIVATE KEY-----',
    ),
  ).not.toContain('xyz');
});
