import { pick } from 'remeda';

import colorConstants, { PrintingColors } from '@core/app/constants/color-constants';
import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { laserModules, LayerModule } from '@core/app/constants/layer-module/layer-modules';
import type { EngraveDpiOption } from '@core/app/constants/resolutions';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import toggleFullColorLayer from '@core/helpers/layer/full-color/toggleFullColorLayer';
import { getData, writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { getLayerMaterialPresetValues } from '@core/helpers/materials/material-apply';
import { getDefaultPreset } from '@core/helpers/presets/preset-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type { ConfigKey, ConfigKeyTypeMap, PresetModel } from '@core/interfaces/ILayerConfig';
import type { DocumentState } from '@core/interfaces/Preference';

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

  // New mode: material presets are flat (per-DPI siblings, see switchPresetDpiGroup), so a
  // resolved material ref has no legacy dpiOverrides to replay
  if (getLayerMaterialPresetValues(layer)) return false;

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

/** The document add-ons, which getExportOpt turns into the task's expected_module */
export type AddOns = Pick<DocumentState, 'enable-4c' | 'enable-1064'>;

const getAddOns = (): AddOns => pick(useDocumentStore.getState(), ['enable-1064', 'enable-4c']);

/**
 * Default backlash (mm) the backends use for a high quality layer that does not override it, or
 * null when the model has none of its own (the normal speed-based default applies then). Shown as
 * the automatic value and filled in when the override is turned on.
 * Keep in sync with get_backlash_compensation in fluxclient and Swiftray.
 * @param speed layer speed in mm/s
 */
export const getHighQualityBacklash = (
  workarea: WorkAreaModel,
  speed: number,
  module: LayerModuleType,
  addOns: AddOns = getAddOns(),
): null | number => {
  if (workarea !== 'fbm2' || !laserModules.has(module)) return null;

  // 0.08 more per 100 mm/s step, at most 0.32; in hundredths so the steps stay exact
  const value = ((Math.min(Math.floor(speed / 100), 3) + 1) * 8) / 100;
  // expected_module LASER_1064 counts every layer as 1064
  const is1064 = module === LayerModule.LASER_1064 || (addOns['enable-1064'] && !addOns['enable-4c']);

  // the fixed 1064 value was not tuned for higher speeds, so it only acts as a floor
  return is1064 ? Math.max(value, 0.1) : value;
};

/**
 * Default min padding (mm) the backends use for a high quality layer, or null when the model has
 * none of its own. With an add-on, at least the add-on's own (MACHINE_MODULE_MIN_PADDING).
 * Keep in sync with get_default_min_padding in fluxclient and Swiftray.
 * @param speed layer speed in mm/s
 */
export const getHighQualityMinPadding = (
  workarea: WorkAreaModel,
  speed: number,
  module: LayerModuleType,
  addOns: AddOns = getAddOns(),
): null | number => {
  if (workarea !== 'fbm2' || !laserModules.has(module)) return null;

  const addOnPadding = addOns['enable-1064'] ? 25 : addOns['enable-4c'] ? 20 : 0;

  return Math.max(speed >= 300 ? 30 : 20, addOnPadding);
};

/**
 * Whether a high quality layer has settings of its own on this model: one-way engraving, backlash
 * and min padding, shown at the top of the advanced block instead of the dev block.
 */
export const hasHighQualitySettings = (workarea: WorkAreaModel, module: LayerModuleType): boolean =>
  getHighQualityBacklash(workarea, 0, module) !== null;

/** What the override side effects need to know about a layer, or about the panel state in the modal */
export interface OverrideContext {
  highQuality: boolean;
  module: LayerModuleType;
  speed: number;
}

type ConfigChanges = Partial<ConfigKeyTypeMap>;

/**
 * Turning the backlash override on starts from the value the backends would use, off clears the
 * value so nothing hidden is left on the layer.
 */
export const getBacklashOverrideChanges = (
  enabled: boolean,
  workarea: WorkAreaModel,
  { highQuality, module, speed }: OverrideContext,
): ConfigChanges => {
  const auto = highQuality ? getHighQualityBacklash(workarea, speed, module) : null;

  return { backlash: enabled ? (auto ?? 0) : 0, backlashOverride: enabled };
};

/** Same as getBacklashOverrideChanges, for the min padding override */
export const getMinPaddingOverrideChanges = (
  enabled: boolean,
  workarea: WorkAreaModel,
  { highQuality, module, speed }: OverrideContext,
): ConfigChanges => {
  const auto = highQuality ? getHighQualityMinPadding(workarea, speed, module) : null;

  return { minPadding: enabled ? (auto ?? 0) : 0, minPaddingOverride: enabled };
};

/**
 * Where a high quality layer has settings of its own (shown in the advanced block only while high
 * quality is on), turning it off clears them, so no hidden value keeps applying. Turning it on
 * needs nothing: the backends pick the defaults until an override is switched on.
 */
export const getHighQualityChanges = (
  highQuality: boolean,
  workarea: WorkAreaModel,
  module: LayerModuleType,
): ConfigChanges => {
  if (highQuality || !hasHighQualitySettings(workarea, module)) return { highQuality };

  return {
    backlash: 0,
    backlashOverride: false,
    highQuality,
    minPadding: 0,
    minPaddingOverride: false,
    oneWayEngraving: false,
  };
};

const getOverrideContext = (layer: Element): OverrideContext => ({
  highQuality: Boolean(getData(layer, 'highQuality')),
  module: getData(layer, 'module') ?? LayerModule.LASER_UNIVERSAL,
  speed: getData(layer, 'speed') ?? 0,
});

const writeChanges = (layer: Element, changes: ConfigChanges, batchCmd?: IBatchCommand): void => {
  (Object.keys(changes) as ConfigKey[]).forEach((key) => {
    writeDataLayer(layer, key, changes[key] as any, { batchCmd });
  });
};

/**
 * A layer already in the requested state is left alone: in a mixed selection the switch turns
 * every layer off, and a normal layer's own backlash and one-way setting (dev options) must stay.
 */
export const applyHighQuality = (
  layer: Element,
  highQuality: boolean,
  workarea: WorkAreaModel,
  batchCmd?: IBatchCommand,
): void => {
  const context = getOverrideContext(layer);

  if (context.highQuality === highQuality) return;

  writeChanges(layer, getHighQualityChanges(highQuality, workarea, context.module), batchCmd);
};

export const applyBacklashOverride = (
  layer: Element,
  enabled: boolean,
  workarea: WorkAreaModel,
  batchCmd?: IBatchCommand,
): void => writeChanges(layer, getBacklashOverrideChanges(enabled, workarea, getOverrideContext(layer)), batchCmd);

export const applyMinPaddingOverride = (
  layer: Element,
  enabled: boolean,
  workarea: WorkAreaModel,
  batchCmd?: IBatchCommand,
): void => writeChanges(layer, getMinPaddingOverrideChanges(enabled, workarea, getOverrideContext(layer)), batchCmd);
