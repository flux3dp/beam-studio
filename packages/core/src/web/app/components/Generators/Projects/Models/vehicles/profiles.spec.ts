import paper from 'paper';

import { laminatedHeights, patrolBand, profiles } from './profiles';

beforeAll(() => paper.setup(document.createElement('canvas')));
beforeEach(() => jest.clearAllMocks());

const styles = [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11];

describe.each(styles)('Laminated profile %i', (style) => {
  test('has a registered blank and distinct, contained cut and engraving contours', () => {
    const { body, trim, windows } = profiles[style]();
    const features = [...windows, ...trim];

    expect(body.bounds.top).toBeCloseTo(0);
    expect(body.bounds.left).toBeCloseTo(0);
    expect(body.bounds.width).toBeCloseTo(110);
    expect(body.bounds.height).toBeCloseTo(laminatedHeights[style]);
    expect(body.closed).toBe(true);
    expect(body.getIntersections(body)).toHaveLength(0);

    for (const [i, path] of features.entries()) {
      expect(path.closed).toBe(true);
      expect(Math.abs(path.area)).toBeGreaterThan(1);
      // Paper emits zero-length segments where two rounded ends meet.
      path.reduce({});
      expect(path.getIntersections(path)).toHaveLength(0);
      expect(body.contains(path.firstSegment.point)).toBe(true);
      expect(body.intersects(path)).toBe(false);
      expect(
        features
          .slice(i + 1)
          .filter(
            (other) =>
              path.intersects(other) ||
              path.contains(other.firstSegment.point) ||
              other.contains(path.firstSegment.point),
          )
          .map((p) => p.pathData),
      ).toEqual([]);
    }
  });

  test('leaves solid material throughout the adjustable bearing region', () => {
    const { body, trim, windows } = profiles[style]();
    // In profile coordinates every allowed hole lies in these two boxes.
    // The largest bearing comes from a 5 mm dowel plus 0.8 mm play at zero kerf.
    const radius = (5 + 0.8) / 2;
    const near = ((18 - radius) * 110) / 160;
    const far = ((24 + radius) * 110) / 92;
    const top = body.bounds.bottom - ((7.5 + radius) * 110) / 92;
    const bottom = body.bounds.bottom - ((7.5 - radius) * 110) / 160;

    for (const left of [near, 110 - far]) {
      const region = new paper.Path.Rectangle({ insert: false, point: [left, top], size: [far - near, bottom - top] });

      expect(body.contains(region.position)).toBe(true);
      expect(body.intersects(region)).toBe(false);
      expect(
        [...trim, ...windows].some(
          (p) => p.intersects(region) || region.contains(p.firstSegment.point) || p.contains(region.position),
        ),
      ).toBe(false);
    }
  });

  test('retains window webs at minimum length and maximum kerf', () => {
    const { body, windows } = profiles[style]();

    for (const window of windows) {
      const edges = [body, ...windows.filter((other) => other !== window)];
      let gap = Infinity;

      for (let t = 0; t < window.length; t += 0.5) {
        const point = window.getPointAt(t);

        for (const edge of edges) gap = Math.min(gap, edge.getNearestPoint(point).getDistance(point));
      }
      expect((gap * 92) / 110 - 0.4).toBeGreaterThan(1.5);
    }
  });
});

test('passenger glazing replaces the cargo panel while keeping the cab and perimeter', () => {
  const freight = profiles[7]();
  const bus = profiles[7](false, true);

  expect(bus.windows).toHaveLength(3);
  expect(bus.windows[2].pathData).toEqual(freight.windows[0].pathData);
  expect(bus.body.pathData).toBe(freight.body.pathData);
  for (const window of bus.windows) {
    expect(bus.body.contains(window.position)).toBe(true);
    expect([bus.body, ...bus.trim].some((path) => path.intersects(window))).toBe(false);
  }
});

test('stencil is readable on both faces and fits the shell door', () => {
  const front = patrolBand(25, 30, false, 40);
  const back = patrolBand(25, 30, true, 40);

  expect(front).toHaveLength(8);
  for (const [i, path] of back.entries()) {
    path.scale(-1, 1, new paper.Point(40, 30));
    expect(path.pathData).toBe(front[i].pathData);
    expect(path.bounds.left).toBeGreaterThan(27);
    expect(path.bounds.right).toBeLessThan(53);
    expect(path.getIntersections(path)).toHaveLength(0);
  }
});

test.each([92, 100, 110, 160])('door lettering remains visible between wheels at %i mm', (length) => {
  for (const inset of [18, 24]) {
    for (let wheel = 24; wheel <= 38; wheel++) {
      const scale = 110 / length;
      const gap = (length - 2 * inset - wheel - 1) * scale;
      const tyres = [inset, length - inset].map(
        (x) =>
          new paper.Path.Circle({ center: [x * scale, 43 - 7.5 * scale], insert: false, radius: (wheel / 2) * scale }),
      );

      for (const reverse of [false, true]) {
        const { trim } = profiles[4](reverse, false, gap);

        for (const letter of trim.slice(0, 7)) {
          expect(tyres.some((tyre) => tyre.intersects(letter) || tyre.contains(letter.firstSegment.point))).toBe(false);
        }
      }
    }
  }
});

test('the taxi sign reads forward after reflecting the far skin', () => {
  const sign = (reverse: boolean) => profiles[3](reverse).trim.filter((p) => p.bounds.bottom < 8);
  const front = sign(false);
  const back = sign(true);

  expect(front).toHaveLength(5);
  expect(back).toHaveLength(front.length);
  for (const [i, path] of back.entries()) {
    path.scale(-1, 1, new paper.Point(52.5, 4.25));
    expect(path.pathData).toBe(front[i].pathData);
  }
});

test.each([
  [2, 1],
  [8, 1],
  [9, 9],
])('the rack or ladder on style %i is open through every ply', (style, count) => {
  const { windows } = profiles[style]();

  expect(windows.filter((path) => path.bounds.top < 12 && path.bounds.bottom <= 14)).toHaveLength(count);
});

test('the medical compartment has a solid door and the bus has two tall door lights', () => {
  expect(profiles[5]().windows).toHaveLength(1);
  expect(profiles[10]().windows.filter((path) => path.bounds.height > 30)).toHaveLength(2);
});
