import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { SVGPathData } from 'svg-pathdata';

import type { Piece } from '../types';

import { inspect, readContours, type Ring } from './geometry';
import { closedFaces, type OpenFix, openFixes } from './openCuts';

const piece = (d: string, id = '1'): Piece => ({
  d,
  height: 10,
  id,
  layer: 'Cut',
  selected: false,
  width: 10,
  x: 0,
  y: 0,
});
const read = (...data: string[]) => readContours(data.map((d, i) => piece(d, String(i)))).rings;
const box = 'M0 0H10V10H0Z';
const vertical = 'M5 0V10';
const horizontal = 'M0 5H10';
const apply = (rings: Ring[], fixes: OpenFix[]) =>
  rings.map((r) => ({ ...r.piece, d: fixes.find((f) => f.edits.has(r))?.edits.get(r) ?? r.piece.d }));

it.each(['beamo-ii', 'beamo'])('recovers four jigsaw coasters on %s without rewriting intact contours', (model) => {
  const file = join(__dirname, '../../../../assets/assets/project-templates/jigsaw-coaster-set', model + '.bvg.gz');
  const root = new DOMParser().parseFromString(gunzipSync(readFileSync(file)).toString(), 'image/svg+xml');
  const cut = Array.from(root.querySelectorAll('g.layer')).find(
    (layer) => layer.querySelector('title')?.textContent === 'Cut',
  )!;
  const pieces = Array.from(cut.querySelectorAll('path'), (node) =>
    piece(new SVGPathData(node.getAttribute('d')!).toAbs().normalizeHVZ(false).scale(0.1).round(1e6).encode(), node.id),
  );
  const { rings } = readContours(pieces);
  const saved = rings.map((r) => r.path.pathData);
  const fixes = openFixes(rings);
  const edits = fixes.flatMap((f) => [...f.edits.keys()]);

  expect(closedFaces(rings)).toBeNull();
  expect(new Set(edits).size).toBe(fixes.length);
  expect(fixes.map((f) => [f.kind, [...f.edits.keys()][0].id + 1, +f.size.toFixed(2)])).toEqual([
    ...(model === 'beamo-ii' ? [['trim', 3, 0.01]] : []),
    ['trim', 4, 0.07],
    ['close', 2, 0.06],
  ]);
  for (const f of fixes) {
    const partial = apply(rings, [f]);

    expect(partial.filter((p, i) => p.d !== pieces[i].d)).toHaveLength(1);
    expect(closedFaces(readContours(partial).rings)).toBeNull();
  }

  const fixed = apply(rings, fixes);
  const scene = inspect(fixed);

  expect(scene.roots).toHaveLength(4);
  expect(scene.reconstructed).toBe(true);
  expect(scene.findings.size).toBe(4);
  expect(rings.map((r) => r.path.pathData)).toEqual(saved);
  expect(fixed[0]).toEqual(pieces[0]);
  expect(fixed.slice(4)).toEqual(pieces.slice(4));
});

it.each([
  { count: 2, cuts: [vertical] },
  { count: 4, cuts: [vertical, horizontal] },
  { count: 3, cuts: [vertical, 'M0 5H5'] },
  { count: 2, cuts: ['M5 0Q10 8 5 10'] },
  { count: 4, cuts: ['M2 0L8 10', horizontal] },
])('traces $count faces around $cuts, retaining disjoint rings', ({ count, cuts }) => {
  const rings = read(box, ...cuts, 'M12 2h2v2h-2Z');
  const faces = closedFaces(rings)!;
  const untouched = rings[rings.length - 1];

  expect(faces).toContain(untouched);
  expect(new Set(faces.map((r) => r.id)).size).toBe(count + 1);
  expect(faces.every((r) => r.path.closed)).toBe(true);
  expect(faces.filter((r) => r !== untouched).reduce((area, r) => area + r.path.area, 0)).toBeCloseTo(100, 8);
  expect(rings.filter((r) => !r.path.closed)).toHaveLength(cuts.length);
});

it('preserves both sides of the same curved divider', () => {
  const faces = closedFaces(read(box, 'M5 0C4 2 7 8 5 10'))!;

  expect(faces).toHaveLength(2);
  for (const face of faces) {
    const curve = face.path.curves.find((c) => c.point1.x === 5 && c.point2.x === 5)!;

    expect((curve.point1.y === 0 ? curve : curve.reversed()).values).toEqual([5, 0, 4, 2, 7, 8, 5, 10]);
  }
});

it.each([
  [box, 'M5 0V9.999999'],
  [box, vertical, vertical],
  [box, 'M2 0H8'],
  [box, 'M0 0L5 5'],
  [box, vertical, 'M0 4H4'],
  ['M0 0H5V5'],
])('never hides dangling cuts or overlapping edges in %s', (...data) => {
  expect(closedFaces(read(...data))).toBeNull();
});

it.each([
  ['M5 0V9.94', 'close'],
  ['M5 0V10.03', 'trim'],
])('repairs the short end of one divider %s only as an explicit edit', (divider, kind) => {
  const rings = read(box, divider);
  const fixes = openFixes(rings);

  expect(fixes).toHaveLength(1);
  expect(fixes[0].kind).toBe(kind);
  expect(closedFaces(rings)).toBeNull();
  expect(inspect(apply(rings, fixes)).roots).toHaveLength(2);
});

it('rejects ambiguous joins, gaps over the limit and cuts on other layers', () => {
  expect(openFixes(read('M0 0H5', 'M5.05 0H10', 'M5 0.05V5'))).toEqual([]);
  expect(openFixes(read('M0 0H10V10H0V0.1001'))).toEqual([]);

  const separate = read('M0 0H5', 'M5.05 0H10');

  separate[1].piece.layer = 'Other';
  expect(openFixes(separate)).toEqual([]);

  const two = read(box, vertical);

  two[0].piece.layer = 'Other';
  expect(closedFaces(two)).toBeNull();
});
