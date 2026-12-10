import i18n from '@core/helpers/i18n';
import type { ConfigItem, Preset } from '@core/interfaces/ILayerConfig';

// the only built-in preset that needs the diode add-on (beamo only)
export const DIODE_PRESET_KEY = 'stainless_steel_bw_engraving_diode';

interface Context {
  /** the panel's merged diode value: on if any selected layer is on, hasMultiValue if they disagree */
  diode: ConfigItem<number>;
  /** Diode Laser in Document Settings */
  isDiodeEnabled: boolean;
}

/**
 * Why a preset cannot be applied to the selected layers now, or null when it can.
 * Only checks availability: a layer that already uses the preset keeps it.
 */
export const getPresetUnavailableReason = (
  preset: Pick<Preset, 'isDefault' | 'key'> | undefined,
  { diode, isDiodeEnabled }: Context,
): null | string => {
  if (!preset?.isDefault || preset.key !== DIODE_PRESET_KEY) return null;

  const t = i18n.lang.beambox.right_panel.laser_panel;

  if (!isDiodeEnabled) return t.diode_required_document;

  if (diode.value !== 1 || diode.hasMultiValue) return t.diode_required_layer;

  return null;
};
