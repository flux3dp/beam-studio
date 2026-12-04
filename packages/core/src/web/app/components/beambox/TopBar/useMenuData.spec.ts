import { act, renderHook } from '@testing-library/react';

import type { IDeviceInfo } from '@core/interfaces/IDevice';

let pushDevices: (devices: IDeviceInfo[]) => void = () => {};

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: {
    register: (_id: string, cb: (devices: IDeviceInfo[]) => void) => {
      pushDevices = cb;

      return () => {};
    },
  },
}));
jest.mock('@core/helpers/is-web', () => () => false);

import type { MenuNode } from './useMenuData';
import useMenuData from './useMenuData';

const device = (model: string): IDeviceInfo => ({ model, name: `name-${model}`, serial: `serial-${model}`, uuid: `uuid-${model}` }) as IDeviceInfo;
const ids = (node: MenuNode): string[] => [node.id ?? '', ...(node.children ?? []).flatMap(ids)];
/** every id in the submenu of the machine with this model */
const machineIds = (menu: MenuNode[], model: string): string[] => {
  const find = (nodes: MenuNode[]): MenuNode | undefined =>
    nodes.reduce<MenuNode | undefined>((found, n) => found ?? (n.id === `serial-${model}` ? n : find(n.children ?? [])), undefined);
  const node = find(menu);

  return node ? ids(node) : [];
};

describe('test useMenuData machine submenu', () => {
  const render = (models: string[]) => {
    const { result } = renderHook(() => useMenuData());

    act(() => pushDevices(models.map(device)));

    return result.current as unknown as MenuNode[];
  };

  test('the parameter test is offered on a HEXA G only', () => {
    const menu = render(['fhx2galvo', 'fhx2rf', 'fbb2', 'fpm1']);

    expect(machineIds(menu, 'fhx2galvo')).toContain('PARAMETER_TEST');
    ['fhx2rf', 'fbb2', 'fpm1'].forEach((model) => {
      expect(machineIds(menu, model).length).toBeGreaterThan(0);
      expect(machineIds(menu, model)).not.toContain('PARAMETER_TEST');
    });
  });

  test('a HEXA G keeps the entries it had', () => {
    const galvo = machineIds(render(['fhx2galvo']), 'fhx2galvo');

    expect(galvo).toEqual(expect.arrayContaining(['DASHBOARD', 'MACHINE_INFO', 'GALVO_CO2_SETTINGS', 'CALIBRATE_BEAMBOX_CAMERA']));
    // it sits just before the galvo settings it belongs with
    expect(galvo.indexOf('PARAMETER_TEST')).toBe(galvo.indexOf('GALVO_CO2_SETTINGS') - 1);
  });
});
