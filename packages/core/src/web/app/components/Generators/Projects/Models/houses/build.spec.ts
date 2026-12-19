import paper from 'paper';

import { detectCollisions } from '../../../../beambox/PathPreview/AssemblyLab/collision';
import { collisionInput } from '../../../../beambox/PathPreview/AssemblyLab/kinematics';
import { previewParts } from '../../assemblyPreview';

import { build } from './build';
import { pieceCount, project, sizes } from './catalog';

jest.mock('../../../../beambox/PathPreview/AssemblyLab/view', () => ({ createView: jest.fn() }));

beforeAll(() => paper.setup(document.createElement('canvas')));

const settings = (limit: 'initial' | 'max' | 'min') =>
  Object.fromEntries(project.fields.map((field) => [field.key, field[limit]]));
const styles = sizes.map((_, i) => i);
const cases = styles.flatMap((style) => [1, 2, 3].map((storeys) => ({ storeys, style })));

test.each(cases)('style $style, $storeys storeys assembles on a compact sheet', ({ storeys, style }) => {
  const values = { ...settings('initial'), storeys, style };
  const model = build({ lines: [], outline: jest.fn(), values })!;
  const pieces = previewParts(model);
  const library = new Map(pieces.map((piece) => [piece.id, piece]));
  const instances = pieces.map((piece) => ({ ...piece.kit!.pose, anchors: [], id: piece.id, partId: piece.id }));

  expect(model.widthMm).toBeLessThanOrEqual(300);
  expect(model.heightMm).toBeLessThanOrEqual(200);
  expect(pieces).toHaveLength(pieceCount(values));
  expect(model.parts!.flatMap((p) => p.cuts).sort((a, b) => a - b)).toEqual(model.cut.map((_, i) => i));
  expect(detectCollisions(collisionInput({ id: 'G56', instances, joints: [], name: 'House' }, library))).toEqual([]);
});

test.each(styles)('style %i keeps cuts and engraving on solid stock', (style) => {
  for (const values of [
    settings('min'),
    settings('max'),
    { ...settings('min'), height: 64, stock: 4, storeys: 3 },
    { ...settings('max'), height: 24 },
  ]) {
    const model = build({ lines: [], outline: jest.fn(), values: { ...values, style } })!;
    const cuts = model.cut.map((pathData) => new paper.Path({ insert: false, pathData }));

    expect(model.engrave.length).toBeGreaterThan(0);
    cuts.forEach((path, i) => {
      expect(path.closed).toBe(true);
      expect(path.getIntersections(path)).toHaveLength(0);
      expect(cuts.slice(i + 1).some((other) => path.intersects(other))).toBe(false);
    });
    for (const pathData of model.engrave) {
      const mark = new paper.Path({ insert: false, pathData });

      expect(mark.closed).toBe(true);
      expect(mark.getIntersections(mark)).toHaveLength(0);
      expect(cuts.some((path) => path.intersects(mark))).toBe(false);
      expect(cuts.filter((path) => path.contains(mark.getPointAt(mark.length / 2)))).toHaveLength(1);
    }
  }
});

test('a light well clears every storey and stops at the roof', () => {
  const values = { ...settings('initial'), depth: 36, diameter: 15.3, lighting: 1, stock: 4, storeys: 3, style: 3 };
  const model = build({ lines: [], outline: jest.fn(), values })!;

  for (const i of [0, 5, 10]) {
    const [hole, deck] = [model.parts![i].cuts[0], model.parts![i].cuts.at(-1)!].map(
      (index) => new paper.Path({ insert: false, pathData: model.cut[index] }),
    );

    expect(hole.bounds.width).toBeCloseTo(153);

    // The cantilever shifts the panel centre, but the LED stays on the
    // building axis. The sheet's vertical direction is opposite world Y.
    const [x, y] = model.parts![i].position;

    expect(hole.bounds.center.x - deck.bounds.center.x + 10 * x).toBeCloseTo(0);
    expect(hole.bounds.center.y - deck.bounds.center.y - 10 * y).toBeCloseTo(0);
  }
  expect(model.parts!.find((p) => p.name === 'Roof')?.cuts).toHaveLength(8);

  const oversized = { ...values, diameter: 15.4 };

  expect(project.check!(oversized)?.key).toBe('diameter');
  expect(build({ lines: [], outline: jest.fn(), values: oversized })).toBeNull();
  expect(project.check!({ ...oversized, lighting: 0 })).toBeUndefined();
});

test('measured height includes the ridge and projected roof thickness', () => {
  expect(project.feedback!(settings('initial'))![0]).toContain('72.6 mm');
  expect(project.feedback!({ ...settings('initial'), style: 3 })![1]).toContain('69 mm');
});

test.each(styles)('style %i seats every tab, and detects unseated walls, roofs and decks', (style) => {
  for (const dims of [
    settings('min'),
    settings('initial'),
    settings('max'),
    { ...settings('min'), height: 24, stock: 4, storeys: 3 },
    { ...settings('initial'), depth: 46.1, height: 32.7, stock: 2.7, storeys: 3, width: 54.3 },
  ]) {
    const values = { ...dims, fit: Math.max(0, dims.fit), style };
    const model = build({ lines: [], outline: jest.fn(), values })!;
    const pieces = previewParts(model);
    const library = new Map(pieces.map((piece) => [piece.id, piece]));
    const pairs = (shift = -1) => {
      const instances = pieces.map((piece, index) => ({
        ...piece.kit!.pose,
        anchors: [],
        id: piece.id,
        partId: piece.id,
        position: piece.kit!.pose.position.map((v, i) => v + (index === shift && i === 0 ? 1 : 0)) as [
          number,
          number,
          number,
        ],
      }));

      return detectCollisions(collisionInput({ id: 'G56', instances, joints: [], name: 'House' }, library));
    };

    expect({ dimensions: values, pairs: pairs() }).toEqual({ dimensions: values, pairs: [] });
    for (let level = 0; level < values.storeys; level++) {
      const deck = model.parts![5 * level];
      const holes = deck.cuts
        .slice(values.lighting, -1)
        .map((i) => new paper.Path({ insert: false, pathData: model.cut[i] }));

      expect(holes).toHaveLength(level ? 8 : [4, 5, 7].includes(style) ? 6 : 4);
      holes.forEach((hole, i) => {
        expect(Math.min(hole.bounds.width, hole.bounds.height)).toBeCloseTo(10 * (values.stock + values.fit));
        expect(Math.max(hole.bounds.width, hole.bounds.height)).toBeCloseTo(
          10 * ((!level || i < 4 ? 6 : 5) + values.fit),
        );
      });
      expect(pairs(5 * level).length).toBeGreaterThan(0);
    }
    expect(pairs(5 * values.storeys).length).toBeGreaterThan(0);
  }
});

test('a tight allowance creates intentional finger and socket interference', () => {
  const values = { ...settings('initial'), fit: -0.15, storeys: 1 };
  const pieces = previewParts(build({ lines: [], outline: jest.fn(), values })!);
  const library = new Map(pieces.map((piece) => [piece.id, piece]));
  const instances = pieces.map((piece) => ({ ...piece.kit!.pose, anchors: [], id: piece.id, partId: piece.id }));
  const pairs = detectCollisions(collisionInput({ id: 'G56', instances, joints: [], name: 'House' }, library));

  expect(pairs).toEqual(
    expect.arrayContaining([
      ['1/0', '3/0'],
      ['2/0', '4/0'],
      ['0/0', '1/0'],
      ['3/0', '5/0'],
    ]),
  );
});

test.each(styles)('style %i keeps clear glazing inside thick corners on the narrowest walls', (style) => {
  const values = { ...settings('min'), eave: 10, fit: 0.3, stock: 4, storeys: 3, style };
  const model = build({ lines: [], outline: jest.fn(), values })!;

  for (const piece of model.parts!.filter((p) => /^(Front|Back|Left|Right) [1-3]$/.test(p.name))) {
    const paths = piece.cuts.map((i) => new paper.Path({ insert: false, pathData: model.cut[i] }));
    const wall = paths.pop()!.bounds;

    for (const { bounds } of paths) {
      if (style === 6 && piece.name.startsWith('Front') && Math.abs(bounds.height - 43) < 0.01) continue;

      expect(bounds.left - wall.left).toBeGreaterThanOrEqual(59.999);
      expect(wall.right - bounds.right).toBeGreaterThanOrEqual(59.999);
    }
  }
});

test.each([-0.2, 0.3])('scrap test dimensions match the exported foot socket at %f mm', (fit) => {
  const values = { ...settings('initial'), fit, stock: 3.2 };
  const model = build({ lines: [], outline: jest.fn(), values })!;
  const slot = new paper.Path({ insert: false, pathData: model.cut[model.parts![0].cuts[0]] });
  const size = [slot.bounds.width, slot.bounds.height].map((v) => +(v / 10).toFixed(2)).join(' × ');

  for (const text of project.instructions!(values)[0]) expect(text).toContain(size);
});

test.each([300, 500, 600])('packing the offset roof on a %i mm bed preserves the top wall contacts', (width) => {
  const values = {
    ...settings('initial'),
    depth: 100,
    diameter: 28.4,
    eave: 10,
    fit: 0,
    height: 24,
    lighting: 1,
    stock: 4,
    storeys: 3,
    style: 4,
    width: 44,
  };
  const model = build({ lines: [], outline: jest.fn(), values, workarea: { height: 500, width } })!;
  const pieces = previewParts(model);
  const library = new Map(pieces.map((piece) => [piece.id, piece]));
  const instances = pieces.map((piece) => ({ ...piece.kit!.pose, anchors: [], id: piece.id, partId: piece.id }));

  expect(detectCollisions(collisionInput({ id: 'G56', instances, joints: [], name: 'House' }, library))).toEqual([]);
});

test.each([4, 5, 7])('style %i has clearance for inserting the portico before the overhead panel', (style) => {
  const steps = project.instructions!({ ...settings('initial'), style }).map(([en]) => en);
  const porch = steps.findIndex((line) => line.includes('lintel'));
  const deck = steps.findIndex((line) => line.includes('each deck'));
  const roof = steps.findIndex((line) => line.includes('roof half'));

  expect(porch).toBeGreaterThan(0);
  expect(porch).toBeLessThan(roof);
  expect(porch < deck).toBe(style !== 5);
});

test('the stepped gable slides onto the roof off the base before seating the top floor', () => {
  const steps = project.instructions!({ ...settings('initial'), storeys: 1, style: 6 })
    .map(([en]) => en)
    .join(' ');

  expect(steps).toMatch(/separately.*rear tabs.*horizontally.*complete unit/);
  expect(steps).not.toContain('each deck');
});

test.each(styles)('style %i leaves material around every deck mortise at maximum adjustment', (style) => {
  for (const dims of [settings('min'), sizes[style], settings('max')]) {
    const values = { ...settings('initial'), ...dims, fit: 0.3, lighting: 0, stock: 4, storeys: 3, style };
    const model = build({ lines: [], outline: jest.fn(), values })!;

    for (const index of [0, 5, 10]) {
      const contours = model.parts![index].cuts.map(
        (cut) => new paper.Path({ insert: false, pathData: model.cut[cut] }),
      );
      const boundary = contours.pop()!;

      for (const slot of contours) {
        for (const { point } of slot.segments) {
          expect(boundary.getNearestPoint(point).getDistance(point) / 10).toBeGreaterThanOrEqual(2.15 - 1e-5);
        }
      }
    }
  }
});
