import React from 'react';

import { act, renderHook } from '@testing-library/react';

import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { useMenuItemStatusStore } from '@core/app/stores/menuItemStatusStore';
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

const mockIsMac = jest.fn(() => true);

jest.mock('@core/helpers/system-helper', () => ({
  isMac: () => mockIsMac(),
}));

import { useFindMenuSnapshotStore } from '@core/app/components/dialogs/FindInBeamStudio/menuSnapshotStore';

import useMenuData from './useMenuData';

const makeDevice = (overrides: Partial<IDeviceInfo>): IDeviceInfo =>
  ({
    ipaddr: '192.168.1.23',
    model: 'fbb2',
    name: 'Studio',
    serial: 'FAKESERIAL1',
    source: 'lan',
    uuid: 'uuid-1',
    version: '5.0.0',
    ...overrides,
  }) as IDeviceInfo;

const setup = () => {
  let discoverCallback: (devices: IDeviceInfo[]) => void = () => {};

  mockRegister.mockImplementation((_id: string, callback: (devices: IDeviceInfo[]) => void) => {
    discoverCallback = callback;

    return jest.fn();
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <CanvasContext value={{ selectedDevice: null } as any}>{children}</CanvasContext>
  );
  const hook = renderHook(() => useMenuData(), { wrapper });

  return { discover: (devices: IDeviceInfo[]) => act(() => discoverCallback(devices)), hook };
};

const getMachineRows = (nodes: ReturnType<typeof useMenuData>) =>
  nodes.find((node) => node.label === i18n.lang.topbar.menu.machines)!.children!.filter((node) => node.device);

describe('useMenuData: Find in Beam Studio', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsMobile.mockReturnValue(false);
    mockIsMac.mockReturnValue(true);
    useMenuItemStatusStore.setState({ disabledKeys: new Set() });
  });

  test('is the first root entry, above File, with the web opener as its hint', () => {
    const { hook } = setup();
    const [find, divider, file] = hook.result.current;

    expect(find).toMatchObject({
      disabled: false,
      hint: '⌘/',
      id: 'FIND_IN_BEAM_STUDIO',
      label: i18n.lang.find_in_beam_studio.menu_item,
      type: 'item',
    });
    expect(divider.type).toBe('divider');
    expect(file.label).toBe(i18n.lang.topbar.menu.file);
  });

  test('shows Ctrl+/ on Windows and Linux, and no chord at phone width', () => {
    mockIsMac.mockReturnValue(false);

    expect(setup().hook.result.current[0].hint).toBe('Ctrl+/');

    mockIsMobile.mockReturnValue(true);

    expect(setup().hook.result.current[0].hint).toBeUndefined();
  });

  test('stays disabled outside the editor, like the other editor-only items', () => {
    useMenuItemStatusStore.setState({ disabledKeys: new Set(['FIND_IN_BEAM_STUDIO']) });

    expect(setup().hook.result.current[0].disabled).toBe(true);
  });

  test('publishes the very tree it returns for the palette, and withdraws it on unmount', () => {
    const { hook } = setup();

    expect(useFindMenuSnapshotStore.getState().nodes).toBe(hook.result.current);

    hook.unmount();

    expect(useFindMenuSnapshotStore.getState().nodes).toBeNull();
  });

  test('refreshes the machine rows when a same-name machine replaces another', () => {
    const { discover, hook } = setup();

    discover([makeDevice({})]);
    expect(getMachineRows(hook.result.current)[0].device?.uuid).toBe('uuid-1');

    discover([makeDevice({ serial: 'FAKESERIAL2', uuid: 'uuid-2' })]);
    expect(getMachineRows(hook.result.current)[0].device?.uuid).toBe('uuid-2');
    expect(getMachineRows(hook.result.current)[0].children![0].device?.uuid).toBe('uuid-2');
  });

  test('refreshes the machine rows on a firmware-only change', () => {
    const { discover, hook } = setup();

    discover([makeDevice({})]);
    discover([makeDevice({ version: '5.1.0' })]);

    expect(getMachineRows(hook.result.current)[0].device?.version).toBe('5.1.0');
  });
});
