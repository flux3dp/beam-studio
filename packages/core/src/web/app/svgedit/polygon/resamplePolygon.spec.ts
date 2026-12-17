import { resamplePolygon } from './resamplePolygon';

const pointList = (vertices: number[][]) =>
  ({
    getItem: (i: number) => ({ x: vertices[i][0], y: vertices[i][1] }),
    numberOfItems: vertices.length,
  }) as SVGPointList;

const parse = (points: string) => points.split(' ').map((point) => point.split(',').map(Number));

it('retains the resized polygon and its placement after changing sides and back', () => {
  const vertices = Array.from({ length: 5 }, (_, i) => {
    const angle = (2 * Math.PI * i) / 5 + Math.PI / 4;

    return [100 + 30 * Math.cos(angle), 200 + 45 * Math.sin(angle)];
  });
  const square = parse(resamplePolygon(pointList(vertices), 100, 200, 4));
  const restored = parse(resamplePolygon(pointList(square), 100, 200, 5));

  expect(square).toHaveLength(4);
  expect(restored).toHaveLength(5);
  restored.forEach(([x, y], i) => {
    expect(x).toBeCloseTo(vertices[i][0]);
    expect(y).toBeCloseTo(vertices[i][1]);
  });
});
