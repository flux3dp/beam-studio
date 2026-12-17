import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import presets from '@core/app/constants/presets';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { fhx2rfWatts, get as getDevice, type Hexa2RfWatt } from '@core/helpers/device/deviceStore';
import i18n from '@core/helpers/i18n';
import storage from '@core/implementations/storage';

import { prepareTemplateLayers } from './scoreLayers';
import { formatOperations } from './text';
import { type TemplateOperation, templateOperations } from './types';

const chooseWatt = async (uuid: string | undefined): Promise<Hexa2RfWatt | null> => {
  // The initial canvas watt and getHexa2RfWatt's fallback do not represent a user choice.
  const device = uuid && useGlobalPreferenceStore.getState().model === 'fhx2rf' ? getDevice(uuid) : undefined;

  if (device?.model === 'fhx2rf' && fhx2rfWatts.includes(device.watt)) return device.watt;

  const { alert, project_templates: t } = i18n.lang;

  return new Promise((resolve) => {
    alertCaller.popUp({
      buttons: [
        { isDismiss: true, isLeft: true, label: alert.cancel, onClick: () => resolve(null) },
        ...fhx2rfWatts.map((watt) => ({ label: `${watt} W`, onClick: () => resolve(watt) })),
      ],
      caption: getWorkarea('fhx2rf').label,
      footerLayout: 'stack-below-600',
      message: t.rf_choose_watt,
    });
  });
};

const confirmUnsetLayers = async (missing: TemplateOperation[], watt: Hexa2RfWatt): Promise<boolean> => {
  const { alert, project_templates: t } = i18n.lang;

  return new Promise((resolve) => {
    alertCaller.popUp({
      buttons: [
        { isDismiss: true, label: alert.cancel, onClick: () => resolve(false) },
        { className: 'primary', label: t.open_project, onClick: () => resolve(true) },
      ],
      caption: `${getWorkarea('fhx2rf').label} ${watt} W`,
      footerLayout: 'stack-below-600',
      message: sprintf(t.rf_missing_presets, formatOperations(missing, t.operation_joiner)),
      messageIcon: 'warning',
    });
  });
};

/** Work on a detached copy, after checksum validation. Each sheet can have its own material. */
export const prepareHexaRfTemplate = async (scene: string) => {
  const uuid = storage.get('selected-device');
  const watt = await chooseWatt(uuid);

  if (!watt) return null;

  const { layers, operation, root } = prepareTemplateLayers(scene);
  const missing = new Set<TemplateOperation>();
  const { pxHeight, pxWidth } = getWorkarea('fhx2rf');

  root.setAttribute('data-workarea', 'fhx2rf');
  root.setAttribute('width', String(pxWidth));
  root.setAttribute('height', String(pxHeight));
  root.setAttribute('viewBox', `0 0 ${pxWidth} ${pxHeight}`);

  for (const layer of layers) {
    const name = operation(layer)?.toLowerCase();
    const kind = templateOperations.find((op) => op === name);
    const key = layer.getAttribute('data-configName');
    const preset = key ? presets[key]?.[`fhx2rf_${watt}`]?.[LayerModule.LASER_UNIVERSAL] : undefined;

    // Score has no RF preset. Never turn it into a through-cut, or treat an unkeyed
    // paper layer's Beambox II settings as a match.
    if (!kind || kind === 'score' || preset?.power === undefined || preset.speed === undefined) {
      layer.setAttribute('data-strength', '0');
      layer.removeAttribute('data-speed');
      layer.removeAttribute('data-configName');
      missing.add(kind ?? 'cut');
      continue;
    }

    layer.setAttribute('data-strength', String(preset.power));
    layer.setAttribute('data-speed', String(preset.speed));
    layer.setAttribute('data-repeat', String(preset.repeat ?? 1));
  }

  if (missing.size && !(await confirmUnsetLayers([...missing], watt))) return null;

  return { drawing: new XMLSerializer().serializeToString(root), uuid, watt };
};
