import type { IDeviceInfo } from '@core/interfaces/IDevice';

/** Serial reported by machines that are not identified yet; the top bar never counts it either. */
export const PLACEHOLDER_SERIAL = 'XXXXXXXXXX';

const SERIAL_PREFIX = 'serial:';
const UUID_PREFIX = 'uuid:';

export const isMeaningfulSerial = (serial: string | undefined): serial is string => {
  const trimmed = serial?.trim();

  return Boolean(trimmed) && trimmed !== PLACEHOLDER_SERIAL && !/^x+$/i.test(trimmed!);
};

/** A UUID that can tell one machine from another: present and not all zeros. */
export const isGenuineUuid = (uuid: string | undefined): uuid is string => {
  const trimmed = uuid?.trim();

  return Boolean(trimmed) && !/^[0-]+$/.test(trimmed!);
};

export const serialKey = (serial: string): string => `${SERIAL_PREFIX}${serial}`;

export const uuidKey = (uuid: string): string => `${UUID_PREFIX}${uuid}`;

export const isUuidKey = (key: string): boolean => key.startsWith(UUID_PREFIX);

/**
 * The physical identity a checklist belongs to: the serial when it is meaningful, otherwise a genuine
 * UUID in its own namespace. Name, model and address never identify a machine, and a missing or
 * placeholder identity gives no key at all (the checklist then shows its empty state).
 */
export const checklistKeyOf = (device: null | Pick<IDeviceInfo, 'serial' | 'uuid'> | undefined): null | string => {
  if (!device) return null;

  if (isMeaningfulSerial(device.serial)) return serialKey(device.serial);

  if (isGenuineUuid(device.uuid)) return uuidKey(device.uuid);

  return null;
};

/** The serial behind a key, or undefined for a UUID-only machine. */
export const serialOfKey = (key: string): string | undefined =>
  key.startsWith(SERIAL_PREFIX) ? key.slice(SERIAL_PREFIX.length) : undefined;

/** The UUID behind a key, or undefined for a machine keyed by its serial. */
export const uuidOfKey = (key: string): string | undefined =>
  isUuidKey(key) ? key.slice(UUID_PREFIX.length) : undefined;

/** The last characters of a serial, enough to tell two machines with the same name apart. */
export const serialSuffixOfKey = (key: string): string | undefined => {
  const serial = serialOfKey(key);

  return serial ? serial.slice(-4) : undefined;
};

/**
 * The key the maintenance checklist uses for the same machine (`machineKeyOf`: serial, else UUID), or
 * undefined when that would be a placeholder or a key another list entry could share. A UUID-only
 * machine needs its live device to tell an empty serial (maintenance keys it by UUID) from a
 * placeholder one (maintenance would key it by the placeholder, shared by every such machine).
 */
export const maintenanceKeyFor = (
  key: string,
  device?: null | Pick<IDeviceInfo, 'serial' | 'uuid'>,
): string | undefined => {
  const serial = serialOfKey(key);

  if (serial) return serial;

  if (device && !device.serial && isGenuineUuid(device.uuid) && uuidKey(device.uuid) === key) return device.uuid;

  return undefined;
};
