import { isBareModelKey } from '@core/app/components/dialogs/MaintenanceChecklist/utils';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { machineKeyOf } from '@core/helpers/maintenance/records';
import type { MachineMaintenanceRecord } from '@core/helpers/maintenance/records';
import { isSelectedDevice } from '@core/helpers/menubar/machineMenuOrder';
import type { SelectedDeviceRef } from '@core/helpers/menubar/machineMenuOrder';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

export interface MachineEntry {
  device?: IDeviceInfo;
  key: string;
  model: WorkAreaModel;
  name?: string;
  selected: boolean;
}

/** A remembered machine supplies identity only. Status, address and dashboard always require discovery. */
export function buildRoster(
  devices: IDeviceInfo[],
  records: Record<string, MachineMaintenanceRecord> | undefined,
  selected: SelectedDeviceRef,
): MachineEntry[] {
  const entries = new Map<string, MachineEntry>();

  for (const { machineKey: key, model, nickname } of Object.values(records ?? {})) {
    if (!isBareModelKey(key)) entries.set(key, { key, model, name: nickname, selected: false });
  }

  for (const device of devices) {
    const key = machineKeyOf(device);

    if (!key || entries.get(key)?.selected) continue;

    entries.set(key, {
      device,
      key,
      model: device.model,
      name: device.name,
      selected: isSelectedDevice(device, selected),
    });
  }

  return [...entries.values()].sort(
    (a, b) =>
      Number(b.selected) - Number(a.selected) ||
      (a.name ?? a.key).localeCompare(b.name ?? b.key) ||
      a.key.localeCompare(b.key),
  );
}
