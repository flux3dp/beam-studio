import { act, renderHook } from '@testing-library/react';

import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { DISCOVER_TIMEOUT, SWIFTRAY_TIMEOUT, useBeamGoConnectionTest } from './useBeamGoConnectionTest';

let mockListener: (devices: IDeviceInfo[]) => void;
const mockUnregister = jest.fn();

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: {
    register: (_id: string, listener: (devices: IDeviceInfo[]) => void) => {
      mockListener = listener;

      return mockUnregister;
    },
  },
}));

const mockSwiftray = { readyState: WebSocket.OPEN };

jest.mock('@core/helpers/api/swiftray-client', () => ({
  swiftrayClient: {
    get readyState() {
      return mockSwiftray.readyState;
    },
  },
}));

const mockSelect = jest.fn();

jest.mock('@core/helpers/device-master', () => ({ select: (...args: unknown[]) => mockSelect(...args) }));

const beamGo = {
  model: 'fbg1',
  name: 'BeamGo-1',
  source: 'swiftray',
  uuid: 'beamgo',
  version: 'V2.0.79',
} as IDeviceInfo;

/** Advances fake time one second at a time so each awaited sleep resolves. */
const tick = async (seconds: number) => {
  for (let i = 0; i < seconds; i += 1) {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000);
    });
  }
};

describe('useBeamGoConnectionTest', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockSwiftray.readyState = WebSocket.OPEN;
    mockSelect.mockResolvedValue({ success: true });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('completes once Swiftray lists a BeamGo and select succeeds', async () => {
    const { result } = renderHook(() => useBeamGoConnectionTest());

    await tick(1);
    expect(result.current.test).toEqual({ countDown: DISCOVER_TIMEOUT - 1, step: 'discover' });

    // A Promark or a Wi-Fi machine is not a BeamGo
    act(() => mockListener([{ model: 'fpm1', source: 'swiftray', uuid: 'promark' } as IDeviceInfo, beamGo]));
    await tick(1);

    expect(mockSelect).toHaveBeenCalledWith(beamGo, { silent: true });
    expect(result.current.test).toEqual({ device: beamGo, step: 'completed' });
  });

  test('A: fails when Swiftray never becomes reachable', async () => {
    mockSwiftray.readyState = WebSocket.CLOSED;

    const { result } = renderHook(() => useBeamGoConnectionTest());

    await tick(SWIFTRAY_TIMEOUT - 1);
    expect(result.current.test).toEqual({ step: 'swiftray' });
    await tick(1);
    expect(result.current.test).toEqual({ failure: 'swiftray', step: 'failed' });
    expect(mockSelect).not.toHaveBeenCalled();
  });

  test('waits for a CONNECTING socket instead of getting stuck', async () => {
    mockSwiftray.readyState = WebSocket.CONNECTING;

    const { result } = renderHook(() => useBeamGoConnectionTest());

    await tick(2);
    mockSwiftray.readyState = WebSocket.OPEN;
    act(() => mockListener([beamGo]));
    await tick(1);
    expect(result.current.test).toEqual({ device: beamGo, step: 'completed' });
  });

  test('B: fails when no BeamGo is listed in time', async () => {
    const { result } = renderHook(() => useBeamGoConnectionTest());

    await tick(DISCOVER_TIMEOUT);
    expect(result.current.test).toEqual({ failure: 'not-found', step: 'failed' });
    expect(mockSelect).not.toHaveBeenCalled();
  });

  test('C: fails when the BeamGo is listed but select fails, and retry can still complete', async () => {
    mockSelect.mockResolvedValueOnce({ error: 'DISCONNECTED', success: false });

    const { result } = renderHook(() => useBeamGoConnectionTest());

    act(() => mockListener([beamGo]));
    await tick(1);
    expect(result.current.test).toEqual({ device: beamGo, failure: 'connect', step: 'failed' });

    await act(async () => {
      result.current.start();
    });
    await tick(1);
    expect(result.current.test).toEqual({ device: beamGo, step: 'completed' });
  });

  test('stops updating after unmount', async () => {
    const { unmount } = renderHook(() => useBeamGoConnectionTest());

    unmount();
    expect(mockUnregister).toHaveBeenCalled();
    act(() => mockListener([beamGo]));
    await tick(DISCOVER_TIMEOUT);
    expect(mockSelect).not.toHaveBeenCalled();
  });
});
