import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { getConfigKeys, getData } from '@core/helpers/layer/layer-config-helper';
import type { ConfigKey } from '@core/interfaces/ILayerConfig';
import type { PresetValues } from '@core/interfaces/IMaterial';

/**
 * Live parameters for the current module. A parameter the selected layers disagree on is read
 * from the current layer: the config store merges some of them (height takes the largest).
 */
export const captureLayerValues = (module: LayerModuleType): PresetValues => {
  const state = useConfigPanelStore.getState().getState();
  const layer = layerManager.getCurrentLayerElement();
  const values: Record<string, unknown> = {};

  for (const key of ['dpi', ...getConfigKeys(module)] as ConfigKey[]) {
    const value = state[key]?.hasMultiValue ? getData(layer, key, true) : state[key]?.value;

    if (value !== undefined) values[key] = value;
  }

  return values as PresetValues;
};

/** Whether a layer carries exactly these values */
export const doesLayerMatchValues = (layer: Element, module: LayerModuleType, values: PresetValues): boolean =>
  getData(layer, 'module') === module &&
  Object.entries(values).every(([key, value]) => getData(layer, key as ConfigKey, true) === value);
