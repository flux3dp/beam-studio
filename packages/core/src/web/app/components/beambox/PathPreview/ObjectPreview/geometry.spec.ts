import { meanColor, selectStock } from './camera';
import { buildModel, closedContours, makeShapes } from './geometry';
import { getFinish } from './materials';
import type { CameraStock, Outline, Point } from './types';

const outline = (d: string): Outline => ({ d, matrix: [0.1, 0, 0, 0.1, 0, 0] });
const art = { height: 60, width: 100, x: 10, y: 20 };

test('recognizes nested holes independent of winding, islands and separate objects', () => {
  const outlines = [
    outline('M100 200 H1100 V800 H100 Z M1250 220 h20 v20 h-20Z'),
    outline('M200 250 h300 v300 h-300 Z'),
    outline('M300 350 h100 v100 h-100 Z'),
  ];
  const shapes = makeShapes(closedContours(outlines));

  expect(shapes).toHaveLength(3);
  expect(shapes.map((s) => s.holes.length).sort()).toEqual([0, 0, 1]);

  const { bounds, normals, positions } = buildModel(art, outlines);

  expect(bounds).toEqual({ ...art, width: 117 });
  expect(normals).toHaveLength(positions.length);
  expect(positions.every(Number.isFinite)).toBe(true);
});

test('honors transforms and arcs, discards open scores and accepts explicit coincident endpoints', () => {
  const d = 'M100 0 a100 100 0 1 1 -200 0 a100 100 0 1 1 200 0 z';

  expect(buildModel(art, [{ d, matrix: [0, 0.1, -0.2, 0, 30, 45] }]).bounds).toEqual({
    height: 20,
    width: 40,
    x: 10,
    y: 35,
  });
  expect(closedContours([outline('M0 0 Q50 50 100 0 L50 70')])).toHaveLength(0);
  expect(closedContours([outline('M0 0H100V100H0V0')])).toHaveLength(1);
});

test('image-only blank uses its real-world dimensions, with top-left texture origin', () => {
  const { bounds, positions, uv } = buildModel(art, []);

  expect(bounds).toEqual(art);
  for (let i = 0; i < positions.length / 3; i += 1) {
    expect(uv[i * 2]).toBeCloseTo((positions[i * 3] - 10) / 100);
    expect(uv[i * 2 + 1]).toBeCloseTo((positions[i * 3 + 1] + 80) / 60);
  }
});

test('stock contour keeps its bed position while smaller artwork occupies only its own footprint', () => {
  const { bounds, uv } = buildModel(
    art,
    [],
    [
      [0, 0],
      [160, 0],
      [160, 90],
      [0, 90],
    ],
  );

  expect(bounds).toEqual({ height: 90, width: 160, x: 0, y: 0 });
  expect(Math.min(...uv)).toBeLessThan(0);
  expect(Math.max(...uv)).toBeGreaterThan(1);
});

test('selects the workpiece under the art, ignores empty pixels and background detections', () => {
  const blank: Point[] = [
    [20, 30],
    [240, 30],
    [240, 170],
    [20, 170],
  ];
  const camera: CameraStock = {
    bed: { height: 150, width: 300 },
    contours: [
      [
        [0, 0],
        [600, 0],
        [600, 300],
        [0, 300],
      ],
      [
        [400, 110],
        [580, 110],
        [580, 250],
        [400, 250],
      ],
      blank,
    ],
    photo: { height: 300, width: 600 } as ImageBitmap,
  };

  expect(selectStock(camera, art)).toBe(blank);
  expect(selectStock({ ...camera, contours: [camera.contours[1]] }, art)).toEqual([]);
  expect(meanColor(new Uint8ClampedArray([50, 90, 100, 255, 30, 70, 80, 255, 255, 255, 255, 0]))).toBe('#28505a');
  expect(() => meanColor(new Uint8ClampedArray(4))).toThrow();
});

test('uses material families as preview defaults', () => {
  expect(getFinish('wood_plywood')).toBe('wood');
  expect(getFinish('acrylic_film')).toBe('acrylic');
  expect(getFinish('stainless_steel_304')).toBe('metal');
  expect(getFinish('natural_leather')).toBe('leather');
});

test('rejects excessively large inputs before parsing', () => {
  expect(() => closedContours([outline(' '.repeat(2000001))])).toThrow(RangeError);
});

test('keeps rotated ellipse dimensions and centered arcs independent of the packing angle', () => {
  const ellipse = outline('M30 0 A60 30 90 0 1 0 60 A60 30 90 0 1 -30 0 A60 30 90 0 1 0 -60 A60 30 90 0 1 30 0 Z');

  expect(buildModel(art, [ellipse]).bounds).toEqual({ height: 12, width: 6, x: -3, y: -6 });
});

test('only a verified template can join rounded contours, a retraced edge and repeated outlines', () => {
  const fragments = outline('M0 0H100V30 M100 30H0L0 1.9');
  const retraced = outline('M0 0L100 0L0 0L0 25L100 25L100 0');
  const twice = outline('M0 0H30V30H0Z M0 0H30V30H0Z');

  expect(closedContours([fragments, retraced])).toEqual([]);
  expect(closedContours([twice])).toHaveLength(2);
  expect(closedContours([fragments], undefined, true)).toHaveLength(1);
  expect(closedContours([retraced], undefined, true)).toHaveLength(1);
  expect(closedContours([twice], undefined, true)).toHaveLength(1);
  expect(closedContours([outline('M0 0H100V30H0L0 2.1')], undefined, true)).toHaveLength(0);
});

test('joins only complete, unambiguous cycles of unordered template paths, including reversed edges', () => {
  const fragments = [outline('M100 0 H0'), outline('M0 50 H100 M100 50 V1'), outline('M0 50 V0')];
  const hole = outline('M10 10 H20 V20 H10 Z');
  const branch = outline('M100 0 L150 50');

  expect(closedContours(fragments)).toEqual([]);
  expect(closedContours(fragments.slice(0, 2), undefined, true)).toEqual([]);
  expect(closedContours([...fragments, branch], undefined, true)).toEqual([]);
  expect(closedContours([...fragments, branch, hole], undefined, true)).toEqual(closedContours([hole]));

  const shapes = makeShapes(closedContours([...fragments, hole], undefined, true));

  expect(shapes).toHaveLength(1);
  expect(shapes[0].holes).toHaveLength(1);
});

test('bounds the optional template join distance in millimetres without changing general preview', () => {
  const edges = [outline('M0 0 H100 V50'), outline('M100 50 H0 V3.1')];

  expect(closedContours(edges, undefined, true)).toEqual([]);
  expect(closedContours(edges, undefined, false, 0.31)).toEqual([]);
  expect(closedContours(edges, undefined, true, 0.31)).toHaveLength(1);

  const hanger = [edges[0], outline('M100 50 H0 V5.3')];

  expect(closedContours(hanger, undefined, false, 0.54)).toEqual([]);
  expect(closedContours(hanger, undefined, true, 0.54)).toHaveLength(1);
  expect(closedContours(hanger, undefined, true, 0.55)).toEqual([]);
  expect(closedContours([edges[0], outline('M100 50 H0 V3.2')], undefined, true, 0.31)).toEqual([]);
});
