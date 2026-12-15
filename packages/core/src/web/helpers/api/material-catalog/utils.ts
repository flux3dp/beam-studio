import { type LayerModuleType, printingModules } from '@core/app/constants/layer-module/layer-modules';
import { presetNames } from '@core/app/constants/presetNames';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { getStorage } from '@core/app/stores/storageStore';
import i18n from '@core/helpers/i18n';
import { getLocaleLookupKeys } from '@core/helpers/locale-codes';
import localeHelper from '@core/helpers/locale-helper';
import { getPresetName } from '@core/helpers/presets/preset-helper';
import type { PresetModel } from '@core/interfaces/ILayerConfig';
import type {
  LocalizedString,
  Material,
  MaterialPreset,
  MaterialRegion,
  MaterialUserData,
  PresetValues,
} from '@core/interfaces/IMaterial';

/**
 * Resolve the parameter values of a preset for a machine/module context.
 * Chain: [model][module] → [model]['*'] → ['*'][module] → ['*']['*'].
 * Returns null when the preset has nothing applicable (hidden for this context).
 */
export const resolvePresetSettings = (
  settings: MaterialPreset['settings'],
  model: PresetModel,
  module: LayerModuleType,
): null | PresetValues => {
  // Legacy guard (mirrors getPresetsList): a preset scoped only to printing modules
  // never resolves for a non-printing module, even through wildcards.
  if (!printingModules.has(module)) {
    const concreteModules = Object.values(settings).flatMap((modules) =>
      modules ? Object.keys(modules).filter((key) => key !== '*') : [],
    );

    if (
      concreteModules.length > 0 &&
      concreteModules.every((key) => printingModules.has(Number(key) as LayerModuleType))
    ) {
      return null;
    }
  }

  const moduleKey = `${module}` as const;
  const modelScope = settings[model];
  const wildcardScope = settings['*'];

  return modelScope?.[moduleKey] ?? modelScope?.['*'] ?? wildcardScope?.[moduleKey] ?? wildcardScope?.['*'] ?? null;
};

/** The user's [Customized] overlay of a catalog preset, resolved for the context (null = untouched) */
export const resolvePresetOverlay = (
  overrides: MaterialUserData['presetOverrides'],
  presetId: string,
  model: PresetModel,
  module: LayerModuleType,
): null | (PresetValues & { name?: string }) => {
  const overlay = overrides[presetId];

  return overlay ? resolvePresetSettings(overlay as MaterialPreset['settings'], model, module) : null;
};

/** Base values for the context merged with the user's overlay; null when the preset has nothing for this context */
export const resolvePresetValues = (
  preset: MaterialPreset,
  overrides: MaterialUserData['presetOverrides'],
  model: PresetModel,
  module: LayerModuleType,
): null | PresetValues => {
  const base = resolvePresetSettings(preset.settings, model, module);

  if (!base || preset.origin !== 'default') return base;

  const { name: _name, ...overlayValues } = resolvePresetOverlay(overrides, preset.id, model, module) ?? {};

  return { ...base, ...overlayValues };
};

/** Active catalog region: Preferences override first, then language + timezone detection */
export const getMaterialRegion = (): MaterialRegion => {
  const override = useGlobalPreferenceStore.getState()['material-region-override'];

  if (override && override !== 'auto') return override;

  if (localeHelper.isNorthAmerica) return 'us';

  if (localeHelper.isEu) return 'eu';

  if (localeHelper.isTwOrHk) return 'tw';

  if (localeHelper.isJp) return 'jp';

  return 'global';
};

/** A material is visible in a region when untagged, tagged global, or tagged with that region */
export const isMaterialVisibleInRegion = (material: Material, region: MaterialRegion): boolean => {
  const { regions } = material;

  if (!regions || regions.length === 0 || regions.includes('global')) return true;

  return regions.includes(region);
};

export const resolveLocalizedString = (value: LocalizedString | undefined): string | undefined => {
  if (value === undefined) return undefined;

  if (typeof value === 'string') return value;

  // Accept either the app's language code or its canonical BCP-47 tag, so catalog content
  // is not tied to the historical codes (see helpers/locale-codes.ts).
  for (const key of getLocaleLookupKeys()) {
    if (value[key] !== undefined) return value[key];
  }

  return value.default;
};

export const getMaterialDisplayName = (material: Material): string => {
  if (material.nameKey) {
    // Most bundled materials are the legacy dropdown's and are named there, in every language
    const translated =
      i18n.lang.beambox.material_browser.catalog.materials[material.nameKey] ??
      (i18n.lang.beambox.right_panel.laser_panel.dropdown.materials as Record<string, string>)[material.nameKey];

    if (translated) return translated;
  }

  return resolveLocalizedString(material.name) ?? material.id;
};

const tagNameKeys: Record<string, string> = {
  plywood: 'wood_plywood',
  'solid wood': 'wood_solid',
  'stainless steel': 'stainless_steel',
};

/** Bundled tags are English words: shown in the app's own wording where it has one, else as written */
export const getTagLabel = (tag: string): string => {
  const { catalog, categories } = i18n.lang.beambox.material_browser;
  const key = tagNameKeys[tag] ?? tag;

  return (
    catalog.tags[key] ??
    (categories as Record<string, string>)[key] ??
    (i18n.lang.beambox.right_panel.laser_panel.dropdown.materials as Record<string, string>)[key] ??
    tag
  );
};

export const getPresetDisplayName = (preset: MaterialPreset): string => {
  if (preset.nameKey) {
    // Bundled presets are named by operation, the same strings the legacy dropdown composes its labels from;
    // BeamGo's two engraving modes ('line' / 'fill') are named in its own block
    const translated =
      (i18n.lang.beambox.right_panel.laser_panel.dropdown.presets as Record<string, string>)[preset.nameKey] ??
      (i18n.lang.beamgo as Record<string, unknown>)[preset.nameKey];

    if (typeof translated === 'string') return translated;
  }

  const direct = resolveLocalizedString(preset.name);

  if (direct) return direct;

  // Bundled presets before the material_browser translations exist: reuse the legacy
  // dropdown names, which are complete in all 23 languages.
  if (preset.legacyKey && presetNames[preset.legacyKey]) {
    return getPresetName(preset.legacyKey, getStorage('default-units') === 'inches' ? 'inches' : 'mm');
  }

  return preset.id;
};
