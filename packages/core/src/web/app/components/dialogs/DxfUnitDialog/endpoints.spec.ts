import { inspectEndpoints, outline } from './inspectEndpoints';

const poly = {
  layer: 'Cut',
  type: 'LWPOLYLINE',
  vertices: [
    { x: 0, y: 0 },
    { x: 80, y: 0 },
    { x: 80, y: 40 },
    { x: 0, y: 40 },
    { x: 0, y: 0.2 },
  ],
};

test('distinguishes flags from coincident open endpoints without mutating the drawing', () => {
  const drawing = {
    entities: [poly, { ...poly, closed: true }, { ...poly, vertices: [...poly.vertices, poly.vertices[0]] }],
  };
  const original = JSON.stringify(drawing);
  const rows = inspectEndpoints(drawing);

  expect(rows.map(({ closed, gap }) => [gap, closed])).toEqual([
    [0.2, false],
    [0, true],
    [0, false],
  ]);

  const { a, b } = outline(rows[0], true);

  expect(a[1] - b[1]).toBeCloseTo(72);
  expect(JSON.stringify(drawing)).toBe(original);
});
test('only visible straight planar top-level entities', () => {
  expect(
    inspectEndpoints({
      entities: [
        { ...poly, hidden: true },
        { ...poly, type: 'INSERT' },
        { ...poly, extrusionZ: -1 },
        { ...poly, vertices: [...poly.vertices, { bulge: 1, x: 0, y: 0 }] },
        { ...poly, layer: 'SKIP' },
        poly,
      ],
      tables: { layers: { skip: { colorNumber: 2, flags: 1, name: 'skip' } } },
    }),
  ).toEqual([expect.objectContaining({ number: 6 })]);
});

test.each([
  [0.02, 0, 280],
  [0, 0.02, 96],
])('fits a short axis-aligned polyline (%p, %p) to the overview', (x, y, span) => {
  const [row] = inspectEndpoints({
    entities: [
      {
        ...poly,
        vertices: [
          { x: 0, y: 0 },
          { x, y },
        ],
      },
    ],
  });
  const { a, b } = outline(row, false);

  expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeCloseTo(span);
});
