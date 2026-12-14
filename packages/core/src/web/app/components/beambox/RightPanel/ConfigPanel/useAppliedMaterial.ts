import { useMemo } from 'react';

import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useMaterialStore } from '@core/app/stores/materialStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import { forcedKeys, getConfigKeys, getDefaultConfig, isPromarkUV } from '@core/helpers/layer/layer-config-helper';
import { resolveMaterialRef, resolveWithOverlay } from '@core/helpers/materials/material-apply';
import { getPresetModel } from '@core/helpers/presets/preset-helper';
import type { ConfigKey } from '@core/interfaces/ILayerConfig';
import type { Material, MaterialPreset, MaterialVariant } from '@core/interfaces/IMaterial';

export interface AppliedMaterial {
  isModified: boolean;
  material: Material;
  preset: MaterialPreset;
  variant?: MaterialVariant;
}

export interface AppliedMaterialState {
  applied: AppliedMaterial | null;
  isVarious: boolean;
}

/**
 * Derives the layer panel chip state from the config store: the applied material/preset
 * (via presetId/configName refs), mixed-multi-selection, and whether the layer's live
 * parameters have diverged from the applied preset ("modified" dot).
 */
export const useAppliedMaterial = (): AppliedMaterialState => {
  // Subscribe to the store object itself — selecting `getState()` would return a fresh
  // object per call and trip useSyncExternalStore's unstable-snapshot loop detection.
  const state = useConfigPanelStore();
  const workarea = useDocumentStore((s) => s.workarea);
  // Subscribe so customized overlays / user edits re-derive the chip
  const presetOverrides = useMaterialStore((s) => s.presetOverrides);
  const userMaterials = useMaterialStore((s) => s.userMaterials);
  const userPresets = useMaterialStore((s) => s.userPresets);
  const userVariants = useMaterialStore((s) => s.userVariants);
  // The bundled catalog's thickness unit follows default-units — re-resolve on switch
  const isInch = useStorageStore((s) => s.isInch);

  return useMemo(() => {
    const { configName, diode, ink, materialId, multipass, power, presetId, repeat, speed, zStep } = state;
    // The legacy dropdownValue "Various" fields, plus the refs: two materials can hold presets
    // of the same name and values (a duplicated material), and only the ids tell them apart
    const isVarious = [speed, power, ink, repeat, diode, zStep, configName, multipass, materialId, presetId].some(
      (item) => item?.hasMultiValue,
    );

    if (isVarious) return { applied: null, isVarious: true };

    // Optional access: the meta refs may be absent on states hydrated before this feature
    const ref = resolveMaterialRef({ configName: configName?.value, presetId: presetId?.value });

    if (!ref) return { applied: null, isVarious: false };

    const module = state.module.value as LayerModuleType;
    const values = resolveWithOverlay(ref.preset, getPresetModel(workarea), module);

    if (!values) return { applied: null, isVarious: false };

    // The declared dpi is excluded from the comparison: DPI is a layer property
    // (per-DPI rows share the preset), never part of the applied identity
    const { dpi: _declaredDpi, ...compareValues } = values;

    // Promark UV: apply derives one of power and frequency from the other (writeUvPowerFrequency),
    // so only the one the preset declares is its own value; power wins when it has both
    const isUV = isPromarkUV();

    if (isUV && compareValues.power !== undefined) delete compareValues.frequency;

    // Compared against what apply wrote: a forced key the preset leaves out got its default
    // (a preset without a repeat means repeat 1), so changing it is a change too
    const defaultConfig = getDefaultConfig();
    const appliedValues: Record<string, unknown> = { ...compareValues };

    for (const key of getConfigKeys(module)) {
      // Not the UV power: apply overwrites its forced default with what the frequency stands for
      if (isUV && key === 'power') continue;

      if (appliedValues[key] === undefined && (forcedKeys as ReadonlyArray<string>).includes(key)) {
        appliedValues[key] = defaultConfig[key];
      }
    }

    const isModified = Object.entries(appliedValues).some(([key, value]) => {
      const item = state[key as ConfigKey];

      if (item === undefined || item.value === undefined) return false;

      // Numbers go through conversions on apply and come back a float step off (110 → 110.00000000000001)
      return typeof value === 'number' && typeof item.value === 'number'
        ? Math.abs(item.value - value) > 1e-6
        : item.value !== value;
    });

    // Variant-scoped presets carry their variant (catalog content or a user addition)
    const variant = ref.preset.variantId
      ? (ref.material.variants?.find(({ id }) => id === ref.preset.variantId) ??
        userVariants.find(({ id }) => id === ref.preset.variantId))
      : undefined;

    return {
      applied: { isModified, material: ref.material, preset: ref.preset, variant },
      isVarious: false,
    };
    // presetOverrides / userMaterials / userPresets / isInch are read inside resolveMaterialRef
    // and resolveWithOverlay via stores — kept as deps so edits re-derive the chip.
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [state, workarea, presetOverrides, userMaterials, userPresets, userVariants, isInch]);
};
