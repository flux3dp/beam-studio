import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { getConfigKeys, getData } from '@core/helpers/layer/layer-config-helper';
import type { ConfigKey } from '@core/interfaces/ILayerConfig';
import type { PresetValues } from '@core/interfaces/IMaterial';

/**
 * Live parameters for the current module. For a parameter the selected layers disagree on,
 * the config store holds the current layer's value.
 */
export const captureLayerValues = (module: LayerModuleType): PresetValues => {
  const state = useConfigPanelStore.getState().getState();
  const values: PresetValues = { dpi: state.dpi.value };

  for (const key of getConfigKeys(module)) {
    const value = state[key]?.value;

    if (value !== undefined) (values as Record<string, unknown>)[key] = value;
  }

  return values;
};

/** Whether a layer carries exactly these values */
export const doesLayerMatchValues = (layer: Element, module: LayerModuleType, values: PresetValues): boolean =>
  getData(layer, 'module') === module &&
  Object.entries(values).every(([key, value]) => getData(layer, key as ConfigKey, true) === value);
