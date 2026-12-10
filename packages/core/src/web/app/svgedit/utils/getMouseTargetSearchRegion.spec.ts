import getMouseTargetSearchRegion from './getMouseTargetSearchRegion';

describe('test getMouseTargetSearchRegion', () => {
  const pt = { x: 1000, y: 500 };

  test('keeps the 100 x 100 region at normal zoom', () => {
    expect(getMouseTargetSearchRegion(pt, 1, 20)).toEqual({ height: 100, width: 100, x: 950, y: 450 });
    expect(getMouseTargetSearchRegion(pt, 0.25, 20)).toEqual({ height: 100, width: 100, x: 950, y: 450 });
  });

  test('grows to cover the stroke sensor when zoomed out', () => {
    // sensor reach = 20 / 0.1 / 2 = 100 document units
    expect(getMouseTargetSearchRegion(pt, 0.1, 20)).toEqual({ height: 202, width: 202, x: 899, y: 399 });
    // touch sensor reach = 25 / 0.05 / 2 = 250 document units
    expect(getMouseTargetSearchRegion(pt, 0.05, 25)).toEqual({ height: 502, width: 502, x: 749, y: 249 });
  });

  test('always covers the stroke sensor reach', () => {
    [0.01, 0.03, 0.1, 0.2, 0.5, 1, 4, 20].forEach((zoom) => {
      [20, 25].forEach((sensorRadius) => {
        const region = getMouseTargetSearchRegion(pt, zoom, sensorRadius);
        const reach = sensorRadius / zoom / 2;

        expect(region.x).toBeLessThan(pt.x - reach);
        expect(region.y).toBeLessThan(pt.y - reach);
        expect(region.x + region.width).toBeGreaterThan(pt.x + reach);
        expect(region.y + region.height).toBeGreaterThan(pt.y + reach);
        expect(region.x + region.width / 2).toBeCloseTo(pt.x);
        expect(region.y + region.height / 2).toBeCloseTo(pt.y);
      });
    });
  });
});
