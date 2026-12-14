import { isLegacyPresetList, isMaterialLibrary } from './validateMaterialLibrary';

const file = (patch: Record<string, unknown> = {}) => ({
  disabledPresetIds: ['wood_engraving'],
  presetOverrides: { wood_3mm_cutting: { fbb2: { '15': { power: 61 } } } },
  type: 'flux-material-library',
  userMaterials: [{ category: 'wood', id: 'm1', name: 'Mine', presets: [], source: 'user' }],
  userPresets: [
    { id: 'p1', materialId: 'm1', name: 'Cut', origin: 'user', settings: { '*': { '15': { power: 40 } } } },
  ],
  userVariants: [{ id: 'v1', materialId: 'm1', thicknessNum: 3, thicknessUnit: 'mm' }],
  ...patch,
});

describe('isMaterialLibrary', () => {
  test('accepts an export, and one with lists left out', () => {
    expect(isMaterialLibrary(file())).toBe(true);
    expect(isMaterialLibrary({ type: 'flux-material-library' })).toBe(true);
  });

  test.each([
    ['not an object', null],
    ['another file type', file({ type: 'something-else' })],
    ['a list that is not a list', file({ userMaterials: {} })],
    ['a material without a category', file({ userMaterials: [{ id: 'm1', name: 'Mine', presets: [] }] })],
    ['a material without its presets list', file({ userMaterials: [{ category: 'wood', id: 'm1', name: 'Mine' }] })],
    ['a preset without settings', file({ userPresets: [{ id: 'p1', materialId: 'm1', name: 'Cut' }] })],
    [
      'settings that are not nested objects',
      file({ userPresets: [{ id: 'p1', materialId: 'm1', name: 'Cut', settings: { '*': 5 } }] }),
    ],
    ['a non-numeric thickness', file({ userVariants: [{ id: 'v1', materialId: 'm1', thicknessNum: '3' }] })],
    ['ids that are not strings', file({ disabledPresetIds: [1] })],
    ['overrides that are not settings', file({ presetOverrides: { p1: 'x' } })],
  ])('rejects %s', (_, data) => {
    expect(isMaterialLibrary(data)).toBe(false);
  });
});

test('isLegacyPresetList', () => {
  expect(isLegacyPresetList([{ name: 'a', power: 10 }])).toBe(true);
  expect(isLegacyPresetList([null])).toBe(false);
  expect(isLegacyPresetList('presets')).toBe(false);
});
