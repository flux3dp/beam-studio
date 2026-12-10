import en from '@core/app/lang/en';
import type { Preset } from '@core/interfaces/ILayerConfig';

import { filterPresetOption, groupPresetOptions } from './presetOptions';

const presets: Preset[] = [
  { isDefault: true, key: 'wood_engraving', name: 'Wood - Engraving' },
  { name: 'Friday acrylic' },
  { isDefault: true, key: 'acrylic_3mm_cutting', name: 'Acrylic - 3mm Cutting' },
  { isDefault: true, key: 'wood_3mm_cutting', name: 'Wood - 3mm Cutting' },
  { isDefault: true, key: 'some_future_key', name: 'some_future_key' },
  { name: '3mm birch' },
];
const options = presets.map((p) => ({ key: p.key || p.name!, label: p.name!, value: p.key || p.name! }));

describe('groupPresetOptions (31-4: the searchable, grouped preset list)', () => {
  test('My presets first, then one group per material in the order of its first preset', () => {
    const grouped = groupPresetOptions(presets, options, en) as any[];

    expect(grouped.map((item) => item.label)).toEqual(['My presets', 'Wood', 'Acrylic', 'some_future_key']);
    expect(grouped[0].options.map(({ label }: any) => label)).toEqual(['Friday acrylic', '3mm birch']);
    // manager order kept inside the group
    expect(grouped[1].options.map(({ value }: any) => value)).toEqual(['wood_engraving', 'wood_3mm_cutting']);
    // a built-in without material metadata stays at the end, ungrouped
    expect(grouped[3]).toMatchObject({ value: 'some_future_key' });
  });

  test('leaves out My presets when there is no custom preset', () => {
    const grouped = groupPresetOptions(presets.slice(0, 1), options.slice(0, 1), en) as any[];

    expect(grouped.map((item) => item.label)).toEqual(['Wood']);
  });

  test('the search matches label, material, process and thickness', () => {
    const grouped = groupPresetOptions(presets, options, en) as any[];
    const all = grouped.flatMap((item) => item.options ?? [item]);
    const search = (input: string) =>
      all.filter((option) => filterPresetOption(input, option)).map(({ value }: any) => value);

    expect(search('wood 3 mm')).toEqual(['wood_3mm_cutting']);
    expect(search('1/8"')).toEqual(['wood_3mm_cutting', 'acrylic_3mm_cutting']);
    expect(search('3mm')).toEqual(['3mm birch', 'wood_3mm_cutting', 'acrylic_3mm_cutting']);
    expect(search('FRIDAY')).toEqual(['Friday acrylic']);
    // the placeholder options (Custom, Various Presets) have no search text
    expect(filterPresetOption('custom', { label: 'Custom', value: 'Custom' })).toBe(false);
  });
});
