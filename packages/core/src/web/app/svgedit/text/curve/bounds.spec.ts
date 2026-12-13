import { curveBounds } from './bounds';

const box = (x: number, y: number, width: number, height: number) => ({ height, width, x, y });
const empty = box(0, 0, 0, 0);

function label(extents: Array<typeof empty>) {
  const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');

  return Object.assign(text, {
    getBBox: jest.fn(() => box(-20, -40, 900, 500)),
    getExtentOfChar: jest.fn((i: number) => extents[i]),
    getNumberOfChars: () => extents.length,
  });
}

it('does not scan every glyph for a fitting label', () => {
  const text = label(Array(3000).fill(box(5, 7, 10, 18)));

  expect(curveBounds(text)).toEqual(box(-20, -40, 900, 500));
  expect(text.getExtentOfChar).toHaveBeenCalledTimes(2);
});

it('ignores clipped leading and trailing glyphs but includes rotated extents and the origin itself', () => {
  const text = label([empty, box(350, 460, 20, 15), box(375, 452, 15, 14), empty]);

  expect(curveBounds(text)).toEqual(box(350, 452, 40, 23));
  expect(curveBounds(label([empty, box(0, 0, 32, 20)]))).toEqual(box(0, 0, 32, 20));
  expect(curveBounds(label([empty, empty]))).toEqual(empty);
});
