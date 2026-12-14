import { type LayerModuleType, printingModules } from '@core/app/constants/layer-module/layer-modules';
import { LaserType } from '@core/app/constants/promark-constants';
import { dpiValueMap } from '@core/app/constants/resolutions';
import { useStorageStore } from '@core/app/stores/storageStore';
import i18n from '@core/helpers/i18n';
import { uvFrequencyToPower } from '@core/helpers/layer/uvPowerFrequency';
import units from '@core/helpers/units';
import type { PresetModel } from '@core/interfaces/ILayerConfig';
import type { PresetValues } from '@core/interfaces/IMaterial';

export interface PresetParamPill {
  label: string;
  value: string;
}

/**
 * The key-parameter pills of a preset row, matching the machine context
 */
export const getPresetDisplayParams = (
  values: PresetValues,
  { model, module }: { model: PresetModel; module: LayerModuleType },
): PresetParamPill[] => {
  const lang = i18n.lang.beambox.right_panel.laser_panel;
  const innerEngravingLang = i18n.lang.inner_engraving_settings;
  const pills: PresetParamPill[] = [];
  const push = (label: string, value: number | string | undefined, unit = '') => {
    if (value !== undefined) pills.push({ label, value: `${value}${unit}` });
  };
  // Same display rule as SpeedBlock: in/s with 2 decimals when default-units is inches
  const pushSpeed = (speed: number | undefined) =>
    useStorageStore.getState().isInch
      ? push(lang.speed, speed === undefined ? undefined : units.convertUnit(speed, 'inch', 'mm', 2), ' in/s')
      : push(lang.speed, speed, ' mm/s');

  if (printingModules.has(module)) {
    push(lang.ink_saturation, values.ink);
    push(lang.print_multipass, values.multipass);
    push(lang.repeat, values.repeat);

    return pills;
  }

  if (model.startsWith('fpm1_')) {
    const isMopa = model.startsWith('fpm1_1');
    const isUV = model === 'fpm1_inner_engraving' || model.startsWith(`fpm1_${LaserType.UV}_`);
    // The default UV presets carry a frequency only; the power it stands for is what the panel shows
    const uvPower =
      isUV && values.frequency !== undefined ? Math.round(uvFrequencyToPower(values.frequency) * 10) / 10 : undefined;

    push(lang.strength, values.power ?? uvPower, '%');
    pushSpeed(values.speed);

    if (isMopa) {
      push(lang.pulse_width, values.pulseWidth, ' ns');
    } else {
      push(lang.dottingTime, values.dottingTime, ' µs');
      push(lang.fill_interval, values.fillInterval, ' mm');
    }

    push(lang.frequency, values.frequency, ' kHz');
    // Inner engraving: what tells the dotting presets apart
    push(innerEngravingLang.point_spacing, values.stlPointSpacing, ' mm');
    push(innerEngravingLang.layer_height, values.stlLayerSpacing, ' mm');

    return pills;
  }

  push(lang.strength, values.power, '%');
  pushSpeed(values.speed);
  push(lang.repeat, values.repeat);

  if (values.dpi) push('DPI', dpiValueMap[values.dpi]);

  return pills;
};
