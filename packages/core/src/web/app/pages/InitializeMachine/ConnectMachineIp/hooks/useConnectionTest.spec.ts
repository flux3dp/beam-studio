import { act, renderHook } from '@testing-library/react';

import { TestState } from '@core/app/constants/connection-test';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
}));

jest.mock('@core/app/actions/beambox/menuDeviceActions', () => ({}));

let mockDiscoverCallback: (devices: IDeviceInfo[]) => void = () => {};
const mockUnregister = jest.fn();
const mockPoke = jest.fn();

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: {
    poke: (...args: any[]) => mockPoke(...args),
    register: (_id: string, callback: (devices: IDeviceInfo[]) => void) => {
      mockDiscoverCallback = callback;

      return mockUnregister;
    },
  },
}));

jest.mock('@core/helpers/api/swiftray-client', () => ({ swiftrayClient: { readyState: 1 } }));

const mockCloseProbe = jest.fn();
let mockProbeReport: (device: IDeviceInfo) => void = () => {};
const mockProbeMachine = jest.fn((_ip: string, onDevice: (device: IDeviceInfo) => void) => {
  mockProbeReport = onDevice;

  return mockCloseProbe;
});

jest.mock(
  '@core/helpers/api/probeMachine',
  () => (ip: string, onDevice: (device: IDeviceInfo) => void) => mockProbeMachine(ip, onDevice),
);

jest.mock('@core/helpers/check-rpi-ip', () => () => Promise.resolve(null));

const mockCheckSoftwareForAdor = jest.fn();

jest.mock(
  '@core/helpers/check-software',
  () =>
    (...args: any[]) =>
      mockCheckSoftwareForAdor(...args),
);

const mockCheckCamera = jest.fn();

jest.mock(
  '@core/helpers/device/check-camera',
  () =>
    (...args: any[]) =>
      mockCheckCamera(...args),
);

jest.mock('@core/helpers/device-master', () => ({ select: jest.fn().mockResolvedValue({ success: true }) }));

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

jest.mock('@core/helpers/version-checker', () => () => ({ meetRequirement: () => true }));

const mockCheckIPExist = jest.fn();

jest.mock('@core/implementations/network', () => ({
  checkIPExist: (...args: any[]) => mockCheckIPExist(...args),
}));

const mockCompleteSetup = jest.fn();
const mockIsFirstRun = jest.fn();

jest.mock('@core/app/pages/InitializeMachine/utils/exitSetup', () => ({
  completeSetup: (...args: any[]) => mockCompleteSetup(...args),
  isFirstRun: () => mockIsFirstRun(),
}));

const mockFinishWithDevice = jest.fn();

jest.mock('../utils/finishWithDevice', () => ({
  finishWithDevice: (...args: any[]) => mockFinishWithDevice(...args),
}));

import { useInitializeMachineStore } from '../../store';
import { CAMERA_SLOW_HINT_DELAY, MACHINE_CONNECTION_TIMEOUT } from '../constants';

import { useConnectionTest } from './useConnectionTest';

const ip = '192.168.1.23';
const device = { ipaddr: ip, model: 'fbb2', name: 'My Beambox II', uuid: 'uuid', version: '6.0.14' } as IDeviceInfo;

const renderTest = (ipValue = ip) => renderHook(() => useConnectionTest('fbb2', false, ipValue, jest.fn()));

const startTest = async (result: ReturnType<typeof renderTest>['result']) => {
  await act(async () => {
    result.current.handleStartTest();
  });
};

const advance = async (seconds: number) => {
  await act(async () => {
    jest.advanceTimersByTime(seconds * 1000);
  });
};

describe('test useConnectionTest', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    localStorage.clear();
    mockIsWeb.mockReturnValue(false);
    mockIsFirstRun.mockReturnValue(true);
    mockCheckIPExist.mockResolvedValue({ isExisting: true });
    mockCheckSoftwareForAdor.mockReturnValue(true);
    mockCheckCamera.mockResolvedValue({ success: true });
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('reports a malformed address without testing anything', async () => {
    const { result } = renderTest('192.168.1');

    await startTest(result);

    expect(result.current.state.testState).toBe(TestState.IP_FORMAT_ERROR);
    expect(mockCheckIPExist).not.toHaveBeenCalled();
  });

  test('stops at an address that does not answer', async () => {
    mockIsWeb.mockReturnValue(true);
    mockCheckIPExist.mockResolvedValue({ isExisting: false });

    const { result } = renderTest();

    await startTest(result);

    expect(result.current.state.testState).toBe(TestState.IP_UNREACHABLE);
    expect(mockPoke).not.toHaveBeenCalled();
    expect(localStorage.getItem('host')).toBeNull();
  });

  test('finds the machine, then checks the camera', async () => {
    const { result } = renderTest();

    await startTest(result);
    expect(result.current.state.testState).toBe(TestState.CONNECTION_TESTING);
    expect(result.current.state.countDownDisplay).toBe(MACHINE_CONNECTION_TIMEOUT);
    expect(mockPoke).toHaveBeenCalledWith(ip);
    // Desktop talks to its own backend: the stored host is a web-only setting
    expect(localStorage.getItem('host')).toBeNull();

    await advance(2);
    expect(result.current.state.countDownDisplay).toBe(MACHINE_CONNECTION_TIMEOUT - 2);

    mockDiscoverCallback([device]);
    await advance(1);

    expect(result.current.state.device).toBe(device);
    expect(mockCheckCamera).toHaveBeenCalledWith(device, { showProgress: false });
    expect(result.current.state.testState).toBe(TestState.TEST_COMPLETED);
  });

  test('with an expected machine, another one answering at the same address does not complete the test', async () => {
    const { result } = renderHook(() => useConnectionTest('fbb2', false, ip, jest.fn(), { expectedUuid: 'uuid' }));

    await startTest(result);
    mockDiscoverCallback([{ ...device, uuid: 'someone-else' }]);
    await advance(1);
    expect(result.current.state.device).toBeNull();
    expect(result.current.state.testState).toBe(TestState.CONNECTION_TESTING);

    mockDiscoverCallback([{ ...device, uuid: 'someone-else' }, device]);
    await advance(1);
    expect(result.current.state.device).toBe(device);
  });

  test('says the camera check is slow without blocking the finish', async () => {
    mockCheckCamera.mockReturnValue(new Promise(() => {}));

    const { result } = renderTest();

    await startTest(result);
    mockDiscoverCallback([device]);
    await advance(1);

    expect(result.current.state.testState).toBe(TestState.CAMERA_TESTING);
    expect(result.current.state.isCameraSlow).toBe(false);

    await advance(CAMERA_SLOW_HINT_DELAY);
    expect(result.current.state.isCameraSlow).toBe(true);

    await act(async () => {
      await result.current.onFinish();
    });
    expect(mockFinishWithDevice).toHaveBeenCalledWith(device);
    expect(mockCompleteSetup).toHaveBeenCalledWith(true);
  });

  test('warns when the camera does not answer', async () => {
    mockCheckCamera.mockResolvedValue({ success: false });

    const { result } = renderTest();

    await startTest(result);
    mockDiscoverCallback([device]);
    await advance(1);

    expect(result.current.state.testState).toBe(TestState.CAMERA_TEST_FAILED);
    expect(mockPopUp).toHaveBeenCalledTimes(1);
  });

  test('can be stopped while waiting for the machine, and started again', async () => {
    const { result } = renderTest();

    await startTest(result);
    await advance(3);
    act(() => result.current.handleStopTest());

    expect(result.current.state.testState).toBe(TestState.NONE);

    // A machine that shows up after the stop belongs to no test
    mockDiscoverCallback([device]);
    await advance(MACHINE_CONNECTION_TIMEOUT);
    expect(result.current.state.testState).toBe(TestState.NONE);
    expect(mockCheckCamera).not.toHaveBeenCalled();

    await startTest(result);
    await advance(1);
    expect(result.current.state.testState).toBe(TestState.TEST_COMPLETED);
  });

  test('ignores the answer of an address check that was stopped', async () => {
    let answer: (value: { isExisting: boolean }) => void = () => {};

    mockCheckIPExist.mockReturnValue(new Promise((resolve) => (answer = resolve)));

    const { result } = renderTest();

    await startTest(result);
    expect(result.current.state.testState).toBe(TestState.IP_TESTING);

    act(() => result.current.handleStopTest());
    await act(async () => answer({ isExisting: false }));

    expect(result.current.state.testState).toBe(TestState.NONE);
    expect(mockPoke).not.toHaveBeenCalled();
  });

  test('has nothing to stop once the machine answered', async () => {
    mockCheckCamera.mockReturnValue(new Promise(() => {}));

    const { result } = renderTest();

    await startTest(result);
    mockDiscoverCallback([device]);
    await advance(1);
    act(() => result.current.handleStopTest());

    expect(result.current.state.testState).toBe(TestState.CAMERA_TESTING);
    expect(result.current.state.device).toBe(device);
  });

  test('passes on whether this was first run when finishing', async () => {
    mockIsFirstRun.mockReturnValue(false);

    const { result } = renderTest();

    await startTest(result);
    mockDiscoverCallback([device]);
    await advance(1);
    await act(async () => {
      await result.current.onFinish();
    });

    expect(mockCompleteSetup).toHaveBeenCalledWith(false);
  });

  test.each([true, false])('Promark keeps first run = %s for its settings pages', async (wasFirstRun) => {
    mockIsFirstRun.mockReturnValue(wasFirstRun);
    useInitializeMachineStore.setState({ wasFirstRun: !wasFirstRun });

    const promark = { ...device, model: 'fpm1' } as IDeviceInfo;
    const { result } = renderHook(() => useConnectionTest('fpm1', true, '', jest.fn(), { skipCameraTest: true }));

    await act(async () => {});
    mockDiscoverCallback([promark]);
    await advance(1);
    expect(result.current.state.testState).toBe(TestState.TEST_COMPLETED);
    await act(async () => {
      await result.current.onFinish();
    });

    expect(useInitializeMachineStore.getState().wasFirstRun).toBe(wasFirstRun);
    expect(window.location.hash).toBe('#/initialize/connect/promark/select-laser-source');
    expect(mockCompleteSetup).not.toHaveBeenCalled();
  });

  describe('on web, where the tested address becomes the backend address', () => {
    beforeEach(() => {
      mockIsWeb.mockReturnValue(true);
      localStorage.setItem('host', '10.0.0.9');
    });

    test('keeps the address once the machine answered', async () => {
      const { result, unmount } = renderTest();

      await startTest(result);
      expect(localStorage.getItem('host')).toBe(ip);
      expect(localStorage.getItem('port')).toBe('8000');

      mockDiscoverCallback([device]);
      await advance(1);
      unmount();

      expect(localStorage.getItem('host')).toBe(ip);
      expect(localStorage.getItem('port')).toBe('8000');
    });

    test('puts the previous address back when the machine never answers', async () => {
      const { result } = renderTest();

      await startTest(result);
      expect(localStorage.getItem('host')).toBe(ip);

      await advance(MACHINE_CONNECTION_TIMEOUT);

      expect(result.current.state.testState).toBe(TestState.CONNECTION_TEST_FAILED);
      expect(localStorage.getItem('host')).toBe('10.0.0.9');
      expect(localStorage.getItem('port')).toBeNull();
    });

    test('puts the previous address back when the test is stopped', async () => {
      const { result } = renderTest();

      await startTest(result);
      expect(localStorage.getItem('host')).toBe(ip);

      act(() => result.current.handleStopTest());

      expect(localStorage.getItem('host')).toBe('10.0.0.9');
      expect(localStorage.getItem('port')).toBeNull();
    });

    test('puts the previous address back when the page is left mid-test', async () => {
      const { result, unmount } = renderTest();

      await startTest(result);
      expect(localStorage.getItem('host')).toBe(ip);

      unmount();

      expect(localStorage.getItem('host')).toBe('10.0.0.9');
      expect(localStorage.getItem('port')).toBeNull();
      expect(mockUnregister).toHaveBeenCalledTimes(1);
    });
  });
  describe('over the editor', () => {
    const editorOptions = { explicitHost: true, failOnOtherMachine: true, skipCameraTest: true };

    test('on web, asks the address itself and leaves the backend address alone', async () => {
      mockIsWeb.mockReturnValue(true);
      localStorage.setItem('host', '10.0.0.9');

      const { result, unmount } = renderHook(() => useConnectionTest('fbb2', false, ip, jest.fn(), editorOptions));

      await startTest(result);
      expect(mockProbeMachine).toHaveBeenCalledWith(ip, expect.any(Function));
      expect(mockPoke).not.toHaveBeenCalled();
      expect(localStorage.getItem('host')).toBe('10.0.0.9');

      // another machine reported by that backend is not the one at the address
      mockProbeReport({ ...device, ipaddr: '192.168.1.99', uuid: 'neighbour' });
      await advance(1);
      expect(result.current.state.device).toBeNull();

      mockProbeReport(device);
      await advance(1);
      expect(result.current.state.device).toBe(device);
      // no camera check before the machine is chosen
      expect(mockCheckCamera).not.toHaveBeenCalled();
      expect(result.current.state.testState).toBe(TestState.TEST_COMPLETED);
      expect(mockCloseProbe).toHaveBeenCalledTimes(1);

      unmount();
      expect(localStorage.getItem('host')).toBe('10.0.0.9');
    });

    test.each([
      ['stopped', (result: any) => act(() => result.current.handleStopTest())],
      ['left', (_: any, unmount: () => void) => unmount()],
    ])('on web, a test %s closes its probe and its late answer changes nothing', async (_, end) => {
      mockIsWeb.mockReturnValue(true);

      const { result, unmount } = renderHook(() => useConnectionTest('fbb2', false, ip, jest.fn(), editorOptions));

      await startTest(result);
      await end(result, unmount);
      expect(mockCloseProbe).toHaveBeenCalledTimes(1);

      mockProbeReport(device);
      await advance(1);
      expect(result.current.state.device).toBeNull();
    });

    test('on the desktop, tests through discovery as before', async () => {
      const { result } = renderHook(() => useConnectionTest('fbb2', false, ip, jest.fn(), editorOptions));

      await startTest(result);
      expect(mockPoke).toHaveBeenCalledWith(ip);
      expect(mockProbeMachine).not.toHaveBeenCalled();
    });

    test('a picked machine replaced at its address ends the test at once, saying so', async () => {
      const { result } = renderHook(() =>
        useConnectionTest('fbb2', false, ip, jest.fn(), { ...editorOptions, expectedUuid: 'uuid' }),
      );

      await startTest(result);
      mockDiscoverCallback([{ ...device, uuid: 'someone-else' }]);
      await advance(1);

      expect(result.current.state.identityChanged).toBe(true);
      expect(result.current.state.testState).toBe(TestState.CONNECTION_TEST_FAILED);
      expect(result.current.state.device).toBeNull();

      // the next attempt starts without the old verdict
      mockDiscoverCallback([device]);
      await startTest(result);
      expect(result.current.state.identityChanged).toBeFalsy();
    });
  });

  test('an address check still running when the page is left does not go on to the machine test', async () => {
    let answer: (value: { isExisting: boolean }) => void = () => {};

    mockCheckIPExist.mockReturnValue(new Promise((resolve) => (answer = resolve)));

    const { result, unmount } = renderTest();

    act(() => {
      result.current.handleStartTest();
    });
    unmount();
    await act(async () => answer({ isExisting: true }));

    expect(mockPoke).not.toHaveBeenCalled();
    expect(localStorage.getItem('host')).toBeNull();
  });
});
