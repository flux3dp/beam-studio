import { Blob as NodeBlob } from 'node:buffer';

import { discoverManager } from '@core/helpers/api/discover';
import backgroundTasks from '@core/helpers/device/background';
import deviceMaster from '@core/helpers/device-master';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { canOfferPanelTest } from './canOfferPanelTest';
import { checkPanelFrame } from './checkPanelFrame';

jest.mock('@core/helpers/api/discover', () => ({ discoverManager: { getLatestDeviceInfo: jest.fn() } }));
jest.mock('@core/helpers/device/background', () => ({ list: jest.fn(() => []) }));
jest.mock('@core/helpers/device-master', () => ({}));

const device = {
  alive: true,
  ipaddr: '192.168.1.19',
  model: 'ado1',
  serial: 'test',
  source: 'lan',
  st_id: 0,
  uuid: 'abc',
} as IDeviceInfo;
const original = { Blob, createImageBitmap: global.createImageBitmap, WebSocket };
const latest = discoverManager.getLatestDeviceInfo as jest.Mock;
const socket = {
  close: jest.fn(),
  onmessage: jest.fn(),
  onopen: jest.fn(),
  send: jest.fn(),
};

describe('BeamOS camera check', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    latest.mockReturnValue({ ...device, lastAlive: Date.now() });
    deviceMaster.currentDevice = {
      control: { getMode: () => '', isConnected: true },
      info: device,
    } as typeof deviceMaster.currentDevice;
    Object.assign(global, { Blob: NodeBlob, createImageBitmap: jest.fn(), WebSocket: jest.fn(() => socket) });
  });

  afterEach(() => {
    Object.assign(global, original);
    jest.useRealTimers();
  });

  test('reads one split JPEG over the panel endpoint and discards the decoded image', async () => {
    const image = { close: jest.fn(), height: 100, width: 100 };

    (global.createImageBitmap as jest.Mock).mockResolvedValue(image);

    const result = checkPanelFrame(device, new AbortController().signal);

    expect(WebSocket).toHaveBeenCalledWith('ws://192.168.1.19:8080/camera');
    socket.onopen();
    expect(socket.send.mock.calls).toEqual([[new Uint8Array([3, 0, 102])]]);
    socket.onmessage({ data: new Uint8Array([4, 0, 0, 0, 255]).buffer });
    socket.onmessage({ data: new Uint8Array([216, 255, 217]).buffer });
    await expect(result).resolves.toBe('received');
    expect(image.close).toHaveBeenCalledTimes(1);
    expect(socket.close).toHaveBeenCalled();
  });

  test.each([
    { model: 'fpm1' },
    { model: 'fbb1b' },
    { source: 'h2h' },
    { password: true },
    { ipaddr: '127.0.0.1' },
    { ipaddr: '8.8.8.8' },
    { ipaddr: '192.168.1.1@attacker' },
    { ipaddr: '192.168.1.1\n' },
  ])('excludes %o', (patch) => {
    expect(canOfferPanelTest({ ...device, ...patch } as IDeviceInfo)).toBe(false);
  });

  test('refuses stale, changed or busy devices, a concurrent camera and background jobs', async () => {
    const check = () => checkPanelFrame(device, new AbortController().signal);

    for (const patch of [{ st_id: 16 }, { serial: 'new' }, { lastAlive: 1 }, { ipaddr: '192.168.1.8' }]) {
      latest.mockReturnValueOnce({ ...device, lastAlive: Date.now(), ...patch });
      await expect(check()).resolves.toBe('inconclusive');
    }

    (backgroundTasks.list as jest.Mock).mockReturnValueOnce([{ busy: true }]);
    await expect(check()).resolves.toBe('inconclusive');
    Object.assign(deviceMaster.currentDevice!, { camera: {} });
    await expect(check()).resolves.toBe('inconclusive');
    expect(WebSocket).not.toHaveBeenCalled();
  });

  test('rechecks identity before sending', async () => {
    const result = checkPanelFrame(device, new AbortController().signal);

    latest.mockReturnValue(null);
    socket.onopen();
    await expect(result).resolves.toBe('inconclusive');
    expect(socket.send).not.toHaveBeenCalled();
  });

  test('blocks a pending task even after the control has cleared raw mode', async () => {
    const result = checkPanelFrame(device, new AbortController().signal);

    Object.assign(deviceMaster.currentDevice!.control!, { hasPendingTasks: true });
    socket.onopen();
    await expect(result).resolves.toBe('inconclusive');
    expect(socket.send).not.toHaveBeenCalled();
    await expect(checkPanelFrame(device, new AbortController().signal)).resolves.toBe('inconclusive');
    expect(WebSocket).toHaveBeenCalledTimes(1);
  });

  test.each([[1], [0, 0, 0, 0], [1, 0, 0, 1], [4, 0, 0, 0, 255, 216, 255, 217, 1]])(
    'rejects malformed responses',
    async (...bytes) => {
      const result = checkPanelFrame(device, new AbortController().signal);

      socket.onopen();
      socket.onmessage({ data: new Uint8Array(bytes).buffer });
      await expect(result).resolves.toBe('inconclusive');
      expect(global.createImageBitmap).not.toHaveBeenCalled();
    },
  );

  test('cancels without a send, blocks parallel requests and times out a missing response', async () => {
    jest.useFakeTimers();

    const controller = new AbortController();
    const first = checkPanelFrame(device, controller.signal);

    await expect(checkPanelFrame(device, controller.signal)).resolves.toBe('inconclusive');
    controller.abort();
    await expect(first).resolves.toBe('cancelled');
    expect(socket.send).not.toHaveBeenCalled();

    const next = checkPanelFrame(device, new AbortController().signal);

    jest.advanceTimersByTime(10001);
    await expect(next).resolves.toBe('inconclusive');
    expect(socket.close).toHaveBeenCalledTimes(2);
  });
});
