jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn() }));
jest.mock('@core/app/actions/message-caller', () => ({ MessageLevel: {}, openMessage: jest.fn() }));
jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({ getSelectedDevice: jest.fn() }));
jest.mock('@core/app/svgedit/workarea', () => ({}));
jest.mock('@core/helpers/device-master', () => ({}));
jest.mock('@core/helpers/logger', () => () => ({ append: jest.fn() }));
jest.mock('@core/helpers/is-web', () => () => false);
jest.mock('@core/helpers/is-dev', () => () => false);
jest.mock('@core/helpers/layer/layer-config-helper', () => ({}));
jest.mock('@core/helpers/version-checker', () => () => ({ meetRequirement: () => true }));

import { SwiftrayClient, swiftrayClient } from './swiftray-client';

describe('Swiftray device routes', () => {
  afterEach(() => jest.restoreAllMocks());

  test('keeps BeamGo and Promark routes and widths independent', async () => {
    const action = jest.spyOn(swiftrayClient, 'action').mockResolvedValue({ success: true });
    const beamgo = swiftrayClient.forDevice('beamgo/A');
    const promark = swiftrayClient.forDevice('promark-uuid');

    await beamgo.startFraming({
      framingPower: 30,
      points: [
        [1, 1],
        [2, 2],
      ],
      rotaryInfo: null,
    });
    await promark.startFraming({
      points: [
        [1, 1],
        [2, 2],
      ],
      rotaryInfo: null,
    });
    await beamgo.pauseTask();
    expect(action.mock.calls[0]).toEqual([
      '/devices/beamgo/A',
      'startFraming',
      expect.objectContaining({ framingPower: 30, width: 90 }),
    ]);
    expect(action.mock.calls[1]).toEqual([
      '/devices/promark-uuid',
      'startFraming',
      expect.objectContaining({ width: 150 }),
    ]);
    expect(action.mock.calls[2]).toEqual(['/devices/beamgo/A', 'pause', undefined]);
    expect(beamgo).toBeInstanceOf(SwiftrayClient);
  });

  test('a BeamGo start names the upload this client sent', async () => {
    const action = jest.spyOn(swiftrayClient, 'action').mockResolvedValue({ jobId: 7, success: true });
    const tab = swiftrayClient.forDevice('beamgo/A');

    await tab.upload({ text: async () => 'G1X100' } as Blob);
    await tab.startTask();
    await swiftrayClient.forDevice('beamgo/A').startTask();

    expect(action.mock.calls[1][2]).toMatchObject({ jobId: 7 });
    // a client that uploaded nothing names none, and Swiftray lets it rerun what is there
    expect((action.mock.calls[2][2] as { jobId?: number }).jobId).toBeUndefined();
  });

  test('surfaces BeamGo start refusals while keeping Promark responses compatible', async () => {
    jest.spyOn(swiftrayClient, 'action').mockResolvedValue({ error: 'HARDWARE_ERROR,DOOR_OPENED', success: false });
    await expect(swiftrayClient.forDevice('beamgo/A').startTask()).rejects.toMatchObject({
      error: ['HARDWARE_ERROR', 'DOOR_OPENED'],
    });
    await expect(swiftrayClient.forDevice('promark-uuid').startTask()).resolves.toMatchObject({ success: false });
  });

  test('invalid uploads fail once instead of falling back to a second upload', async () => {
    const action = jest.spyOn(swiftrayClient, 'action').mockResolvedValue({ error: 'OUT_OF_BOUNDS', success: false });
    const blob = { text: async () => 'G1X100' } as Blob;

    await expect(swiftrayClient.forDevice('beamgo/A').upload(blob)).rejects.toThrow('OUT_OF_BOUNDS');
    expect(action).toHaveBeenCalledTimes(1);
  });

  test('reports a removed BeamGo as disconnected instead of leaving the Monitor running', async () => {
    jest.spyOn(swiftrayClient, 'action').mockResolvedValue({ error: 'DISCONNECTED', success: false });
    await expect(swiftrayClient.forDevice('beamgo/A').getDeviceStatus()).resolves.toMatchObject({
      disconnection: 1,
      st_id: 128,
    });
  });
});

describe('Swiftray conversion results', () => {
  const options = { isPromark: false, model: 'fbm1' } as const;
  const listeners = { onError: jest.fn(), onFinished: jest.fn(), onProgressing: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(swiftrayClient, 'action').mockResolvedValue({ success: true, timeCost: 12 });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each(['gcode', 'fcode'] as const)('rejects a successful reply with missing %s data', async (type) => {
    await expect(swiftrayClient.convert(type, listeners, options)).resolves.toMatchObject({ success: false });
    expect(listeners.onError).toHaveBeenCalledTimes(1);
    expect(listeners.onFinished).not.toHaveBeenCalled();
  });

  it('accepts a timing-only preview without constructing a blob containing undefined', async () => {
    await expect(swiftrayClient.convert('preview', listeners, options)).resolves.toMatchObject({ success: true });
    expect(listeners.onFinished).toHaveBeenCalledWith(expect.objectContaining({ size: 0 }), 12, {});
    expect(listeners.onError).not.toHaveBeenCalled();
  });

  it.each(['preview', 'fcode'] as const)('requires a valid time for %s and accepts zero', async (type) => {
    const result = { fcode: 'Zg==', success: true };

    for (const timeCost of [undefined, null, -1, Number.NaN]) {
      jest.mocked(swiftrayClient.action).mockResolvedValueOnce({ ...result, timeCost });
      await expect(swiftrayClient.convert(type, listeners, options)).resolves.toMatchObject({ success: false });
      expect(listeners.onError).toHaveBeenLastCalledWith('Invalid task time');
      expect(listeners.onFinished).not.toHaveBeenCalled();
    }

    jest.mocked(swiftrayClient.action).mockResolvedValueOnce({ ...result, timeCost: 0 });
    await expect(swiftrayClient.convert(type, listeners, options)).resolves.toMatchObject({ success: true });
    expect(listeners.onFinished).toHaveBeenCalledWith(expect.any(Blob), 0, {});
  });

  it.each([options, { isPromark: true, model: 'fpm1' } as const])(
    'accepts untimed GCode for $model',
    async (device) => {
      jest.mocked(swiftrayClient.action).mockResolvedValueOnce({ gcode: 'G1 X1', success: true });
      await expect(swiftrayClient.convert('gcode', listeners, device)).resolves.toMatchObject({ success: true });
      expect(listeners.onFinished).toHaveBeenCalledWith(expect.objectContaining({ size: 5 }), 0, {});
      expect(listeners.onError).not.toHaveBeenCalled();
    },
  );
});
