import { readFileSync } from 'fs';
import { resolve } from 'path';

import { create, type Font } from 'fontkit';
import paper from 'paper';

import { recipeSheets } from '@core/helpers/generator/recipeKit';

import { detectCollisions } from '../../beambox/PathPreview/AssemblyLab/collision';
import { collisionInput } from '../../beambox/PathPreview/AssemblyLab/kinematics';
import { compound, withPaperProject } from '../../dialogs/RecipeGenerator/builders/geometry';
import { outlineText } from '../../dialogs/RecipeGenerator/builders/text';

import { previewParts } from './assemblyPreview';
import { projects, searchProjects } from './catalog';
import { defaultForm, parse } from './form';
import { builders as keepsakes } from './Keepsakes/builders';
import { builders as lettering } from './Lettering/builders';
import type { ProjectId, WorkareaMm } from './types';
import { builders as workshop } from './Workshop/builders';
import { frameStand } from './Workshop/frameStand';

jest.mock('../../beambox/PathPreview/AssemblyLab/view', () => ({ createView: jest.fn() }));

const font = create(readFileSync(resolve(__dirname, '../../../../assets/assets/fonts/Montserrat-Medium.ttf'))) as Font;
const builders = { ...keepsakes, ...lettering, ...workshop };
const form = (id: ProjectId, patch: Record<string, number | string>, text?: string) => {
  const project = projects.find((p) => p.id === id)!;
  const draft = defaultForm(project);

  if (text !== undefined) draft.text = text;

  for (const [key, value] of Object.entries(patch)) draft.dimensions[key] = String(value);

  return parse(project, draft);
};

const build = (id: ProjectId, patch: Record<string, number> = {}, text?: string, workarea?: WorkareaMm) => {
  const { invalid, lines, values } = form(id, patch, text);

  expect([...invalid]).toEqual([]);

  const result = withPaperProject(() =>
    builders[id]!({ lines, outline: (s) => outlineText(font, s), values, workarea }),
  );

  if (!result) throw new Error('Unexpected fit error ' + id);

  return result;
};

beforeAll(() => paper.setup(document.createElement('canvas')));
beforeEach(() => jest.clearAllMocks());

test('gift searches include joined lettering, family names, place cards and keychains', () => {
  for (const query of ['name gift', '姓名禮物']) {
    expect(searchProjects(query).map((item) => item.id)).toEqual(expect.arrayContaining(['G01', 'G02', 'G03', 'G08']));
  }
  expect(build('G01', { bridge: 1.5 }, 'ivy').cut).not.toEqual(build('G01', { bridge: 2.5 }, 'ivy').cut);
});

test('hidden inputs do not block a valid mode or affect its output', () => {
  const hidden = form('G17', { cable: '', mode: 2, plug: 'NaN' });

  expect(hidden.invalid.size).toBe(0);
  expect(hidden.values.cable).toBe(14);
  expect(form('G17', { cable: 14, mode: 1, plug: 16 }).issue?.message[1]).toContain('2 mm');
  expect(form('G17', { mode: 4 }).invalid.has('mode')).toBe(true);
  expect(form('G21', { hardware: 1, stock: 6 }).issue?.message[1]).toContain('1 mm');
  expect(form('G21', { hardware: 0, stock: '' }).invalid.size).toBe(0);
  expect(form('G15', { border: 8, layout: 1, overlap: 7 }).invalid.has('overlap')).toBe(true);
  expect(form('G52', { depth: 45, stock: 6, windows: 6 }).invalid.has('windows')).toBe(true);
  expect(form('G52', { lamp: 60, mode: 1 }).invalid.has('lamp')).toBe(true);
});

test('a three-name batch keeps duplicate rows, aligns matching holes and swaps the ring side', () => {
  const { cut, parts } = build('G08', { side: 1 }, 'Ivy\nJoe\nIvy');

  expect(parts).toHaveLength(6);
  expect(cut).toHaveLength(12);
  for (const offset of [0, 4, 8]) {
    const [a, b, top, base] = cut.slice(offset, offset + 4).map((d) => compound(d).bounds);

    expect(a.center.x).toBeGreaterThan(top.center.x);
    expect(a.center.subtract(top.center).getDistance(b.center.subtract(base.center))).toBeCloseTo(0, 4);
  }

  const single = build('G08', { layers: 1 }, 'Ivy\nJoe\nIvy');

  expect(single.parts).toHaveLength(3);
  expect(single.cut).toHaveLength(6);
});

test('fits rows to the work area, keeping paired cuts and engraving local to each sheet', () => {
  const three = 'Mia\nJohn\nMia';
  const tags = build('G08', {}, three, { height: 55, width: 139 });

  expect(tags.pages?.map((s) => s.length)).toEqual([8, 4]);
  expect(tags.engravePages).toEqual([
    [0, 1, 2, 3, 4, 5],
    [6, 7, 8],
  ]);
  expect(tags.widthMm).toBe(139);
  expect(tags.heightMm).toBe(55);
  expect(tags.engrave[6]).toEqual(tags.engrave[0]);
  expect(tags.cut.slice(8)).toEqual(tags.cut.slice(0, 4));
  expect(tags.parts?.[0].position).not.toEqual(tags.parts?.[4].position);
  expect(recipeSheets({ ...tags, font: null })).toEqual(tags.pages);

  const fit = build('G08', {}, three, { height: 171, width: 68 });

  expect(fit.widthMm).toBe(68);
  expect(fit.pages).toBeUndefined();
  expect(build('G08', { perSheet: 1 }, three).pages).toHaveLength(3);
  expect(build('G08', {}, three, { height: 54, width: 68 }).heightMm).toBeGreaterThan(54);
});

test('4 × 6 prints retain true inch dimensions, bottom extension and optional caption', () => {
  const portrait = build('G15', { layout: 1 }, '');
  const window = compound(portrait.cut[0]).bounds;

  expect(portrait.engrave).toEqual([]);
  expect(window.width).toBeCloseTo(956);
  expect(window.height).toBeCloseTo(1464);
  expect(portrait.widthMm).toBeCloseTo(119.6);
  expect(portrait.heightMm).toBeCloseTo(170.4);

  const landscape = build('G15', { extra: 8, layout: 1, orientation: 1 });

  expect(landscape.widthMm).toBeCloseTo(170.4);
  expect(landscape.heightMm).toBeCloseTo(127.6);
  expect(landscape.engrave).toHaveLength(1);

  const split = build('G15', { back: 2, layout: 1, separate: 1 });

  expect(split.widthMm).toBeCloseTo(119.6);
  expect(split.heightMm).toBeCloseTo(170.4);
  expect(split.engraveOnFirstPage).toBe(true);
  expect(recipeSheets({ ...split, font: null })).toEqual([[0, 1], [2], [3]]);
});

test('measurement marks share a calibrated origin with true 25.4 mm inches and exact end ticks', () => {
  const both = build('G51', { length: 150.3, system: 2 });
  const ticks = both.engrave.map((d) => compound(d).bounds).filter((b) => Math.abs(b.width - 1.6) < 1e-6);
  const at = (x: number, lower: boolean) =>
    ticks.find((b) => Math.abs(b.center.x - 10 * (5 + x)) < 1e-5 && b.center.y > 180 === lower);

  expect(both.widthMm).toBeCloseTo(160.3);
  expect(at(25, false)?.height).toBeCloseTo(38);
  expect(at(25.4, true)?.height).toBeCloseTo(50);
  expect(at(150.3, true)?.height).toBeCloseTo(50);
  expect(at(150.3, false)?.height).toBeCloseTo(50);

  const centre = build('G51', { origin: 2, reading: 1 });
  const reversed = build('G51', { origin: 1 });

  expect(centre.cut).toHaveLength(2);
  expect(centre.engrave.some((d) => compound(d).bounds.center.x === 800)).toBe(true);
  expect(reversed.engrave).not.toEqual(build('G51').engrave);
  expect(build('G51', { length: 300 }).widthMm).toBe(310);
  expect(form('G51', { reading: 1, system: 2, width: 26, windowHeight: 10 }).issue?.key).toBe('windowHeight');
});

test('turns the ruler including the opening and every graduation only when it fits upright', () => {
  const original = build('G51', { reading: 1 });
  const rotated = build('G51', { reading: 1 }, undefined, { height: 160, width: 100 });

  expect(rotated.widthMm).toBeCloseTo(36);
  expect(rotated.heightMm).toBeCloseTo(160);
  for (const key of ['cut', 'engrave'] as const) {
    expect(rotated[key]).toHaveLength(original[key].length);
    original[key].forEach((d, i) => {
      const before = compound(d).bounds;
      const after = compound(rotated[key][i]).bounds;

      expect(after.center.x).toBeCloseTo(360 - before.center.y);
      expect(after.center.y).toBeCloseTo(before.center.x);
      expect(after.height).toBeCloseTo(before.width);
    });
  }
  expect(build('G51', { reading: 1 }, undefined, { height: 150, width: 100 })).toEqual(original);
  expect(build('G51', { reading: 1 }, undefined, { height: 200, width: 160 })).toEqual(original);
});

test('only suggests a stand for a frame with known stack thickness, preserving 0.05 mm stock steps', () => {
  const draft = defaultForm(projects.find((p) => p.id === 'G15')!);

  expect(frameStand()).toBeUndefined();
  expect(frameStand(draft)).toBeUndefined();
  draft.dimensions.layout = '1';
  expect(frameStand(draft)).toBeUndefined();
  Object.assign(draft.dimensions, { back: '2', stock: '3,05' });

  const imported = frameStand(draft)!;

  expect(imported.dimensions).toEqual({ height: '102', mode: '3', phone: '9.15', width: '72' });
  expect(form('G17', imported.dimensions).invalid.size).toBe(0);
  Object.assign(draft.dimensions, { paper: '2', printHeight: '400', printWidth: '300' });
  expect(frameStand(draft)!.dimensions).toMatchObject({ height: '135', width: '150' });
});

test('the two-piece slot uses measured fit once and the house has two reduced-depth sides', () => {
  const stand = build('G17', { angle: 65, fit: 0.15, mode: 1, stock: 3 });

  expect(compound(stand.cut[0]).bounds.height).toBeCloseTo(31.5);
  expect(stand.parts).toHaveLength(2);

  const house = build('G52');
  const lamp = build('G52', { mode: 1 });

  expect(house.parts).toHaveLength(7);
  expect(house.cut.length + 1).toBe(lamp.cut.length);
  expect(compound(house.cut.at(-7)!).bounds.height).toBeCloseTo(900);
  expect(compound(house.cut.at(-5)!).bounds.width).toBeCloseTo(520);
});

const examples: Array<[ProjectId, Record<string, number>, number]> = [
  ['G08', {}, 2],
  ['G15', { back: 1, layout: 1 }, 2],
  ['G15', { back: 2, layout: 1, separate: 1 }, 3],
  ['G17', {}, 3],
  ['G17', { mode: 1 }, 2],
  ['G17', { angle: 52, mode: 2, stock: 4 }, 2],
  ['G17', { angle: 73, mode: 3, stock: 6 }, 2],
  ['G17', { fit: 0.15, mode: 1 }, 2],
  ['G17', { fit: 0.15, mode: 2 }, 2],
  ['G17', { fit: 0.15, mode: 3 }, 2],
  ['G52', {}, 7],
  ['G52', { door: 1, mode: 1, windows: 2 }, 7],
];

test.each(examples)(
  '%s builds one solid per part with no intersections in the default pose (%o)',
  (id, patch, count) => {
    const plan = build(id, patch);
    const pieces = previewParts(plan);

    expect(pieces).toHaveLength(count);
    expect(recipeSheets({ ...plan, font: null }).flat()).toHaveLength(plan.cut.length);

    const library = new Map(pieces.map((p) => [p.id, p]));
    const instances = pieces.map((p) => ({ ...p.kit!.pose, anchors: [], id: p.id, partId: p.id }));
    const input = collisionInput({ id, instances, joints: [], name: id }, library);

    expect(detectCollisions(input)).toEqual([]);
  },
);

test.each([
  [0, 150],
  [1, 0.1],
])('preserves a major graduation close to a fractional endpoint from origin %i', (origin, position) => {
  const marks = build('G51', { length: 150.1, origin, system: 0 }).engrave.map((d) => compound(d).bounds);
  const adjacent = marks.filter(
    (b) => Math.abs(b.width - 1.6) < 1e-6 && Math.abs(b.center.x - 10 * (5 + position)) < 2,
  );

  expect(adjacent).toHaveLength(1);
  expect(adjacent[0].center.x).toBeCloseTo(10 * (5 + position));
  expect(adjacent[0].height).toBeCloseTo(50);
});
