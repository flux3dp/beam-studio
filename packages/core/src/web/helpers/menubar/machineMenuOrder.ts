/**
 * Order of the machines in the Machines menu, shared by the web menu (TopBar/useMenuData.ts) and
 * the Electron native menu (apps/app/src/node/menu-manager.ts): the machine selected in the tab
 * comes first, the others follow sorted by their displayed name.
 */
export interface MenuDeviceRef {
  name: string;
  source?: string;
  uuid: string;
}

export type SelectedDeviceRef = null | Pick<MenuDeviceRef, 'source' | 'uuid'>;

/** Same comparison as the machine picker (DeviceSelector.tsx), so both list machines alike. */
export const compareDeviceNames = (a: Pick<MenuDeviceRef, 'name'>, b: Pick<MenuDeviceRef, 'name'>): number =>
  a.name.localeCompare(b.name);

/**
 * Matched by uuid, never by name, so two machines with the same name are told apart. When both
 * sides know the discovery source it must match as well (Electron lists a machine once per source).
 */
export const isSelectedDevice = (device: Omit<MenuDeviceRef, 'name'>, selected: SelectedDeviceRef): boolean =>
  !!selected &&
  device.uuid === selected.uuid &&
  (!device.source || !selected.source || device.source === selected.source);

/**
 * Returns a new array (the input is not mutated) and the selected machine, if one of them is it.
 */
export const orderMenuDevices = <T extends MenuDeviceRef>(
  devices: T[],
  selected: SelectedDeviceRef,
): { ordered: T[]; selectedDevice: null | T } => {
  const sorted = [...devices].sort(compareDeviceNames);
  const selectedDevice = sorted.find((device) => isSelectedDevice(device, selected)) ?? null;

  if (!selectedDevice) return { ordered: sorted, selectedDevice: null };

  return { ordered: [selectedDevice, ...sorted.filter((device) => device !== selectedDevice)], selectedDevice };
};
