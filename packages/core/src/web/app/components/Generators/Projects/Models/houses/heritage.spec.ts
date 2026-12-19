import paper from 'paper';

import type { Elevation } from './elevation';
import { heritage } from './heritage';

beforeAll(() => paper.setup(document.createElement('canvas')));

test.each([0, 1, 2, 3])('style %i retains clear webs at the shoulder and under the ridge', (style) => {
  for (const face of ['front', 'back', 'left', 'right'] as const) {
    const end = face === 'front' || face === 'back';

    for (const [w, h, level] of [
      [end ? 36 : 20, 24, 0],
      [end ? 26 : 19.36, 24, 2],
      [end ? 44 : 34, 28, 1],
      [end ? 118 : 97, 64, 0],
      [end ? 118 : 97, 24, 1],
      [end ? 36 : 20, 64, 0],
    ]) {
      const peak = (style === 2 ? !end : end) ? [0.21, 0.43, 0.185, 0][style] * (w + 3) : 0;
      const input: Elevation = { art: [], face, h, level, openings: [], peak, style, w, x: 0, y: 0 };

      heritage(input);

      const { art, openings } = input;

      expect(openings.length).toBeGreaterThan(0);
      for (const [i, cut] of openings.entries()) {
        const { bottom, height, left, right, top, width } = cut.bounds;

        expect(Math.min(left, w - right, top, h - bottom, width, height)).toBeGreaterThanOrEqual(1.9999);
        for (const other of openings.slice(i + 1)) {
          const b = other.bounds;

          expect(Math.max(left - b.right, b.left - right, top - b.bottom, b.top - bottom)).toBeGreaterThanOrEqual(
            1.9999,
          );
        }
      }
      for (const mark of art) {
        expect(mark.closed).toBe(true);
        expect(mark.getIntersections(mark)).toHaveLength(0);
        expect(openings.some((cut) => cut.intersects(mark) || cut.contains(mark.bounds.center))).toBe(false);
        for (const { point } of mark.segments) {
          expect(point.y).toBeGreaterThanOrEqual(-peak * (1 - Math.abs((2 * point.x) / w - 1)));
          expect(point.y).toBeLessThan(h);
        }
      }
    }
  }
});

test('villa fins follow the door across both upper setbacks', () => {
  for (const frontage of [36, 78, 117]) {
    const leftEdges = [0, 1, 2].map((level) => {
      const w = (frontage + 8) * (1 - 0.12 * level) - 8;
      const input: Elevation = { art: [], face: 'front', h: 24, level, openings: [], peak: 0, style: 3, w, x: 4, y: 0 };

      heritage(input, frontage);

      const staves = input.art.filter(({ bounds }) => bounds.height > 12);

      return Math.min(...staves.map(({ bounds }) => bounds.left)) - 4 - w / 2;
    });

    expect(leftEdges[0]).toBeGreaterThan(0);
    expect(leftEdges[1]).toBeCloseTo(leftEdges[0]);
    expect(leftEdges[2]).toBeCloseTo(leftEdges[0]);
  }
});

test('Kyoto keeps three tall window groups at the street and one opening on each side', () => {
  for (const face of ['front', 'left', 'right'] as const) {
    const input: Elevation = {
      art: [],
      face,
      h: 25,
      level: 1,
      openings: [],
      peak: face === 'front' ? 0 : 7.2,
      style: 2,
      w: 62,
      x: 0,
      y: 0,
    };

    heritage(input);

    const cuts = input.openings.map((p) => p.bounds);

    if (face === 'front') {
      expect(cuts.filter((box, i) => i === 0 || box.left - cuts[i - 1].right > 3)).toHaveLength(3);
      expect(cuts.length).toBeGreaterThanOrEqual(9);
      expect(cuts.every((box) => box.height >= 12)).toBe(true);
    } else {
      expect(cuts).toHaveLength(1);
    }
  }
});

test('the modernist living room has a picture window below a ribbon of equal bedroom bays', () => {
  for (const level of [0, 1]) {
    const input: Elevation = {
      art: [],
      face: 'front',
      h: 24,
      level,
      openings: [],
      peak: 0,
      style: 3,
      w: level ? 67.92 : 78,
      x: 3,
      y: 0,
    };

    heritage(input, 78);

    const panes = input.openings.filter((p) => p.bounds.width > 3);

    expect(panes).toHaveLength(level ? 3 : 2);
    expect(panes[0].bounds.width / panes[1].bounds.width).toBeCloseTo(level ? 1 : 0.5);
  }
});

test('the upper ribbon window has a continuous frame over intact 2 mm posts', () => {
  const wall: Elevation = {
    art: [],
    face: 'front',
    h: 24,
    level: 1,
    openings: [],
    peak: 0,
    style: 3,
    w: 70,
    x: 3,
    y: 0,
  };

  heritage(wall, 78, true);

  const bays = wall.openings.map((p) => p.bounds);
  const trim = wall.art.map((p) => p.bounds);

  expect(bays).toHaveLength(3);
  expect(bays[0].height).toBeGreaterThan(wall.h / 2);
  expect(trim.filter((p) => p.left < bays[0].left && p.right > bays[2].right)).toHaveLength(2);
  for (const [i, bay] of bays.slice(1).entries()) {
    expect(bay.left - bays[i].right).toBeCloseTo(2);
    expect(trim.some((p) => p.left > bays[i].right && p.right < bay.left && p.height > bay.height)).toBe(true);
  }
});

function facade(style: number, level = 0, face: Elevation['face'] = 'front') {
  const wall: Elevation = { art: [], face, h: 26, level, openings: [], peak: 0, style, w: 58, x: 0, y: 0 };

  heritage(wall);

  return wall;
}

test('the moon gate meets its sill with a walk-through passage and open balconies above', () => {
  const { h, openings, w } = facade(0);
  const gate = openings.find((path) => path.contains(new paper.Point(w / 2, h - 2.1)))!;

  expect(gate.bounds.bottom).toBeCloseTo(h - 2);
  expect(gate.contains(new paper.Point(w / 2 + 5, h - 2.1))).toBe(true);
  for (const level of [1, 2]) {
    const bays = facade(0, level).openings;

    expect(bays).toHaveLength(3);
    for (const bay of bays) expect(bay.bounds.height).toBeGreaterThan(h * 0.48);
  }
});

test('the Tudor arch surrounds a solid timber door with hinges below divided lights', () => {
  const { art, openings, w } = facade(1);

  expect(openings.every((path) => Math.abs(path.position.x - w / 2) > 7)).toBe(true);
  expect(openings.length).toBeGreaterThanOrEqual(8);

  const hinges = art.filter(({ bounds: b }) => b.left < w / 2 && b.right > w / 2 && b.width < 7 && b.height < 1);

  expect(hinges).toHaveLength(2);
  expect(hinges[1].bounds.top - hinges[0].bounds.top).toBeGreaterThan(7);
});

test('the Kyoto lattice door remains solid beside the cut street screen', () => {
  const { art, openings, w } = facade(2);

  expect(openings.every((path) => path.bounds.right < w - 16)).toBe(true);
  expect(art.filter(({ bounds: b }) => b.left > w - 16 && b.width < 0.8 && b.height > 3).length).toBeGreaterThan(24);
});

test('villa side windows occupy less than half the facade between full-height posts', () => {
  for (const face of ['left', 'right'] as const) {
    for (const level of [0, 1, 2]) {
      const { art, h, openings, w } = facade(3, level, face);

      expect(openings.every(({ bounds: b }) => b.left > w / 4 && b.right < w * 0.75)).toBe(true);
      expect(art.filter((p) => p.bounds.height > h * 0.9)).toHaveLength(2);
    }
  }
});
