import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import DeviceSelector from './DeviceSelector';

const mockGetSelectedDevice = jest.fn();

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: () => mockGetSelectedDevice(),
}));

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args) => mockPopUp(...args),
}));

const mockToggleUnsavedChangedDialog = jest.fn();

jest.mock('@core/helpers/file/export', () => ({
  toggleUnsavedChangedDialog: (...args) => mockToggleUnsavedChangedDialog(...args),
}));

jest.mock('@core/app/icons/connection-type/ConnectionTypeIcons', () => ({
  USB: () => <span>USB</span>,
  Wifi: () => <span>Wifi</span>,
}));

const mockRegister = jest.fn();
const mockUnregister = jest.fn();

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: {
    register: (...args) => mockRegister(...args),
  },
  SEND_DEVICES_INTERVAL: 5000,
}));

describe('should render correctly', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockRegister.mockReturnValue(mockUnregister);
  });

  test('no devices', () => {
    const mockOnSelect = jest.fn();
    const mockOnClose = jest.fn();
    const { baseElement, getByTestId, unmount } = render(
      <DeviceSelector onClose={mockOnClose} onSelect={mockOnSelect} />,
    );

    expect(baseElement).toMatchSnapshot();
    expect(mockRegister).toHaveBeenCalledTimes(1);
    expect(mockRegister).toHaveBeenLastCalledWith('device-selector', expect.anything());

    const [, discoverListener] = mockRegister.mock.calls[0];
    const mockDevice = {
      name: 'name',
      serial: 'serial',
      st_id: 1,
      uuid: 'uuid',
    };

    act(() => {
      discoverListener([mockDevice]);
    });
    expect(baseElement).toMatchSnapshot();

    expect(mockOnSelect).not.toHaveBeenCalled();
    expect(mockOnClose).not.toHaveBeenCalled();
    fireEvent.click(getByTestId('serial'));
    expect(mockOnSelect).toHaveBeenCalledTimes(1);
    expect(mockOnSelect).toHaveBeenLastCalledWith(mockDevice);
    expect(mockOnClose).toHaveBeenCalledTimes(1);

    unmount();
    expect(mockUnregister).toHaveBeenCalledTimes(1);
  });

  test('connection type icon', () => {
    const { getByTestId } = render(<DeviceSelector onClose={jest.fn()} onSelect={jest.fn()} />);
    const [, discoverListener] = mockRegister.mock.calls[0];
    const swiftray = { source: 'swiftray', st_id: 0 };

    act(() => {
      discoverListener([
        { ipaddr: '10.55.0.1', name: 'usb', serial: 'usb', st_id: 0, uuid: 'usb' },
        { ipaddr: '192.168.1.2', name: 'wifi', serial: 'wifi', st_id: 0, uuid: 'wifi' },
        { ...swiftray, connectionType: 'USB', model: 'fbg1', name: 'BeamGo', serial: 'beamgo', uuid: 'beamgo' },
        { ...swiftray, connectionType: 'Wifi', model: 'fbg1', name: 'BeamGo', serial: 'bg-wifi', uuid: 'bg-wifi' },
        // An older Swiftray that does not report connectionType
        { ...swiftray, model: 'fpm1', name: 'Promark', serial: 'promark', uuid: 'promark' },
      ]);
    });

    const icon = (serial: string) => getByTestId(serial).querySelector('label:last-child')!.textContent;

    expect(icon('usb')).toBe('USB');
    expect(icon('wifi')).toBe('Wifi');
    expect(icon('beamgo')).toBe('USB');
    expect(icon('bg-wifi')).toBe('Wifi');
    expect(icon('promark')).toBe('Wifi');
  });
});
