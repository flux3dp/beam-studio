import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { SVGPathData } from 'svg-pathdata';

import type { Piece } from '../types';

import { ContourError, inspect } from './geometry';
import { prepareRepair } from './repair';

const piece = (d: string, id = 'tag'): Piece => ({
  d,
  height: 100,
  id,
  layer: 'Cut',
  selected: false,
  width: 100,
  x: 0,
  y: 0,
});
const box = 'M0 0h10v10h-10Z';
const loop = 'M0 0H10.07L10 -0.04V10H0Z';

function planFor(pieces: Piece[], constraints?: Parameters<typeof prepareRepair>[2]) {
  try {
    return prepareRepair(pieces, inspect(pieces), constraints);
  } catch (e) {
    if (e instanceof ContourError) return prepareRepair(pieces, e, constraints);

    throw e;
  }
}

function sheet(project: string, sheetIndex: number, model = 'beamo-ii') {
  const file = join(__dirname, '../../../../assets/assets/project-templates', project, model + '.bvg.gz');
  const doc = new DOMParser().parseFromString(gunzipSync(readFileSync(file)).toString(), 'image/svg+xml');
  const group = Array.from(doc.querySelectorAll('g.layer')).filter((layer) =>
    layer.querySelector('title')?.textContent?.startsWith('Cut'),
  )[sheetIndex];

  return Array.from(group.querySelectorAll('path'), (node) =>
    piece(new SVGPathData(node.getAttribute('d')!).toAbs().normalizeHVZ(false).scale(0.1).round(1e6).encode(), node.id),
  );
}

it('drops only eight duplicates from the Christmas house, preserving every original path', () => {
  const pieces = sheet('christmas-countdown-house', 0);
  const original = JSON.stringify(pieces);
  const plan = planFor(pieces)!;

  expect(plan).toMatchObject({ after: 86, before: 94, kind: 'duplicates' });
  expect(plan.sites).toHaveLength(8);
  expect(plan.sites[0]).toMatchObject({ dropped: ['Cut #29'], kept: 'Cut #9' });
  expect(Object.values(plan.changes)).toEqual(Array(8).fill(''));
  expect(inspect(pieces.filter((p) => !(p.id in plan.changes))).roots).toHaveLength(14);
  expect(JSON.stringify(pieces)).toEqual(original);
});

it('rechecks all eleven Monstera outlines, including the unchanged high-detail leaves', () => {
  const pieces = sheet('acrylic-monstera-plant', 1);
  const plan = planFor(pieces)!;

  expect(plan).toMatchObject({ after: 11, before: 11, kind: 'self' });
  expect(plan.sites[0].size).toBeCloseTo(0.07, 6);
  expect(Object.keys(plan.changes)).toEqual([pieces[6].id]);
  expect(inspect(pieces.map((p) => ({ ...p, d: plan.changes[p.id] ?? p.d }))).roots).toHaveLength(11);
  expect(() => inspect(pieces)).toThrow('self');
});

it('keeps relative siblings in place, including an arc, when two compound subpaths are dropped', () => {
  const plan = planFor([piece(box + 'm0 0v10h10v-10z m0 0h10v10h-10z m20 0a5 5 0 0 1 10 0v10h-10z')])!;

  expect(plan.sites[0].dropped).toEqual(['Cut #2', 'Cut #3']);
  expect(plan.changes.tag).toContain('M20 0A5 5');
  expect(inspect([piece(plan.changes.tag)]).roots[1].path.bounds.left).toBe(0);
});

it('keeps other subpaths intact when trimming a loop within a compound path', () => {
  const plan = planFor([piece('M30 10h5v5h-5z' + loop)])!;

  expect(plan.changes.tag).toContain('M30 10H35V15H30');
  expect(plan.sites[0].kept).toBe('Cut #2');
  expect(inspect([piece(plan.changes.tag)]).roots).toHaveLength(2);
});

it('never merges layers with the same label or edits a path with laser tabs', () => {
  const g = () => document.createElementNS('http://www.w3.org/2000/svg', 'g');
  const a = { ...piece(box), group: g() };
  const b = { ...piece(box, 'second'), group: g() };

  expect(planFor([a, b])).toBeNull();

  const element = document.createElementNS('http://www.w3.org/2000/svg', 'path');

  element.setAttribute('data-tabs', '[]');
  expect(
    planFor([
      { ...a, element },
      { ...b, group: a.group },
    ]),
  ).toBeNull();
});

it('rejects ambiguous identity, larger crossings, and other unresolved problems', () => {
  expect(planFor([piece(box), piece(box)])).toBeNull();
  expect(planFor([piece('M0 0L10 10L0 10L10 0Z')])).toBeNull();
  expect(planFor([piece(loop), piece('M40 30V40', 'open')])).toBeNull();
  expect(planFor([piece(loop), piece(box + box, 'duplicates')])).toBeNull();
});

function applySelection(pieces: Piece[], changes: Record<string, string>) {
  return pieces.map((p) => ({ ...p, d: changes[p.id] ?? p.d })).filter((p) => p.d);
}

it('offers separate changes for all three junctions in the beamo II jigsaw', () => {
  const pieces = sheet('jigsaw-coaster-set', 0);
  const plan = planFor(pieces)!;

  expect(plan.sites.map((s) => s.kind)).toEqual(['trim', 'trim', 'close']);
  for (let mask = 1; mask <= 7; mask++) {
    const choice = [0, 1, 2].filter((i) => mask & (1 << i));
    const chosen = plan.selected(choice)!;

    expect(Object.keys(chosen)).toHaveLength(choice.length);

    const next = applySelection(pieces, chosen);

    expect(next).toHaveLength(6);

    if (mask === 7) expect(inspect(next).roots).toHaveLength(4);
    else expect(planFor(next)?.sites).toHaveLength(3 - choice.length);
  }
  for (const invalid of [[], [-1], [3], [0, 0], [0.1]]) expect(plan.selected(invalid)).toBeNull();
});

it('can apply a gap, a tiny loop and two unrelated duplicates independently on a single object', () => {
  const b = 'M20 0h10v10h-10Z';
  const c = 'M40 0h10v10h-10Z';
  const pieces = [piece(loop + b + b + c + c + 'M60 0h10v10h-10V0.05')];
  const plan = planFor(pieces)!;

  expect(plan.kind).toBe('mixed');
  expect(plan.sites.map((s) => s.kind)).toEqual(['duplicates', 'duplicates', 'close', 'self']);

  const next = applySelection(pieces, plan.selected([0, 3])!);

  expect(planFor(next)?.sites.map((s) => s.kind)).toEqual(['duplicates', 'close']);
  expect(inspect(applySelection(pieces, plan.changes)).roots).toHaveLength(4);
});

it('only moves a single isolated part in the Beambox II rack and leaves touching pairs intact', () => {
  const bed = { height: 375, width: 600 };
  const parts = sheet('wall-spice-rack', 0, 'beambox-ii');
  const plan = planFor(parts, { bed })!;

  expect(plan.kind).toBe('separate');
  expect(plan.sites[0].size).toBeCloseTo(3.52, 5);
  expect(Object.keys(plan.changes)).toEqual([parts[7].id]);

  const scene = inspect(applySelection(parts, plan.changes));

  expect(scene.contacts).toBe(2);
  expect(scene.roots).toHaveLength(14);
  expect(planFor(parts, { bed, canMove: () => false })).toBeNull();
  expect(planFor(parts, { bed: { height: 100, width: 100 } })).toBeNull();
});

it('lets two independent material overlaps be resolved in separate batches', () => {
  const parts = [
    piece('M10 10h20v20h-20Z', 'a'),
    piece('M29 12h20v20h-20Z', 'b'),
    piece('M10 60h20v20h-20Z', 'c'),
    piece('M29 62h20v20h-20Z', 'd'),
  ];
  const constraints = { bed: { height: 100, width: 100 } };
  const plan = planFor(parts, constraints)!;

  expect(plan.sites).toHaveLength(2);

  const pending = applySelection(parts, plan.selected([1])!);

  expect(planFor(pending, constraints)?.sites).toHaveLength(1);
  expect(inspect(applySelection(parts, plan.changes)).roots).toHaveLength(4);
});
