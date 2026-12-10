import { findAlignment } from './detectMarks';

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

  it('fails on a repeated tag instead of picking one', () => {
    const { transform } = findAlignment(expected, [...shifted, { id: 0, x: 400, y: 400 }]);

    expect(transform).toBeNull();
  });

  it('fails when the tags do not form the printed rectangle', () => {
    const bent = shifted.map((mark) => (mark.id === 3 ? { ...mark, x: mark.x + 300 } : mark));
    const { closest, transform } = findAlignment(expected, bent);

    expect(transform).toBeNull();
    expect(closest).not.toBeNull();
  });
});
