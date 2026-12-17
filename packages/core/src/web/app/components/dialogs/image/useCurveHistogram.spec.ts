import { histogramPath } from './useCurveHistogram';

it('ignores hidden colors and keeps empty artwork free of artificial tones', () => {
  expect(histogramPath(Uint8ClampedArray.of(0, 0, 0, 0, 255, 255, 255, 0))).toBe('');
});

it('plots the visible luminance weighted by coverage on the original 0–255 scale', () => {
  const pixels = Uint8ClampedArray.of(255, 0, 0, 255, 255, 255, 255, 64, 0, 0, 0, 0);

  expect(histogramPath(pixels)).toBe('M76.5 256v-240M255.5 256v-120');
});
