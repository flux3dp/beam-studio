import { type Alignment, planArrangement } from './geometry';

const bounds = { maxX: 120, maxY: 80, minX: 0, minY: 0 };
const boxes = [
  { height: 20, width: 10, x: 10, y: 10 },
  { height: 20, width: 20, x: 25, y: 10 },
  { height: 20, width: 30, x: 60, y: 10 },
];

describe('multi-selection arrangement', () => {
  it('distributes the gaps of unequal boxes, preserving both extremes and the input order', () => {
    const [a, b, c] = boxes;

    expect(planArrangement([c, a, b], bounds, { axis: 'x', type: 'gap' })).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 5, y: 0 },
    ]);

    const rotated = boxes.map(({ height, width, x, y }) => ({ height: width, width: height, x: y, y: x }));

    expect(planArrangement(rotated, { ...bounds, maxY: 100 }, { axis: 'y', type: 'gap' })).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 5 },
      { x: 0, y: 0 },
    ]);
  });

  it('reports insufficient space and refuses an incomplete or unmeasurable selection', () => {
    const action = { axis: 'x', type: 'gap' } as const;
    const [a, b, c] = boxes;

    expect(planArrangement([a, b, { ...c, x: 36 }], bounds, action)).toEqual({ deficit: 4 });
    expect(planArrangement([a, c], bounds, action)).toBe('unavailable');
    expect(planArrangement([a, b, { ...c, width: Number.NaN }], bounds, action)).toBe('unavailable');
  });

  it.each<[Alignment, number, number]>([
    ['left_align', 20, 0],
    ['center_align', 25, 0],
    ['right_align', 30, 0],
    ['top_align', 0, 10],
    ['middle_align', 0, 15],
    ['bottom_align', 0, 20],
  ])('aligns to the explicit key on a single axis: %s', (align, x, y) => {
    const key = { height: 30, width: 20, x: 30, y: 20 };

    expect(planArrangement([key, boxes[0]], bounds, { align, index: 0, type: 'key' })).toEqual([
      { x: 0, y: 0 },
      { x, y },
    ]);
  });

  it.each([0, 1, 2, 3, 4, 5, 6, 7, 8])('positions every member with the same offset at anchor %d', (anchor) => {
    const shifted = { maxX: 130, maxY: 60, minX: 10, minY: -20 };
    const action = { anchor, margin: { x: 5, y: 5 }, type: 'canvas' } as const;
    const x = [5, 20, 35][anchor % 3];
    const y = [-25, 0, 25][Math.floor(anchor / 3)];

    expect(planArrangement(boxes, shifted, action)).toEqual(boxes.map(() => ({ x, y })));
  });

  it('rejects invalid margins and moves that leave the canvas', () => {
    const action = { anchor: 8, margin: { x: 41, y: 5 }, type: 'canvas' } as const;

    expect(planArrangement(boxes, bounds, action)).toBe('outside');
    expect(planArrangement(boxes, bounds, { ...action, margin: { x: -1, y: 5 } })).toBe('unavailable');
    expect(planArrangement(boxes, bounds, { align: 'right_align', index: 0, type: 'key' })).toBe('outside');
  });
});
