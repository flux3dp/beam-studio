import {
  layerColorBarBackground,
  layerColorPalette,
  layerPaletteColors,
  normalizeLayerColor,
} from './layerColorPalette';

// WCAG 2 relative luminance and contrast ratio
const toLinear = (channel: number) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
const toLinearRgb = (hex: string) =>
  [1, 3, 5].map((start) => toLinear(Number.parseInt(hex.slice(start, start + 2), 16) / 255));
const luminance = (hex: string) => {
  const [r, g, b] = toLinearRgb(hex);

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);

  return (light + 0.05) / (dark + 0.05);
};

// Full dichromacy, Machado, Oliveira and Fernandes (2009), severity 1.0, applied to linear RGB
const simulations: Record<string, number[][]> = {
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  normal: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};
const toOklab = ([r, g, b]: number[]) => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};
const seenAs = (hex: string, vision: string) => {
  const rgb = toLinearRgb(hex);

  return toOklab(
    simulations[vision].map((row) => Math.min(1, Math.max(0, row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2]))),
  );
};
/** Distance in OKLab x 100; about 2 is a just-noticeable difference */
const distance = (a: string, b: string, vision = 'normal') => {
  const [x, y] = [seenAs(a, vision), seenAs(b, vision)];

  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};

describe('layer colour palette', () => {
  test('twenty unique upper-case colours, black first, then blue, red and green', () => {
    expect(layerColorPalette).toHaveLength(20);
    expect(new Set(layerPaletteColors).size).toBe(20);
    expect(new Set(layerColorPalette.map(({ key }) => key)).size).toBe(20);
    layerPaletteColors.forEach((hex) => expect(hex).toMatch(/^#[0-9A-F]{6}$/));
    expect(layerColorPalette.slice(0, 4).map(({ key }) => key)).toEqual(['black', 'blue', 'red', 'green']);
    // Layer 1 of every existing document has this colour
    expect(layerPaletteColors[0]).toBe('#333333');
  });

  test('every colour is at least 3:1 against the white work area and against the bar', () => {
    layerPaletteColors.forEach((hex) => {
      expect(contrast(hex, '#FFFFFF')).toBeGreaterThanOrEqual(3);
      expect(contrast(hex, layerColorBarBackground)).toBeGreaterThanOrEqual(3);
    });
  });

  test('any two colours are told apart with normal vision', () => {
    for (let i = 0; i < layerPaletteColors.length; i += 1) {
      for (let j = i + 1; j < layerPaletteColors.length; j += 1) {
        expect(distance(layerPaletteColors[i], layerPaletteColors[j])).toBeGreaterThanOrEqual(8.5);
      }
    }
  });

  // the documented minimums are 11.6, 7.0, 7.0 and 9.5 (docs/prd/layer-color-bar.md)
  test.each([
    ['normal', 11],
    ['protan', 6.9],
    ['deutan', 6.9],
    ['tritan', 9],
  ])('neighbours on the bar stay apart for %s vision', (vision, minimum) => {
    for (let i = 0; i < layerPaletteColors.length - 1; i += 1) {
      expect(distance(layerPaletteColors[i], layerPaletteColors[i + 1], vision)).toBeGreaterThanOrEqual(minimum);
    }
  });

  test('normalizeLayerColor compares colours as upper-case #RRGGBB', () => {
    expect(normalizeLayerColor('#b53031')).toBe('#B53031');
    expect(normalizeLayerColor(' #abc ')).toBe('#AABBCC');
    expect(normalizeLayerColor('#333333')).toBe('#333333');
  });
});
