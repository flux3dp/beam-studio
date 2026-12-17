import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import type paper from 'paper';
import { SVGPathData } from 'svg-pathdata';

import { readPaths } from '@core/app/svgedit/dashes/geometry';

import type { Piece } from '../types';

import { ContourError, inspect } from './geometry';
import { trimMicroLoop } from './microLoop';

const piece = (d: string, id = 'cut'): Piece => ({
  d,
  height: 10,
  id,
  layer: 'Cut',
  selected: false,
  width: 10,
  x: 0,
  y: 0,
});

function selfError(pieces: Piece[]) {
  try {
    inspect(pieces);
  } catch (e) {
    if (e instanceof ContourError && e.reason === 'self') return e;

    throw e;
  }

  throw new Error('Expected a self-intersection');
}

const parse = (d: string) => readPaths(d).children[0] as paper.Path;

it('trims the exact 0.07 mm seam loop in cut #7 on the second beamo II Monstera sheet', () => {
  const file = join(__dirname, '../../../../assets/assets/project-templates/acrylic-monstera-plant/beamo-ii.bvg.gz');
  const root = new DOMParser().parseFromString(gunzipSync(readFileSync(file)).toString(), 'image/svg+xml');
  const layer = Array.from(root.querySelectorAll('g.layer')).filter((g) =>
    g.querySelector('title')?.textContent?.startsWith('Cut'),
  )[1];
  const pieces = Array.from(layer.querySelectorAll('path'), (node) =>
    piece(new SVGPathData(node.getAttribute('d')!).toAbs().normalizeHVZ(false).scale(0.1).round(1e6).encode(), node.id),
  );
  const error = selfError(pieces);
  const original = error.ring.path;
  const source = original.pathData;
  const hit = original.getIntersections(original)[0];
  const { d, removed, size } = trimMicroLoop(error)!;
  const kept = parse(d);
  const loop = parse(removed);

  expect(error.ring.id).toBe(6);
  expect(original.pathData).toBe(source);
  expect(size).toBeCloseTo(0.07, 10);
  expect(loop.bounds.height).toBeCloseTo(0.00413287801554, 10);
  expect(kept.closed && loop.closed).toBe(true);
  expect(kept.clockwise).toBe(original.clockwise);
  expect(kept.curves).toHaveLength(22);
  expect(loop.curves).toHaveLength(3);
  expect(kept.length + loop.length).toBeCloseTo(original.length, 9);
  expect(kept.area + loop.area).toBeCloseTo(original.area, 9);
  // The first cubic is split at its exact time. Test the interior of both
  // subcurves as well as the shared seam, independently of the SVG encoding.
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const before = hit.curve.getPointAtTime(t * hit.time);
    const after = hit.curve.getPointAtTime(hit.time + t * (1 - hit.time));

    expect(loop.curves[0].getPointAtTime(t).getDistance(before)).toBeLessThan(1e-10);
    expect(kept.curves[0].getPointAtTime(t).getDistance(after)).toBeLessThan(1e-10);
  }
  expect(inspect([piece(d)]).roots).toHaveLength(1);
});

it.each(['M0 0H10.07L10 -0.04V10H0Z', 'M0 0V10H10V-0.04L10.07 0Z'])(
  'keeps the start and direction away from the crossing %s',
  (d) => {
    const error = selfError([piece(d)]);
    const result = trimMicroLoop(error)!;
    const path = parse(result.d);

    expect(path.firstSegment.point.equals(error.ring.path.firstSegment.point)).toBe(true);
    expect(path.clockwise).toBe(error.ring.path.clockwise);
    expect(Math.abs(path.area)).toBeCloseTo(100, 9);
    expect(result.size).toBeCloseTo(0.07, 10);
  },
);

it.each([
  ['over limit', 'M0 0H10.1001L10 -0.04V10H0Z'],
  ['two crossings', 'M0 0H10.07L10 -0.04V10.04L10.03 10H0Z'],
  ['overlap', 'M0 0H10.07H10V10H0Z'],
  ['tangent', 'M0 0H10V10H0V0.04Q0.02 -0.04 0.04 0.04Z'],
  ['two tiny lobes', 'M0 0L0.08 0.08H0L0.08 0Z'],
])('rejects %s', (_, d) => {
  expect(trimMicroLoop(selfError([piece(d)]))).toBeNull();
});

it('refuses an unrelated or stale finding', () => {
  const error = selfError([piece('M0 0H10.07L10 -0.04V10H0Z')]);

  expect(trimMicroLoop(new ContourError('crossing', error.ring, error.point))).toBeNull();
  expect(trimMicroLoop(new ContourError('self', error.ring, error.ring.path.firstSegment.point))).toBeNull();
});

it('keeps both curved tails when the loop is entirely within one cubic', () => {
  const error = selfError([piece('M0 0C0.1 -0.1 -0.05 -0.1 0.05 0H10V10H0Z')]);
  const { d, removed, size } = trimMicroLoop(error)!;
  const kept = parse(d);
  const loop = parse(removed);

  expect(size).toBeCloseTo(0.045, 10);
  expect(kept.curves[0].hasHandles()).toBe(true);
  expect(kept.curves[1].hasHandles()).toBe(true);
  expect(loop.curves).toHaveLength(1);
  expect(kept.area + loop.area).toBeCloseTo(error.ring.path.area, 10);
  expect(inspect([piece(d)]).roots).toHaveLength(1);
});
