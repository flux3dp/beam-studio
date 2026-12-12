import { buildModel } from './geometry';
import { paintPieces, pieceAt } from './paint';
import type { Outline } from './types';

const art = { height: 40, width: 100, x: 0, y: 0 };
const outline = (layer: string, d: string): Outline => ({ d, layer, matrix: [1, 0, 0, 1, 0, 0] });

test('uses the outer cut layer for the entire solid and lets independently selected siblings override it', () => {
  const { pieces, positions } = buildModel(art, [
    outline('Oak', 'M0 0H40V40H0Z M50 0H60V20H50Z'),
    outline('Other', 'M5 5H30V30H5Z'),
    outline('Walnut', 'M8 8H16V16H8Z'),
  ]);

  expect(pieces.map(({ layer }) => layer).sort()).toEqual(['Oak', 'Oak', 'Walnut']);
  expect(pieces.reduce((sum, p) => sum + p.count, 0)).toBe(positions.length / 3);

  const buffer = new Float32Array((positions.length / 3) * 4);
  const selected = pieces.findIndex(({ layer }) => layer === 'Oak');
  const layerColors = new Map([['Oak', '#ff0000']]);
  const pieceColors = new Map([[selected, '#0000ff']]);

  paintPieces(buffer, pieces, { layerColors, pieceColors }, selected);
  for (const [index, { count, layer, start }] of pieces.entries()) {
    const expected = selected === index ? [0, 0, 1, 3] : layer === 'Oak' ? [1, 0, 0, 1] : [0, 0, 0, 0];

    for (const offset of [start, start + count - 3]) {
      expect(pieceAt(pieces, offset / 3)).toBe(index);
      expect([...buffer.slice(offset * 4, offset * 4 + 4)]).toEqual(expected);
    }
  }

  expect(pieceAt(pieces, -1)).toBe(-1);

  const offset = pieces[selected].start * 4;

  paintPieces(buffer, pieces, { layerColors }, -1);
  expect([...buffer.slice(offset, offset + 4)]).toEqual([1, 0, 0, 1]);
  paintPieces(buffer, pieces, {}, -1);
  expect(buffer[offset + 3]).toBe(0);
});

test('does not offer cut piece overrides on a camera outline or fallback blank', () => {
  expect(buildModel(art, []).pieces).toEqual([]);
  expect(
    buildModel(
      art,
      [],
      [
        [0, 0],
        [50, 0],
        [50, 40],
        [0, 40],
      ],
    ).pieces,
  ).toEqual([]);
});
