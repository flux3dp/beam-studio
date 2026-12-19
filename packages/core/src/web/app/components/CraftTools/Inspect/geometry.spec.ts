import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { SVGPathData } from 'svg-pathdata';

import type { Piece } from '../types';

import { changes, fix, inspect, issues } from './geometry';

const piece = (d: string, id = 'tag'): Piece => ({
  d,
  height: 82,
  id,
  layer: 'cut',
  selected: false,
  width: 64,
  x: 0,
  y: 0,
});
const circle = (x: number, y: number, r: number) =>
  `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`;
const frame = 'M0 32A32 32 0 0 1 64 32V73Q64 82 55 82H9Q0 82 0 73Z';
const lake = 'M6 54Q16 49 32 53T58 51V58Q50 61 42 60H22Q14 59 6 62Z';
const ribbon = 'M6 67Q14 66 22 60.65H42Q49 67 58 63V70Q58 76 52 76H12Q6 76 6 70Z';
const charm = piece(frame + circle(32, 2.4, 1.6) + lake + ribbon + circle(32, 22, 11) + circle(32, 22, 6));

it('measures real margins and webs independently of winding and threshold', () => {
  const scene = inspect([charm]);
  const found = issues(scene, 0, 1.2);

  expect(found.map((f) => f.kind)).toEqual(['island', 'margin', 'web']);
  expect(found[1].distance).toBeCloseTo(0.8, 2);
  expect(found[2].distance).toBeCloseTo(0.65, 2);
  expect(issues(scene, 0, 0.5)).toHaveLength(1);
  expect(changes(scene, scene)).toEqual({});
});

it('bridges the circle, moves the hanging hole and rechecks serialized paths without editing the source', () => {
  const scene = inspect([charm]);
  const joined = fix(scene, issues(scene, 0, 1.2)[0], 1.2)!;

  expect(joined).toBeTruthy();

  const moved = fix(joined, issues(joined, 0, 1.2)[0], 1.2)!;
  const copy = inspect([piece(changes(scene, moved).tag)]);

  expect(issues(copy, 0, 1.2).map((f) => f.kind)).toEqual(['web']);
  expect(copy.rings[1].path.bounds.width).toBeCloseTo(3.2);
  expect(issues(scene, 0, 1.2)).toHaveLength(3);
});

it('keeps separate part identities when a consumed island has its own object', () => {
  const scene = inspect([piece(frame), piece(circle(32, 22, 11), 'window'), piece(circle(32, 22, 6), 'sun')]);
  const joined = fix(scene, issues(scene, 0, 1.2)[0], 1.2)!;

  expect(changes(scene, joined)).toEqual({ sun: '', window: expect.any(String) });
});

it('keeps unrelated designs separate and blocks moves into other openings', () => {
  const scene = inspect([
    piece('M0 0h20v20h-20z M1 5h18v10h-18z'),
    { ...piece('M30 30h5v5h-5z', 'other'), selected: true },
  ]);

  expect(scene.roots.map((r) => r.id)).toEqual([2, 0]);
  expect(issues(scene, 2, 1.2)).toEqual([]);
  expect(fix(scene, issues(scene, 0, 1.2)[0], 1.2)).toBeNull();
});

it.each(['M0 0h10v10', 'M0 0L10 9L0 10L9 0Z', 'M0 0h20v20h-20z M0 2h2v2h-2z'])(
  'does not classify ambiguous cuts %s',
  (d) => {
    expect(() => inspect([piece(d)])).toThrow();
  },
);

it('ignores false loops on monotone cubics from the Monstera leaves and keeps true loops', () => {
  const stem = piece('M42.64 103.49C42.64 103.58 42.64 103.64 42.64 103.74H50V103.49Z');

  expect(inspect([stem]).roots).toHaveLength(1);
  expect(() => inspect([piece('M0 0C30 30 -20 30 10 0V-10H0Z')])).toThrow('self');
});

it('bounds work before parsing large input', () => {
  expect(() => inspect([piece('M0 0h20v20h-20z'.repeat(15000))])).toThrow(RangeError);
});

it.each([
  { model: 'beamo-ii', parts: [14, 14], repeats: [8, 0] },
  { model: 'beamo', parts: [12, 8, 8], repeats: [4, 4, 0] },
  { model: 'hexa', parts: [28], repeats: [8] },
])('inspects all sheets of the Christmas countdown house on $model', ({ model, parts, repeats }) => {
  const file = join(
    __dirname,
    '../../../../assets/assets/project-templates/christmas-countdown-house',
    model + '.bvg.gz',
  );
  const root = new DOMParser().parseFromString(gunzipSync(readFileSync(file)).toString(), 'image/svg+xml');
  const layers = Array.from(root.querySelectorAll('g.layer')).filter((layer) =>
    layer.querySelector('title')?.textContent?.startsWith('Cut'),
  );
  const scenes = layers.map((layer) => {
    const pieces = Array.from(layer.querySelectorAll('path'), (node) =>
      piece(
        new SVGPathData(node.getAttribute('d')!).toAbs().normalizeHVZ(false).scale(0.1).round(1e6).encode(),
        node.id,
      ),
    );

    return inspect(pieces);
  });

  expect(scenes.map((scene) => scene.roots.length)).toEqual(parts);
  expect(scenes.map((scene) => scene.duplicates.size)).toEqual(repeats);
  for (const scene of scenes) {
    const warnings = scene.roots.flatMap((root) => issues(scene, root.id, 1.2));

    expect(warnings.map(({ kind }) => kind)).toEqual(Array(scene.duplicates.size).fill('duplicate'));
  }
});

it('measures a repeated cut once while keeping all sources and other warnings read-only', () => {
  const outer = piece('M0 0h20v20h-20L0 0');
  const cuts = [outer, piece('M1 3H5V8H1H1Z', 'a'), piece('M5 8V3H1V8Z', 'b'), piece('M5 3V8H1V3Z', 'c')];
  const saved = JSON.stringify(cuts);
  const scene = inspect(cuts);
  const warnings = issues(scene, 0, 1.2);

  expect(warnings.map(({ kind }) => kind)).toEqual(['duplicate', 'margin']);
  expect(scene.duplicates.get(warnings[0].source)?.map(({ piece }) => piece.id)).toEqual(['b', 'c']);
  expect(warnings[1].distance).toBeCloseTo(1);
  expect(fix(scene, warnings[1], 1.2)).toBeNull();
  expect(changes(scene, inspect([outer]))).toEqual({});
  expect(JSON.stringify(cuts)).toBe(saved);
});

it.each([
  ['open', 'M0 0H10V10H0V0.000001'],
  ['self', 'M0 0L10 10L0 10L10 0Z'],
  ['crossing', 'M0 0H10V10H0Z M0 0H10V10H0.000001Z'],
  ['crossing', 'M0 0H10V10H0Z M0 0H10V10C8 9 2 9 0 10Z'],
  ['gap', 'M0 0H10V10H0Z M0.005 2h1v1h-1Z'],
])('still blocks %s for distinct contours %s', (reason, d) => {
  expect(() => inspect([piece(d)])).toThrow(reason);
});

it.each(['M0 0H10V10H0Z M10 0H20V10H10Z', 'M0 0L10 10H0Z M0 0H10V10Z', 'M0 0H10V10H0Z M10 10H20V20H10Z'])(
  'allows disjoint interiors with a shared side or point %s',
  (d) => {
    const scene = inspect([piece(d)]);

    expect(scene.contacts).toBe(1);
    expect(scene.roots).toHaveLength(2);
    expect(scene.duplicates.size).toBe(0);
    expect(changes(scene, scene)).toEqual({});
  },
);

it('does not accept overlapping interiors just because one edge is shared', () => {
  expect(() => inspect([piece('M0 0H10V10H0Z M5 0H15V10H5Z')])).toThrow('crossing');
});

it('checks a divided panel next to a closed neighbour without writing virtual faces', () => {
  const scene = inspect([piece('M0 0H20V10H0Z M10 0V10 M20 0H30V10H20Z')]);

  expect(scene.roots).toHaveLength(3);
  expect(scene.reconstructed).toBe(true);
  expect(changes(scene, scene)).toEqual({});
});

it('matches a straight-edge subdivision across the seam without comparing rounded coordinates', () => {
  const scene = inspect([piece('M0 0H20V20H0Z'), piece('M10 0H0V20H20V0Z', 'split')]);

  expect(scene.duplicates.size).toBe(1);
  expect(issues(scene, 0, 1).map(({ kind }) => kind)).toEqual(['duplicate']);
});

it('checks nested material for further islands, keeping the findings on the outer part', () => {
  const scene = inspect([piece('M0 0H50V50H0Z M5 5H45V45H5Z M10 10H40V40H10Z M15 15H35V35H15Z M20 20H30V30H20Z')]);

  expect(issues(scene, 0, 1).map(({ kind, source }) => [kind, source.id])).toEqual([
    ['island', 2],
    ['island', 4],
  ]);
});
