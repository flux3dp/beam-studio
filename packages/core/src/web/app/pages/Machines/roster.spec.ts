import type { MachineMaintenanceRecord } from '@core/helpers/maintenance/records';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { buildRoster } from './roster';

jest.mock('@core/app/components/dialogs/MaintenanceChecklist/utils', () => ({
  isBareModelKey: (key: string) => key.startsWith('model:'),
}));
jest.mock('@core/helpers/maintenance/records', () => ({
  machineKeyOf: (device: IDeviceInfo) => device.serial || device.uuid,
}));

const record = (machineKey: string): MachineMaintenanceRecord => ({
  machineKey,
  model: 'fbm2',
  nickname: 'Workshop',
  tasks: {},
});
const live = {
  ipaddr: '192.0.2.1',
  model: 'fbm2',
  name: 'Studio',
  serial: 'A',
  st_id: 16,
  st_prog: 0.64,
  uuid: '1',
} as IDeviceInfo;

test('uses discovery for status and retains only actual saved machines when offline', () => {
  const saved = { A: record('A'), B: record('B'), generic: record('model:fbm2') };
  const roster = buildRoster([live], saved, { uuid: '1' });

  expect(roster).toHaveLength(2);
  expect(roster[0]).toMatchObject({ device: live, key: 'A', name: 'Studio', selected: true });
  expect(roster[1]).toEqual({ key: 'B', model: 'fbm2', name: 'Workshop', selected: false });
  expect(buildRoster([], saved, { uuid: '1' }).every((entry) => !entry.device)).toBe(true);
});

test('same names do not merge different machines, and a missing serial falls back to UUID', () => {
  const second = { ...live, serial: '', uuid: '2' };

  expect(buildRoster([live, second], undefined, { uuid: '2' }).map((r) => r.key)).toEqual(['2', 'A']);
  expect(buildRoster([], undefined, null)).toEqual([]);
});
