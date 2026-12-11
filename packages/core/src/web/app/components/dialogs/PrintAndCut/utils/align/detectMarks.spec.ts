import { findAlignment, hasRepeatedId } from './detectMarks';

jest.mock('@core/app/actions/beambox/preview-mode-background-drawer', () => ({}));
jest.mock('@core/app/svgedit/workarea', () => ({}));
jest.mock('@core/helpers/api/open-cv', () => jest.fn());
jest.mock('./alignLog', () => ({ fitSummary: jest.fn(), logAlign: jest.fn(), pointMm: jest.fn() }));

// a 1000 × 600 px mark rectangle: top-left, top-right, bottom-left, bottom-right
const expected = [
  { x: 0, y: 0 },
  { x: 1000, y: 0 },
  { x: 0, y: 600 },
  { x: 1000, y: 600 },
];
const shifted = expected.map(({ x, y }, id) => ({ id, x: x + 50, y: y + 30 }));

describe('findAlignment with ArUco marks', () => {
  it('fits the four tags by their ids, whatever order they come in', () => {
    const { detectedCount, transform } = findAlignment(expected, [...shifted].reverse());

    expect(detectedCount).toBe(4);
    expect(transform!.angle).toBeCloseTo(0);
    expect(transform!.tx).toBeCloseTo(50);
    expect(transform!.ty).toBeCloseTo(30);
  });

  it('reads a sheet placed upside down as a 180° turn, not as upright', () => {
    const turned = expected.map(({ x, y }, id) => ({ id, x: 1000 - x, y: 600 - y }));
    const { transform } = findAlignment(expected, turned);

    expect(Math.abs(transform!.angle)).toBeCloseTo(Math.PI);
  });

  it('fails on a missing tag and reports how many were seen', () => {
    const { detectedCount, transform } = findAlignment(expected, shifted.slice(1));

    expect(transform).toBeNull();
    expect(detectedCount).toBe(3);
  });

  it('ignores a stray copy of a tag that does not fit the printed rectangle', () => {
    const { detectedCount, isAmbiguous, transform } = findAlignment(expected, [{ id: 0, x: 400, y: 400 }, ...shifted]);

    expect(detectedCount).toBe(4);
    expect(isAmbiguous).toBe(false);
    expect(transform!.tx).toBeCloseTo(50);
    expect(transform!.ty).toBeCloseTo(30);
  });

  it('fails when two copies of a tag both fit, instead of picking one', () => {
    // 15 px from the sheet's own tag: within the 20 px tolerance of this rectangle either way
    const { closest, isAmbiguous, transform } = findAlignment(expected, [...shifted, { id: 0, x: 65, y: 30 }]);

    expect(transform).toBeNull();
    expect(isAmbiguous).toBe(true);
    expect(closest).not.toBeNull();
  });

  it('counts every fitting copy, not only the two closest overall', () => {
    // a wide sheet: 100 px of tolerance along x, 20 px along y. The copy below the tag is closer overall
    // but out along y, the copy beside it is further and still fits
    const wide = [
      { x: 200, y: 200 },
      { x: 5200, y: 200 },
      { x: 200, y: 1200 },
      { x: 5200, y: 1200 },
    ];
    const seen = [...wide.map((point, id) => ({ ...point, id })), { id: 0, x: 200, y: 360 }, { id: 0, x: 400, y: 200 }];
    const { isAmbiguous, transform } = findAlignment(wide, seen);

    expect(transform).toBeNull();
    expect(isAmbiguous).toBe(true);
  });

  it('fails on two whole sheets', () => {
    const second = shifted.map((mark) => ({ ...mark, y: mark.y + 800 }));

    expect(findAlignment(expected, [...shifted, ...second]).transform).toBeNull();
  });

  it('fails when the tags do not form the printed rectangle', () => {
    const bent = shifted.map((mark) => (mark.id === 3 ? { ...mark, x: mark.x + 300 } : mark));
    const { closest, transform } = findAlignment(expected, bent);

    expect(transform).toBeNull();
    expect(closest).not.toBeNull();
  });

  it('tells a repeated tag id from dots and distinct ids', () => {
    expect(
      hasRepeatedId([
        { id: 0, x: 0, y: 0 },
        { id: 1, x: 9, y: 0 },
        { id: 0, x: 50, y: 0 },
      ]),
    ).toBe(true);
    expect(
      hasRepeatedId([
        { id: 0, x: 0, y: 0 },
        { id: 1, x: 9, y: 0 },
      ]),
    ).toBe(false);
    expect(
      hasRepeatedId([
        { x: 0, y: 0 },
        { x: 9, y: 0 },
      ]),
    ).toBe(false);
  });
});
