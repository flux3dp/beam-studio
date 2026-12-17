import { promarkModels } from '@core/app/actions/beambox/constant';
import { workareaConstants, workAreaSet } from '@core/app/constants/workarea-constants';
import i18n from '@core/helpers/i18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';
import type { ILang } from '@core/interfaces/ILang';

/** Addresses fluxghost reports for machines on a USB (network-over-USB) link */
const USB_ADDRESSES = ['10.55.0.1', '10.55.0.17'];

const IPV4 = /^(\d{1,3}\.){3}\d{1,3}$/;
const IPV6 = /^[0-9a-f]*:[0-9a-f:.]*:[0-9a-f.]*(%[\w.-]+)?$/i;

export type DeviceTransport = 'network' | 'usb' | undefined;

/** USB for the known USB addresses and Promark (which connects over USB through Swiftray), network for a usable IP */
export const getDeviceTransport = (
  device: Partial<Pick<IDeviceInfo, 'connectionType' | 'source'>> & Pick<IDeviceInfo, 'ipaddr' | 'model'>,
): DeviceTransport => {
  const ipaddr = device.ipaddr?.trim() ?? '';

  // Swiftray devices (BeamGo) have no ipaddr and report their own connection type
  if (device.source === 'swiftray' && device.connectionType) return device.connectionType === 'USB' ? 'usb' : 'network';

  if (USB_ADDRESSES.includes(ipaddr) || (promarkModels as ReadonlySet<string>).has(device.model)) return 'usb';

  if (ipaddr && !['0.0.0.0', '::'].includes(ipaddr) && (IPV4.test(ipaddr) || IPV6.test(ipaddr))) return 'network';

  return undefined;
};

export interface DeviceIdentityParts {
  /** "USB" for a USB link, else the reported IP when it is a usable address */
  address?: string;
  /** Work-area label of a recognized model only (never getWorkarea's fallback) */
  model?: string;
}

export const getDeviceIdentityParts = (
  device: Pick<IDeviceInfo, 'ipaddr' | 'model'>,
  lang: ILang = i18n.lang,
): DeviceIdentityParts => {
  const parts: DeviceIdentityParts = {};

  if (device.model && workAreaSet.has(device.model)) {
    parts.model = workareaConstants[device.model].label;
  }

  const transport = getDeviceTransport(device);

  if (transport === 'usb') parts.address = lang.topbar.menu.log.usb;
  else if (transport === 'network') parts.address = device.ipaddr.trim();

  return parts;
};

/**
 * Firmware version as shown to the user: "6.5.7" and "v6.5.7" both become "v6.5.7" (suffixes such as -beta are kept);
 * empty values and placeholders without a digit are left out
 */
export const getFirmwareLabel = (version: string | undefined): string | undefined => {
  const trimmed = version?.trim();

  if (!trimmed || !/\d/.test(trimmed)) return undefined;

  return /^\d/.test(trimmed) ? `v${trimmed}` : trimmed;
};
