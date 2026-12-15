import type { MaterialUserData } from '@core/interfaces/IMaterial';

import type { MaterialStoreState } from './types';

let idCounter = 0;

/** Locally-unique id for user materials/variants/presets */
export const generateUserId = (prefix: 'user' | 'user_mat' | 'user_var' = 'user'): string =>
  `${prefix}_${Date.now().toString(36)}_${(idCounter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const toUserData = (
  state: Pick<
    MaterialStoreState,
    | 'disabledPresetIds'
    | 'migratedFromPresets'
    | 'pinnedVariantIds'
    | 'presetOverrides'
    | 'userMaterials'
    | 'userPresets'
    | 'userVariants'
  >,
): MaterialUserData => ({
  disabledPresetIds: state.disabledPresetIds,
  migratedFromPresets: state.migratedFromPresets,
  pinnedVariantIds: state.pinnedVariantIds,
  presetOverrides: state.presetOverrides,
  userMaterials: state.userMaterials,
  userPresets: state.userPresets,
  userVariants: state.userVariants,
  version: 1,
});

type Settings = Partial<Record<string, Partial<Record<string, object>>>>;

/** Merge two settings-shaped maps ([scope][module] = values); `over` wins key by key */
export const mergeSettings = <T extends Settings>(base: T, over: Settings | undefined): T => {
  const result: Settings = structuredClone(base);

  for (const [scope, modules] of Object.entries(over ?? {})) {
    for (const [moduleKey, values] of Object.entries(modules ?? {})) {
      (result[scope] ??= {})[moduleKey] = { ...result[scope]![moduleKey], ...values };
    }
  }

  return result as T;
};
