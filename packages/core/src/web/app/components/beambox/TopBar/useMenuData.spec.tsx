import React from 'react';

import { act, renderHook } from '@testing-library/react';
import { sprintf } from 'sprintf-js';

import { CanvasContext } from '@core/app/contexts/CanvasContext';
import i18n from '@core/helpers/i18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

const mockRegister = jest.fn();

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: {
    register: (...args: any[]) => mockRegister(...args),
  },
}));

// the real config loads every generator dialog
jest.mock('@core/app/components/Generators/generators.config', () => ({
  getGeneratorMenuId: (id: string) => `GENERATOR_${id.toUpperCase().replaceAll('-', '_')}`,
  getGenerators: () => [],
}));

const mockIsMobile = jest.fn(() => false);

jest.mock('@core/app/stores/screenStore', () => ({
  useIsMobile: () => mockIsMobile(),
}));

import type { MenuNode } from './useMenuData';
import useMenuData from './useMenuData';

const makeDevice = (overrides: Partial<IDeviceInfo>): IDeviceInfo =>
  ({
    ipaddr: '192.168.1.2',
    model: 'fbm2',
    name: 'machine',
    serial: 'serial',
    source: 'lan',
    uuid: 'uuid',
    version: '5.0.0',
    ...overrides,
  }) as IDeviceInfo;

const setup = (devices: IDeviceInfo[], selectedDevice: IDeviceInfo | null = null) => {
  let discoverCallback: (devices: IDeviceInfo[]) => void = () => {};

  mockRegister.mockImplementation((_id: string, callback: (devices: IDeviceInfo[]) => void) => {
    discoverCallback = callback;

    return jest.fn();
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <CanvasContext value={{ selectedDevice } as any}>{children}</CanvasContext>
  );
  const hook = renderHook(() => useMenuData(), { wrapper });

  act(() => discoverCallback(devices));

  const machinesMenu = hook.result.current.find((node) => node.label === i18n.lang.topbar.menu.machines)!;

  return { machinesMenu };
};

const summarize = (nodes: MenuNode[]): string[] =>
  nodes.map((node) => (node.type === 'divider' ? '---' : (node.id ?? node.label ?? '')));

describe('useMenuData machines menu', () => {
  const t = i18n.lang.topbar.menu;

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsMobile.mockReturnValue(false);
  });

  test('beamo II submenu: grouping, Advanced children and printer board', () => {
    const { machinesMenu } = setup([makeDevice({ model: 'fbm2', name: 'B2', serial: 'S1', uuid: 'u1' })]);
    const machine = machinesMenu.children![3];

    expect(summarize(machine.children!)).toEqual([
      'DASHBOARD',
      'MACHINE_INFO',
      'DEVICE_MAINTENANCE_CHECKLIST',
      '---',
      'CALIBRATION',
      '---',
      'UPDATE_FIRMWARE',
      'DEVICE_ADVANCED',
    ]);

    expect(machine.children![6].label).toBe('Check for Firmware Updates');

    const advanced = machine.children![7];

    expect(advanced.label).toBe(i18n.lang.initialize.connection_tags.advanced);
    expect(summarize(advanced.children!)).toEqual([
      t.download_log,
      t.camera_calibration_data,
      '---',
      'UPDATE_MAINBOARD',
      'UPDATE_PRINTER_BOARD',
    ]);
    expect(summarize(advanced.children![1].children!)).toEqual(['IMPORT_CALIBRATION_DATA', 'EXPORT_CALIBRATION_DATA']);
    expect(advanced.children![0].label).toBe('Export Machine Logs');
    expect(summarize(advanced.children![0].children!)).toEqual([
      'LOG_NETWORK',
      'LOG_HARDWARE',
      'LOG_DISCOVER',
      'LOG_USB',
      'LOG_USBLIST',
      'LOG_CAMERA',
      'LOG_PLAYER',
      'LOG_ROBOT',
      'LOG_LIGHTBURN',
    ]);
    expect(advanced.children![3].label).toBe('Manually Update Mainboard Firmware…');
    expect(advanced.children![4].label).toBe('Manually Update Printer Board Firmware…');
    // every action still targets this machine
    expect(advanced.children![3].device?.uuid).toBe('u1');
  });

  test('beamo submenu has no printer board and no camera calibration data', () => {
    const { machinesMenu } = setup([makeDevice({ model: 'fbm1', name: 'B1', serial: 'S1', uuid: 'u1' })]);
    const advanced = machinesMenu.children![3].children!.find((node) => node.id === 'DEVICE_ADVANCED')!;

    expect(summarize(advanced.children!)).toEqual([t.download_log, '---', 'UPDATE_MAINBOARD']);
  });

  test('Promark ends at Calibration, without Advanced or firmware update', () => {
    const { machinesMenu } = setup([makeDevice({ model: 'fpm1', name: 'P', serial: 'S1', uuid: 'u1' })]);

    expect(summarize(machinesMenu.children![3].children!)).toEqual([
      'DASHBOARD',
      'MACHINE_INFO',
      'DEVICE_MAINTENANCE_CHECKLIST',
      'PROMARK_SETTINGS',
      'Z_AXIS_ADJUSTMENT',
      'CONNECTION_TEST',
      '---',
      'CALIBRATION',
    ]);
  });

  test('zero machines: only the two commands, no separator', () => {
    const { machinesMenu } = setup([]);

    expect(summarize(machinesMenu.children!)).toEqual(['ADD_NEW_MACHINE', 'NETWORK_TESTING']);
  });

  test('selected machine keeps its place by name and gets the suffix', () => {
    const devices = [
      makeDevice({ name: 'Alpha', serial: 'SA', uuid: 'ua' }),
      makeDevice({ name: 'Zulu', serial: 'SZ', uuid: 'uz' }),
      makeDevice({ name: 'Mike', serial: 'SM', uuid: 'um' }),
    ];
    const { machinesMenu } = setup(devices, devices[1]);

    expect(machinesMenu.children!.slice(2).map((node) => node.label ?? '---')).toEqual([
      '---',
      'Alpha',
      'Mike',
      'Zulu (selected)',
    ]);
  });

  test('two machines with the same name: only the selected uuid is marked', () => {
    const devices = [
      makeDevice({ name: 'Same', serial: 'S1', uuid: 'u1' }),
      makeDevice({ name: 'Same', serial: 'S2', uuid: 'u2' }),
    ];
    const { machinesMenu } = setup(devices, devices[1]);
    const rows = machinesMenu.children!.slice(3);

    expect(rows.map((node) => [node.id, node.label])).toEqual([
      ['S1', 'Same'],
      ['S2', 'Same (selected)'],
    ]);
  });

  test('no selection: nothing marked, sorted by name', () => {
    const devices = [
      makeDevice({ name: 'b', serial: 'S1', uuid: 'u1' }),
      makeDevice({ name: 'a', serial: 'S2', uuid: 'u2' }),
    ];
    const { machinesMenu } = setup(devices, null);

    expect(machinesMenu.children!.slice(3).map((node) => node.label)).toEqual(['a', 'b']);
  });

  test('mobile: camera calibration items say they need a computer and stay disabled', () => {
    mockIsMobile.mockReturnValue(true);

    const { machinesMenu } = setup([makeDevice({ model: 'fbm1', name: 'B1', serial: 'S1', uuid: 'u1' })]);
    const calibration = machinesMenu.children![3].children!.find((node) => node.id === 'CALIBRATION')!;
    const camera = calibration.children!.find((node) => node.id === 'CALIBRATE_BEAMBOX_CAMERA')!;
    const manual = calibration.children!.find((node) => node.id === 'MANUAL_CONFIGURATION')!;

    expect(camera.label).toBe(sprintf(t.computer_only_label, t.calibrate_beambox_camera));
    expect(camera.label).toBe(`${t.calibrate_beambox_camera} (Computer only)`);
    expect(camera.disabled).toBe(true);
    expect(calibration.children!.find((node) => node.id === 'CALIBRATE_DIODE_MODULE')!.label).toBe(
      sprintf(t.computer_only_label, t.calibrate_diode_module),
    );
    expect(manual.label).toBe(t.manual_configuration);
    expect(manual.disabled).toBe(false);
  });

  test('desktop: plain calibration labels', () => {
    const { machinesMenu } = setup([makeDevice({ model: 'fbm1', name: 'B1', serial: 'S1', uuid: 'u1' })]);
    const calibration = machinesMenu.children![3].children!.find((node) => node.id === 'CALIBRATION')!;
    const camera = calibration.children!.find((node) => node.id === 'CALIBRATE_BEAMBOX_CAMERA')!;

    expect(camera.label).toBe(t.calibrate_beambox_camera);
    expect(camera.disabled).toBe(false);
  });

  test('the setup command reads Add or Set Up a Machine', () => {
    expect(t.add_new_machine).toBe('Add or Set Up a Machine');
  });

  test('machines are sorted like the picker, not uppercase first, without touching the shared list', () => {
    const devices = ['beamo', 'Ador', 'BM2', 'HX2'].map((name, i) =>
      makeDevice({ name, serial: `S${i}`, uuid: `u${i}` }),
    );
    const { machinesMenu } = setup(devices);

    expect(machinesMenu.children!.slice(3).map((node) => node.label)).toEqual(['Ador', 'beamo', 'BM2', 'HX2']);
    expect(devices.map((device) => device.name)).toEqual(['beamo', 'Ador', 'BM2', 'HX2']);
  });
});
