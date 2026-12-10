import React from 'react';

import { act, render, screen, waitFor } from '@testing-library/react';

import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

import ExposureControl from './ExposureControl';

const mockStore = { isProcessing: false };
const mockStoreListeners = new Set<() => void>();
const setIsProcessing = (isProcessing: boolean) => {
  mockStore.isProcessing = isProcessing;
  mockStoreListeners.forEach((listener) => listener());
};

// the real store pulls in the whole svg editor; the control only reads isProcessing
jest.mock('../store', () => {
  const { useSyncExternalStore } = jest.requireActual('react');
  const subscribe = (listener: () => void) => {
    mockStoreListeners.add(listener);

    return () => mockStoreListeners.delete(listener);
  };
  const usePrintAndCutStore = (selector: (state: typeof mockStore) => unknown) =>
    useSyncExternalStore(subscribe, () => selector(mockStore));

  usePrintAndCutStore.getState = () => mockStore;

  return { usePrintAndCutStore };
});

const mockGetDevice = jest.fn();

jest.mock(
  '@core/helpers/device/get-device',
  () =>
    (...args: any[]) =>
      mockGetDevice(...args),
);

const mockGetSelectedDevice = jest.fn();

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: () => mockGetSelectedDevice(),
}));

const mockPreviewModeController = { isPreviewMode: false, isStarting: false };

jest.mock('@core/app/actions/beambox/preview-mode-controller', () => ({
  get isPreviewMode() {
    return mockPreviewModeController.isPreviewMode;
  },
  get isStarting() {
    return mockPreviewModeController.isStarting;
  },
}));

const mockList = jest.fn();

jest.mock('@core/helpers/device/background', () => ({ list: () => mockList() }));

const mockGetExposureSettings = jest.fn();

jest.mock('@core/helpers/device/camera/cameraExposure', () => ({
  getExposureSettings: () => mockGetExposureSettings(),
}));

const mockDeviceMaster: { connectCamera: jest.Mock; currentDevice: any; getCameraExposureAuto: jest.Mock } = {
  connectCamera: jest.fn(),
  currentDevice: null,
  getCameraExposureAuto: jest.fn(),
};

jest.mock('@core/helpers/device-master', () => ({
  connectCamera: (...args: any[]) => mockDeviceMaster.connectCamera(...args),
  get currentDevice() {
    return mockDeviceMaster.currentDevice;
  },
  getCameraExposureAuto: (...args: any[]) => mockDeviceMaster.getCameraExposureAuto(...args),
}));

jest.mock('../utils/align/alignLog', () => ({ logAlign: jest.fn() }));

jest.mock('@core/app/components/dialogs/camera/common/ExposureSlider', () => ({ exposureSetting }: any) => (
  <div data-testid="exposure">{exposureSetting.value}</div>
));

const topBarEventEmitter = eventEmitterFactory.createEventEmitter('top-bar');

const deviceA = { model: 'fbm2', serial: 'A1', uuid: 'uuid-a', version: '6.0.0' } as any;
const deviceB = { model: 'fbm2', serial: 'B1', uuid: 'uuid-b', version: '6.0.0' } as any;

const connect = (device: any) => {
  mockDeviceMaster.currentDevice = { control: { isConnected: true }, info: device };
};

describe('test ExposureControl', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDeviceMaster.currentDevice = null;
    mockStore.isProcessing = false;
    mockPreviewModeController.isPreviewMode = false;
    mockPreviewModeController.isStarting = false;
    mockList.mockReturnValue([]);
    mockGetExposureSettings.mockResolvedValue({ max: 1000, min: 50, step: 1, value: 300 });
    mockDeviceMaster.getCameraExposureAuto.mockResolvedValue({ data: false, success: true });
  });

  it('renders nothing and never selects a machine when none is selected', async () => {
    mockGetSelectedDevice.mockReturnValue(null);

    const { container } = render(<ExposureControl />);

    await act(async () => {});

    expect(mockGetDevice).not.toHaveBeenCalled();
    expect(mockGetExposureSettings).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });

  it('does not connect a selected machine that is not connected yet', async () => {
    mockGetSelectedDevice.mockReturnValue(deviceA);

    const { container } = render(<ExposureControl />);

    await act(async () => {});

    expect(mockGetDevice).not.toHaveBeenCalled();
    expect(mockGetExposureSettings).not.toHaveBeenCalled();
    expect(mockDeviceMaster.connectCamera).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });

  it('does not interrupt a busy background task', async () => {
    mockGetSelectedDevice.mockReturnValue(deviceA);
    connect(deviceA);
    mockList.mockReturnValue([{ busy: true }]);

    const { container } = render(<ExposureControl />);

    await act(async () => {});

    expect(mockGetExposureSettings).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });

  it('loads the settings of a connected supported machine', async () => {
    mockGetSelectedDevice.mockReturnValue(deviceA);
    connect(deviceA);

    render(<ExposureControl />);

    expect(await screen.findByTestId('exposure')).toHaveTextContent('300');
    expect(mockGetDevice).not.toHaveBeenCalled();
  });

  it('hides the controls of an unsupported machine', async () => {
    const promark = { ...deviceA, model: 'fpm1' };

    mockGetSelectedDevice.mockReturnValue(promark);
    connect(promark);

    const { container } = render(<ExposureControl />);

    await act(async () => {});

    expect(mockGetExposureSettings).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });

  it('clears the old values at once on a machine switch and loads the new one', async () => {
    mockGetSelectedDevice.mockReturnValue(deviceA);
    connect(deviceA);

    render(<ExposureControl />);
    expect(await screen.findByTestId('exposure')).toHaveTextContent('300');

    mockGetExposureSettings.mockResolvedValue({ max: 1000, min: 50, step: 1, value: 500 });
    act(() => {
      topBarEventEmitter.emit('SET_SELECTED_DEVICE', deviceB);
    });
    // deviceMaster still talks to the old machine: nothing is shown meanwhile
    expect(screen.queryByTestId('exposure')).not.toBeInTheDocument();

    connect(deviceB);
    expect(await screen.findByTestId('exposure', {}, { timeout: 2000 })).toHaveTextContent('500');
    expect(mockGetDevice).not.toHaveBeenCalled();
  });

  it('clears the values on deselection', async () => {
    mockGetSelectedDevice.mockReturnValue(deviceA);
    connect(deviceA);

    render(<ExposureControl />);
    expect(await screen.findByTestId('exposure')).toBeInTheDocument();

    act(() => {
      topBarEventEmitter.emit('SET_SELECTED_DEVICE', null);
    });
    expect(screen.queryByTestId('exposure')).not.toBeInTheDocument();
  });

  it('drops a response that arrives after the machine changed', async () => {
    let resolveSettings: (value: unknown) => void = () => {};

    mockGetExposureSettings.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSettings = resolve;
      }),
    );
    mockGetSelectedDevice.mockReturnValue(deviceA);
    connect(deviceA);

    render(<ExposureControl />);
    await waitFor(() => expect(mockGetExposureSettings).toHaveBeenCalledTimes(1));

    act(() => {
      topBarEventEmitter.emit('SET_SELECTED_DEVICE', null);
    });
    await act(async () => {
      resolveSettings({ max: 1000, min: 50, step: 1, value: 999 });
    });

    expect(screen.queryByTestId('exposure')).not.toBeInTheDocument();
  });

  it('reloads after an align run', async () => {
    mockGetSelectedDevice.mockReturnValue(null);

    render(<ExposureControl />);
    await act(async () => {});
    expect(mockGetExposureSettings).not.toHaveBeenCalled();

    // the run selected and connected a machine
    act(() => setIsProcessing(true));
    mockGetSelectedDevice.mockReturnValue(deviceA);
    connect(deviceA);
    act(() => setIsProcessing(false));

    expect(await screen.findByTestId('exposure')).toHaveTextContent('300');
    expect(mockGetDevice).not.toHaveBeenCalled();
  });
});
