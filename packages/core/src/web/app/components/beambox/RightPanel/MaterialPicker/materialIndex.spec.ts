import { presetNames } from '@core/app/constants/presetNames';
import en from '@core/app/lang/en';
import zhTw from '@core/app/lang/zh-tw';
import type { Preset } from '@core/interfaces/ILayerConfig';

import { guidedModels } from './catalogue';
import { buildMaterialIndex, findPresetByIdentity, formatThickness, searchMaterialIndex } from './materialIndex';

const { presets: realPresets } = jest.requireActual('@core/app/constants/presets');

// no two built-ins share a material, process and thickness today; a made-up twin tests the case anyway
jest.mock('@core/app/constants/presetNames', () => {
  const actual = jest.requireActual('@core/app/constants/presetNames');

  return {
    ...actual,
    presetNames: { ...actual.presetNames, twin_metal_engraving: { material: 'metal', preset: 'engraving' } },
  };
});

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
  builtin('steel_engraving_spray_engraving', 'Stainless Steel with Spray - Engraving', { power: 50, speed: 80 }),
  builtin('stainless_steel_bw_engraving_diode', 'Stainless Steel with Spray - Engraving (Diode Laser)', {
    power: 100,
    speed: 10,
  }),
  { name: 'Acrylic 3mm test', power: 60, speed: 3 },
];

describe('buildMaterialIndex', () => {
  test('groups every built-in by material, ordered by their first member in the list', () => {
    const index = buildMaterialIndex(beamoList, { isInch: false, lang: en });

    expect(index.materials.map(({ id, label, material }) => [id, label, material])).toEqual([
      ['wood', 'Wood', 'wood'],
      ['acrylic', 'Acrylic', 'acrylic'],
      ['stainless_steel_spray', 'Stainless Steel with Spray', 'stainless_steel_spray'],
    ]);
    // numeric thickness ascending, then the one without a thickness
    expect(index.materials[0].variants.map((v) => [v.thicknessLabel, v.processLabel])).toEqual([
      ['3 mm', 'Cutting'],
      ['5 mm', 'Cutting'],
      ['Thickness unspecified', 'Engraving'],
    ]);
    // a row restates its label's parts, the thickness set apart; no thickness to show for engraving
    expect(index.materials[0].variants.map(({ rowLabel, rowThickness }) => [rowLabel, rowThickness])).toEqual([
      ['3 mm · Cutting', '3 mm'],
      ['5 mm · Cutting', '5 mm'],
      ['Engraving', undefined],
    ]);
    // beamo marks stainless steel only through a marking spray: its metal presets are listed under that material
    expect(index.materials[2].variants.map(({ identity, rowLabel }) => [identity, rowLabel])).toEqual([
      [{ key: 'steel_engraving_spray_engraving', kind: 'builtin' }, 'Engraving'],
      [{ key: 'stainless_steel_bw_engraving_diode', kind: 'builtin' }, 'Engraving (Diode Laser)'],
    ]);
  });

  test('keeps a built-in without material metadata, under Preset list', () => {
    const index = buildMaterialIndex([...beamoList, builtin('future_preset', 'Future Preset')], {
      isInch: false,
      lang: en,
    });
    const last = index.materials[index.materials.length - 1];

    expect([last.id, last.label, last.material]).toEqual(['presets', 'Preset list', undefined]);
    expect(last.variants.map(({ rowLabel }) => rowLabel)).toEqual(['Future Preset']);
  });

  test('lists every built-in flat when it is not to be grouped', () => {
    const index = buildMaterialIndex(beamoList, { grouped: false, isInch: false, lang: en });

    expect(index.materials).toHaveLength(1);
    expect(index.materials[0].variants.map(({ rowLabel }) => rowLabel)).toEqual(
      beamoList.filter(({ isDefault }) => isDefault).map(({ name }) => name),
    );
  });

  test('lists custom presets verbatim under My presets and every preset in the Preset list', () => {
    const index = buildMaterialIndex(beamoList, { isInch: false, lang: en });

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
      { isInch: false, lang: en },
    );

    expect(index.custom.map(({ ambiguous, label }) => [label, ambiguous])).toEqual([
      ['Friday acrylic', true],
      ['Acrylic 3mm test', false],
      ['Friday acrylic', true],
      ['wood_engraving', true],
      ['Wood - 3mm Cutting', true],
    ]);
  });

  test('rows a material cannot tell apart by thickness and process keep their full labels', () => {
    const list = [
      builtin('metal_bw_engraving', 'Metal - Engraving'),
      builtin('twin_metal_engraving', 'Metal - Engraving'),
      builtin('metal_engraving', 'Metal - Marking'),
    ];
    const index = buildMaterialIndex(list, { isInch: false, lang: en });

    expect(index.materials[0].variants.map(({ rowLabel, rowThickness }) => [rowLabel, rowThickness])).toEqual([
      ['Metal - Engraving', undefined],
      ['Metal - Engraving', undefined],
      ['Marking', undefined],
    ]);
    expect(index.all).toHaveLength(3);
  });

  test('shows the curated inch label with the exact size in inch mode', () => {
    const index = buildMaterialIndex(beamoList, { isInch: true, lang: en });

    expect(index.materials[0].variants[0].thicknessLabel).toBe('1/8″ (3 mm)');
    expect(index.materials[0].variants[0].rowLabel).toBe('1/8″ (3 mm) · Cutting');
    expect(index.materials[0].variants[0].identity).toEqual({ key: 'wood_3mm_cutting', kind: 'builtin' });
    // 0.8 mm and 1 mm share 1/32″: the exact size tells them apart
    expect(formatThickness(0.8, true, en)).toBe('1/32″ (0.8 mm)');
    expect(formatThickness(1, true, en)).toBe('1/32″ (1 mm)');
    expect(formatThickness(4, true, en)).toBe('4 mm');
  });
});

describe('searchMaterialIndex', () => {
  const index = buildMaterialIndex(beamoList, { isInch: false, lang: en });

  test('a material match keeps all its rows; the count is of rows', () => {
    const result = searchMaterialIndex(index, 'wood');

    expect(result.materials.map(({ id }) => id)).toEqual(['wood']);
    expect(result.materials[0].variants).toHaveLength(3);
    expect(result.count).toBe(3);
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
    const zhIndex = buildMaterialIndex(zhList, { isInch: false, lang: zhTw });
    const result = searchMaterialIndex(zhIndex, '木材');

    expect(result.materials.map(({ label }) => label)).toEqual(['木材']);
    expect(searchMaterialIndex(zhIndex, '木材 切割 3mm').materials[0].variants.map(({ label }) => label)).toEqual([
      '木材 - 3mm 切割',
    ]);
  });

  test('the original labels match too', () => {
    expect(
      searchMaterialIndex(index, 'spray - engraving').materials.flatMap(({ variants }) =>
        variants.map(({ label }) => label),
      ),
    ).toEqual(['Stainless Steel with Spray - Engraving', 'Stainless Steel with Spray - Engraving (Diode Laser)']);
    expect(searchMaterialIndex(index, '').count).toBe(beamoList.length);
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

describe('picker models', () => {
  test('every model with the picker has 2D laser presets', () => {
    guidedModels.forEach((model) => {
      expect(
        Object.values(realPresets).some((byModel: any) =>
          Object.keys(byModel).some((key) => key.replace(/_\d+$/, '') === model),
        ),
      ).toBe(true);
    });
  });

  test('every built-in for a picker model has the material metadata the list groups it by', () => {
    const missing = Object.entries(realPresets)
      .filter(([, byModel]) =>
        [...guidedModels].some((model) =>
          Object.keys(byModel as object).some((key) => key.replace(/_\d+$/, '') === model),
        ),
      )
      .map(([key]) => key)
      .filter((key) => !presetNames[key]?.material);

    expect(missing).toEqual([]);
  });
});
