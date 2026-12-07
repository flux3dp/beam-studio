import colorConstants, { PrintingColors } from '@core/app/constants/color-constants';
import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { laserModules, LayerModule } from '@core/app/constants/layer-module/layer-modules';
import type { EngraveDpiOption } from '@core/app/constants/resolutions';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import toggleFullColorLayer from '@core/helpers/layer/full-color/toggleFullColorLayer';
import { getData, writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { getDefaultPreset } from '@core/helpers/presets/preset-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type { ConfigKey, PresetModel } from '@core/interfaces/ILayerConfig';

/**
 * Only rewrite keys whose value differs by dpi (per preset.dpiOverrides), so manual edits
 * to other keys survive the dpi change. Mirrors the merge in applyPreset, but surgical.
 * @returns whether any key was rewritten
 */
export const applyDpiOverrides = (
  layer: Element,
  prevDpi: EngraveDpiOption,
  newDpi: EngraveDpiOption,
  model: PresetModel,
  batchCmd?: IBatchCommand,
): boolean => {
  const configName = getData(layer, 'configName');

  if (!configName) return false;

  const preset = getDefaultPreset(configName, model, getData(layer, 'module'));
  const oldOverrides = preset?.dpiOverrides?.[prevDpi];
  const newOverrides = preset?.dpiOverrides?.[newDpi];

  if (!oldOverrides && !newOverrides) return false;

  let changed = false;

  for (const key of Object.keys({ ...oldOverrides, ...newOverrides }) as ConfigKey[]) {
    const newValue = newOverrides?.[key] ?? preset![key];

    if (newValue === undefined) continue;

    writeDataLayer(layer, key, newValue as any, { batchCmd });
    changed = true;
  }

  return changed;
};

/**
 * minPower is meaningless once power drops to it, clear it.
 * @returns whether minPower was cleared
 */
export const clearMinPower = (layer: Element, power: number, batchCmd?: IBatchCommand): boolean => {
  const minPower = getData(layer, 'minPower');

  if (!minPower || power > minPower) return false;

  writeDataLayer(layer, 'minPower', 0, { batchCmd });

  return true;
};

/**
 * Toggling fullcolor also repaints the layer and, when turning it off, resets colors that only
 * exist in full color mode.
 * @returns whether the layer color was reset
 */
export const applyFullColor = (layer: Element, fullcolor: boolean, batchCmd: IBatchCommand): boolean => {
  if (getData(layer, 'fullcolor') === fullcolor) return false;

  let colorChanged = false;

  if (!fullcolor && !colorConstants.printingLayerColor.includes(getData(layer, 'color') as PrintingColors)) {
    writeDataLayer(layer, 'color', PrintingColors.BLACK, { batchCmd });
    colorChanged = true;
  }

  const cmd = toggleFullColorLayer(layer, { val: fullcolor });

  if (cmd && !cmd.isEmpty()) batchCmd.addSubCommand(cmd);

  return colorChanged;
};

/**
 * Recommended backlash (mm) for a high quality layer, or null when the model has none. On fbm2 the
 * backends use a high quality laser layer's own backlash instead of their speed-based default,
 * which is tuned for the normal acceleration.
 * @param speed layer speed in mm/s
 */
export const getHighQualityBacklash = (
  workarea: WorkAreaModel,
  speed: number,
  module: LayerModuleType,
): null | number => {
  if (workarea !== 'fbm2' || !laserModules.has(module)) return null;

  if (module === LayerModule.LASER_1064) return 0.1;

  if (speed <= 100) return 0.08;

  if (speed < 200) return 0.16;

  return 0.24;
};

/**
 * Where a recommended backlash exists, a high quality layer carries its own backlash and one-way
 * setting, both only shown in the advanced block while high quality is on. Fill the recommended
 * backlash when turning it on; clear both when turning it off, so no hidden value keeps applying.
 * A layer already in the requested state is left alone: in a mixed selection the switch turns
 * every layer off, and a normal layer's own backlash and one-way setting (dev options) must stay.
 */
export const applyHighQuality = (
  layer: Element,
  highQuality: boolean,
  workarea: WorkAreaModel,
  batchCmd?: IBatchCommand,
): void => {
  if (Boolean(getData(layer, 'highQuality')) === highQuality) return;

  writeDataLayer(layer, 'highQuality', highQuality, { batchCmd });

  const module = getData(layer, 'module');
  const recommended = module ? getHighQualityBacklash(workarea, getData(layer, 'speed') ?? 0, module) : null;

  if (recommended === null) return;

  writeDataLayer(layer, 'backlash', highQuality ? recommended : 0, { batchCmd });

  if (!highQuality) writeDataLayer(layer, 'oneWayEngraving', false, { batchCmd });
};
