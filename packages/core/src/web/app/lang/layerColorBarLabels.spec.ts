import { layerColorPalette } from '@core/app/constants/layerColorPalette';
import type { ILang } from '@core/interfaces/ILang';

import english from './en';
import { getLayerColorBarLabels } from './layerColorBarLabels';
import traditionalChinese from './zh-tw';

const keysOf = (value: object, prefix = ''): string[] => Object.entries(value).flatMap(([key, child]) => (typeof child === 'object' ? keysOf(child, `${prefix}${key}.`) : [`${prefix}${key}`]));

describe('layer colour bar strings', () => {
  test('English and Traditional Chinese carry the same keys, none empty', () => {
    const en = english.layer_color_bar!;
    const zh = traditionalChinese.layer_color_bar!;

    expect(keysOf(zh)).toEqual(keysOf(en));
    [...Object.values(en.colors), ...Object.values(zh.colors), en.title, zh.title].forEach((text) => expect(text).not.toBe(''));
  });

  test('every palette colour has a name for screen readers, and no name is used twice', () => {
    for (const labels of [english.layer_color_bar!, traditionalChinese.layer_color_bar!]) {
      const names = layerColorPalette.map(({ key }) => labels.colors[key]);

      names.forEach((name) => expect(name).toEqual(expect.any(String)));
      expect(new Set(names).size).toBe(layerColorPalette.length);
      expect(Object.keys(labels.colors)).toHaveLength(layerColorPalette.length);
    }
  });

  test('the sentences keep their placeholders in both languages', () => {
    for (const labels of [english.layer_color_bar!, traditionalChinese.layer_color_bar!]) {
      expect(labels.color_layers).toContain('%(color)s');
      expect(labels.color_layers).toContain('%(layers)s');
      expect(labels.color_new_layer).toContain('%(color)s');
      expect(labels.layer_unavailable).toContain('%s');
      expect(labels.current_layer).toContain('%s');
      expect(labels.numbered_color).toContain('%(color)s');
      expect(labels.numbered_color).toContain('%(number)d');
    }
  });

  test('a language that has no translation yet falls back to English', () => {
    expect(getLayerColorBarLabels({} as ILang)).toBe(english.layer_color_bar);
    expect(getLayerColorBarLabels(traditionalChinese).title).toBe('圖層顏色列');
  });
});
