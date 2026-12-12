import { readFileSync } from 'fs';
import { resolve } from 'path';

import type { Font } from 'fontkit';
import { create } from 'fontkit';
import paper from 'paper';

import { detectCollisions } from '../../../beambox/PathPreview/AssemblyLab/collision';
import { collisionInput } from '../../../beambox/PathPreview/AssemblyLab/kinematics';
import { compound, withPaperProject } from '../../../dialogs/RecipeGenerator/builders/geometry';
import { outlineText } from '../../../dialogs/RecipeGenerator/builders/text';
import { previewParts } from '../assemblyPreview';
import type { ProjectId } from '../types';

import { builders } from './builders';
import { projects } from './catalog';

jest.mock('../../../beambox/PathPreview/AssemblyLab/view', () => ({ createView: jest.fn() }));

const font = create(
  readFileSync(resolve(__dirname, '../../../../../assets/assets/fonts/Montserrat-Medium.ttf')),
) as Font;
const build = (id: ProjectId, text?: string, patch: Record<string, number> = {}) => {
  const project = projects.find((p) => p.id === id)!;
  const values = { ...Object.fromEntries(project.fields.map((f) => [f.key, f.initial])), ...patch };
  const lines = (text ?? project.text!.initial).split('\n').filter(Boolean);

  return withPaperProject(() => builders[id]!({ lines, outline: (s) => outlineText(font, s), values }));
};

beforeAll(() => paper.setup(document.createElement('canvas')));

test.each(projects)('$id matches its actual cut bounds', ({ id }) => {
  const plan = build(id)!;
  const bounds = plan.cut.map((d) => compound(d).bounds).reduce((a, b) => a.unite(b));

  expect(bounds.left).toBeCloseTo(0);
  expect(bounds.top).toBeCloseTo(0);
  expect(bounds.width).toBeCloseTo(plan.widthMm * 10);
  expect(bounds.height).toBeCloseTo(plan.heightMm * 10);
  expect(plan.widthMm).toBeLessThanOrEqual(300);
  expect(plan.heightMm).toBeLessThanOrEqual(200);
  for (const d of plan.engrave) expect(bounds.contains(compound(d).bounds)).toBe(true);
});

test.each([
  'Ivy',
  'ivy',
  'Navy',
  'Ivy Rose',
  'Luna',
  'iii',
  'Bijou',
  'Zoë',
  'Élodie',
  'Mia & Leo',
  'Happy',
  'Öö',
  'Lily',
  'Boo',
  'ji',
  'O’Neil',
  'A B',
])('%s is cut as one piece with counters first', (text) => {
  const { cut, widthMm } = build('G01', text)!;
  const paths = cut.map((d) => new paper.Path(d));
  const body = paths.pop()!;

  expect(widthMm).toBeCloseTo(150);
  expect(body.clockwise).toBe(true);
  expect(body.closed).toBe(true);
  expect(body.getCrossings(body)).toHaveLength(0);
  for (const hole of paths) {
    expect(hole.clockwise).toBe(false);
    expect(body.contains(hole.interiorPoint)).toBe(true);
  }
});

test('retains counters, and declines a tiny inscription or a remote floating mark', () => {
  expect(build('G01', 'Boo')!.cut).toHaveLength(5);
  expect(build('G01', 'W'.repeat(20), { width: 45 })).toBeNull();
  expect(
    withPaperProject(() =>
      builders.G01!({
        lines: ['a'],
        outline: () => 'M0 -700h40v40h-40Z M780 -100h100v100h-100Z',
        values: { spine: 5, width: 150 },
      }),
    ),
  ).toBeNull();
});

test('an odd last row is centered, and additional names lengthen the hanging sign', () => {
  const sign = build('G02', 'The Lees\nAlex\nSam\nJo')!;
  const short = build('G02', 'The Lees\nAlex\nSam')!;

  expect(sign.heightMm).toBeGreaterThan(short.heightMm);
  expect(compound(sign.engrave.at(-1)!).bounds.center.x).toBeCloseTo(sign.widthMm * 5);
  expect(sign.cut).toHaveLength(3);
  expect(build('G02', 'The Lees')).toBeNull();
});

test('each place card fits its guest, wrapping to the requested column count', () => {
  const cards = build('G03', 'Li\nAlexandria\nSam')!;
  const [short, long, last] = cards.cut.map((d) => compound(d).bounds);

  expect(long.width).toBeGreaterThan(short.width);
  expect(long.left).toBeGreaterThan(short.right);
  expect(last.left).toBeCloseTo(short.left);
  expect(last.top).toBeGreaterThan(short.bottom);
  expect(cards.engrave).toHaveLength(6);
  expect(build('G03', 'W'.repeat(40))).toBeNull();
});

test('the tray fits a tile with clearance on both sides plus a finger notch', () => {
  const puzzle = build('G05', 'e\u0301 A', { gap: 0.5 })!;
  const [socket, tile, , , frame, backing] = puzzle.cut.map((d) => compound(d).bounds);

  expect(puzzle.cut).toHaveLength(6);
  expect(socket.width - tile.width).toBeCloseTo(10);
  expect(socket.height - tile.height).toBeCloseTo(70);
  expect(frame.contains(socket)).toBe(true);
  expect(frame.size.equals(backing.size)).toBe(true);
  expect(backing.top).toBeGreaterThan(frame.bottom);
  expect(tile.top).toBeGreaterThan(backing.bottom);
});

test('each grapheme sits inside its own opening on top of the backing, clear of the finger notch', () => {
  const puzzle = build('G05', 'e\u0301 A A', { gap: 0.5, stock: 3.5, tile: 30 })!;
  const [back, frame, ...tiles] = puzzle.parts!;

  expect(back).toMatchObject({ cuts: [7], position: [0, 0, 1.75] });
  expect(frame).toMatchObject({ cuts: [0, 2, 4, 6], position: [0, 0, 5.25] });
  expect(tiles.map((tile) => tile.cuts)).toEqual([[1], [3], [5]]);
  expect(tiles.map((tile) => tile.position)).toEqual([
    [-36, -2, 5.25],
    [0, -2, 5.25],
    [36, -2, 5.25],
  ]);
  expect(puzzle.parts!.every(({ thickness }) => thickness === 3.5)).toBe(true);
  expect(puzzle.cut).toEqual(build('G05', 'e\u0301 A A', { gap: 0.5, stock: 5, tile: 30 })!.cut);
});

test.each(['A', 'OLIVE', 'ABCDEFGHIJKLMN'])('fits the loose tiles of %s into the assembled tray', (text) => {
  const parts = previewParts(build('G05', text)!);
  const library = new Map(parts.map((p) => [p.id, p]));
  const instances = parts.map((p) => ({ ...p.kit!.pose, anchors: [], id: p.id, partId: p.id }));

  expect(parts).toHaveLength(text.length + 2);
  expect(parts[1].sheets[0].contours).toHaveLength(text.length + 1);
  expect(detectCollisions(collisionInput({ id: 'G05', instances, joints: [], name: text }, library))).toEqual([]);
});

test('the topper and pick share one continuous edge of the specified height', () => {
  const topper = build('G06', 'Happy', { diameter: 60, stem: 30 })!;
  const edge = compound(topper.cut[0]);

  expect(topper.cut).toHaveLength(1);
  expect(edge.children).toHaveLength(1);
  expect(topper.heightMm).toBeCloseTo(90);
  expect(topper.widthMm).toBeCloseTo(60);
  expect(edge.contains(new paper.Point(300, 610))).toBe(true);
});

test('the address clears both mounting holes even on the smallest plaque', () => {
  const plaque = build('G11', '1234\nCedar Lane', { height: 48, hole: 10, width: 90 })!;
  const [left, right] = plaque.cut.map((d) => compound(d).bounds);

  expect(left.width).toBeCloseTo(100);
  expect(right.width).toBeCloseTo(100);
  for (const path of plaque.engrave) {
    const bounds = compound(path).bounds;

    expect(bounds.left).toBeGreaterThan(left.right);
    expect(bounds.right).toBeLessThan(right.left);
  }
});
