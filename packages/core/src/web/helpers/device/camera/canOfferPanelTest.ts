import { legacyBeamSeriesModels } from '@core/app/actions/beambox/constant';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

const panelModels = new Set<string>(['ado1', 'fad1', 'fbb2', 'fbm2', 'fhx2rf']);

export const hasCameraPanel = (device: IDeviceInfo): boolean =>
  device.source !== 'swiftray' && (legacyBeamSeriesModels.has(device.model) || panelModels.has(device.model));

export const canOfferPanelTest = (device: IDeviceInfo): boolean => {
  if (
    !panelModels.has(device.model) ||
    device.source !== 'lan' ||
    device.password ||
    window.location.protocol === 'https:'
  ) {
    return false;
  }

  const parts = device.ipaddr?.split('.');

  if (parts?.length !== 4 || !parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255)) {
    return false;
  }

  const [first, second] = parts.map(Number);

  return first === 10 || (first === 172 && second >= 16 && second <= 31) || (first === 192 && second === 168);
};
