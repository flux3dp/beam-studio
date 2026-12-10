import { layerPaletteColors } from '@core/app/constants/layerColorPalette';

const mockGetAllLayers = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getAllLayers: () => mockGetAllLayers() }));

import randomColor from './randomColor';

const layersOf = (colors: Array<null | string>) => colors.map((color) => ({ getColor: () => color }));

describe('default colour of a new layer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    randomColor.reset();
  });

  test('a new document gets the palette in order, black first', () => {
    const document: string[] = [];

    mockGetAllLayers.mockImplementation(() => layersOf(document));

    for (let i = 0; i < 5; i += 1) document.push(randomColor.getColor());

    expect(document).toEqual(['#333333', '#215CB6', '#B53031', '#3C9D6A', '#AA8D27']);
  });

  test('skips the colours the document already uses, whatever their case, and ignores layers without one', () => {
    mockGetAllLayers.mockReturnValue(layersOf(['#333333', '#215cb6', null, '#B53031', '#FF0000']));

    expect(randomColor.getColor()).toBe('#3C9D6A');
  });

  test('fills a gap before going on', () => {
    mockGetAllLayers.mockReturnValue(layersOf(['#333333', '#B53031']));

    expect(randomColor.getColor()).toBe('#215CB6');
  });

  test('carries on and wraps once every colour is taken; reset starts over', () => {
    mockGetAllLayers.mockReturnValue(layersOf(layerPaletteColors));

    const cycle = Array.from({ length: layerPaletteColors.length + 1 }, () => randomColor.getColor());

    expect(cycle.slice(0, layerPaletteColors.length)).toEqual(layerPaletteColors);
    expect(cycle.at(-1)).toBe('#333333');

    randomColor.getColor();
    randomColor.reset();
    expect(randomColor.getColor()).toBe('#333333');
  });
});
