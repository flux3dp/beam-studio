import { supportedEdges } from './cameraEdges';
import { cameraSheets, canFit, stockPath } from './cameraStock';

const rect = (x: number, y: number, w: number, h: number) => ({
  contour: [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ] as Array<[number, number]>,
});

const photo = { height: 100, width: 150 };
const bed = { height: 400, width: 300 };
const boundary = { maxX: 295, maxY: 390, minX: 0, minY: 0 };
const scan = (items: Array<ReturnType<typeof rect>>, clipped = (_points: number[][]) => false) =>
  cameraSheets(items, photo, bed, boundary, clipped, () => true);

test('offers independent islands in descending usable area, in bed units with holes preserved', () => {
  const result = scan([rect(5, 10, 60, 60), rect(7, 15, 53, 50), rect(80, 10, 40, 40)]);

  expect(result).toHaveLength(2);
  expect(result[0]).toMatchObject({ height: 160, width: 80 });
  expect(result[0].area).toBeCloseTo(12800);
  expect(result[1].stock.holes).toHaveLength(1);
  expect(result[1].area).toBeCloseTo(7600);
  expect(stockPath(result[1].stock)).toBe('M10,40L130,40L130,280L10,280ZM14,60L120,60L120,260L14,260Z');
});

test('retains a concave outline and never offers a clipped, crossing, collapsed or off-bed polygon', () => {
  const result = scan(
    [
      {
        contour: [
          [10, 10],
          [35, 10],
          [35, 30],
          [20, 30],
          [20, 75],
          [10, 75],
        ],
      },
      rect(75, 20, 10, 10),
      rect(120, 20, 29, 40),
      rect(60, 20, 0, 15),
      {
        contour: [
          [40, 10],
          [55, 30],
          [55, 10],
          [40, 30],
        ],
      },
      {
        contour: [
          [40, Number.NaN],
          [50, 15],
          [50, 22],
        ],
      },
    ],
    (points) => points[0][0] === 150,
  );

  expect(result).toHaveLength(1);
  expect(result[0].stock.outline).toHaveLength(6);
  expect(result[0].stock.outline[3]).toEqual({ x: 40, y: 120 });
});

test('filters using both axes of one part including the requested margin and allowed orientation', () => {
  const sheet = { height: 45, width: 80 };
  const parts = [
    { height: 42, width: 90 },
    { height: 70, width: 35 },
  ];

  expect(canFit(sheet, parts, 0, false)).toBe(false);
  expect(canFit(sheet, parts, 5, true)).toBe(true);
  expect(canFit(sheet, parts, 5.1, true)).toBe(false);
  expect(canFit(sheet, [], 0, true)).toBe(false);
});

test('prefers the actual image edge over multiple dilated copies, retaining a real interior hole', () => {
  const width = 160;
  const height = 150;
  const data = new Uint8ClampedArray(width * height * 4);

  for (let y = 30; y < 120; y++) {
    for (let x = 30; x < 130; x++) {
      if (x < 55 || y < 55 || x >= 105 || y >= 95) data[(width * y + x) * 4] = 180;
    }
  }

  const outer = rect(30, 30, 100, 90);
  const hole = rect(55, 55, 50, 40);
  const contours = [rect(18, 18, 124, 114), outer, rect(41, 41, 78, 68), hole];

  expect(supportedEdges(contours, { height, width }, { data, height, width } as ImageData)).toEqual([outer, hole]);
});

test('rejects excessive contour data without substituting a rectangle', () => {
  expect(() => scan([{ contour: Array(32769).fill([0, 1]) }])).toThrow('Camera contours too complex');
});

test('a thin frame is never offered as the solid material inside it', () => {
  const result = scan([rect(3, 5, 120, 90), rect(4, 6, 118, 88)]);

  expect(result).toHaveLength(1);
  expect(result[0].stock.holes).toHaveLength(1);
});

test('rejects crossing sheets and overlapping exclusions', () => {
  expect(scan([rect(4, 10, 65, 45), rect(56, 20, 35, 30)])).toHaveLength(0);
  expect(scan([rect(2, 5, 120, 75), rect(4, 10, 65, 45), rect(56, 20, 35, 30)])).toHaveLength(0);
});

test('a third outline crossing a rejected camera contour is still ambiguous', () => {
  const result = scan([rect(4, 10, 55, 45), rect(50, 20, 35, 30), rect(80, 35, 20, 20), rect(110, 20, 10, 10)]);

  expect(result).toHaveLength(1);
  expect(result[0].width).toBe(20);
});
