import paper from 'paper';

import { build } from './build';
import { pieceCount, roof, sizes } from './catalog';
import { portico } from './portico';
import { streetscape } from './streetscape';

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

    const tilt = 2 * Math.asin(shade.rotation[0]);
    const c = Math.cos(tilt);
    const s = Math.sin(tilt);
    const throat = (stock * (1 + s)) / c;

    if (style === 4) expect(tilt).toBeGreaterThan(0.15);

    expect(shade.position[1] + (shade.body.bounds.height * c + stock * s) / 2).toBeCloseTo(-depth / 2 - 0.5);
    expect(shade.position[1] - (shade.body.bounds.height * c - stock * s) / 2).toBeCloseTo(
      screen.position[1] - stock / 2 - (style === 4 ? 4 : 0),
    );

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

    if (style === 4) {
      expect(shade.body.bounds.width).toBeCloseTo(screen.body.bounds.width + 6);
      expect(shade.holes).toHaveLength(2);
      for (const hole of shade.holes) {
        expect(hole.bounds.height).toBeCloseTo(throat + fit + 0.02);

        const station = shade.position[1] + (shade.body.bounds.center.y - hole.position.y) * c;

        expect(station).toBeCloseTo(screen.position[1]);
        expect(shade.body.bounds.bottom - hole.bounds.bottom).toBeGreaterThan(3.5);
      }
    } else {
      for (const hole of screen.holes.slice(0, 2)) {
        expect(hole.bounds.width).toBeCloseTo(5 + fit);
        expect(hole.bounds.height).toBeCloseTo(throat + fit);
        expect(screen.body.bounds.height - hole.bounds.center.y).toBeCloseTo(
          shade.position[2] - (shade.position[1] - screen.position[1]) * Math.tan(tilt),
        );
        expect(screen.body.contains(hole.bounds.center)).toBe(true);
      }
    }

    if (style === 4) {
      const span = screen.body.bounds.width;

      expect(span).toBeCloseTo(params.width * 0.58, 1);
      expect(screen.position[0]).toBeCloseTo(-params.width * 0.18, 1);
      expect(screen.holes.length).toBeGreaterThanOrEqual(2);
      expect(screen.body.contains(new paper.Point(span / 2, screen.body.bounds.height - stock - 1))).toBe(false);
      for (const bay of screen.holes.filter((b) => b.bounds.height > 5)) {
        expect(bay.bounds.width).toBeGreaterThan(3);
        expect(screen.body.contains(bay.bounds.center)).toBe(true);
        expect(screen.body.intersects(bay)).toBe(false);
        expect(bay.getIntersections(bay)).toHaveLength(0);
      }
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

test('Craftsman sashes align with the pierced side bays and the garage clears the screen', () => {
  const v = { ...sizes[4], fit: 0, stock: 3, style: 4 };
  const { height: h, stock, style, width } = v;
  const [screen] = portico(v).pieces;
  const openings: paper.Path[] = [];
  const { ridge, rise } = roof(v);

  streetscape(
    { art: [], face: 'front', h, level: 0, openings, peak: rise, style, w: width - 2 * stock, x: stock, y: 0 },
    v,
    0,
    ridge,
  );

  const left = width / 2 + screen.position[0] - screen.body.bounds.width / 2;
  const right = left + screen.body.bounds.width;
  const garage = openings.filter((p) => p.bounds.left > right);

  expect(garage).toHaveLength(4);
  for (const bay of screen.holes.filter((b) => b.bounds.height > 5)) {
    const panes = openings.filter(
      (p) => Math.abs(p.bounds.center.x - left - bay.bounds.center.x) < bay.bounds.width / 2,
    );

    expect(panes).toHaveLength(4);
    expect(
      Math.abs(panes.reduce((sum, pane) => sum + pane.bounds.center.x, 0) / 4 - left - bay.bounds.center.x),
    ).toBeLessThan(1);
  }
});

test.each([44, 72, 120])('Dutch attic glazing clears the roof plate at width %i', (width) => {
  const v = { ...sizes[6], fit: 0.3, stock: 4, style: 6, width };
  const openings: paper.Path[] = [];
  const { crown } = roof(v);

  streetscape(
    { art: [], face: 'front', h: v.height, level: 1, openings, peak: 0, style: 6, w: width - 8, x: 4, y: 0 },
    v,
    crown,
    0,
  );

  const attic = openings.filter((p) => p.bounds.top < 0);

  expect(attic.length).toBeGreaterThanOrEqual(2);
  for (const p of attic) expect(p.bounds.bottom).toBeLessThan(-v.stock);
});

test.each([44, 86, 120])('Craftsman roof changes pitch above the garage at width %i', (width) => {
  const values = { ...sizes[4], fit: 0, lighting: 0, stock: 4, style: 4, width };
  const kit = build({ lines: [], outline: jest.fn(), values })!;
  const panels = kit.parts!.filter(({ name }) => name.endsWith(' roof'));

  expect(pieceCount(values)).toBe(11);
  expect(panels.map((p) => p.name)).toEqual(['Left roof', 'Right roof', 'Garage roof']);

  const slopes = panels.map(({ rotation }) => 2 * Math.asin(rotation[1]));

  expect(slopes[0]).toBeLessThan(0);
  expect(slopes[2]).toBeGreaterThan(0);
  expect(slopes[2]).toBeLessThan(slopes[1] / 2);
  for (const [i, panel] of panels.entries()) {
    const [front, back, sheet] = panel.cuts.map(
      (index) => new paper.Path({ insert: false, pathData: kit.cut[index] }).bounds,
    );
    const angle = slopes[i];
    const along = (front.center.x - sheet.center.x) / 10;
    const keyX = panel.position[0] + along * Math.cos(angle) - (values.stock * Math.sin(angle)) / 2;

    expect(front.center.x).toBeCloseTo(back.center.x);
    expect(Math.abs(front.center.y - back.center.y) / 10).toBeCloseTo(values.depth - values.stock);
    expect(keyX).toBeCloseTo(width * [-0.34, -0.02, 0.32][i]);
  }
});
