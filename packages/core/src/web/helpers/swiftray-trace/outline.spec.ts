import { prepareOutline } from './outline';

const gray = (value: number, alpha = 255) => [value, value, value, alpha];

function image(...pixels: number[][]): ImageData {
  return { data: new Uint8ClampedArray(pixels.flat()), height: 1, width: pixels.length } as ImageData;
}

it('composites RGB on white with the legacy luminance weights and keeps fully transparent pixels excluded', () => {
  const input = image([255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], gray(0, 0), gray(0, 128), [255, 0, 0, 128]);
  const { data } = input;

  expect(prepareOutline(input, false)).toEqual([54, 182, 154]);
  expect(data).toEqual(image(gray(54), gray(182), gray(18), gray(255, 0), gray(127), gray(154)).data);
});

it('ranks all populated posterizer layers for a smooth gradient', () => {
  const gradient = image(...Array.from({ length: 256 }, (_, i) => gray(i)));

  expect(prepareOutline(gradient, false)).toEqual([63, 127, 191]);
});

it('prefers the later layer when two fill opacities round to 0.812', () => {
  expect(prepareOutline(image(gray(5), gray(9), gray(48), gray(255)), false)).toEqual([9, 48, 5]);
});

it('keeps the next threshold available if a dark speck is too small to trace', () => {
  const input = image(gray(0), gray(255), ...Array.from({ length: 20 }, () => gray(127)));

  expect(prepareOutline(input, false)).toEqual([1, 127]);
});

it.each([false, true])('handles uniform images and separated objects with noBackground=%s', (noBackground) => {
  const black = gray(0);
  const clear = gray(0, 0);

  expect(prepareOutline(image(black, black), noBackground)).toEqual([128]);
  expect(prepareOutline(image(gray(255)), noBackground)).toEqual([]);
  expect(prepareOutline(image(clear), noBackground)).toEqual([]);

  const input = image(clear, black, clear, black, clear);

  expect(prepareOutline(input, noBackground)).toEqual(noBackground ? [127] : [1]);

  const bg = noBackground ? clear : gray(255, 0);

  expect(input.data).toEqual(image(bg, black, bg, black, bg).data);
});

it('uses foreground opacity for cutouts so a white subject has a solid outline', () => {
  const input = image(gray(255, 0), gray(255, 127), gray(255, 128), gray(255), gray(0));

  expect(prepareOutline(input, true)).toEqual([127]);
  expect(input.data).toEqual(image(gray(0, 0), gray(0, 127), gray(0, 128), gray(0), gray(0)).data);
});

it('keeps the legacy 254 cutoff on flattened background-removed images', () => {
  const input = image(gray(255), gray(254), gray(253), gray(10));

  expect(prepareOutline(input, true)).toEqual([1]);
  expect(input.data).toEqual(image(gray(255, 0), gray(255, 0), gray(0), gray(0)).data);
});

it('explicitly traces white subjects at alpha 128 without a cutout flag and preserves disconnected parts', () => {
  const source = image(gray(255, 127), gray(255, 128), gray(255, 0), gray(255));

  expect(prepareOutline(source, 'alpha')).toEqual([127]);
  expect(source.data).toEqual(image(gray(0, 127), gray(0, 128), gray(0, 0), gray(0)).data);
});

it('rejects opaque, below-threshold and interior-only transparency without a brightness fallback', () => {
  const dark = gray(0);
  const clear = gray(0, 0);
  const source = { ...image(dark, dark, dark, dark, clear, dark, dark, dark, dark), height: 3, width: 3 };

  expect(prepareOutline(image(dark, gray(255)), 'alpha')).toEqual([]);
  expect(prepareOutline(image(clear, clear), 'alpha')).toEqual([]);
  expect(prepareOutline(image(clear, gray(0, 127)), 'alpha')).toEqual([]);
  expect(prepareOutline(source, 'alpha')).toEqual([]);
  source.data[5 * 4 + 3] = 127;
  expect(prepareOutline(source, 'alpha')).toEqual([127]);
});
