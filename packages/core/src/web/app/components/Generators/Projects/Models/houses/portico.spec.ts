import paper from 'paper';

import { portico } from './portico';

beforeAll(() => paper.setup(document.createElement('canvas')));

describe.each([4, 5, 7])('Portico style %i', (style) => {
  test.each([
    { depth: 46.1, eave: 7, fit: 0, height: 32.7, stock: 2.7, storeys: 3, width: 54.3 },
    { depth: 46, eave: 7, fit: 0, height: 26, stock: 3, storeys: 2, width: 64 },
    { depth: 100, eave: 10, fit: 0, height: 64, stock: 4, storeys: 3, width: 120 },
    { depth: 36, eave: 10, fit: 0.3, height: 24, stock: 4, storeys: 1, width: 44 },
    { depth: 100, eave: 2.5, fit: 0.3, height: 24, stock: 4, storeys: 1, width: 120 },
    { depth: 36, eave: 2.5, fit: -0.2, height: 64, stock: 1.5, storeys: 3, width: 44 },
    { depth: 48, eave: 5, fit: 0, height: 28, stock: 3, storeys: 2, width: 68 },
    { depth: 100, eave: 10, fit: -0.2, height: 64, stock: 1.5, storeys: 3, width: 120 },
  ])('seats the canopy and keeps ornament clear of cuts at %o', (params) => {
    const { extension, pieces, slots } = portico({ ...params, style });
    const [screen, shade] = pieces;
    const { depth, eave, fit, stock } = params;

    expect(pieces).toHaveLength(2);
    expect(screen.position[1] + stock / 2).toBeLessThan(-depth / 2 - eave);
    expect(shade.position[1] + shade.body.bounds.height / 2).toBeCloseTo(-depth / 2 - 0.5);
    expect(shade.position[1] - shade.body.bounds.height / 2).toBeCloseTo(screen.position[1] - stock / 2);

    if (style === 5) {
      const lowEave = params.storeys * (params.height + stock) - 0.7 * eave;

      expect(shade.position[2] + stock / 2).toBeLessThan(lowEave - 0.2);
    }

    expect(slots).toHaveLength(2);
    slots.forEach((slot, i) => {
      if (!fit) expect(slot.bounds.left * 100).toBeCloseTo(Math.round(slot.bounds.left * 100));

      expect(slot.bounds.top + depth / 2 + extension + 3).toBeGreaterThan(2);
      expect(slot.bounds.width).toBeCloseTo(6 + fit);
      expect(slot.bounds.height).toBeCloseTo(stock + fit);
      expect(slot.bounds.center.y).toBeCloseTo(screen.position[1]);
      expect(slot.bounds.center.x).toBeCloseTo(screen.position[0] + (i ? 1 : -1) * (screen.body.bounds.width / 2 - 3));
    });
    for (const hole of screen.holes) {
      expect(hole.bounds.width).toBeCloseTo(5 + fit);
      expect(hole.bounds.height).toBeCloseTo(stock + fit);
      expect(screen.body.bounds.height - hole.bounds.center.y).toBeCloseTo(shade.position[2]);
      expect(screen.body.contains(hole.bounds.center)).toBe(true);
    }
    for (const { art, body, holes } of pieces) {
      expect(body.bounds.left).toBeCloseTo(0);
      expect(body.bounds.top).toBeCloseTo(0);
      expect(body.getIntersections(body)).toHaveLength(0);
      for (const [i, mark] of art.entries()) {
        expect(art.slice(i + 1).some((other) => mark.intersects(other))).toBe(false);
        expect(mark.getIntersections(mark)).toHaveLength(0);
        expect([body, ...holes].some((c) => c.intersects(mark))).toBe(false);
        expect(body.contains(mark.bounds.center)).toBe(true);
      }
    }
  });
});
