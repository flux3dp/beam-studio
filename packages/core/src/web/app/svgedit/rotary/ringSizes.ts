// Nominal inner diameters. See docs/prd/rotary-object-preview.md for the individual references.
// Taiwan and Hong Kong use trade charts. Persist the selected measurement as well as its label.
const series = (first: number, last: number, diameter: (n: number) => number) =>
  Array.from({ length: last - first + 1 }, (_, i) => ({ diameter: diameter(first + i), size: String(first + i) }));

// GIA quarter sizes from US 3 through 13.5, in tenths of a millimetre.
const gia = [
  141, 143, 145, 147, 149, 151, 153, 155, 157, 159, 161, 163, 165, 167, 169, 171, 173, 175, 177, 179, 181, 183, 185,
  188, 190, 192, 194, 196, 198, 200, 202, 204, 206, 208, 210, 212, 214, 216, 218, 220, 222, 224, 226,
];

const hongKong = [
  138, 141, 145, 148, 152, 155, 159, 162, 166, 169, 173, 177, 180, 183, 187, 190, 194, 197, 201, 204, 208, 211, 215,
  218, 222, 225,
];

export const ringSizes = {
  eu: series(40, 76, (n) => n / Math.PI),
  hk: series(5, 30, (n) => hongKong[n - 5] / 10),
  jp: series(1, 35, (n) => Math.round((13 + (n - 1) / 3) * 100) / 100),
  tw: series(6, 20, (n) => 11 + n * 0.5),
  uk: gia.slice(0, 39).map((d, i) => ({
    diameter: d / 10,
    size: String.fromCharCode(70 + Math.floor(i / 2)) + (i % 2 ? '½' : ''),
  })),
  us: gia.map((d, i) => ({ diameter: d / 10, size: String(3 + i / 4) })),
};
export type RingSystem = keyof typeof ringSizes;

export function ringSize(key: null | string) {
  if (!key) return;

  const [system, size, extra] = key.split(':');

  if (extra !== undefined || !Object.prototype.hasOwnProperty.call(ringSizes, system)) return;

  return ringSizes[system as RingSystem].find((entry) => entry.size === size);
}
