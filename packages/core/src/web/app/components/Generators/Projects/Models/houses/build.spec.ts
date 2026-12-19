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
  expect(project.feedback!(settings('initial'))![0]).toContain('80.4 mm');
  expect(project.feedback!({ ...settings('initial'), style: 3 })![1]).toContain('72 mm');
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

      expect(holes).toHaveLength(level ? ([0, 2].includes(style) ? 10 : 8) : [4, 5, 7].includes(style) ? 7 : 5);
      holes.forEach((hole, i) => {
        expect(Math.min(hole.bounds.width, hole.bounds.height)).toBeCloseTo(10 * (values.stock + values.fit));
        expect(Math.max(hole.bounds.width, hole.bounds.height)).toBeCloseTo(
          10 * ((!level || i < 4 ? 6 : style === 2 && i >= 8 ? 4 : 5) + values.fit),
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
      ['1/0', '5/0'],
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

test.each(sizes.map((preset, style) => ({ ...preset, style })))(
  'style $style aligns the doorstep with the projecting base',
  (preset) => {
    const values = { ...settings('initial'), ...preset, fit: 0.2, lighting: 0, stock: 3 };
    const kit = build({ lines: [], outline: jest.fn(), values })!;
    const base = kit.parts![0];
    const step = kit.parts!.find((p) => p.name === 'Doorstep')!;
    const blank = new paper.Path({ insert: false, pathData: kit.cut[base.cuts.at(-1)!] });
    const slot = new paper.Path({ insert: false, pathData: kit.cut[base.cuts[4]] });

    expect(slot.bounds.width).toBeCloseTo(62);
    expect(slot.bounds.height).toBeCloseTo((values.stock + 0.2) * 10);
    expect((slot.position.x - blank.position.x) / 10 + base.position[0]).toBeCloseTo(step.position[0]);
    expect((blank.position.y - slot.position.y) / 10 + base.position[1]).toBeCloseTo(step.position[1]);
    expect(blank.bounds.bottom - slot.bounds.bottom).toBeGreaterThan(40);
    expect(project.instructions!(values).some(([text]) => text.includes('doorstep'))).toBe(true);
  },
);

test.each([1, 5])('style %i chimney pairs share a roof slot and reach the height shown in the guide', (style) => {
  const values = { ...settings('initial'), ...sizes[style], fit: 0.1, stock: 3.2, style };
  const kit = build({ lines: [], outline: jest.fn(), values })!;
  const roof = kit.parts!.find((p) => p.name === (style === 1 ? 'Right roof' : 'Back roof'))!;
  const plies = kit.parts!.filter((p) => p.name.startsWith('Chimney'));
  const sockets = roof.cuts.slice(2, -1);

  expect(sockets).toHaveLength(style === 1 ? 1 : 2);
  expect(plies).toHaveLength(2 * sockets.length);
  for (const i of sockets) {
    const slot = new paper.Path({ insert: false, pathData: kit.cut[i] });

    expect(slot.bounds.height / 10).toBeCloseTo(2 * values.stock + values.fit);
  }
  for (const piece of plies) {
    const path = new paper.Path({ insert: false, pathData: kit.cut[piece.cuts.at(-1)!] });
    const height = Number((piece.position[2] + path.bounds.height / 20).toFixed(1));

    expect(project.feedback!(values)[0]).toContain(height + ' mm');
  }
});

test.each([2, 3])('Kyoto awnings and both feet follow eave projection on %i storeys', (storeys) => {
  function decks(eave: number) {
    const values = { ...settings('initial'), ...sizes[2], eave, lighting: 0, stock: 3, storeys, style: 2 };
    const kit = build({ lines: [], outline: jest.fn(), values })!;

    return kit
      .parts!.filter((p) => p.name.startsWith('Deck'))
      .map((deck, i) => {
        const [a, b, plate] = deck.cuts
          .slice(-3)
          .map((index) => new paper.Path({ insert: false, pathData: kit.cut[index] }));
        const trim = kit.parts!.find((p) => p.name === 'Gallery eave ' + (i + 2))!;

        expect(trim.rotation[0]).toBeCloseTo(Math.sin(Math.atan(0.2) / 2));

        const front = plate.bounds.bottom - 10;

        expect(plate.contains(new paper.Point(plate.bounds.center.x, front))).toBe(false);
        for (const foot of [a, b]) expect(plate.contains(new paper.Point(foot.position.x, front))).toBe(true);
        expect(trim.cuts).toHaveLength(3);

        const y = (plate.position.y - a.position.y) / 10 + deck.position[1];

        expect(y).toBeCloseTo((-values.depth * (1 - 0.025 * i)) / 2 - eave - values.stock / 2 - 1.05);
        expect(b.position.y).toBeCloseTo(a.position.y);

        return { depth: plate.bounds.height / 10, y };
      });
  }

  const short = decks(2.5);
  const long = decks(10);

  expect(short).toHaveLength(storeys - 1);
  short.forEach(({ depth, y }, i) => {
    expect(long[i].depth - depth).toBeCloseTo(7.5);
    expect(y - long[i].y).toBeCloseTo(7.5);
  });
});

test('the pavilion crest projects above the ridge at the reported height', () => {
  const values = { ...settings('initial'), ...sizes[0], stock: 3, style: 0 };
  const kit = build({ lines: [], outline: jest.fn(), values })!;
  const crest = kit.parts!.find((p) => p.name === 'Ridge crest')!;
  const crestPath = new paper.Path({ insert: false, pathData: kit.cut[crest.cuts.at(-1)!] });
  const angle = 2 * Math.asin(crest.rotation[0]);
  const height =
    crest.position[2] + (Math.sin(angle) * crestPath.bounds.height) / 20 - (Math.cos(angle) * values.stock) / 2;

  expect(height).toBeCloseTo(80.4, 1);
  expect(project.feedback!(values)[0]).toContain(height.toFixed(1) + ' mm');
});

test.each([1.5, 3, 4])('villa blades enter the matching wall slots on both upper floors with %i mm stock', (stock) => {
  const values = { ...settings('initial'), ...sizes[3], fit: 0.3, stock, storeys: 3, style: 3 };
  const kit = build({ lines: [], outline: jest.fn(), values })!;

  for (const level of [2, 3]) {
    const blades = kit.parts!.filter((p) => p.name.startsWith('Sun blade ' + level + '.'));
    const wall = kit.parts!.find((p) => p.name === 'Front ' + level)!;
    const [outer, ...holes] = [...wall.cuts]
      .reverse()
      .map((i) => new paper.Path({ insert: false, pathData: kit.cut[i] }));

    expect(blades.length).toBeGreaterThan(1);
    for (const blade of blades) {
      const slot = holes.find((p) => Math.abs(p.position.x - outer.position.x - blade.position[0] * 10) < 0.01)!;

      expect(slot.bounds.width).toBeCloseTo((stock + 0.3) * 10);
      expect(slot.bounds.height).toBeCloseTo(63);
      for (const other of holes.filter((p) => p !== slot)) {
        for (const segment of slot.segments) {
          expect(other.getNearestPoint(segment.point).getDistance(segment.point)).toBeGreaterThan(20);
        }
      }
    }
  }
});

test('the Dutch attic spans the rear deck and stays behind the street gable', () => {
  const values = { ...settings('initial'), ...sizes[6], stock: 3, style: 6 };
  const kit = build({ lines: [], outline: jest.fn(), values })!;
  const panels = kit.parts!.filter((p) => p.name.endsWith('slates'));
  const frames = kit.parts!.filter((p) => p.name.startsWith('Attic frame'));

  expect(panels).toHaveLength(2);
  expect(frames).toHaveLength(2);
  for (const panel of panels) {
    const face = new paper.Path({ insert: false, pathData: kit.cut[panel.cuts.at(-1)!] });

    expect(panel.position[1] - face.bounds.height / 20).toBeCloseTo(-values.depth / 2 + values.stock + 0.5);
    expect(panel.cuts).toHaveLength(3);
  }
});

test.each([
  { ...sizes[0], stock: 3, style: 0 },
  { ...sizes[7], stock: 3, style: 7 },
  { depth: 40, eave: 5, fit: 0.3, stock: 4, storeys: 1, style: 0, width: 56 },
  { depth: 36, eave: 3, fit: 0.3, stock: 4, storeys: 1, style: 7, width: 44 },
  { depth: 41.2, diameter: 26.8, eave: 3.7, height: 32.3, lighting: 1, stock: 1.8, storeys: 3, width: 84.4 },
  { depth: 40, eave: 2.5, stock: 4, width: 74 },
  { depth: 36, eave: 10, stock: 4, width: 74 },
  { depth: 42, eave: 4, stock: 3, width: 88 },
  { depth: 86, eave: 10, stock: 4, width: 120 },
  { depth: 51.3, eave: 4.6, stock: 2.6, width: 89.2 },
])('hipped roof seats four planes and keeps tab webs at %o', (dims) => {
  const values = { ...settings('initial'), ...sizes[5], fit: 0, style: 5, ...dims };
  const kit = build({ lines: [], outline: jest.fn(), values })!;
  const pieces = previewParts(kit);
  const library = new Map(pieces.map((p) => [p.id, p]));
  const instances = pieces.map((p) => ({ ...p.kit!.pose, anchors: [], id: p.id, partId: p.id }));

  expect(detectCollisions(collisionInput({ id: 'G56', instances, joints: [], name: 'House' }, library))).toEqual([]);

  const slopes = kit.parts!.filter((p) => / (roof|hip)$/.test(p.name));

  expect(slopes).toHaveLength(4);
  for (const panel of slopes) {
    const paths = panel.cuts.map((index) => new paper.Path({ insert: false, pathData: kit.cut[index] }));
    const outer = paths.pop()!;

    for (const [i, hole] of paths.entries()) {
      expect(outer.contains(hole.position)).toBe(true);
      for (const other of [outer, ...paths.slice(i + 1)]) {
        expect(other.intersects(hole)).toBe(false);
        for (const segment of hole.segments) {
          expect(other.getNearestPoint(segment.point).getDistance(segment.point)).toBeGreaterThan(20);
        }
      }
    }
  }
});

test('the villa cantilever ends before the first blade, keeping its entry open to the sky', () => {
  const values = { ...settings('initial'), ...sizes[3], stock: 3, style: 3 };
  const kit = build({ lines: [], outline: jest.fn(), values })!;
  const blade = kit.parts!.find((p) => p.name.startsWith('Sun blade'))!;
  const roof = kit.parts!.find((p) => p.name === 'Roof')!;
  const cap = kit.parts!.find((p) => p.name === 'Penthouse cap')!;
  const fin = new paper.Path({ insert: false, pathData: kit.cut[blade.cuts.at(-1)!] });
  const tip = blade.position[2] + fin.bounds.height / 20;

  expect(cap.position[2] - values.stock / 2 - tip).toBeCloseTo(0.02);

  const face = new paper.Path({ insert: false, pathData: kit.cut[roof.cuts.at(-1)!] });
  const edge = face.bounds.bottom - values.eave * 5;
  const x = face.bounds.center.x + (blade.position[0] - roof.position[0]) * 10;

  expect(face.contains(new paper.Point(x, edge))).toBe(false);
  expect(face.contains(new paper.Point(x - 40, edge))).toBe(true);
});

test.each([1.5, 3, 4])('front tile course seats over both roof keys on %i mm stock', (stock) => {
  const values = { ...settings('initial'), ...sizes[7], fit: 0.3, stock, style: 7 };
  const kit = build({ lines: [], outline: jest.fn(), values })!;
  const panel = kit.parts!.find((piece) => piece.name === 'Front roof')!;
  const cover = kit.parts!.find((piece) => piece.name === 'Eave tiles')!;
  const cut = (index: number) => new paper.Path({ insert: false, pathData: kit.cut[index] });
  const roof = cut(panel.cuts.at(-1)!);
  const apron = cut(cover.cuts.at(-1)!);
  const dy = cover.position[1] - panel.position[1];
  const dz = cover.position[2] - panel.position[2];
  const pitch = Math.atan((2 * Math.round(values.depth * 24)) / (values.depth * 100));

  expect(cover.rotation).toEqual(panel.rotation);
  expect(-dy * Math.sin(pitch) + dz * Math.cos(pitch)).toBeCloseTo(stock + 0.006, 3);
  expect(dy * Math.cos(pitch) + dz * Math.sin(pitch)).toBeCloseTo((apron.bounds.width - roof.bounds.width) / 20, 3);
  apron.translate(roof.bounds.leftCenter.subtract(apron.bounds.leftCenter));
  expect(panel.cuts).toHaveLength(3);
  for (const index of panel.cuts.slice(0, -1)) {
    const opening = cut(index);

    expect(apron.contains(opening.bounds.center)).toBe(true);
    expect(apron.intersects(opening)).toBe(false);
  }
});
