import {
  getCircularArrayAngles,
  getCircularArrayBounds,
  getRectCorners,
  isFullTurn,
  isValidCircularCount,
  normalizeAngle,
  rotatePoint,
} from './circularArray';

const round = (value: number) => Math.round(value * 1e6) / 1e6;
const roundPoint = ({ x, y }: { x: number; y: number }) => ({ x: round(x), y: round(y) });
const roundRect = (rect: null | { height: number; width: number; x: number; y: number }) =>
  rect && { height: round(rect.height), width: round(rect.width), x: round(rect.x), y: round(rect.y) };

describe('isFullTurn', () => {
  test.each([
    [360, true],
    [-360, true],
    [720, true],
    [359.9, false],
    [180, false],
    [0, false],
    [Number.NaN, false],
  ])('%p -> %p', (range, expected) => {
    expect(isFullTurn(range)).toBe(expected);
  });
});

describe('isValidCircularCount', () => {
  test.each([
    [2, true],
    [360, true],
    [8, true],
    [1, false],
    [361, false],
    [2.5, false],
    [null, false],
  ])('%p -> %p', (count, expected) => {
    expect(isValidCircularCount(count)).toBe(expected);
  });
});

describe('getCircularArrayAngles', () => {
  test('returns count - 1 offsets, the original being the first object', () => {
    expect(getCircularArrayAngles({ count: 8, endAngle: 360, startAngle: 0 })).toHaveLength(7);
  });

  test('a full turn spreads evenly and keeps the last copy off the original', () => {
    expect(getCircularArrayAngles({ count: 8, endAngle: 360, startAngle: 0 })).toEqual([
      45, 90, 135, 180, 225, 270, 315,
    ]);
    expect(getCircularArrayAngles({ count: 4, endAngle: 450, startAngle: 90 })).toEqual([90, 180, 270]);
  });

  test('an arc puts the last copy on the end angle', () => {
    expect(getCircularArrayAngles({ count: 5, endAngle: 180, startAngle: 0 })).toEqual([45, 90, 135, 180]);
    expect(getCircularArrayAngles({ count: 3, endAngle: 120, startAngle: 30 })).toEqual([45, 90]);
  });

  test('an end below the start goes the other way', () => {
    expect(getCircularArrayAngles({ count: 3, endAngle: -90, startAngle: 0 })).toEqual([-45, -90]);
    expect(getCircularArrayAngles({ count: 4, endAngle: -360, startAngle: 0 })).toEqual([-90, -180, -270]);
  });

  test('accepts decimal angles', () => {
    expect(getCircularArrayAngles({ count: 2, endAngle: 22.5, startAngle: 0 })).toEqual([22.5]);
  });

  test('returns nothing for an invalid count or angle', () => {
    expect(getCircularArrayAngles({ count: 1, endAngle: 360, startAngle: 0 })).toEqual([]);
    expect(getCircularArrayAngles({ count: 361, endAngle: 360, startAngle: 0 })).toEqual([]);
    expect(getCircularArrayAngles({ count: 4, endAngle: Number.NaN, startAngle: 0 })).toEqual([]);
  });
});

describe('rotatePoint', () => {
  test('turns clockwise on screen (y down) for a positive angle', () => {
    // a point to the right of the centre goes below it after +90
    expect(roundPoint(rotatePoint({ x: 10, y: 0 }, { x: 0, y: 0 }, 90))).toEqual({ x: 0, y: 10 });
    expect(roundPoint(rotatePoint({ x: 10, y: 0 }, { x: 0, y: 0 }, -90))).toEqual({ x: 0, y: -10 });
  });

  test('rotates about the given centre', () => {
    expect(roundPoint(rotatePoint({ x: 110, y: 50 }, { x: 100, y: 50 }, 180))).toEqual({ x: 90, y: 50 });
  });
});

describe('normalizeAngle', () => {
  test.each([
    [0, 0],
    [180, 180],
    [181, -179],
    [270, -90],
    [360, 0],
    [-180, 180],
    [-270, 90],
    [405, 45],
    [89.99999999999999, 90],
  ])('%p -> %p', (angle, expected) => {
    expect(normalizeAngle(angle)).toBe(expected);
  });
});

describe('getCircularArrayBounds', () => {
  // a 20 × 10 box centred on (50, 0), around the origin
  const bbox = { height: 10, width: 20, x: 40, y: -5 };
  const base = { center: { x: 0, y: 0 }, selectionCenter: { x: 50, y: 0 }, shapes: [getRectCorners(bbox)] };

  test('rotate on: each copy is the selection turned about the centre', () => {
    expect(roundRect(getCircularArrayBounds({ ...base, angles: [180], rotateCopies: true }))).toEqual({
      height: 10,
      width: 120,
      x: -60,
      y: -5,
    });
    // at 90° the turned box stands upright below the centre
    expect(roundRect(getCircularArrayBounds({ ...base, angles: [90], rotateCopies: true }))).toEqual({
      height: 65,
      width: 65,
      x: -5,
      y: -5,
    });
  });

  test('rotate off: copies keep their orientation, only the centre moves', () => {
    expect(roundRect(getCircularArrayBounds({ ...base, angles: [90], rotateCopies: false }))).toEqual({
      height: 60,
      width: 70,
      x: -10,
      y: -5,
    });
  });

  test('covers every object of a multi-selection', () => {
    const shapes = [getRectCorners(bbox), getRectCorners({ height: 4, width: 4, x: 70, y: -2 })];

    expect(roundRect(getCircularArrayBounds({ ...base, angles: [180], rotateCopies: true, shapes }))).toEqual({
      height: 10,
      width: 148,
      x: -74,
      y: -5,
    });
  });

  test('does not inflate the orbital span of a circle rotated 45 degrees', () => {
    const r = 20 * Math.SQRT1_2;
    const circle = { center: { x: 50, y: 0 }, u: { x: r, y: r }, v: { x: -r, y: r } };

    expect(
      roundRect(getCircularArrayBounds({ ...base, angles: [90, 180, 270], rotateCopies: true, shapes: [circle] })),
    ).toEqual({
      height: 140,
      width: 140,
      x: -70,
      y: -70,
    });
  });

  test('returns null without shapes', () => {
    expect(getCircularArrayBounds({ ...base, angles: [90], rotateCopies: true, shapes: [] })).toBeNull();
  });
});
