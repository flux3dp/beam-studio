import { connect } from './contours';

function raised(y = 19) {
  const pixels = new Uint8Array(40 * 40);

  pixels.fill(1, 30 * 40);
  for (let row = y; row < y + 5; row++) pixels.fill(1, row * 40 + 11, row * 40 + 28);
  pixels[40 * (y + 2) + 16] = 0;

  return { height: 40, pixels, width: 40 };
}

test('grounds the width of a raised skyline without filling its window or adjacent negative space', () => {
  const mask = raised(23);

  expect(connect(mask, 2, 1, true)).toBe(0);
  expect(mask.pixels.slice(40 * 29 + 10, 40 * 29 + 29)).toEqual(Uint8Array.from([0, ...Array(17).fill(1), 0]));
  expect(mask.pixels[40 * 25 + 16]).toBe(0);
});

test('keeps conventional bridges for upper objects and when support is disabled', () => {
  const sky = raised(4);

  expect(connect(sky, 2, 1, true)).toBe(1);
  expect(sky.pixels[40 * 18 + 13]).toBe(0);

  const original = raised();

  expect(connect(original, 2, 1)).toBe(1);
  expect(original.pixels.slice(40 * 26, 40 * 27).filter(Boolean).length).toBe(2);

  const discard = raised();

  expect(connect(discard, 0, 1, true)).toBe(1);
  expect(discard.pixels[40 * 20 + 16]).toBe(0);
});

test('uses the existing hillside only when it already contains the same skyline', () => {
  const mask = raised();
  const hill = mask.pixels.slice();

  hill.fill(1, 40 * 24);

  const original = hill.slice();

  expect(connect(mask, 2, 1, true, hill)).toBe(0);
  expect(mask.pixels.slice(0, 40 * 30).some(Boolean)).toBe(false);
  expect(hill).toEqual(original);

  const solid = raised();

  expect(connect(solid, 2, 1, true, hill.fill(1))).toBe(1);
  expect(solid.pixels[40 * 20 + 11]).toBe(1);
  expect(solid.pixels.slice(40 * 26, 40 * 27).filter(Boolean).length).toBe(2);
});
