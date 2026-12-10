import { inchLabels, presetNames } from '@core/app/constants/presetNames';
import type { ILang } from '@core/interfaces/ILang';
import type { Preset } from '@core/interfaces/ILayerConfig';

import { buildHaystack, getSearchTerms, matchesTerms } from './search';

export interface PresetOption {
  description?: string;
  disabled?: boolean;
  key: string;
  label: string;
  /** normalised text the search box matches (search.ts) */
  searchText?: string;
  value: string;
}

export interface PresetOptionGroup {
  key: string;
  label: string;
  options: PresetOption[];
  title: string;
}

/**
 * The preset dropdown's options grouped the way the material picker groups them (PRD step 1,
 * finding 31-4): custom presets under My presets first, then the built-ins under their material,
 * groups ordered by their first member and the manager order kept inside. A built-in without
 * material metadata stays at the end, ungrouped. `options` is `presets` mapped one to one.
 */
export const groupPresetOptions = (
  presets: Preset[],
  options: PresetOption[],
  lang: ILang,
): Array<PresetOption | PresetOptionGroup> => {
  const { materials, presets: processLabels } = lang.beambox.right_panel.laser_panel.dropdown;
  const custom: PresetOption[] = [];
  const groups = new Map<string, PresetOptionGroup>();
  const ungrouped: PresetOption[] = [];

  presets.forEach((preset, index) => {
    const option = options[index];

    if (!option) return;

    const def = preset.isDefault && preset.key ? presetNames[preset.key] : undefined;

    if (!preset.isDefault) {
      custom.push({ ...option, searchText: buildHaystack([option.label]) });

      return;
    }

    if (!def) {
      ungrouped.push({ ...option, searchText: buildHaystack([option.label]) });

      return;
    }

    const materialLabel = materials[def.material] ?? def.material;
    const searchText = buildHaystack([
      option.label,
      materialLabel,
      def.preset && processLabels[def.preset],
      def.thicknessMm !== undefined && `${def.thicknessMm}mm`,
      def.thicknessMm !== undefined && inchLabels[def.thicknessMm],
    ]);
    const group = groups.get(def.material) ?? {
      key: `material-${def.material}`,
      label: materialLabel,
      options: [],
      title: materialLabel,
    };

    group.options.push({ ...option, searchText });
    groups.set(def.material, group);
  });

  const myPresets: PresetOptionGroup[] = custom.length
    ? [
        {
          key: 'my-presets',
          label: lang.material_picker.my_presets,
          options: custom,
          title: lang.material_picker.my_presets,
        },
      ]
    : [];

  return [...myPresets, ...groups.values(), ...ungrouped];
};

/** antd Select `filterOption`: every term of the query must be in the option's search text. */
export const filterPresetOption = (input: string, option?: Record<string, unknown>): boolean =>
  typeof option?.searchText === 'string' && matchesTerms(option.searchText, getSearchTerms(input));
