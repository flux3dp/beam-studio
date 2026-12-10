import React, { use, useEffect } from 'react';

import { act, render } from '@testing-library/react';

import { MenuEvents } from '@core/app/constants/ipcEvents';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

const mockSend = jest.fn();

jest.mock('@core/implementations/communicator', () => ({
  on: jest.fn(),
  send: (...args: any[]) => mockSend(...args),
}));

const mockIsWeb = jest.fn(() => false);

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

jest.mock('@core/helpers/addOn', () => ({ getPassThrough: () => false }));
jest.mock('@core/helpers/api/discover', () => ({ discoverManager: { getLatestDeviceInfo: jest.fn() } }));
jest.mock('@core/app/stores/canvas/canvasStore', () => ({ useCanvasStore: { setState: jest.fn() } }));
jest.mock('@core/helpers/device/deviceStore', () => ({ getHexa2RfWatt: jest.fn() }));

import { CanvasContext, CanvasProvider } from './CanvasContext';

let setSelected: (device: IDeviceInfo | null) => void = () => {};

const Consumer = () => {
  const { setSelectedDevice } = use(CanvasContext);

  useEffect(() => {
    setSelected = setSelectedDevice;
  }, [setSelectedDevice]);

  return null;
};

describe('CanvasProvider selected machine for the native menu', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('desktop: reports the selection to the main process when it changes', () => {
    mockIsWeb.mockReturnValue(false);
    render(
      <CanvasProvider>
        <Consumer />
      </CanvasProvider>,
    );

    expect(mockSend).toHaveBeenLastCalledWith(MenuEvents.UpdateSelectedDevice, null);

    act(() => setSelected({ model: 'fbm2', name: 'A', source: 'lan', uuid: 'u1' } as IDeviceInfo));
    expect(mockSend).toHaveBeenLastCalledWith(MenuEvents.UpdateSelectedDevice, { source: 'lan', uuid: 'u1' });

    mockSend.mockClear();
    // same machine, new object (e.g. refreshed status): nothing to report
    act(() => setSelected({ model: 'fbm2', name: 'A', source: 'lan', uuid: 'u1' } as IDeviceInfo));
    expect(mockSend).not.toHaveBeenCalled();

    act(() => setSelected(null));
    expect(mockSend).toHaveBeenLastCalledWith(MenuEvents.UpdateSelectedDevice, null);
  });

  test('web: sends nothing', () => {
    mockIsWeb.mockReturnValue(true);
    render(
      <CanvasProvider>
        <Consumer />
      </CanvasProvider>,
    );

    act(() => setSelected({ model: 'fbm2', name: 'A', source: 'lan', uuid: 'u1' } as IDeviceInfo));
    expect(mockSend).not.toHaveBeenCalled();
  });
});
