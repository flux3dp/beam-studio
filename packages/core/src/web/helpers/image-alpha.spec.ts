import { getAlphaCoverage, isAllTransparent } from './image-alpha';

const pixels = (...alphas: number[]) => new Uint8ClampedArray(alphas.flatMap((a) => [10, 20, 30, a]));

describe('getAlphaCoverage', () => {
  test('mixed alpha', () => {
    expect(getAlphaCoverage(pixels(0, 255, 128))).toEqual({ hasOpaque: true, hasTransparent: true });
  });

  test('all opaque, including partly transparent pixels', () => {
    expect(getAlphaCoverage(pixels(255, 1))).toEqual({ hasOpaque: true, hasTransparent: false });
  });

  test('all transparent', () => {
    expect(getAlphaCoverage(pixels(0, 0))).toEqual({ hasOpaque: false, hasTransparent: true });
  });

  test('colour channels do not count as alpha', () => {
    expect(getAlphaCoverage(new Uint8ClampedArray([0, 0, 0, 255]))).toEqual({ hasOpaque: true, hasTransparent: false });
  });
});

describe('isAllTransparent', () => {
  test.each([
    [pixels(0, 0, 0), true],
    [pixels(0, 1), false],
    [pixels(255), false],
    [new Uint8ClampedArray(), false],
  ])('%#', (data, expected) => {
    expect(isAllTransparent(data)).toBe(expected);
  });
});
