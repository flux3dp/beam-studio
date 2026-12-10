import { presetNames } from '@core/app/constants/presetNames';
import en from '@core/app/lang/en';
import zhTw from '@core/app/lang/zh-tw';
import type { Preset } from '@core/interfaces/ILayerConfig';

import { guidedModels, guidedPresetKeys, heldOutPresetKeys } from './catalogue';
import {
  buildMaterialIndex,
  findPresetByIdentity,
  formatThickness,
  searchMaterialIndex,
  searchPresetList,
} from './materialIndex';

const { presets: realPresets } = jest.requireActual('@core/app/constants/presets');

const builtin = (key: string, name: string, values: Partial<Preset> = {}): Preset => ({
  hide: false,
  isDefault: true,
  key,
  name,
  ...values,
});

// what getPresetsList('fbm1') gives: visible presets in manager order, hidden ones already gone
const beamoList: Preset[] = [
  builtin('wood_engraving', 'Wood - Engraving', { power: 25, speed: 150 }),
  builtin('wood_3mm_cutting', 'Wood - 3mm Cutting', { power: 45, speed: 5 }),
  { name: 'Friday acrylic', power: 30, speed: 10 },
  builtin('wood_5mm_cutting', 'Wood - 5mm Cutting', { power: 55, repeat: 2, speed: 4 }),
  builtin('acrylic_3mm_cutting', 'Acrylic - 3mm Cutting', { power: 55, speed: 4 }),
  builtin('steel_engraving_spray_engraving', 'Metal - Engraving', { power: 50, speed: 80 }),
  builtin('stainless_steel_bw_engraving_diode', 'Metal - Engraving (Diode Laser)', { power: 100, speed: 10 }),
  { name: 'Acrylic 3mm test', power: 60, speed: 3 },
];
const guidedKeys = new Set(guidedPresetKeys);

describe('buildMaterialIndex', () => {
  test('groups the guided presets by material, ordered by their first member in the list', () => {
    const index = buildMaterialIndex(beamoList, { guidedKeys, isInch: false, lang: en });

    expect(index.materials.map(({ id, label }) => [id, label])).toEqual([
      ['wood', 'Wood'],
      ['acrylic', 'Acrylic'],
      ['metal', 'Metal'],
    ]);
    // numeric thickness ascending, then the one without a thickness
    expect(index.materials[0].variants.map((v) => [v.thicknessLabel, v.processLabel])).toEqual([
      ['3 mm', 'Cutting'],
      ['5 mm', 'Cutting'],
      ['Thickness unspecified', 'Engraving'],
    ]);
    // the spray-prepared metal preset is held out of the guided rows
    expect(index.materials[2].variants.map(({ identity }) => identity)).toEqual([
      { key: 'stainless_steel_bw_engraving_diode', kind: 'builtin' },
    ]);
  });

  test('lists custom presets verbatim under My presets and every preset in the Preset list', () => {
    const index = buildMaterialIndex(beamoList, { guidedKeys, isInch: false, lang: en });

    expect(index.custom.map(({ label }) => label)).toEqual(['Friday acrylic', 'Acrylic 3mm test']);
    expect(index.custom.every(({ ambiguous }) => !ambiguous)).toBe(true);
    expect(index.all.map(({ label }) => label)).toEqual(beamoList.map(({ name }) => name));
  });

  test('marks custom names that cannot be told apart', () => {
    const index = buildMaterialIndex(
      [
        ...beamoList,
        { name: 'Friday acrylic', power: 31 },
        { name: 'wood_engraving', power: 10 },
        { name: 'Wood - 3mm Cutting', power: 10 },
        { power: 10 },
      ],
      { guidedKeys, isInch: false, lang: en },
    );

    expect(index.custom.map(({ ambiguous, label }) => [label, ambiguous])).toEqual([
      ['Friday acrylic', true],
      ['Acrylic 3mm test', false],
      ['Friday acrylic', true],
      ['wood_engraving', true],
      ['Wood - 3mm Cutting', true],
    ]);
  });

  test('drops variants a material cannot tell apart by thickness and process', () => {
    const list = [
      builtin('metal_bw_engraving', 'Metal - Engraving'),
      builtin('steel_engraving_spray_engraving', 'Metal - Engraving'),
      builtin('stainless_steel_bw_engraving_diode', 'Metal - Engraving (Diode Laser)'),
    ];
    const index = buildMaterialIndex(list, {
      guidedKeys: new Set([
        'metal_bw_engraving',
        'stainless_steel_bw_engraving_diode',
        'steel_engraving_spray_engraving',
      ]),
      isInch: false,
      lang: en,
    });

    expect(index.materials[0].variants.map(({ label }) => label)).toEqual(['Metal - Engraving (Diode Laser)']);
    // still reachable through the Preset list
    expect(index.all).toHaveLength(3);
  });

  test('shows the curated inch label with the exact size in inch mode', () => {
    const index = buildMaterialIndex(beamoList, { guidedKeys, isInch: true, lang: en });

    expect(index.materials[0].variants[0].thicknessLabel).toBe('1/8″ (3 mm)');
    expect(index.materials[0].variants[0].identity).toEqual({ key: 'wood_3mm_cutting', kind: 'builtin' });
    // 0.8 mm and 1 mm share 1/32″: the exact size tells them apart
    expect(formatThickness(0.8, true, en)).toBe('1/32″ (0.8 mm)');
    expect(formatThickness(1, true, en)).toBe('1/32″ (1 mm)');
    expect(formatThickness(4, true, en)).toBe('4 mm');
  });
});

describe('searchMaterialIndex', () => {
  const index = buildMaterialIndex(beamoList, { guidedKeys, isInch: false, lang: en });

  test('a material match is one row carrying its matching variants', () => {
    const result = searchMaterialIndex(index, 'wood');

    expect(result.materials.map(({ id }) => id)).toEqual(['wood']);
    expect(result.materials[0].variants).toHaveLength(3);
    expect(result.count).toBe(1);
  });

  test('a thickness narrows the variants', () => {
    const result = searchMaterialIndex(index, 'Wood 3 mm');

    expect(result.materials[0].variants.map(({ label }) => label)).toEqual(['Wood - 3mm Cutting']);
    expect(searchMaterialIndex(index, '1/8" cutting').materials.map(({ id }) => id)).toEqual(['wood', 'acrylic']);
  });

  test('custom names match literally, with no material metadata', () => {
    const result = searchMaterialIndex(index, 'friday');

    expect(result.custom.map(({ label }) => label)).toEqual(['Friday acrylic']);
    expect(result.materials).toEqual([]);
    expect(searchMaterialIndex(index, 'acrylic').custom).toHaveLength(2);
  });

  test('an unmatched term or an unpublished thickness finds nothing', () => {
    expect(searchMaterialIndex(index, 'wood 4mm').count).toBe(0);
    expect(searchMaterialIndex(index, 'cork').count).toBe(0);
  });

  test('searches the Traditional Chinese labels', () => {
    const zhList = beamoList.map((p) => (p.key === 'wood_3mm_cutting' ? { ...p, name: '木材 - 3mm 切割' } : p));
    const zhIndex = buildMaterialIndex(zhList, { guidedKeys, isInch: false, lang: zhTw });
    const result = searchMaterialIndex(zhIndex, '木材');

    expect(result.materials.map(({ label }) => label)).toEqual(['木材']);
    expect(searchMaterialIndex(zhIndex, '木材 切割 3mm').materials[0].variants.map(({ label }) => label)).toEqual([
      '木材 - 3mm 切割',
    ]);
  });

  test('the Preset list matches the original labels and custom names', () => {
    expect(searchPresetList(index, 'metal').map(({ label }) => label)).toEqual([
      'Metal - Engraving',
      'Metal - Engraving (Diode Laser)',
    ]);
    expect(searchPresetList(index, '')).toHaveLength(beamoList.length);
  });
});

describe('findPresetByIdentity', () => {
  test('finds a built-in by key and a custom preset by its exact name', () => {
    expect(findPresetByIdentity(beamoList, { key: 'wood_3mm_cutting', kind: 'builtin' })).toBe(beamoList[1]);
    expect(findPresetByIdentity(beamoList, { kind: 'custom', name: 'Friday acrylic' })).toBe(beamoList[2]);
  });

  test('refuses a missing, duplicated or colliding name', () => {
    expect(findPresetByIdentity(beamoList, { key: 'wood_4mm_cutting', kind: 'builtin' })).toBeNull();
    expect(findPresetByIdentity(beamoList, { kind: 'custom', name: 'friday acrylic' })).toBeNull();
    expect(
      findPresetByIdentity([...beamoList, { name: 'Friday acrylic' }], { kind: 'custom', name: 'Friday acrylic' }),
    ).toBeNull();
    expect(
      findPresetByIdentity([...beamoList, { name: 'wood_engraving' }], { kind: 'custom', name: 'wood_engraving' }),
    ).toBeNull();
  });
});

describe('guided catalogue', () => {
  test('every guided key is a built-in with display-name parts and values on a guided model', () => {
    guidedPresetKeys.forEach((key) => {
      expect(presetNames[key]).toBeDefined();
      expect(Object.keys(realPresets[key]).some((model) => guidedModels.has(model.replace(/_\d+$/, '') as any))).toBe(
        true,
      );
    });
  });

  test('held-out keys stay out of the guided rows', () => {
    Object.keys(heldOutPresetKeys).forEach((key) => {
      expect(realPresets[key]).toBeDefined();
      expect(guidedPresetKeys).not.toContain(key);
    });
  });
});
