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

  test('an idle machine is shown in green, ready to use', () => {
    const { getByTestId } = render(<DeviceSelector onClose={jest.fn()} onSelect={jest.fn()} />);
    const [, discoverListener] = mockRegister.mock.calls[0];

    act(() => {
      discoverListener([{ name: 'name', serial: 'serial', st_id: 0, uuid: 'uuid' }]);
    });

    const status = getByTestId('serial').querySelector('span[class*="status"]');

    expect(status).toHaveClass('green');
    expect(status).toHaveTextContent('Ready');
  });

  test.each([
    [0, 'green', 'Ready'],
    [64, 'orange', 'Completed'],
    [128, 'orange', 'Aborted'],
    [256, 'red', 'Alarm'],
    [-10, 'orange', 'In use (preview / calibration)'],
    [516, 'blue', 'Reconnecting'],
    [999, 'grey', 'Unknown'],
  ])('status %p is shown as %s "%s"', (stId, color, text) => {
    const { getByTestId } = render(<DeviceSelector onClose={jest.fn()} onSelect={jest.fn()} />);
    const [, discoverListener] = mockRegister.mock.calls[0];

    act(() => {
      discoverListener([{ name: 'name', serial: 'serial', st_id: stId, uuid: 'uuid' }]);
    });

    const status = getByTestId('serial').querySelector('span[class*="status"]');

    expect(status).toHaveClass(color);
    expect(status).toHaveTextContent(text);
  });

  describe('second line: model, address, serial, firmware', () => {
    const renderWith = (devices, selected = null) => {
      mockGetSelectedDevice.mockReturnValue(selected);

      const onSelect = jest.fn();
      const onClose = jest.fn();
      const utils = render(<DeviceSelector onClose={onClose} onSelect={onSelect} />);
      const [, discoverListener] = mockRegister.mock.calls[0];

      act(() => {
        discoverListener(devices);
      });

      return { ...utils, onClose, onSelect };
    };
    const network = {
      ipaddr: '192.0.2.10',
      model: 'fbm2',
      name: 'beamo II (Test)',
      serial: 'SN-NET-1',
      st_id: 0,
      uuid: 'uuid-net',
      version: '6.5.7',
    };
    const usb = {
      ipaddr: '',
      model: 'fpm1',
      name: 'Promark (Test)',
      serial: 'SN-USB-1',
      st_id: 0,
      uuid: 'uuid-usb',
      version: '',
    };

    test('network machine: model · IP · firmware, Wi-Fi icon', () => {
      const { baseElement, getByTestId } = renderWith([network]);
      const row = getByTestId('SN-NET-1');

      expect(row.querySelector('[data-testid="device-meta"]')).toHaveTextContent('beamo II · 192.0.2.10 · v6.5.7');
      expect(row.querySelector('span[class*="connection-type"]')).toBeInTheDocument();
      expect(row).toHaveAttribute('aria-label', 'beamo II (Test), Ready, beamo II · 192.0.2.10 · v6.5.7');
      expect(baseElement).toMatchSnapshot();
    });

    test('firmware with a v prefix is not doubled', () => {
      const { getByTestId } = renderWith([{ ...network, version: 'v6.5.7' }]);

      expect(getByTestId('SN-NET-1')).toHaveTextContent('v6.5.7');
      expect(getByTestId('SN-NET-1')).not.toHaveTextContent('vv6.5.7');
    });

    test('unknown model is left out', () => {
      const { getByTestId } = renderWith([{ ...network, model: 'unknown-model' }]);

      expect(getByTestId('device-meta')).toHaveTextContent(/^192\.0\.2\.10 · v6\.5\.7$/);
    });

    test('USB machine: USB and serial, empty firmware left out', () => {
      const { getByTestId } = renderWith([usb]);

      expect(getByTestId('device-meta')).toHaveTextContent(/^Promark · USB · Serial Number SN-USB-1$/);
    });

    test('no usable address: no connection icon', () => {
      const { getByTestId } = renderWith([{ ...network, ipaddr: '', model: 'fbm2' }]);

      expect(getByTestId('SN-NET-1').querySelector('span[class*="connection-type"]')).not.toBeInTheDocument();
      expect(getByTestId('device-meta')).toHaveTextContent(/^beamo II · Serial Number SN-NET-1 · v6\.5\.7$/);
    });

    test('rows are native buttons; aria-current marks the selected machine; one activation selects once', () => {
      const { getByTestId, onClose, onSelect } = renderWith([network, usb], network);
      const selectedRow = getByTestId('SN-NET-1');
      const otherRow = getByTestId('SN-USB-1');

      expect(selectedRow.tagName).toBe('BUTTON');
      expect(selectedRow).toHaveAttribute('type', 'button');
      expect(selectedRow).toHaveAttribute('aria-current', 'true');
      expect(otherRow).not.toHaveAttribute('aria-current');

      // a native button turns Enter / Space into a single click
      fireEvent.click(otherRow);
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenLastCalledWith(usb);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
