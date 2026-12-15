import { MiscEvents } from '@core/app/constants/ipcEvents';
import communicator from '@core/implementations/communicator';

import { DiscoverManager } from './discover';
import { swiftrayClient } from './swiftray-client';

jest.mock('@core/helpers/logger', () => () => ({ append: jest.fn(), clear: jest.fn() }));
jest.mock('@core/helpers/sentry-helper', () => ({}));
jest.mock('@core/helpers/smart-upnp', () => ({}));
jest.mock('@core/helpers/websocket', () => ({}));
jest.mock('@core/helpers/is-web', () => () => false);
jest.mock('./swiftray-client', () => ({ swiftrayClient: { listDevices: jest.fn() } }));

class TestDiscover extends DiscoverManager {
  start() {
    this.startIntervals();
  }
}

test('the main process is told about one Swiftray device leaving while another stays', async () => {
  jest.useFakeTimers();

  const beamGo = { model: 'fbg1', name: 'BeamGo', source: 'swiftray', uuid: 'beamgo-one' };
  const promark = { model: 'fpm1', name: 'Promark', source: 'swiftray', uuid: 'bsl' };

  jest
    .mocked(swiftrayClient.listDevices)
    .mockResolvedValueOnce({ devices: [beamGo, promark], success: true } as any)
    .mockResolvedValue({ devices: [promark], success: true } as any);

  try {
    new TestDiscover().start();
    await jest.advanceTimersByTimeAsync(30000);

    expect(communicator.send).toHaveBeenCalledWith(
      MiscEvents.DeviceUpdated,
      expect.objectContaining({ alive: false, uuid: beamGo.uuid }),
    );
    expect(communicator.send).not.toHaveBeenCalledWith(
      MiscEvents.DeviceUpdated,
      expect.objectContaining({ alive: false, uuid: promark.uuid }),
    );
  } finally {
    jest.clearAllTimers();
    jest.useRealTimers();
  }
});
