import { mirrorResize } from './mirrorResize';

const box = { height: 20, width: 70, x: 30, y: 50 };
const matrix = { a: -1, b: 0, c: 0, d: 1 };

it('keeps the visible origin when resizing a mirrored box', () => {
  expect(mirrorResize(box, { width: 100 }, matrix)).toEqual({ x: 0 });
  expect(mirrorResize(box, { height: 30 }, { ...matrix, a: 1, d: -1 })).toEqual({ y: 40 });
  expect(mirrorResize(box, { width: 100, x: 5 }, matrix)).toEqual({});
  expect(mirrorResize(box, { width: 100 }, { ...matrix, b: 1 })).toEqual({});
});
