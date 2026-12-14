import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import type { EngraveDpiOption } from '@core/app/constants/resolutions';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { initMaterialStore, useMaterialStore } from '@core/app/stores/materialStore';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { materialCatalogCache } from '@core/helpers/api/material-catalog/materialCatalogCache';
import { getPresetDisplayName, resolvePresetValues } from '@core/helpers/api/material-catalog/utils';
import {
  applyPreset,
  clampLayerConfigLimits,
  CUSTOM_PRESET_CONSTANT,
  forcedKeys,
  getConfigKeys,
  getData,
  getDefaultConfig,
  setPostPresetChangeOverride,
  writeDataLayer,
} from '@core/helpers/layer/layer-config-helper';
import { getPresetModel } from '@core/helpers/presets/preset-helper';
import { checkPresetTutorialStep } from '@core/helpers/presets/preset-tutorial';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type { Preset } from '@core/interfaces/ILayerConfig';
import type { Material, MaterialPreset, PresetValues } from '@core/interfaces/IMaterial';

import { isMaterialBrowserActive } from './isMaterialBrowserActive';

/** Store-bound resolvePresetValues: base values merged with the user's [Customized] overlay */
export const resolveWithOverlay = (
  preset: MaterialPreset,
  model: ReturnType<typeof getPresetModel>,
  module: LayerModuleType,
): null | PresetValues => resolvePresetValues(preset, useMaterialStore.getState().presetOverrides, model, module);

/**
 * Adapter into the legacy apply pipeline. configName is written by applyPreset as
 * `isDefault ? key : name`, so migrated defaults keep their presets.ts key (old-mode
 * round-trip) and user presets keep their display name.
 */
export const toLegacyPreset = (preset: MaterialPreset, values: PresetValues, module: LayerModuleType): Preset => ({
  ...values,
  isDefault: preset.origin === 'default',
  key: preset.legacyKey ?? preset.id,
  module,
  name: getPresetDisplayName(preset),
});

/**
 * Apply a material preset to layers: legacy parameter write (dpi-override resolution,
 * forced keys, speed clamping) + the authoritative data-materialId/presetId refs.
 */
export const applyMaterialPreset = (
  material: Material,
  preset: MaterialPreset,
  { batchCmd, layers }: { batchCmd?: IBatchCommand; layers: Element[] },
): void => {
  const presetModel = getPresetModel(useDocumentStore.getState().workarea);

  for (const layer of layers) {
    const module = (getData(layer, 'module') as LayerModuleType) ?? LayerModule.LASER_UNIVERSAL;
    const values = resolveWithOverlay(preset, presetModel, module);

    if (!values) continue;

    // dpi is a first-class preset parameter (each DPI option is its own flat preset) but
    // not part of the legacy config-key loops — write it separately
    if (values.dpi) {
      writeDataLayer(layer, 'dpi', values.dpi, { batchCmd });
    }

    applyPreset(layer, toLegacyPreset(preset, values, module), { batchCmd });
    writeDataLayer(layer, 'materialId', material.id, { batchCmd });
    writeDataLayer(layer, 'presetId', preset.id, { batchCmd });
  }

  useMaterialStore.getState().pushRecent(material.id, preset.id);
  checkPresetTutorialStep({ isDefault: preset.origin === 'default', key: preset.legacyKey });
};

/**
 * Mobile-modal flavor of applyMaterialPreset: stage the resolved values in the config
 * store only (the modal's Save writes the layers later). Same forced keys and speed
 * clamp as applyPreset / the legacy dropdown, so both entry points stage one payload.
 */
export const stageMaterialPreset = (
  material: Material,
  preset: MaterialPreset,
  values: PresetValues,
  module: LayerModuleType,
): void => {
  const legacy = toLegacyPreset(preset, values, module);
  const { maxSpeed, minSpeed } = getWorkarea(useDocumentStore.getState().workarea);
  const defaultConfig = getDefaultConfig();
  const payload: Record<string, unknown> = {
    configName: legacy.isDefault ? legacy.key : legacy.name,
    materialId: material.id,
    presetId: preset.id,
    ...(values.dpi && { dpi: values.dpi }),
  };

  for (const key of getConfigKeys(module)) {
    let value = legacy[key];

    if (value === undefined) {
      if (!forcedKeys.includes(key as (typeof forcedKeys)[number])) continue;

      value = defaultConfig[key];
    }

    if (key === 'speed') value = Math.max(minSpeed, Math.min(value as number, maxSpeed));

    payload[key] = value;
  }

  useConfigPanelStore.getState().change(payload as never);
  useMaterialStore.getState().pushRecent(material.id, preset.id);
};

/**
 * Resolve an applied material/preset from stored refs. Order: presetId (authoritative)
 * → configName as a catalog key (files authored in old mode, or a catalog id that is gone)
 * → configName as a user preset name, only for a layer that never had a presetId (legacy
 * user presets stored their name). Null = Manual.
 *
 * A presetId that no longer resolves is a deleted preset: its name is not a reference, and
 * matching it would hand the layer to a same-named preset of another material.
 */
export const resolveMaterialRef = ({
  configName,
  presetId,
}: {
  configName?: string;
  presetId?: string;
}): null | { material: Material; preset: MaterialPreset } => {
  const { userMaterials, userPresets } = useMaterialStore.getState();
  const findUser = (predicate: (preset: MaterialPreset) => boolean) => {
    const preset = userPresets.find(predicate);

    if (!preset) return null;

    // The owner is a user material or a catalog material (user preset attached to it)
    const material =
      userMaterials.find(({ id }) => id === preset.materialId) ??
      materialCatalogCache.getCatalogSync().materials.find(({ id }) => id === preset.materialId);

    return material ? { material, preset } : null;
  };

  if (presetId) {
    const hit = findUser(({ id }) => id === presetId) ?? materialCatalogCache.findPresetById(presetId);

    if (hit) return hit;
  }

  if (!configName || configName.trim() === '') return null;

  // Catalog presets by key: the preset that IS the key first, so a copy sharing it as its
  // legacyKey (US shop materials) never wins over its source
  const byKey = materialCatalogCache.findPresetById(configName);

  if (byKey) return byKey;

  for (const material of materialCatalogCache.getCatalogSync().materials) {
    const preset = material.presets.find(({ legacyKey }) => legacyKey === configName);

    if (preset) return { material, preset };
  }

  return presetId ? null : findUser((preset) => getPresetDisplayName(preset) === configName);
};

/** Layer-element flavor of resolveMaterialRef */
export const resolveLayerMaterialRef = (layer: Element): null | { material: Material; preset: MaterialPreset } =>
  resolveMaterialRef({ configName: getData(layer, 'configName'), presetId: getData(layer, 'presetId') });

/**
 * Merged (base + overlay) preset values for a layer's applied material preset in the
 * active machine context, or null when the browser is inactive / the layer is Manual.
 * Used by DpiBlock to resolve dpiOverrides in new mode.
 */
export const getLayerMaterialPresetValues = (layer: Element): null | PresetValues => {
  if (!isMaterialBrowserActive()) return null;

  const ref = resolveLayerMaterialRef(layer);

  if (!ref) return null;

  const module = (getData(layer, 'module') as LayerModuleType) ?? LayerModule.LASER_UNIVERSAL;

  return resolveWithOverlay(ref.preset, getPresetModel(useDocumentStore.getState().workarea), module);
};

/**
 * The member of a preset's per-DPI group (groupId links the flat siblings, e.g.
 * wood_engraving ↔ wood_engraving_high) to use at a layer DPI on this machine: the one
 * declaring that dpi, else the 250 DPI base — a DPI nobody curates (125) uses the base
 * values, as the legacy dpiOverrides did — else whatever resolves. Null when nothing does.
 */
const pickDpiGroupMember = (
  { material, preset }: { material: Material; preset: MaterialPreset },
  dpi: EngraveDpiOption | undefined,
  model: ReturnType<typeof getPresetModel>,
  module: LayerModuleType,
): null | { preset: MaterialPreset; values: PresetValues } => {
  const members = (preset.groupId ? material.presets.filter(({ groupId }) => groupId === preset.groupId) : [preset])
    .map((member) => ({ preset: member, values: resolveWithOverlay(member, model, module)! }))
    .filter(({ values }) => values);

  return (
    members.find(({ values }) => values.dpi === dpi) ??
    members.find(({ values }) => values.dpi === 'medium') ??
    members[0] ??
    null
  );
};

/**
 * When the layer DPI changes and its applied preset belongs to a per-DPI group, switch to
 * the member for the new dpi: rewrite the refs and surgically apply only the parameter
 * keys where it differs from the current preset — manual tweaks on keys the family agrees
 * on survive, mirroring the legacy dpiOverrides surgery. No-op without a group or when the
 * layer is already on that member.
 */
export const switchPresetDpiGroup = (
  layer: Element,
  newDpi: EngraveDpiOption,
  opts: { batchCmd?: IBatchCommand } = {},
): boolean => {
  if (!isMaterialBrowserActive()) return false;

  const ref = resolveLayerMaterialRef(layer);

  if (!ref?.preset.groupId) return false;

  const module = (getData(layer, 'module') as LayerModuleType) ?? LayerModule.LASER_UNIVERSAL;
  const model = getPresetModel(useDocumentStore.getState().workarea);
  const target = pickDpiGroupMember(ref, newDpi, model, module);

  if (!target || target.preset.id === ref.preset.id) return false;

  const current = resolveWithOverlay(ref.preset, model, module) ?? {};

  for (const [key, value] of Object.entries(target.values)) {
    if (key === 'dpi' || current[key as keyof PresetValues] === value) continue;

    writeDataLayer(layer, key as Parameters<typeof writeDataLayer>[1], value as never, opts);
  }

  writeDataLayer(layer, 'presetId', target.preset.id, opts);

  // configName compat shadow, mirroring applyPreset's isDefault ? key : name. A hand-edited
  // layer keeps its marker: the switch only touched the keys the two members disagree on.
  if (getData(layer, 'configName') !== CUSTOM_PRESET_CONSTANT) {
    writeDataLayer(layer, 'configName', target.preset.legacyKey ?? getPresetDisplayName(target.preset), opts);
  }

  return true;
};

/**
 * Bring one layer's applied material preset in line with its machine and module, after
 * either changed: apply the values of its per-DPI group member for the new context, or turn
 * the layer Manual (raw parameters kept) when the preset has none there.
 *
 * A layer whose parameters were edited by hand (the ConfigPanel blocks mark it with
 * configName = CUSTOM_PRESET_CONSTANT) keeps them and becomes Manual too, as in legacy mode:
 * values tuned for the previous context must not read as this material's preset.
 *
 * @returns whether the layer still has a preset applied
 */
export const refreshLayerMaterialPreset = (layer: Element, opts: { batchCmd?: IBatchCommand } = {}): boolean => {
  const isHandEdited = getData(layer, 'configName') === CUSTOM_PRESET_CONSTANT;
  const ref = isHandEdited ? null : resolveLayerMaterialRef(layer);
  const module = (getData(layer, 'module') as LayerModuleType) ?? LayerModule.LASER_UNIVERSAL;
  const model = getPresetModel(useDocumentStore.getState().workarea);
  // The member for the layer's DPI (wood_engraving_high scopes only to HEXA RF; fbb2 has just the base)
  const member = ref && pickDpiGroupMember(ref, getData(layer, 'dpi'), model, module);

  if (!member) {
    for (const key of ['materialId', 'presetId', 'configName'] as const) {
      if (getData(layer, key)) writeDataLayer(layer, key, undefined, opts);
    }

    return false;
  }

  // Unlike an explicit Apply, a context change respects the layer's current DPI: no dpi write
  applyPreset(layer, toLegacyPreset(member.preset, member.values, module), { ...opts, applyName: false });

  if (member.preset.id !== ref.preset.id) {
    writeDataLayer(layer, 'configName', member.preset.legacyKey ?? getPresetDisplayName(member.preset), opts);
  }

  // Refs may have resolved through the configName fallback — persist them
  writeDataLayer(layer, 'materialId', ref.material.id, opts);
  writeDataLayer(layer, 'presetId', member.preset.id, opts);

  return true;
};

/** New-mode replacement for postPresetChange: refreshes every layer after a workarea / watt change */
export const postMaterialPresetChange = (): void => {
  layerManager.getAllLayers().forEach((layer) => {
    const layerElement = layer.getGroup();

    if (!layerElement) return;

    refreshLayerMaterialPreset(layerElement);
    clampLayerConfigLimits(layerElement);
  });
};

let overrideRegistered = false;
let unsubscribePreference: (() => void) | null = null;

const syncOverride = (): void => {
  const shouldRegister = isMaterialBrowserActive();

  if (shouldRegister && !overrideRegistered) {
    setPostPresetChangeOverride(postMaterialPresetChange);
    overrideRegistered = true;
  } else if (!shouldRegister && overrideRegistered) {
    setPostPresetChangeOverride(null);
    overrideRegistered = false;
  }
};

/**
 * Install the postPresetChange override and keep it in sync with the
 * use-material-browser preference. Idempotent; called from Material Browser
 * entry points (chip mount, browser open).
 */
export const initMaterialApply = (): void => {
  syncOverride();

  unsubscribePreference ??= useGlobalPreferenceStore.subscribe(
    (state) => state['use-material-browser'],
    () => syncOverride(),
  );
};

/**
 * New-mode setup for every entry point (chip mount, browser/editor open, JSON import):
 * the self-syncing postPresetChange override, plus the legacy-preset migration once the
 * gate is on. Idempotent.
 */
export const initMaterialBrowser = (): void => {
  initMaterialApply();

  if (isMaterialBrowserActive()) initMaterialStore();
};

/** Test-only */
export const resetMaterialApplyInit = (): void => {
  if (overrideRegistered) setPostPresetChangeOverride(null);

  overrideRegistered = false;
  unsubscribePreference?.();
  unsubscribePreference = null;
};
