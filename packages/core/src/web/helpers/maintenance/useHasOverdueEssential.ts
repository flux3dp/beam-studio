import { useMemo } from 'react';

import { getScheduleForModel } from '@core/app/constants/maintenance';
import { useStorageStore } from '@core/app/stores/storageStore';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { essentialCounts } from './essentialCounts';
import { getPrimaryMaterial, machineKeyOf } from './records';

/**
 * Whether the machine has an overdue essential maintenance task (PRD R4): the dot on the top bar's machine button
 * and on its menu's Maintenance Checklist item. Follows the stored records, so it updates when a task is marked
 * from any tab, and is independent of the after-job reminder preference.
 */
export const useHasOverdueEssential = (device: IDeviceInfo | null | undefined): boolean => {
  const records = useStorageStore((state) => state['maintenance-records']);

  return useMemo(() => {
    if (!device) return false;

    const schedule = getScheduleForModel(device.model);

    // Models without a published schedule have nothing to be overdue on.
    if (!schedule) return false;

    const record = records?.[machineKeyOf(device)];

    return essentialCounts(schedule, record, getPrimaryMaterial(record)).overdue > 0;
  }, [records, device]);
};
