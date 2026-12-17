import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { DEVICE_PICKER_EXITED } from '@core/app/constants/connection-constants';
import { TabEvents } from '@core/app/constants/ipcEvents';
import { useDocumentStore } from '@core/app/stores/documentStore';
import i18n from '@core/helpers/i18n';

import communicator from '@core/implementations/communicator';

import DeviceSelector from './DeviceSelector';

const mockGetSelectedDevice = jest.fn();

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: () => mockGetSelectedDevice(),
}));

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args) => mockPopUp(...args),
}));

const mockOpenMachineSetup = jest.fn();

jest.mock('@core/app/pages/InitializeMachine/EditorSetup/openMachineSetup', () => ({
  openMachineSetup: (...args) => mockOpenMachineSetup(...args),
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

const mockShowConnectionIssueGuide = jest.fn();

jest.mock('@core/app/actions/dialog-controller', () => ({
  showConnectionIssueGuide: (...args) => mockShowConnectionIssueGuide(...args),
}));

describe('should render correctly', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockRegister.mockReturnValue(mockUnregister);
    useDocumentStore.setState({ workarea: 'fbm2' });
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
    ['zh-tw', 0.42, '42%'],
    ['zh-tw', 0.425, '42.5%'],
    ['de', 0.425, '42,5%'],
  ] as const)('formats the running progress in %s', (locale, progress, expected) => {
    const language = jest.spyOn(i18n, 'getActiveLang').mockReturnValue(locale);

    try {
      const { getByTestId } = render(<DeviceSelector onClose={jest.fn()} onSelect={jest.fn()} />);
      const [, discoverListener] = mockRegister.mock.calls[0];

      act(() => {
        discoverListener([{ name: 'machine', serial: 'serial', st_id: 16, st_prog: progress, uuid: 'uuid' }]);
      });
      expect(getByTestId('serial')).toHaveTextContent(expected);
    } finally {
      language.mockRestore();
    }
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
    const renderWith = (devices: Array<typeof network>, selected: null | typeof network = null) => {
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

    test('each row leads with its model silhouette, a generic machine when the model has none', () => {
      const { getByTestId } = renderWith([
        network,
        usb,
        { ...network, model: 'flv1', serial: 'SN-LV', uuid: 'uuid-lv' },
      ]);

      expect(getByTestId('SN-NET-1').querySelector('[data-model="fbm2"]')).toHaveClass('model-icon');
      expect(getByTestId('SN-USB-1').querySelector('[data-model="fpm1"]')).toHaveClass('model-icon');

      const generic = getByTestId('SN-LV').querySelector('[data-model-generic]');

      expect(generic).toHaveClass('model-icon');
      expect(getByTestId('SN-LV').querySelector('[data-model]')).toBeNull();
      // the row's name is its aria-label; the drawing is decoration
      expect(generic).toHaveAttribute('aria-hidden');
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

  describe('footer and empty list', () => {
    test('empty list shows the searching caption; the footer has both exits', () => {
      const { getByRole } = render(<DeviceSelector onClose={jest.fn()} onSelect={jest.fn()} />);

      expect(getByRole('status')).toHaveTextContent('Searching for machines…');
      expect(getByRole('button', { name: "Can't find your machine?" })).toBeInTheDocument();
      expect(getByRole('button', { name: 'Add Machine…' })).toBeInTheDocument();
    });

    test('opening the desktop list leaves the picker without selecting a device', () => {
      const onSelect = jest.fn();
      const onClose = jest.fn();
      const { getByRole } = render(<DeviceSelector onClose={onClose} onSelect={onSelect} />);

      fireEvent.click(getByRole('button', { name: 'Machine list' }));
      expect(onSelect).toHaveBeenCalledWith(DEVICE_PICKER_EXITED);
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(communicator.send).toHaveBeenCalledWith(TabEvents.OpenMachines);
    });

    test('the first machine replaces the searching caption', () => {
      const { queryByRole } = render(<DeviceSelector onClose={jest.fn()} onSelect={jest.fn()} />);
      const [, discoverListener] = mockRegister.mock.calls[0];

      act(() => {
        discoverListener([{ name: 'name', serial: 'serial', st_id: 0, uuid: 'uuid' }]);
      });
      expect(queryByRole('status')).not.toBeInTheDocument();
    });

    test('connection help: leaves the picker without a machine and opens the guide for the document model', () => {
      const onSelect = jest.fn();
      const onClose = jest.fn();
      const { getByRole } = render(<DeviceSelector onClose={onClose} onSelect={onSelect} />);

      fireEvent.click(getByRole('button', { name: "Can't find your machine?" }));
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenCalledWith(DEVICE_PICKER_EXITED);
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(mockShowConnectionIssueGuide).toHaveBeenCalledWith('fbm2');
      expect(onSelect.mock.invocationCallOrder[0]).toBeLessThan(
        mockShowConnectionIssueGuide.mock.invocationCallOrder[0],
      );
    });

    test('Add Machine…: the waiting flow ends as exited, then setup opens, without leaving the page', () => {
      window.location.hash = '';

      const onSelect = jest.fn();
      const onClose = jest.fn();
      const { getByRole } = render(<DeviceSelector onClose={onClose} onSelect={onSelect} />);

      fireEvent.click(getByRole('button', { name: 'Add Machine…' }));
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenCalledWith(DEVICE_PICKER_EXITED);
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(mockOpenMachineSetup).toHaveBeenCalledTimes(1);
      expect(onSelect.mock.invocationCallOrder[0]).toBeLessThan(mockOpenMachineSetup.mock.invocationCallOrder[0]);
      expect(window.location.hash).toBe('');
    });

    test('no-machine alert: Add Machine… ends the waiting flow as exited and opens setup; Cancel returns no device', () => {
      jest.useFakeTimers();

      const onSelect = jest.fn();
      const onClose = jest.fn();

      render(<DeviceSelector onClose={onClose} onSelect={onSelect} />);
      act(() => jest.advanceTimersByTime(15000));

      const [{ buttons, caption, message, onCancel }] = mockPopUp.mock.calls[0];

      // the caption says what happened; the message keeps its troubleshooting guide link
      expect(caption).toBe('Unable to find machine');
      expect(message).toMatch(/^#801 /);
      expect(message).toContain('href="https://support.flux3dp.com/hc/en-us/articles/360001683556"');
      expect(buttons[0].label).toBe('Add Machine…');
      buttons[0].onClick();
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenLastCalledWith(DEVICE_PICKER_EXITED);
      expect(mockOpenMachineSetup).toHaveBeenCalledTimes(1);

      onCancel();
      expect(onSelect).toHaveBeenLastCalledWith(null);
      jest.useRealTimers();
    });

    test('choosing a footer exit before 15 s prevents the #801 alert', () => {
      jest.useFakeTimers();

      const { getByRole } = render(<DeviceSelector onClose={jest.fn()} onSelect={jest.fn()} />);

      fireEvent.click(getByRole('button', { name: "Can't find your machine?" }));
      act(() => jest.advanceTimersByTime(20000));
      expect(mockPopUp).not.toHaveBeenCalled();
      jest.useRealTimers();
    });

    test('without a footer exit, #801 still pops after 15 s', () => {
      jest.useFakeTimers();
      render(<DeviceSelector onClose={jest.fn()} onSelect={jest.fn()} />);
      act(() => jest.advanceTimersByTime(15000));
      expect(mockPopUp).toHaveBeenCalledTimes(1);
      jest.useRealTimers();
    });

    test.each(['fpm1', 'fbg1'] as const)('a %s document shows only Add Machine…', (workarea) => {
      useDocumentStore.setState({ workarea });

      const { getByRole, queryByRole } = render(<DeviceSelector onClose={jest.fn()} onSelect={jest.fn()} />);

      expect(queryByRole('button', { name: "Can't find your machine?" })).not.toBeInTheDocument();
      expect(getByRole('button', { name: 'Add Machine…' })).toBeInTheDocument();
    });
  });

  describe('dismissing the picker', () => {
    const selected = { name: 'selected', serial: 'S-SEL', st_id: 0, uuid: 'uuid-sel' };

    test('the close button ends with null even when the selected machine is listed', () => {
      mockGetSelectedDevice.mockReturnValue(selected);

      const onSelect = jest.fn();
      const onClose = jest.fn();
      const { getByRole } = render(<DeviceSelector onClose={onClose} onSelect={onSelect} />);
      const [, discoverListener] = mockRegister.mock.calls[0];

      act(() => {
        discoverListener([selected]);
      });
      fireEvent.click(getByRole('button', { name: 'Close' }));
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenCalledWith(null);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    test('Escape ends with null', () => {
      mockGetSelectedDevice.mockReturnValue(selected);

      const onSelect = jest.fn();
      const { baseElement } = render(<DeviceSelector onClose={jest.fn()} onSelect={onSelect} />);
      const [, discoverListener] = mockRegister.mock.calls[0];

      act(() => {
        discoverListener([selected]);
      });
      fireEvent.keyDown(baseElement.querySelector('.ant-modal-wrap')!, { key: 'Escape', keyCode: 27 });
      expect(onSelect).toHaveBeenCalledWith(null);
    });
  });
});
