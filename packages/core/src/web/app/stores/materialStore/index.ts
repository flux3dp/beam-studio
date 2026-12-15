import { create } from 'zustand';
import { combine } from 'zustand/middleware';
import { shallow } from 'zustand/shallow';

import alertCaller from '@core/app/actions/alert-caller';
import { MY_MATERIALS_ID, RECENTS_LIMIT } from '@core/app/constants/material-catalog/constants';
import { dpiValueMap, type EngraveDpiOption } from '@core/app/constants/resolutions';
import { getStorage, setStorage, useStorageStore } from '@core/app/stores/storageStore';
import { getMaterialDisplayName, getPresetDisplayName } from '@core/helpers/api/material-catalog/utils';
import i18n from '@core/helpers/i18n';
import type {
  Material,
  PresetModuleKey,
  PresetScopeKey,
  PresetValues,
  UserPreset,
  UserVariant,
} from '@core/interfaces/IMaterial';

import { convertLegacyPresets } from './migration';
import type { MaterialStore, MaterialStoreState } from './types';
import { generateUserId, mergeSettings, toUserData } from './utils';

const getInitialState = (): MaterialStoreState => {
  const userData = getStorage('materials');

  return {
    disabledPresetIds: userData?.disabledPresetIds ?? [],
    favorites: getStorage('material-favorites') ?? [],
    migratedFromPresets: userData?.migratedFromPresets ?? false,
    pinnedVariantIds: userData?.pinnedVariantIds ?? [],
    presetOverrides: userData?.presetOverrides ?? {},
    recents: getStorage('material-recents') ?? [],
    userMaterials: userData?.userMaterials ?? [],
    userPresets: userData?.userPresets ?? [],
    userVariants: userData?.userVariants ?? [],
  };
};

const createBucket = (): Material => ({
  category: 'other',
  id: MY_MATERIALS_ID,
  nameKey: 'my_materials',
  presets: [],
  source: 'user',
});

export const useMaterialStore = create(
  combine(getInitialState(), (set, get) => {
    /** False when the storage refused the write; the store is then back to what is stored */
    const persistUserData = (): boolean => {
      try {
        setStorage('materials', toUserData(get()));

        return true;
      } catch (error) {
        // Almost always a storage quota overrun (photo covers are stored as dataURLs).
        // Surface it: silently dropping the write looks like the edit saved until reload.
        console.error('Failed to persist material library:', error);
        alertCaller.popUpError({ message: i18n.lang.beambox.material_browser.storage_full });
        set(getInitialState());

        return false;
      }
    };
    /** Applies a state patch, then persists the user-data slice */
    const apply = (patch: Partial<MaterialStoreState>): boolean => {
      set(patch as MaterialStoreState);

      return persistUserData();
    };
    /** Favorites and recents: kept only when stored, so a full storage never breaks the caller */
    const applyList = (key: 'favorites' | 'recents', list: MaterialStoreState['favorites' | 'recents']): void => {
      try {
        setStorage(`material-${key}`, list);
        set({ [key]: list } as Partial<MaterialStoreState> as MaterialStoreState);
      } catch (error) {
        console.error(`Failed to persist material ${key}:`, error);
      }
    };
    const actions: Omit<MaterialStore, keyof MaterialStoreState> = {
      addMaterial: (material) => {
        apply({ userMaterials: [...get().userMaterials, material] });
      },
      addPreset: (materialId, preset) => {
        apply({ userPresets: [...get().userPresets, { ...preset, materialId }] });
      },
      addVariant: (materialId, variant) => {
        apply({ userVariants: [...get().userVariants, { ...variant, materialId }] });
      },
      deleteMaterial: (materialId) => {
        const { favorites, recents, userMaterials, userPresets, userVariants } = get();

        // Written first: every storage write reloads this store from storage
        setStorage(
          'material-favorites',
          favorites.filter((id) => id !== materialId),
        );
        setStorage(
          'material-recents',
          recents.filter(({ materialId: id }) => id !== materialId),
        );
        apply({
          userMaterials: userMaterials.filter(({ id }) => id !== materialId),
          userPresets: userPresets.filter(({ materialId: id }) => id !== materialId),
          userVariants: userVariants.filter(({ materialId: id }) => id !== materialId),
        });
      },
      deletePreset: (presetId) => {
        apply({
          disabledPresetIds: get().disabledPresetIds.filter((id) => id !== presetId),
          userPresets: get().userPresets.filter(({ id }) => id !== presetId),
        });
      },
      deleteVariant: (variantId) => {
        apply({
          pinnedVariantIds: get().pinnedVariantIds.filter((id) => id !== variantId),
          userPresets: get().userPresets.filter((preset) => preset.variantId !== variantId),
          userVariants: get().userVariants.filter(({ id }) => id !== variantId),
        });
      },
      duplicateMaterial: (source, name) => {
        const copyId = generateUserId('user_mat');
        const copy: Material = {
          ...structuredClone(source),
          id: copyId,
          name: name || getMaterialDisplayName(source),
          nameKey: undefined,
          presets: [],
          shopLinks: undefined,
          source: 'user' as const,
          variants: undefined,
        };
        // Both catalog content and user additions ride along, with fresh ids;
        // preset variant scopes are remapped onto the cloned variants
        const sourceVariants = [
          ...(source.variants ?? []),
          ...get().userVariants.filter(({ materialId }) => materialId === source.id),
        ];
        const variantIdMap = new Map(sourceVariants.map(({ id }) => [id, generateUserId('user_var')]));
        const variantCopies: UserVariant[] = sourceVariants.map((variant) => ({
          ...structuredClone(variant),
          id: variantIdMap.get(variant.id)!,
          materialId: copyId,
        }));
        const { disabledPresetIds, presetOverrides } = get();
        const disabledCopyIds: string[] = [];
        const presetCopies: UserPreset[] = [
          ...source.presets,
          ...get().userPresets.filter(({ materialId }) => materialId === source.id),
        ].map((preset) => {
          const id = generateUserId();
          // The copy is what the user sees on the source: their edits, name and disabled state
          const settings = mergeSettings(preset.settings, presetOverrides[preset.id]);
          // An edited name lives in the overlay values, next to the parameters
          const scopes = Object.values(settings).flatMap(
            (modules) => Object.values(modules ?? {}) as Array<PresetValues & { name?: string }>,
          );
          const editedName = scopes.find((values) => values?.name)?.name;
          // Per-DPI siblings share a name in the catalog; the browser tells them apart by suffix
          const dpi = preset.groupId && preset.id !== preset.groupId ? scopes[0]?.dpi : undefined;

          scopes.forEach((values) => delete values?.name);

          if (disabledPresetIds.includes(preset.id)) disabledCopyIds.push(id);

          return {
            ...structuredClone(preset),
            id,
            legacyKey: undefined,
            materialId: copyId,
            name:
              editedName ??
              getPresetDisplayName(preset) + (dpi ? ` - ${dpiValueMap[dpi as EngraveDpiOption]} DPI` : ''),
            nameKey: undefined,
            origin: 'user' as const,
            settings,
            variantId: preset.variantId ? variantIdMap.get(preset.variantId) : undefined,
          };
        });

        apply({
          disabledPresetIds: [...disabledPresetIds, ...disabledCopyIds],
          userMaterials: [...get().userMaterials, copy],
          userPresets: [...get().userPresets, ...presetCopies],
          userVariants: [...get().userVariants, ...variantCopies],
        });

        return copy;
      },
      ensureBucket: () => {
        const existing = get().userMaterials.find(({ id }) => id === MY_MATERIALS_ID);

        if (existing) return existing;

        const bucket = createBucket();

        apply({ userMaterials: [...get().userMaterials, bucket] });

        return bucket;
      },
      getExportData: () => ({ ...toUserData(get()), type: 'flux-material-library' as const }),
      importData: (data) => {
        const state = get();
        const existingIds = new Set(state.userMaterials.map(({ id }) => id));
        const idRemap = new Map<string, string>();
        // Variants ride along inside their material — variant ids only scope within it,
        // so remapping the material id keeps preset.variantId references intact
        const imported = (data.userMaterials ?? []).map((material) => {
          if (!existingIds.has(material.id) || material.id === MY_MATERIALS_ID) return material;

          const newId = generateUserId('user_mat');

          idRemap.set(material.id, newId);

          return { ...material, id: newId };
        });
        const hasBucket = existingIds.has(MY_MATERIALS_ID);
        const userMaterials = [
          ...state.userMaterials,
          ...imported.filter(({ id }) => !(id === MY_MATERIALS_ID && hasBucket)),
        ];

        // Variants: re-point remapped owners, regenerate colliding ids (presets follow via variantIdRemap)
        const existingVariantIds = new Set(state.userVariants.map(({ id }) => id));
        const variantIdRemap = new Map<string, string>();
        const importedVariants = (data.userVariants ?? []).map((variant) => {
          const materialId = idRemap.get(variant.materialId) ?? variant.materialId;

          if (!existingVariantIds.has(variant.id)) return { ...variant, materialId };

          const newId = generateUserId('user_var');

          variantIdRemap.set(variant.id, newId);

          return { ...variant, id: newId, materialId };
        });

        // Presets: re-point remapped owners, skip bucket name collisions, regenerate colliding ids
        const existingPresetIds = new Set(state.userPresets.map(({ id }) => id));
        const presetIdRemap = new Map<string, string>();
        const bucketNames = new Set(
          state.userPresets
            .filter(({ materialId }) => materialId === MY_MATERIALS_ID)
            .map((preset) => getPresetDisplayName(preset)),
        );
        const importedPresets = (data.userPresets ?? [])
          .map((preset) => ({
            ...preset,
            materialId: idRemap.get(preset.materialId) ?? preset.materialId,
            ...(preset.variantId &&
              variantIdRemap.has(preset.variantId) && { variantId: variantIdRemap.get(preset.variantId) }),
          }))
          .filter((preset) => !(preset.materialId === MY_MATERIALS_ID && bucketNames.has(getPresetDisplayName(preset))))
          .map((preset) => {
            if (!existingPresetIds.has(preset.id)) return preset;

            const newId = generateUserId();

            presetIdRemap.set(preset.id, newId);

            return { ...preset, id: newId };
          });
        // Disabled ids must follow the remap or the imported copy comes back enabled
        const importedDisabledIds = (data.disabledPresetIds ?? []).map((id) => presetIdRemap.get(id) ?? id);

        apply({
          disabledPresetIds: [...new Set([...state.disabledPresetIds, ...importedDisabledIds])],
          pinnedVariantIds: [...new Set([...state.pinnedVariantIds, ...(data.pinnedVariantIds ?? [])])],
          // Per preset the file's edits are merged in, not swapped for the local ones
          presetOverrides: {
            ...state.presetOverrides,
            ...Object.fromEntries(
              Object.entries(data.presetOverrides ?? {}).map(([id, overlay]) => [
                id,
                mergeSettings(state.presetOverrides[id] ?? {}, overlay),
              ]),
            ),
          },
          userMaterials,
          userPresets: [...state.userPresets, ...importedPresets],
          userVariants: [...state.userVariants, ...importedVariants],
        });
      },
      importLegacyPresets: (legacy) => {
        const { bucketPresets, disabledPresetIds } = convertLegacyPresets(legacy);

        if (bucketPresets.length === 0 && disabledPresetIds.length === 0) return true;

        if (bucketPresets.length > 0) actions.ensureBucket();

        return apply({
          disabledPresetIds: [...new Set([...get().disabledPresetIds, ...disabledPresetIds])],
          userPresets: [
            ...get().userPresets,
            ...bucketPresets.map((preset) => ({ ...preset, materialId: MY_MATERIALS_ID })),
          ],
        });
      },
      movePreset: (presetId, targetMaterialId, targetVariantId) => {
        const preset = get().userPresets.find(({ id }) => id === presetId);

        if (!preset || (preset.materialId === targetMaterialId && preset.variantId === targetVariantId)) return;

        if (targetMaterialId === MY_MATERIALS_ID) actions.ensureBucket();

        // Remove + append so the preset lands at the end of the target's list.
        apply({
          userPresets: [
            ...get().userPresets.filter(({ id }) => id !== presetId),
            { ...preset, materialId: targetMaterialId, variantId: targetVariantId },
          ],
        });
      },
      pinVariant: (variantId) => {
        if (get().pinnedVariantIds.includes(variantId)) return;

        apply({ pinnedVariantIds: [...get().pinnedVariantIds, variantId] });
      },
      pushRecent: (materialId, presetId) => {
        const recents = [
          { materialId, presetId, timestamp: Date.now() },
          ...get().recents.filter((entry) => entry.materialId !== materialId || entry.presetId !== presetId),
        ].slice(0, RECENTS_LIMIT);

        applyList('recents', recents);
      },
      restorePreset: (presetId) => {
        const { [presetId]: _removed, ...presetOverrides } = get().presetOverrides;

        apply({ presetOverrides });
      },
      toggleFavorite: (materialId) => {
        const { favorites } = get();
        const next = favorites.includes(materialId)
          ? favorites.filter((id) => id !== materialId)
          : [...favorites, materialId];

        applyList('favorites', next);
      },
      togglePresetDisabled: (presetId) => {
        const { disabledPresetIds } = get();

        apply({
          disabledPresetIds: disabledPresetIds.includes(presetId)
            ? disabledPresetIds.filter((id) => id !== presetId)
            : [...disabledPresetIds, presetId],
        });
      },
      updateMaterial: (materialId, patch) => {
        apply({
          userMaterials: get().userMaterials.map((material) =>
            material.id === materialId ? { ...material, ...patch } : material,
          ),
        });
      },
      updatePreset: (presetId, scope, moduleKey, { name, ...values }) => {
        const { userPresets } = get();
        const preset = userPresets.find(({ id }) => id === presetId);

        if (preset) {
          // Write back to the cell this context resolves from ([scope][module] → … → ['*']['*']);
          // any other cell would stay shadowed by a more specific one and the edit looks lost
          const cells: Array<[PresetScopeKey, PresetModuleKey]> = [
            [scope, moduleKey],
            [scope, '*'],
            ['*', moduleKey],
            ['*', '*'],
          ];
          const [scopeKey, cellKey] = cells.find(([s, m]) => preset.settings[s]?.[m]) ?? [scope, moduleKey];
          const updated: UserPreset = {
            ...preset,
            ...(name !== undefined && { name }),
            settings: {
              ...preset.settings,
              [scopeKey]: {
                ...preset.settings[scopeKey],
                // An undefined value removes the key: the preset stops setting that parameter
                [cellKey]: Object.fromEntries(
                  Object.entries({ ...preset.settings[scopeKey]?.[cellKey], ...values }).filter(
                    ([, value]) => value !== undefined,
                  ),
                ),
              },
            },
          };

          apply({ userPresets: userPresets.map((p) => (p.id === presetId ? updated : p)) });

          return;
        }

        // Not user content → catalog default → [Customized] overlay keyed by stable preset id
        const { presetOverrides } = get();
        const overlay = presetOverrides[presetId] ?? {};

        apply({
          presetOverrides: {
            ...presetOverrides,
            [presetId]: {
              ...overlay,
              [scope]: { ...overlay[scope], [moduleKey]: { ...values, ...(name !== undefined && { name }) } },
            },
          },
        });
      },
    };

    return actions;
  }),
);

// Web: another tab's localStorage write arrives as a storage event (the desktop app relays
// TabEvents.StorageValueChanged instead). Without it this tab's next save would overwrite theirs.
const STORAGE_KEYS = ['materials', 'material-favorites', 'material-recents'];

window.addEventListener('storage', ({ key, newValue }) => {
  if (!key || !STORAGE_KEYS.includes(key)) return;

  try {
    useStorageStore.setState({ [key]: newValue === null ? undefined : JSON.parse(newValue) });
  } catch (error) {
    console.error('Failed to read the material library from another tab:', error);
  }
});

// Sync with other tabs
useStorageStore.subscribe(
  (state) => [state.materials, state['material-favorites'], state['material-recents']],
  () => useMaterialStore.setState(getInitialState()),
  { equalityFn: shallow },
);

let initialized = false;

/**
 * One-time init: runs the legacy-preset migration. Gated by the caller
 * (initMaterialBrowser) — never at import time, so tests and the legacy UI never trigger it.
 */
export const initMaterialStore = (): void => {
  if (initialized) return;

  initialized = true;

  const state = useMaterialStore.getState();

  if (state.migratedFromPresets) return;

  // A refused write leaves the flag off, so the next start migrates again
  if (!state.importLegacyPresets(getStorage('presets'))) return;

  // Flag flips even when there was nothing to migrate, so re-activation never re-runs
  useMaterialStore.setState({ migratedFromPresets: true });
  setStorage('materials', toUserData(useMaterialStore.getState()));
};

/** Test-only: allows re-running initMaterialStore after a store reset */
export const resetMaterialStoreInit = (): void => {
  initialized = false;
};
