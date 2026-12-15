import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { getBundledCatalog } from '@core/app/constants/material-catalog';
import { MY_MATERIALS_ID, RECENTS_LIMIT } from '@core/app/constants/material-catalog/constants';
import * as storageStore from '@core/app/stores/storageStore';
import { isMaterialLibrary } from '@core/helpers/materials/validateMaterialLibrary';
import type { Material } from '@core/interfaces/IMaterial';

import { initMaterialStore, resetMaterialStoreInit, useMaterialStore } from './index';
import { convertLegacyPresets } from './migration';
import { toUserData } from './utils';

// Capture the store's storage subscription so a test can replay a cross-tab update.
// The factory runs while imports are hoisted, so the list lives on the mock module itself.
jest.mock('@core/app/constants/material-catalog', () => {
  const actual = jest.requireActual('@core/app/constants/material-catalog');

  return { ...actual, getBundledCatalog: jest.fn(actual.getBundledCatalog) };
});

jest.mock('@core/app/stores/storageStore', () => {
  const mock = jest.requireActual('@mocks/@core/app/stores/storageStore');

  mock.storageListeners = [] as Array<() => void>;
  mock.useStorageStore.setState = (patch: Record<string, unknown>) => {
    mock.useStorageStore.getState().update(patch);
    mock.storageListeners.forEach((listener: () => void) => listener());
  };
  mock.useStorageStore.subscribe = (_selector: unknown, listener: () => void) => {
    mock.storageListeners.push(listener);

    return () => {};
  };

  return mock;
});

const storageListeners = (storageStore as unknown as { storageListeners: Array<() => void> }).storageListeners;

const userMaterial = (id: string, overrides: Partial<Material> = {}): Material => ({
  category: 'wood',
  id,
  name: id,
  presets: [],
  source: 'user',
  ...overrides,
});

const resetStorage = () => {
  storageStore.useStorageStore.getState().update({
    'material-favorites': undefined,
    'material-recents': undefined,
    materials: undefined,
    presets: [],
  } as never);
};

describe('materialStore actions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetStorage();
    resetMaterialStoreInit();
  });

  test('ensureBucket creates the bucket once', () => {
    const store = useMaterialStore.getState();
    const bucket = store.ensureBucket();

    expect(bucket.id).toBe(MY_MATERIALS_ID);
    expect(useMaterialStore.getState().ensureBucket()).toEqual(bucket);
    expect(useMaterialStore.getState().userMaterials.filter(({ id }) => id === MY_MATERIALS_ID)).toHaveLength(1);
  });

  test('updatePreset edits user presets in place', () => {
    useMaterialStore.getState().addMaterial(userMaterial('m1'));
    useMaterialStore.getState().addPreset('m1', {
      id: 'p1',
      name: 'Cut',
      origin: 'user',
      settings: { '*': { '*': { power: 50, speed: 10 } } },
    });
    useMaterialStore.getState().updatePreset('p1', '*', '*', { name: 'Deep Cut', power: 80, speed: 5 });

    const preset = useMaterialStore.getState().userPresets[0];

    expect(preset.name).toBe('Deep Cut');
    expect(preset.settings['*']!['*']).toEqual({ power: 80, speed: 5 });
    expect(useMaterialStore.getState().presetOverrides).toEqual({});
  });

  test('updatePreset keeps keys the editor does not show', () => {
    useMaterialStore.getState().addMaterial(userMaterial('m1'));
    useMaterialStore.getState().addPreset('m1', {
      id: 'p1',
      name: 'Cut',
      origin: 'user',
      settings: { '*': { '*': { focus: 2, minPower: 10, power: 50, speed: 5 } } },
    });
    useMaterialStore.getState().updatePreset('p1', '*', '*', { name: 'Deep Cut', power: 80, speed: 5 });

    expect(useMaterialStore.getState().userPresets[0].settings['*']!['*']).toEqual({
      focus: 2,
      minPower: 10,
      power: 80,
      speed: 5,
    });
  });

  test('updatePreset writes back to the cell the context resolves from', () => {
    useMaterialStore.getState().addMaterial(userMaterial('m1'));
    // From-layer presets are module-specific: settings['*']['15']
    useMaterialStore.getState().addPreset('m1', {
      id: 'p1',
      name: 'From Layer',
      origin: 'user',
      settings: { '*': { '15': { power: 50 } } },
    });
    useMaterialStore.getState().updatePreset('p1', 'fbb2', '15', { power: 70 });

    const preset = useMaterialStore.getState().userPresets[0];

    expect(preset.settings['*']!['15']).toEqual({ power: 70 });
    expect(preset.settings.fbb2).toBeUndefined();
  });

  test('updatePreset on a catalog preset writes an overlay; restorePreset removes it', () => {
    useMaterialStore.getState().updatePreset('wood_3mm_cutting', 'fbb2', '15', { power: 60 });

    expect(useMaterialStore.getState().presetOverrides.wood_3mm_cutting!.fbb2!['15']).toEqual({ power: 60 });

    useMaterialStore.getState().restorePreset('wood_3mm_cutting');
    expect(useMaterialStore.getState().presetOverrides.wood_3mm_cutting).toBeUndefined();
  });

  test('togglePresetDisabled round-trip', () => {
    useMaterialStore.getState().togglePresetDisabled('wood_engraving');
    expect(useMaterialStore.getState().disabledPresetIds).toContain('wood_engraving');
    useMaterialStore.getState().togglePresetDisabled('wood_engraving');
    expect(useMaterialStore.getState().disabledPresetIds).not.toContain('wood_engraving');
  });

  test('duplicateMaterial deep-copies as user content, remapping variant scopes', () => {
    const source: Material = {
      category: 'acrylic',
      id: 'glitter',
      name: 'Glitter Acrylic',
      presets: [
        { id: 'cat_p', legacyKey: 'x', name: 'Cutting', origin: 'default', settings: {}, variantId: 'glitter-3mm' },
        { id: 'cat_e', legacyKey: 'y', name: 'Engraving', origin: 'default', settings: {} },
      ],
      shopLinks: { us: 'https://shop' },
      variants: [{ id: 'glitter-3mm', thicknessNum: 3, thicknessUnit: 'mm' }],
    };
    const copy = useMaterialStore.getState().duplicateMaterial(source);

    const { userMaterials, userPresets, userVariants } = useMaterialStore.getState();

    expect(userMaterials).toHaveLength(1);
    expect(copy.source).toBe('user');
    expect(copy.shopLinks).toBeUndefined();
    // Cloned variants land in the flat user list with fresh ids
    expect(copy.variants).toBeUndefined();

    const copiedVariants = userVariants.filter(({ materialId }) => materialId === copy.id);

    expect(copiedVariants).toHaveLength(1);
    expect(copiedVariants[0].id).not.toBe('glitter-3mm');

    const copiedPresets = userPresets.filter(({ materialId }) => materialId === copy.id);

    expect(copiedPresets).toHaveLength(2);
    expect(copiedPresets[0]).toMatchObject({ origin: 'user', variantId: copiedVariants[0].id });
    expect(copiedPresets[0].id).not.toBe('cat_p');
    expect(copiedPresets[0].legacyKey).toBeUndefined();
    expect(copiedPresets[1].variantId).toBeUndefined();
  });

  test('movePreset re-files a user preset with id unchanged, dropping its variant scope', () => {
    useMaterialStore.getState().addMaterial(userMaterial('m1'));
    useMaterialStore.getState().addMaterial(userMaterial('m2'));
    useMaterialStore
      .getState()
      .addPreset('m1', { id: 'p1', name: 'Cut', origin: 'user', settings: {}, variantId: 'm1-var' });
    useMaterialStore.getState().movePreset('p1', 'm2');

    const { userPresets } = useMaterialStore.getState();

    expect(userPresets).toHaveLength(1);
    expect(userPresets[0]).toMatchObject({ id: 'p1', materialId: 'm2' });
    expect(userPresets[0].variantId).toBeUndefined();
  });

  test('movePreset onto a target variant keeps that scope; same material re-scopes', () => {
    useMaterialStore.getState().addMaterial(userMaterial('m1'));
    useMaterialStore.getState().addMaterial(userMaterial('m2'));
    useMaterialStore.getState().addPreset('m1', { id: 'p1', name: 'Cut', origin: 'user', settings: {} });
    useMaterialStore.getState().addPreset('m1', { id: 'p2', name: 'Engrave', origin: 'user', settings: {} });

    useMaterialStore.getState().movePreset('p1', 'm2', 'm2-3mm');
    expect(useMaterialStore.getState().userPresets.find(({ id }) => id === 'p1')).toMatchObject({
      materialId: 'm2',
      variantId: 'm2-3mm',
    });

    useMaterialStore.getState().movePreset('p2', 'm1', 'm1-5mm');
    expect(useMaterialStore.getState().userPresets.find(({ id }) => id === 'p2')).toMatchObject({
      materialId: 'm1',
      variantId: 'm1-5mm',
    });

    // Same material + same scope is a no-op
    const before = useMaterialStore.getState().userPresets;

    useMaterialStore.getState().movePreset('p2', 'm1', 'm1-5mm');
    expect(useMaterialStore.getState().userPresets).toBe(before);
  });

  test('movePreset to the bucket lazily creates it', () => {
    useMaterialStore.getState().addMaterial(userMaterial('m1'));
    useMaterialStore.getState().addPreset('m1', { id: 'p1', name: 'Cut', origin: 'user', settings: {} });
    useMaterialStore.getState().movePreset('p1', MY_MATERIALS_ID);

    expect(useMaterialStore.getState().userMaterials.some(({ id }) => id === MY_MATERIALS_ID)).toBe(true);
    expect(useMaterialStore.getState().userPresets[0]).toMatchObject({ id: 'p1', materialId: MY_MATERIALS_ID });
  });

  test('deleteMaterial cascades presets, favorites, and recents', () => {
    useMaterialStore
      .getState()
      .addMaterial(userMaterial('m1', { variants: [{ id: 'm1-3mm', thicknessNum: 3, thicknessUnit: 'mm' }] }));
    useMaterialStore
      .getState()
      .addPreset('m1', { id: 'p1', name: 'Cut', origin: 'user', settings: {}, variantId: 'm1-3mm' });
    useMaterialStore.getState().toggleFavorite('m1');
    useMaterialStore.getState().pushRecent('m1', 'p1');

    // As in the app: every storage write runs the store's resync subscriber
    const { setStorage } = storageStore;
    const spy = jest.spyOn(storageStore, 'setStorage').mockImplementation((key, value) => {
      setStorage(key, value);
      storageListeners.forEach((listener) => listener());
    });

    useMaterialStore.getState().deleteMaterial('m1');
    spy.mockRestore();

    const state = useMaterialStore.getState();

    expect(state.userMaterials).toHaveLength(0);
    expect(state.userPresets).toHaveLength(0);
    expect(state.favorites).toHaveLength(0);
    expect(state.recents).toHaveLength(0);
  });

  test('a write the storage refuses (quota) is rolled back instead of staying on screen', () => {
    useMaterialStore.getState().addMaterial(userMaterial('kept'));

    const spy = jest.spyOn(storageStore, 'setStorage').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    useMaterialStore.getState().addMaterial(userMaterial('too-big'));
    spy.mockRestore();
    consoleSpy.mockRestore();

    expect(useMaterialStore.getState().userMaterials.map(({ id }) => id)).toEqual(['kept']);
    expect(storageStore.getStorage('materials')!.userMaterials.map(({ id }) => id)).toEqual(['kept']);
  });

  test('duplicateMaterial copies what the user sees: edits, edited names, disabled state, per-DPI names', () => {
    const source: Material = {
      category: 'wood',
      id: 'src',
      name: 'Source',
      presets: [
        {
          groupId: 'eng',
          id: 'eng',
          name: 'Engraving',
          origin: 'default',
          settings: { m: { '15': { dpi: 'medium', power: 50 } } },
        },
        {
          groupId: 'eng',
          id: 'eng_high',
          name: 'Engraving',
          origin: 'default',
          settings: { m: { '15': { dpi: 'high', power: 20 } } },
        },
        { id: 'cut', name: 'Cutting', origin: 'default', settings: { m: { '15': { power: 60, speed: 5 } } } },
      ],
    } as never;

    useMaterialStore.getState().updatePreset('cut', 'm' as never, '15', { name: 'My cut', power: 61 });
    useMaterialStore.getState().togglePresetDisabled('eng_high');
    useMaterialStore.getState().duplicateMaterial(source);

    const { disabledPresetIds, userPresets } = useMaterialStore.getState();
    const [base, high, cut] = userPresets;

    expect([base.name, high.name, cut.name]).toEqual(['Engraving', 'Engraving - 500 DPI', 'My cut']);
    expect(cut.settings).toEqual({ m: { '15': { power: 61, speed: 5 } } });
    expect(disabledPresetIds).toEqual(['eng_high', high.id]);
  });

  test('importData merges the edits of a catalog preset instead of replacing them', () => {
    useMaterialStore.getState().updatePreset('wood_3mm_cutting', 'fbb2', '15', { power: 61 });
    useMaterialStore.getState().importData({
      presetOverrides: { wood_3mm_cutting: { ado1: { '1': { power: 90 } }, fbb2: { '15': { speed: 9 } } } },
    });

    expect(useMaterialStore.getState().presetOverrides.wood_3mm_cutting).toEqual({
      ado1: { '1': { power: 90 } },
      fbb2: { '15': { power: 61, speed: 9 } },
    });
  });

  test('updatePreset removes a value passed as undefined from a user preset', () => {
    useMaterialStore.getState().addMaterial(userMaterial('m'));
    useMaterialStore.getState().addPreset('m', {
      id: 'p',
      name: 'p',
      origin: 'user',
      settings: { '*': { '*': { power: 40, repeat: 3, speed: 20 } } },
    });
    useMaterialStore.getState().updatePreset('p', '*', '*', { power: 41, repeat: undefined });

    expect(useMaterialStore.getState().userPresets[0].settings['*']!['*']).toEqual({ power: 41, speed: 20 });
  });

  test('addVariant attaches to any material; deleteVariant cascades the presets scoped to it', () => {
    // 'wood-3mm' is a catalog material id — user variants attach without touching the catalog
    useMaterialStore.getState().addVariant('wood', { id: 'v1', thicknessNum: 6, thicknessUnit: 'mm' });
    useMaterialStore
      .getState()
      .addPreset('wood', { id: 'p1', name: 'Cut', origin: 'user', settings: {}, variantId: 'v1' });
    useMaterialStore.getState().addPreset('wood', { id: 'p2', name: 'Engrave', origin: 'user', settings: {} });

    expect(useMaterialStore.getState().userVariants[0]).toMatchObject({ id: 'v1', materialId: 'wood' });

    useMaterialStore.getState().deleteVariant('v1');

    const state = useMaterialStore.getState();

    expect(state.userVariants).toHaveLength(0);
    // Material-wide presets survive; only the variant-scoped one goes
    expect(state.userPresets.map(({ id }) => id)).toEqual(['p2']);
  });

  test('pinVariant dedupes; deleteVariant unpins and cascades the presets scoped to the catalog variant', () => {
    useMaterialStore.getState().pinVariant('wood-8mm');
    useMaterialStore.getState().pinVariant('wood-8mm');
    useMaterialStore
      .getState()
      .addPreset('wood', { id: 'p1', name: 'Cut', origin: 'user', settings: {}, variantId: 'wood-8mm' });

    expect(useMaterialStore.getState().pinnedVariantIds).toEqual(['wood-8mm']);

    useMaterialStore.getState().deleteVariant('wood-8mm');

    const state = useMaterialStore.getState();

    expect(state.pinnedVariantIds).toEqual([]);
    expect(state.userPresets).toEqual([]);
  });

  test('pushRecent dedupes and caps', () => {
    for (let i = 0; i < RECENTS_LIMIT + 5; i++) {
      useMaterialStore.getState().pushRecent(`m${i}`, `p${i}`);
    }

    useMaterialStore.getState().pushRecent('m0', 'p0');

    const { recents } = useMaterialStore.getState();

    expect(recents).toHaveLength(RECENTS_LIMIT);
    expect(recents[0]).toMatchObject({ materialId: 'm0', presetId: 'p0' });
    expect(recents.filter(({ materialId }) => materialId === 'm0')).toHaveLength(1);
  });

  test('importData remaps colliding ids (variants ride along) and unions overrides/disabled', () => {
    useMaterialStore.getState().addMaterial(userMaterial('m1'));
    useMaterialStore.getState().togglePresetDisabled('a');
    useMaterialStore.getState().importData({
      disabledPresetIds: ['a', 'b'],
      presetOverrides: { wood_engraving: { '*': { '*': { power: 10 } } } },
      userMaterials: [userMaterial('m1', { variants: [{ id: 'm1-3mm', thicknessNum: 3, thicknessUnit: 'mm' }] })],
      userPresets: [{ id: 'imp_p', materialId: 'm1', name: 'Cut', origin: 'user', settings: {}, variantId: 'm1-3mm' }],
    });

    const state = useMaterialStore.getState();

    expect(state.userMaterials).toHaveLength(2);

    const imported = state.userMaterials[1];

    expect(imported.id).not.toBe('m1');
    // Variant ids scope within their material, so they survive the material remap intact
    expect(imported.variants![0].id).toBe('m1-3mm');
    expect(state.userPresets[0]).toMatchObject({ id: 'imp_p', materialId: imported.id, variantId: 'm1-3mm' });
    expect(state.disabledPresetIds.sort()).toEqual(['a', 'b']);
    expect(state.presetOverrides.wood_engraving).toBeDefined();
  });

  test('importData remaps disabledPresetIds along with colliding user preset ids', () => {
    useMaterialStore.getState().addMaterial(userMaterial('m1'));
    useMaterialStore.getState().addPreset('m1', { id: 'p1', name: 'Cut', origin: 'user', settings: {} });
    useMaterialStore.getState().importData({
      disabledPresetIds: ['p1'],
      userMaterials: [userMaterial('m1')],
      userPresets: [{ id: 'p1', materialId: 'm1', name: 'Cut', origin: 'user', settings: {} }],
    });

    const { disabledPresetIds, userPresets } = useMaterialStore.getState();
    const copy = userPresets[1];

    expect(copy.id).not.toBe('p1');
    expect(disabledPresetIds).toEqual([copy.id]);
  });

  test('export → import round-trips the library; importing it again duplicates with fresh ids', () => {
    const store = useMaterialStore.getState();

    store.addMaterial(userMaterial('m1'));
    store.addVariant('m1', { id: 'v1', thicknessNum: 3, thicknessUnit: 'mm' });
    store.addPreset('m1', {
      id: 'p1',
      name: 'Cut',
      origin: 'user',
      settings: { '*': { '*': { power: 50 } } },
      variantId: 'v1',
    });
    store.updatePreset('wood_engraving', 'fbb2', '15', { power: 60 });
    store.pinVariant('wood-8mm');
    store.togglePresetDisabled('p1');

    const seed = toUserData(useMaterialStore.getState());
    // Through the file format: what exportMaterialLibrary writes and importMaterialLibrary parses
    const file = JSON.parse(JSON.stringify(useMaterialStore.getState().getExportData()));

    // The import validator must never turn away what the app itself exports
    expect(isMaterialLibrary(file)).toBe(true);

    useMaterialStore.setState(useMaterialStore.getInitialState(), true);
    useMaterialStore.getState().importData(file);

    expect(toUserData(useMaterialStore.getState())).toEqual(seed);

    useMaterialStore.getState().importData(file);

    const { disabledPresetIds, pinnedVariantIds, presetOverrides, userMaterials, userPresets, userVariants } =
      useMaterialStore.getState();
    const [, copyMaterial] = userMaterials;
    const [, copyVariant] = userVariants;
    const [, copyPreset] = userPresets;

    expect(userMaterials).toHaveLength(2);
    expect(copyMaterial.id).not.toBe('m1');
    expect(copyVariant).toMatchObject({ materialId: copyMaterial.id });
    expect(copyVariant.id).not.toBe('v1');
    expect(copyPreset).toMatchObject({ materialId: copyMaterial.id, variantId: copyVariant.id });
    expect(copyPreset.id).not.toBe('p1');
    expect(disabledPresetIds.sort()).toEqual(['p1', copyPreset.id].sort());
    expect(pinnedVariantIds).toEqual(['wood-8mm']);
    expect(presetOverrides).toEqual(seed.presetOverrides);
  });

  test('a storage update from another tab replaces the in-memory user data', () => {
    useMaterialStore.getState().addMaterial(userMaterial('mine'));
    // Simulate TabEvents.StorageValueChanged: storageStore is updated without going through set()
    storageStore.useStorageStore.getState().update({
      'material-favorites': ['theirs'],
      materials: { userMaterials: [userMaterial('theirs')] },
    } as never);
    storageListeners.forEach((listener) => listener());

    const state = useMaterialStore.getState();

    expect(state.userMaterials.map(({ id }) => id)).toEqual(['theirs']);
    expect(state.favorites).toEqual(['theirs']);
  });
});

test('web: a write from another tab reaches this one through the storage event', () => {
  resetStorage();
  window.dispatchEvent(
    new StorageEvent('storage', {
      key: 'materials',
      newValue: JSON.stringify({ userMaterials: [userMaterial('theirs')] }),
    }),
  );
  expect(useMaterialStore.getState().userMaterials.map(({ id }) => id)).toEqual(['theirs']);

  // Other keys are not this store's business
  window.dispatchEvent(new StorageEvent('storage', { key: 'default-units', newValue: '"inches"' }));
  expect(storageStore.getStorage('default-units')).toBe('mm');
});

describe('legacy migration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetStorage();
    resetMaterialStoreInit();
  });

  const legacyPresets = [
    { hide: false, isDefault: true, key: 'wood_3mm_cutting' },
    { hide: true, isDefault: true, key: 'wood_engraving' },
    { hide: true, isDefault: true, key: 'not_a_real_key' },
    { isDefault: false, module: 5, multipass: 3, name: 'My Print', power: 50 },
    { isDefault: false, name: 'My Cut', power: 80, speed: 5 },
  ] as never[];

  test('convertLegacyPresets maps hidden defaults and user presets', () => {
    const { bucketPresets, disabledPresetIds } = convertLegacyPresets(legacyPresets);

    expect(disabledPresetIds).toEqual(['wood_engraving']);
    expect(bucketPresets).toHaveLength(2);
    expect(bucketPresets[0].name).toBe('My Print');
    expect(bucketPresets[0].settings['*']!['5']).toMatchObject({ multipass: 3, power: 50 });
    expect(bucketPresets[1].settings['*']!['*']).toMatchObject({ power: 80, speed: 5 });
    expect(bucketPresets.every(({ origin }) => origin === 'user')).toBe(true);
  });

  test('a hidden default with per-DPI siblings hides them all, as the one legacy entry did', () => {
    // The central presets mock has no per-DPI scope, so the catalog is given one here
    (getBundledCatalog as jest.Mock).mockReturnValueOnce({
      materials: [
        {
          presets: [
            { groupId: 'wood_engraving', id: 'wood_engraving' },
            { groupId: 'wood_engraving', id: 'wood_engraving_high' },
            { id: 'wood_3mm_cutting' },
          ],
        },
      ],
    });

    const { disabledPresetIds } = convertLegacyPresets([
      { hide: true, isDefault: true, key: 'wood_engraving' },
    ] as never[]);

    expect(disabledPresetIds).toEqual(['wood_engraving', 'wood_engraving_high']);
  });

  test('a legacy laser preset stays available on every laser module, a printing one on its own', () => {
    const { bucketPresets } = convertLegacyPresets([
      { module: LayerModule.LASER_10W_DIODE, name: 'Saved on 10W', power: 80, speed: 5 },
      { module: LayerModule.PRINTER, multipass: 3, name: 'Print' },
    ] as never[]);

    expect(Object.keys(bucketPresets[0].settings['*']!)).toEqual(['*']);
    expect(Object.keys(bucketPresets[1].settings['*']!)).toEqual([`${LayerModule.PRINTER}`]);
  });

  test('initMaterialStore migrates once and never writes the presets key', () => {
    const setStorageSpy = jest.spyOn(storageStore, 'setStorage');

    storageStore.useStorageStore.getState().update({ presets: legacyPresets } as never);

    initMaterialStore();

    const state = useMaterialStore.getState();

    expect(state.migratedFromPresets).toBe(true);
    expect(state.disabledPresetIds).toContain('wood_engraving');

    const bucketPresets = state.userPresets.filter(({ materialId }) => materialId === MY_MATERIALS_ID);

    expect(state.userMaterials.some(({ id }) => id === MY_MATERIALS_ID)).toBe(true);
    expect(bucketPresets).toHaveLength(2);

    // idempotency: a second init (e.g. after fallback + re-enable) never duplicates
    resetMaterialStoreInit();
    initMaterialStore();
    expect(useMaterialStore.getState().userPresets).toHaveLength(2);

    // the legacy key is read-only for the new system
    expect(setStorageSpy).not.toHaveBeenCalledWith('presets', expect.anything());
    expect(storageStore.getStorage('presets')).toEqual(legacyPresets);
  });

  test('a refused migration write leaves the flag off, and the next start migrates', () => {
    const { setStorage } = storageStore;
    const spy = jest.spyOn(storageStore, 'setStorage').mockImplementation((key, value) => {
      // Full storage: the migrated presets do not fit, smaller writes do
      if (key === 'materials' && (value as { userPresets: unknown[] }).userPresets.length > 0) throw new Error('quota');

      setStorage(key, value);
    });

    storageStore.useStorageStore.getState().update({ presets: legacyPresets } as never);
    initMaterialStore();

    expect(useMaterialStore.getState().migratedFromPresets).toBe(false);
    expect(storageStore.getStorage('materials')?.migratedFromPresets).toBeFalsy();

    spy.mockRestore();
    resetMaterialStoreInit();
    initMaterialStore();

    expect(useMaterialStore.getState().migratedFromPresets).toBe(true);
    expect(useMaterialStore.getState().userPresets).toHaveLength(2);
  });

  test('a refused recents write does not throw and keeps the list as stored', () => {
    const spy = jest.spyOn(storageStore, 'setStorage').mockImplementation(() => {
      throw new Error('quota');
    });

    expect(() => useMaterialStore.getState().pushRecent('wood', 'wood_3mm_cutting')).not.toThrow();
    expect(useMaterialStore.getState().recents).toHaveLength(0);
    spy.mockRestore();
  });

  test('migration flag flips even with nothing to migrate', () => {
    initMaterialStore();
    expect(useMaterialStore.getState().migratedFromPresets).toBe(true);
    expect(useMaterialStore.getState().userMaterials).toHaveLength(0);
  });
});
