import { isRightToLeft, selectedRuns } from './visualSelection';

const glyph = (x: number, width: number, runStart = 0) => ({ height: 20, runStart, width, x, y: 5 });

test('identifies the direction of the rendered line including its final caret', () => {
  expect(isRightToLeft([glyph(40, -10), glyph(30, -10), glyph(20, 0)])).toBe(true);
  expect(isRightToLeft([glyph(10, 10), glyph(20, 10), glyph(30, 0)])).toBe(false);
  expect(isRightToLeft([glyph(10, 0)])).toBe(false);
});

test('highlights the selected Latin suffix without including the following RTL word', () => {
  const row = [
    glyph(0, 10),
    glyph(10, 10),
    glyph(20, 10),
    glyph(30, 5),
    glyph(75, -10, 4),
    glyph(65, -10, 4),
    glyph(55, -10, 4),
    glyph(45, -10, 4),
    glyph(75, 5, 8),
    glyph(80, 0),
  ];

  expect(selectedRuns(row, 2, 4)).toEqual([{ height: 20, width: 15, x: 20, y: 5 }]);
  expect(selectedRuns(row, 2, 5)).toEqual([
    { height: 20, width: 10, x: 65, y: 5 },
    { height: 20, width: 15, x: 20, y: 5 },
  ]);
  expect(selectedRuns(row, 5, 7)).toEqual([{ height: 20, width: 20, x: 45, y: 5 }]);
});

test('selection across a long run reads only the endpoints', () => {
  const glyphs = [glyph(300, -10), glyph(290, -10), glyph(280, -10)];

  Object.defineProperty(glyphs, 1, {
    get: () => {
      throw new Error('interior glyph read');
    },
  });
  expect(selectedRuns(glyphs, 0, 3)).toEqual([{ height: 20, width: 30, x: 270, y: 5 }]);
});
