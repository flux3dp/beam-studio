import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { MY_MATERIALS_ID } from '@core/app/constants/material-catalog/constants';
import { generateUserId } from '@core/app/stores/materialStore/utils';
import { useStorageStore } from '@core/app/stores/storageStore';
import { isMaterialBrowserActive } from '@core/helpers/materials/isMaterialBrowserActive';
import storage from '@core/implementations/storage';
import type { Preset } from '@core/interfaces/ILayerConfig';
import type { Material, UserPreset } from '@core/interfaces/IMaterial';

import type { SampleGrid, Values } from './session';

export interface SavedSample {
  material?: UserPreset;
  name: string;
  values: Values;
}

export const validName = (name: string): boolean =>
  !/[\p{Cc}\p{Cf}]/u.test(name) && name.trim().length > 0 && Array.from(name.trim().normalize('NFC')).length <= 40;

export const readLibrary = () => {
  try {
    if (isMaterialBrowserActive()) {
      const list = storage.get('materials');

      if (
        !Array.isArray(list?.userMaterials) ||
        !Array.isArray(list.userPresets) ||
        !Array.isArray(list.disabledPresetIds) ||
        !list.presetOverrides
      ) {
        return null;
      }

      return { key: 'materials' as const, list };
    }

    const list = storage.get('presets');

    return Array.isArray(list) ? { key: 'presets' as const, list } : null;
  } catch {
    return null;
  }
};

type Library = ReturnType<typeof readLibrary>;
type Result = 'conflict' | 'library_changed' | 'save_failed' | 'stale' | SavedSample;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export const stillSaved = ({ material, name, values }: SavedSample): boolean => {
  const library = readLibrary();

  if (library?.key === 'materials') {
    const data = library.list;

    return Boolean(
      material &&
        data &&
        data.userMaterials.some((entry) => entry?.id === MY_MATERIALS_ID) &&
        !data.disabledPresetIds.includes(material.id) &&
        !data.presetOverrides[material.id] &&
        data.userPresets.some((p) => same(p, material)),
    );
  }

  return !material && Boolean(library?.list?.some((p) => same(p, { ...values, name })));
};

// Both storage implementations support synchronous uncached reads. Keep the write and verification
// together and notify the existing preset/material subscriptions only after a successful readback.
const append = (expected: Library, grid: SampleGrid, values: Values, name: string): Result => {
  if (!grid.isCurrent()) return 'stale';

  const library = readLibrary();

  if (!library?.list) return 'save_failed';

  const matchesName = (candidate: unknown) => typeof candidate === 'string' && candidate.normalize('NFC') === name;

  if (library.key === 'presets') {
    if (library.list.some((p) => matchesName(p.name) || matchesName(p.key))) return 'conflict';

    if (!same(library, expected)) return 'library_changed';

    const preset: Preset = { ...values, name };

    storage.set('presets', [...library.list, preset]);

    const presets = storage.get('presets');

    if (!presets?.some((p) => same(p, preset))) return 'save_failed';

    useStorageStore.setState({ presets });

    return { name, values };
  }

  const data = library.list;

  if (data.userPresets.some((p) => matchesName(p.name) || matchesName(p.id) || matchesName(p.legacyKey))) {
    return 'conflict';
  }

  if (!same(library, expected)) return 'library_changed';

  const bucket: Material = {
    category: 'other',
    id: MY_MATERIALS_ID,
    nameKey: 'my_materials',
    presets: [],
    source: 'user',
  };
  const material: UserPreset = {
    id: generateUserId(),
    materialId: MY_MATERIALS_ID,
    name,
    origin: 'user',
    settings: { fbm1: { [LayerModule.LASER_UNIVERSAL]: { ...values, dpi: grid.dpi } } },
  };

  storage.set('materials', {
    ...data,
    userMaterials: data.userMaterials.some(({ id }) => id === MY_MATERIALS_ID)
      ? data.userMaterials
      : [...data.userMaterials, bucket],
    userPresets: [...data.userPresets, material],
  });

  const materials = storage.get('materials');

  if (
    !materials?.userMaterials.some(({ id }) => id === MY_MATERIALS_ID) ||
    !materials.userPresets.some((p) => same(p, material))
  ) {
    return 'save_failed';
  }

  useStorageStore.setState({ materials });

  return { material, name, values };
};

export const saveSample = async (
  expected: Library,
  grid: SampleGrid,
  values: Values,
  name: string,
): Promise<Result> => {
  const write = () => append(expected, grid, values, name.normalize('NFC'));

  try {
    return navigator.locks ? await navigator.locks.request('beam-material-sample', write) : write();
  } catch {
    return 'save_failed';
  }
};
