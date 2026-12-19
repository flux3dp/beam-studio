import paper from 'paper';

import { detectCollisions } from '../../../../beambox/PathPreview/AssemblyLab/collision';
import { collisionInput } from '../../../../beambox/PathPreview/AssemblyLab/kinematics';
import { previewParts } from '../../assemblyPreview';
import { defaultForm, parse } from '../../form';
import type { Values } from '../../types';

import { build } from './build';
import { project } from './catalog';

jest.mock('../../../../beambox/PathPreview/AssemblyLab/view', () => ({ createView: jest.fn() }));

beforeAll(() => paper.setup(document.createElement('canvas')));

const defaults = parse(project, defaultForm(project)).values;
const make = (patch: Values = {}) => build({ lines: [], outline: jest.fn(), values: { ...defaults, ...patch } })!;

test.each([0, 1])('fits the compact bed with cover option %i', (lid) => {
  const result = make({ lid });

  expect(result.widthMm).toBeLessThanOrEqual(300);
  expect(result.heightMm).toBeLessThanOrEqual(200);
  expect(result.parts).toHaveLength(lid ? 13 : 8);
  expect(project.feedback?.({ ...defaults, lid })?.[0]).toContain('35.33 × 35.5');
});

test.each<Values>([
  {},
  { fit: 0, layout: 1, lid: 1, stock: 3.65 },
  { layout: 2, lid: 1, rows: 4, stock: 2.75 },
  { columns: 1, layout: 2 },
  { columns: 3, depth: 48, fit: 0, height: 16, lid: 1, stock: 5, width: 60 },
  { columns: 4, depth: 73.4, fit: 0, height: 19.9, lid: 1, stock: 2.35, width: 108.9 },
  { layout: 1, rows: 1 },
  { columns: 10, depth: 300, height: 65, layout: 2, lid: 1, rows: 8, stock: 5, width: 380 },
])('assembles without interference %o', (patch) => {
  const result = make(patch);
  const cuts = result.cut.map((pathData) => new paper.Path({ insert: false, pathData }));

  cuts.forEach((cut, i) => {
    expect(cut.closed).toBe(true);
    expect(cut.getIntersections(cut)).toHaveLength(0);
    expect(cuts.slice(i + 1).some((other) => other.intersects(cut))).toBe(false);
  });
  expect(result.parts?.flatMap((p) => p.cuts).sort((a, b) => a - b)).toEqual(cuts.map((_, i) => i));

  const pieces = previewParts(result);
  const library = new Map(pieces.map((p) => [p.id, p]));
  const instances = pieces.map((p) => ({ ...p.kit!.pose, anchors: [], id: p.id, partId: p.id }));

  expect(detectCollisions(collisionInput({ id: 'G53', instances, joints: [], name: 'G53' }, library))).toEqual([]);
});

test('recovers at 10 mm clear width and rejects incompatible layouts', () => {
  const form = defaultForm(project);

  Object.assign(form.dimensions, { columns: '5', width: '67.9' });
  expect(parse(project, form).invalid.has('columns')).toBe(true);
  form.dimensions.width = '68';
  expect(parse(project, form).invalid.size).toBe(0);
  expect(make({ columns: 1, rows: 1 })).toBeNull();
  expect(make({ layout: 2, rows: 1 })).toBeNull();
  expect(make({ columns: 1, layout: 1 })).toBeNull();
});

test('widens the intended pocket and preserves pitch when tuning slots', () => {
  const left = make({ fit: -0.3, layout: 1 });

  expect(left.parts?.[6].position[0]).toBeCloseTo(53 + 1.5 - 56);
  expect(make({ layout: 2 }).parts?.[5].position[1]).toBeCloseTo(71 / 3 + 1.5 - 37);
  expect(make({ fit: 0.6, layout: 1 }).parts).toEqual(left.parts);
});

test('each tightened slot registers one interference and a nonnegative fit resolves it', () => {
  for (const fit of [-0.3, 0, 0.6]) {
    const pieces = previewParts(make({ columns: 4, fit, rows: 3 }));
    const library = new Map(pieces.map((p) => [p.id, p]));
    const instances = pieces.map((p) => ({ ...p.kit!.pose, anchors: [], id: p.id, partId: p.id }));

    expect(detectCollisions(collisionInput({ id: 'G53', instances, joints: [], name: 'G53' }, library))).toHaveLength(
      fit < 0 ? 24 : 0,
    );
  }
});

test.each(project.presets!)('preset $label retains calibration and fits the small bed', ({ values }) => {
  expect(values).not.toHaveProperty('stock');
  expect(values).not.toHaveProperty('fit');

  for (const stock of [2, 3, 5]) {
    const result = make({ ...values, stock });

    expect(result.widthMm).toBeLessThanOrEqual(300);
    expect(result.heightMm).toBeLessThanOrEqual(210);
    expect(result.parts![0].thickness).toBe(stock);
  }
});

// Measure serialized profiles in mm so these checks include packing and rounding.
function profiles(patch: Values) {
  const kit = make(patch);
  const path = (d: string) => {
    const p = new paper.Path({ insert: false, pathData: d });

    p.scale(0.1, new paper.Point(0, 0));

    return p;
  };
  const cuts = kit.cut.map(path);

  return {
    cuts,
    marks: kit.engrave.map(path),
    pieces: kit.parts!.map((p) => ({
      ...p,
      body: cuts[p.cuts[p.cuts.length - 1]],
      holes: p.cuts.slice(0, -1).map((i) => cuts[i]),
    })),
  };
}

const lengths = (path: paper.Path, axis: 'x' | 'y', at: number) =>
  path.curves
    .filter(({ point1, point2 }) => Math.abs(point1[axis] - at) < 1e-4 && Math.abs(point2[axis] - at) < 1e-4)
    .map((c) => c.length);

test.each([-0.3, 0, 0.6])('measured joint pairs carry %f mm allowance', (fit) => {
  const stock = 3.65;
  const { pieces } = profiles({ fit, lid: 1, stock });
  const [floor, front, left, back, right, row, col1, col2, lid, ...feet] = pieces;

  for (const wall of [front, back, left, right]) {
    const side = wall === left || wall === right;
    const tabs = lengths(wall.body, 'y', wall.body.bounds.bottom);
    const sockets = side
      ? lengths(floor.body, 'x', floor.body.bounds.left + stock)
      : lengths(floor.body, 'y', floor.body.bounds.top + stock);

    expect(tabs).toHaveLength(2);
    expect(sockets).toHaveLength(2);
    tabs.forEach((length, i) => expect(sockets[i] - length).toBeCloseTo(fit, 4));

    const dividers = side ? [row] : [col1, col2];

    expect(wall.holes).toHaveLength(dividers.length);
    wall.holes.forEach(({ bounds }, i) => {
      const divider = dividers[i];
      const end = lengths(divider.body, 'x', divider.body.bounds.left);

      expect(end).toHaveLength(1);
      expect(bounds.height - end[0]).toBeCloseTo(fit, 4);
      expect(bounds.width - stock).toBeCloseTo(fit, 4);
      expect(bounds.center.x - wall.body.bounds.center.x).toBeCloseTo(divider.position[side ? 1 : 0], 4);
      expect(wall.position[2] + wall.body.bounds.center.y - bounds.center.y).toBeCloseTo(divider.position[2], 4);
    });
  }

  for (const side of [left, right]) {
    for (const wall of [front, back]) {
      const tabs = lengths(side.body, 'x', wall === front ? side.body.bounds.left : side.body.bounds.right);
      const recess = lengths(
        wall.body,
        'x',
        side === left ? wall.body.bounds.left + stock : wall.body.bounds.right - stock,
      );

      expect(tabs).toHaveLength(2);
      expect(recess).toHaveLength(2);
      tabs.forEach((length, i) => expect(recess[i] - length).toBeCloseTo(fit, 4));
    }
  }

  for (const divider of [row, col1, col2]) {
    const laps = lengths(divider.body, 'y', divider.body.bounds.center.y);

    expect(laps).toHaveLength(divider === row ? 2 : 1);
    laps.forEach((length) => expect(length - stock).toBeCloseTo(fit, 4));
  }

  expect(feet).toHaveLength(4);
  feet.forEach(({ body, position: [x, y, z] }, i) => {
    const hole = lid.holes[i].bounds;
    const tab = lengths(body, 'y', body.bounds.top);

    expect(hole.width - tab[0]).toBeCloseTo(fit, 4);
    expect(hole.height - stock).toBeCloseTo(fit, 4);
    expect(hole.center.x - lid.body.bounds.center.x).toBeCloseTo(x);
    expect(lid.body.bounds.center.y - hole.center.y).toBeCloseTo(y);
    expect(59 - stock - Math.abs(x) - body.bounds.width / 2).toBeCloseTo(0.75);
    expect(40 - stock - Math.abs(y) - stock / 2).toBeCloseTo(0.75);
    expect(z - body.bounds.height / 2 - row.position[2] - row.body.bounds.height / 2).toBeCloseTo(0.75);
  });
});

test.each([
  { columns: 4, rows: 1 },
  { columns: 1, rows: 3 },
])('retains two keyed ends per divider on %o', (patch) => {
  const { pieces } = profiles(patch);

  expect(pieces.slice(1, 5).flatMap((p) => p.holes)).toHaveLength(2 * (pieces.length - 5));
  for (const { body } of pieces.slice(5)) {
    expect(lengths(body, 'x', body.bounds.left)).toHaveLength(1);
    expect(lengths(body, 'x', body.bounds.right)).toHaveLength(1);
  }
});

test('engraving stays on the lid away from mortises at minimum size', () => {
  const { cuts, marks, pieces } = profiles({ depth: 48, fit: 0.6, height: 16, lid: 1, stock: 5, width: 60 });
  const lid = pieces.find((p) => p.name === 'Lid')!;

  expect(marks).toHaveLength(25);
  marks.forEach((mark, i) => {
    expect(lid.body.contains(mark.bounds.center)).toBe(true);
    expect(cuts.some((c) => c.intersects(mark))).toBe(false);
    expect(marks.slice(i + 1).some((m) => m.intersects(mark))).toBe(false);
  });
  expect(make({ lid: 1, ornament: 0 }).engrave).toEqual([]);
});

test.each([0, 1])('explains retention and carrying for cover option %i', (lid) => {
  const steps = project.instructions!({ ...defaults, lid });

  for (const locale of [0, 1] as const) {
    const text = steps.map((step) => step[locale]).join(' ');

    expect(text).toMatch(
      locale
        ? /校正四角.*四面牆板黏牢.*完全固化.*托住底板/
        : /Square.*glue the base to all four walls.*cure fully.*Support the base/,
    );
    expect(text.includes(locale ? '切勿將盒蓋黏住盒身' : 'Never glue the lid to the tray')).toBe(Boolean(lid));
  }
});

test('kerf example reflects the measured play of a cut tab versus uncut stock', () => {
  const kerf = 0.15;
  const {
    pieces: [floor, front],
  } = profiles({ fit: 0.1, stock: 3 });
  const socket = lengths(floor.body, 'y', floor.body.bounds.top + 3)[0];
  const tab = lengths(front.body, 'y', front.body.bounds.bottom)[0];

  for (const tip of project.tip) {
    expect(tip).toContain((front.holes[0].bounds.width + kerf - 3).toFixed(2));
    expect(tip).toContain((socket + kerf - (tab - kerf)).toFixed(2));
  }
});
