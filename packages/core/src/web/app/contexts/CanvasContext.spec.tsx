import React, { use, useEffect } from 'react';

import { act, render } from '@testing-library/react';

import { MenuEvents } from '@core/app/constants/ipcEvents';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { getDocumentGeneration, notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';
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
// The shared document mock has a no-op subscribe. Use a real workarea subscription here.
jest.mock('@core/app/stores/documentStore', () => {
  const { create } = jest.requireActual('zustand');
  const { subscribeWithSelector } = jest.requireActual('zustand/middleware');

  return { useDocumentStore: create(subscribeWithSelector(() => ({ workarea: 'fbb2' }))) };
});
jest.mock('@core/helpers/device/deviceStore', () => ({ getHexa2RfWatt: () => 30 }));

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

  test.each(['machine', 'workarea', 'document'])('protects a template choice until a %s change', (change) => {
    const device = { model: 'fhx2rf', uuid: 'rf' } as IDeviceInfo;

    render(
      <CanvasProvider>
        <Consumer />
      </CanvasProvider>,
    );
    useDocumentStore.setState({ workarea: 'fhx2rf' });
    useCanvasStore.setState({ rfTemplateDevice: { generation: getDocumentGeneration(), uuid: 'rf' }, watt: 80 });
    act(() => setSelected(device));
    act(() => setSelected({ ...device }));
    expect(useCanvasStore.getState().watt).toBe(80);

    if (change === 'workarea') {
      useDocumentStore.setState({ workarea: 'fbb2' });
      useDocumentStore.setState({ workarea: 'fhx2rf' });
    }

    if (change === 'document') notifyDocumentReplaced();

    act(() => setSelected({ ...device, uuid: change === 'machine' ? 'other' : 'rf' }));
    expect(useCanvasStore.getState().watt).toBe(30);
    expect(useCanvasStore.getState().rfTemplateDevice).toBeUndefined();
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
