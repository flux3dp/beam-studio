import { useEffect, useMemo, useState } from 'react';

import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { workareaConstants, workAreaSet } from '@core/app/constants/workarea-constants';
import { getDeviceIdentityParts } from '@core/helpers/device/deviceIdentity';
import { useDeviceList } from '@core/helpers/hooks/useDeviceList';
import { checklistKeyOf, serialSuffixOfKey } from '@core/helpers/machineChecklist/identity';
import { rememberMachine, resolveKey, useMachineProgressStore } from '@core/helpers/machineChecklist/progress';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

/** How long a machine may be missing from discovery after the checklist opens before it reads as offline */
export const LOOKING_FOR_MS = 5000;

export type MachineAvailability = 'live' | 'looking' | 'offline';

export interface ChecklistMachine {
  availability: MachineAvailability;
  /** Address of a live machine, otherwise the end of its serial: what tells two same-name machines apart */
  distinguisher?: string;
  key: string;
  /** The discovered device with this identity, never one that merely shares its name or model */
  liveDevice?: IDeviceInfo;
  model?: string;
  modelLabel?: string;
  name: string;
}

const isWorkAreaModel = (model: string | undefined): model is WorkAreaModel =>
  Boolean(model) && (workAreaSet as ReadonlySet<string>).has(model!);

/** Work-area label of a recognized model only */
const modelLabelOf = (model: string | undefined): string | undefined =>
  isWorkAreaModel(model) ? workareaConstants[model].label : undefined;

export const describeMachine = (
  key: string,
  liveDevice: IDeviceInfo | undefined,
  stored: { model?: string; name?: string } | undefined,
): Omit<ChecklistMachine, 'availability'> => {
  const model = liveDevice?.model || stored?.model;
  const address = liveDevice ? getDeviceIdentityParts(liveDevice).address : undefined;
  const suffix = serialSuffixOfKey(key);

  return {
    distinguisher: address ?? (suffix ? `…${suffix}` : undefined),
    key,
    liveDevice,
    model,
    modelLabel: modelLabelOf(model),
    name: liveDevice?.name || stored?.name || modelLabelOf(model) || '',
  };
};

/** One line naming a machine: name · model · address or serial suffix. Machine names are plain text. */
export const machineLabel = ({ distinguisher, modelLabel, name }: Omit<ChecklistMachine, 'availability' | 'key'>) =>
  [name, modelLabel, distinguisher].filter(Boolean).join(' · ');

/**
 * The live devices with a checklist identity, keyed by it. Placeholder serials are already dropped
 * by `useDeviceList`; a device without a usable identity is left out.
 */
export const useLiveChecklistDevices = (): Map<string, IDeviceInfo> => {
  const devices = useDeviceList('machine-checklist', {
    signature: (device) => `${device.serial}|${device.uuid}|${device.name}|${device.model}|${device.ipaddr}`,
  });
  const data = useMachineProgressStore((state) => state.data);

  return useMemo(() => {
    const map = new Map<string, IDeviceInfo>();

    for (const device of devices) {
      const key = checklistKeyOf(device);

      if (key) map.set(resolveKey(key, data), device);
    }

    return map;
  }, [devices, data]);
};

/**
 * The machine a checklist is open for: its live device when discovery lists that exact identity,
 * otherwise what this profile remembers. Shortly after opening a missing machine is "looking",
 * afterwards "offline". Another machine's online state never stands in for it.
 */
export const useChecklistMachine = (key: string, liveDevices: Map<string, IDeviceInfo>): ChecklistMachine => {
  const stored = useMachineProgressStore((state) => state.data.machines[key]?.identity);
  const liveDevice = liveDevices.get(key);
  const isLive = Boolean(liveDevice);
  const [timedOutKey, setTimedOutKey] = useState<null | string>(null);

  useEffect(() => {
    if (isLive) return undefined;

    const timer = setTimeout(() => setTimedOutKey(key), LOOKING_FOR_MS);

    return () => clearTimeout(timer);
  }, [key, isLive]);

  // keep the last known name and model fresh while the machine is in reach
  const liveSignature = liveDevice ? `${liveDevice.name}|${liveDevice.model}` : '';

  useEffect(() => {
    if (liveDevice) rememberMachine(liveDevice);
    // the signature covers what is remembered
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [liveSignature]);

  let availability: MachineAvailability = 'live';

  if (!isLive) availability = timedOutKey === key ? 'offline' : 'looking';

  return { ...describeMachine(key, liveDevice, stored), availability };
};
