import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { resolvePresetConfig } from '@core/helpers/layer/layer-config-helper';
import units from '@core/helpers/units';
import type { ILang } from '@core/interfaces/ILang';
import type { ConfigKey, ConfigKeyTypeMap, Preset } from '@core/interfaces/ILayerConfig';

import type { PickerTarget } from './pickerContext';

/** Always shown on a supported laser layer. */
const mainKeys = ['power', 'speed', 'repeat'] as const;
/** Shown when the preset writes them (custom presets saved from a layer carry them). */
const extraKeys = ['minPower', 'height', 'focus', 'focusStep', 'zStep'] as const;

export type ReviewKey = (typeof extraKeys)[number] | (typeof mainKeys)[number];

export interface ReviewRow {
  key: ReviewKey;
  label: string;
  /** set when the targets disagree: each layer's own value, in selection order */
  layers?: Array<{ name: string; value: string }>;
  /** the value every target gets; undefined when it varies by layer */
  value?: string;
}

/** The values a preset writes to each target: the very calculation applyPreset uses. */
export const resolveForTargets = (
  preset: Preset,
  targets: PickerTarget[],
): Array<{ name: string; values: Partial<ConfigKeyTypeMap> }> =>
  targets.map(({ dpi, name }) => ({
    name,
    values: resolvePresetConfig(preset, {
      dpi,
      module: (preset.module ?? LayerModule.LASER_UNIVERSAL) as LayerModuleType,
    }),
  }));

const formatLength = (mm: number, isInch: boolean): string =>
  isInch ? `${units.convertUnit(mm, 'inch', 'mm', 3)} in` : `${mm} mm`;

/** A value as the panel shows it: power in %, speed in mm/s or in/s, lengths in mm or in. */
export const formatReviewValue = (key: ReviewKey, value: number, isInch: boolean, lang: ILang): string => {
  if (key === 'power' || key === 'minPower') return `${value} %`;

  if (key === 'speed') return isInch ? `${units.convertUnit(value, 'inch', 'mm', 2)} in/s` : `${value} mm/s`;

  if (key === 'repeat') return String(value);

  // focus, object height and focus steps are off while negative
  if (value < 0 && key !== 'zStep') return lang.material_picker.off;

  return formatLength(value, isInch);
};

const getLabel = (key: ReviewKey, lang: ILang): string => {
  const t = lang.beambox.right_panel.laser_panel;

  return {
    focus: t.lower_focus,
    focusStep: t.stepwise_focusing,
    height: t.height,
    minPower: t.pwm_advanced_setting,
    power: t.strength,
    repeat: t.repeat,
    speed: t.speed,
    zStep: t.z_step,
  }[key];
};

/**
 * "Settings to apply": power, speed and pass count always, then every other reviewed key the
 * preset writes. A field the targets resolve differently (per-layer dpi overrides) lists each layer.
 */
export const getReviewRows = (
  preset: Preset,
  targets: PickerTarget[],
  { isInch, lang }: { isInch: boolean; lang: ILang },
): ReviewRow[] => {
  const resolved = resolveForTargets(preset, targets);
  const keys: ReviewKey[] = [
    ...mainKeys,
    ...extraKeys.filter((key) => resolved.some(({ values }) => values[key as ConfigKey] !== undefined)),
  ];

  return keys.map((key) => {
    const perLayer = resolved.map(({ name, values }) => {
      const value = values[key as ConfigKey] as number | undefined;

      return { name, value: value === undefined ? '' : formatReviewValue(key, value, isInch, lang) };
    });
    const distinct = new Set(perLayer.map(({ value }) => value));
    const label = getLabel(key, lang);

    return distinct.size > 1 ? { key, label, layers: perLayer } : { key, label, value: perLayer[0]?.value ?? '' };
  });
};
