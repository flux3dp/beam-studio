import { readFileSync } from 'fs';
import { resolve } from 'path';

import type { Font } from 'fontkit';
import { create } from 'fontkit';
import paper from 'paper';

import { detectCollisions } from '../../../beambox/PathPreview/AssemblyLab/collision';
import { collisionInput } from '../../../beambox/PathPreview/AssemblyLab/kinematics';
import { compound } from '../../../dialogs/RecipeGenerator/builders/geometry';
import { outlineText } from '../../../dialogs/RecipeGenerator/builders/text';
import { previewParts } from '../assemblyPreview';
import type { ProjectId } from '../types';

import { builders } from './builders';
import { projects } from './catalog';

jest.mock('../../../beambox/PathPreview/AssemblyLab/view', () => ({ createView: jest.fn() }));

const font = create(
  readFileSync(resolve(__dirname, '../../../../../assets/assets/fonts/Montserrat-Medium.ttf')),
) as Font;

const build = (id: ProjectId, patch: Record<string, number> = {}, inscription?: string) => {
  const { fields, text } = projects.find((project) => project.id === id)!;
  const values = { ...Object.fromEntries(fields.map((field) => [field.key, field.initial])), ...patch };

  return builders[id]!({
    lines: text ? [inscription ?? text.initial] : [],
    outline: (value) => outlineText(font, value),
    values,
  });
};

const path = (pathData: string) => new paper.Path({ insert: false, pathData });

describe('Learning and desk geometry', () => {
  beforeAll(() => paper.setup(document.createElement('canvas')));

  const variations: Partial<Record<ProjectId, Record<string, number>>> = {
    G41: { diameter: 70, pieces: 12 },
    G42: { columns: 2, hole: 3, margin: 4, pitch: 6, rows: 3 },
    G43: { pairs: 10, radius: 12.5, side: 25 },
    G44: { height: 9, rods: 15, unit: 10 },
    G45: { height: 85, hole: 10, inset: 18, pitch: 13, width: 65 },
    G46: { height: 120, reach: 8, tabs: 8 },
    G47: { rim: 10, span: 92, thumb: 32 },
    G48: { length: 65, slot: 8, waist: 16, width: 32 },
    G49: { diameter: 130, hole: 6 },
    G50: { hole: 10, length: 80, width: 18 },
  };

  test.each(
    projects.flatMap(({ id }) => [
      { id, variant: false },
      { id, variant: true },
    ]),
  )('$id closes all cuts and keeps ink on material, variant $variant', ({ id, variant }) => {
    const result = build(id, variant ? variations[id] : undefined)!;
    const cuts = result.cut.map(path);
    const marks = result.engrave.map(compound);

    if (!variant) {
      expect(result.widthMm).toBeLessThanOrEqual(300);
      expect(result.heightMm).toBeLessThanOrEqual(210);
    } else {
      expect(result.cut).not.toEqual(build(id)!.cut);
    }

    expect(Math.min(...cuts.map((p) => p.bounds.left))).toBeCloseTo(0);
    expect(Math.min(...cuts.map((p) => p.bounds.top))).toBeCloseTo(0);
    expect(Math.max(...cuts.map((p) => p.bounds.right))).toBeCloseTo(result.widthMm * 10);
    expect(Math.max(...cuts.map((p) => p.bounds.bottom))).toBeCloseTo(result.heightMm * 10);
    cuts.forEach((cut, i) => {
      expect(cut.closed).toBe(true);
      expect(Math.abs(cut.area)).toBeGreaterThan(1);
      expect(cut.getIntersections(cut)).toHaveLength(0);
      expect(cuts.slice(i + 1).some((other) => cut.intersects(other))).toBe(false);
    });
    marks.forEach((mark, i) => {
      expect(mark.closed).toBe(true);
      expect(cuts.some((cut) => mark.intersects(cut))).toBe(false);
      expect(cuts.filter((cut) => cut.contains(mark.bounds.center))).toHaveLength(1);
      expect(marks.slice(i + 1).some((other) => mark.bounds.intersects(other.bounds) && mark.intersects(other))).toBe(
        false,
      );
    });
    expect(paper.project.activeLayer.children).toHaveLength(0);
  });

  test.each([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('the %i sectors reassemble into a whole disc', (pieces) => {
    const result = build('G41', { pieces })!;
    const cuts = result.cut.map(path);
    const sectors = previewParts(result);
    const instances = sectors.map((p) => ({ ...p.kit!.pose, anchors: [], id: p.id, partId: p.id }));
    const input = collisionInput(
      { id: 'pie', instances, joints: [], name: 'pie' },
      new Map(sectors.map((p) => [p.id, p])),
    );

    expect(detectCollisions(input)).toEqual([]);
    for (const [i, cut] of cuts.entries()) {
      const center = cut.bounds.center.subtract(cut.firstSegment.point);
      const [x, y] = instances[i].position;

      expect(Math.hypot(x - center.x / 10, y + center.y / 10)).toBeLessThan(0.12);
    }

    expect(cuts).toHaveLength(pieces);
    for (const cut of cuts) expect((Math.abs(cut.area) * pieces) / (Math.PI * 600 ** 2)).toBeCloseTo(1, 3);
  });

  test('peg holes respect the specified margin on every side', () => {
    const cuts = build('G42', { columns: 3, margin: 8, rows: 4 })!.cut.map(path);
    const board = cuts.pop()!;

    expect(cuts).toHaveLength(12);
    expect(cuts[0].bounds.left).toBeCloseTo(80);
    expect(cuts[0].bounds.top).toBeCloseTo(80);
    expect(board.bounds.bottom - cuts[11].bounds.bottom).toBeCloseTo(80);
    expect(board.bounds.right - cuts[11].bounds.right).toBeCloseTo(80);
    expect(build('G42', { hole: 5, pitch: 6 })).toBeNull();
  });

  test('the ten different silhouettes occur exactly twice', () => {
    const icons = build('G43', { pairs: 10 })!.engrave.map(path);
    const areas = icons.map((icon) => Math.round(Math.abs(icon.area)));

    expect(new Set(areas).size).toBe(10);
    expect(areas.slice(0, 10)).toEqual(areas.slice(10));
    for (const icon of icons) expect(icon.getIntersections(icon).length).toBe(0);
    expect(build('G43', { radius: 18, side: 25 })).toBeNull();
  });

  test('pairs matching tiles and aligns the left edges of the rods', () => {
    const memory = build('G43', { pairs: 7 })!;
    const tiles = previewParts(memory);

    for (let i = 0; i < 7; i++) {
      const [x, y] = tiles[i].kit!.pose.position;
      const [otherX, otherY] = tiles[i + 7].kit!.pose.position;

      expect(otherY).toBe(y);
      expect(otherX - x).toBeGreaterThan(tiles[i].width);
    }
    for (const rod of previewParts(build('G44', { rods: 7, unit: 13 })!)) {
      expect(rod.kit!.pose.position[0]).toBeCloseTo(rod.width / 2);
    }
  });

  test('the rods increase by exactly one unit each', () => {
    const cuts = build('G44', { rods: 4, unit: 13 })!.cut.map(path);

    expect(cuts.map((cut) => cut.bounds.width)).toEqual([130, 260, 390, 520]);
  });

  test('the front and back share mirrored hole positions', () => {
    const result = build('G45', { holes: 4 })!;
    const [front, back] = previewParts(result);
    const cuts = result.cut.map(path);

    expect(front.sheets[0].contours).toHaveLength(5);
    expect(back.sheets[0].contours).toHaveLength(5);
    expect(back.kit!.pose.rotation).toEqual([0, 1, 0, 0]);
    expect(front.kit!.pose.position[2] - back.kit!.pose.position[2]).toBe(front.depth);

    expect(cuts).toHaveLength(10);
    for (let i = 0; i < 8; i += 2) {
      expect(cuts[i].position.x + cuts[i + 1].position.x).toBeCloseTo(cuts[9].bounds.right);
      expect(cuts[i].position.y).toBeCloseTo(cuts[i + 1].position.y);
    }
    expect(build('G45', { holes: 30 })).toBeNull();
    expect(build('G45', { hole: 8, inset: 4 })).toBeNull();
  });

  test('divider tabs step down by one interval, even across rows', () => {
    const result = build('G46', { height: 108, tabs: 5 })!;
    const cuts = result.cut.map(path);

    expect(previewParts(result).map((p) => p.kit!.pose.position[2])).toEqual([2.25, 1.75, 1.25, 0.75, 0.25]);

    cuts.forEach((cut, i) => {
      const tab = cut.segments.find((s) => s.point.x === cut.bounds.right)!;

      expect(tab.point.y - cut.bounds.top).toBeCloseTo(80 + i * 200);
    });
    expect(build('G46', { height: 65, tabs: 8 })).toBeNull();
  });

  test('thumb opening is centered, with room for two wings', () => {
    const [hole, body] = build('G47', { thumb: 26 })!.cut.map(path);

    expect(hole.bounds.width).toBeCloseTo(260);
    expect(hole.position.getDistance(body.position)).toBeCloseTo(0);
    expect(build('G47', { rim: 10, span: 80, thumb: 32 })).toBeNull();
  });

  test('opposing slots open to the full cord thickness', () => {
    const [body] = build('G48', { slot: 5 })!.cut.map(path);

    for (const x of [60, 860]) {
      expect(body.contains(new paper.Point(x, 186))).toBe(false);
      expect(body.contains(new paper.Point(x, 236))).toBe(true);
    }
    expect(build('G48', { waist: 38 })).toBeNull();
  });

  test('the 181 ticks advance one degree around the center hole', () => {
    const result = build('G49')!;
    const center = path(result.cut[0]).position;
    const ticks = result.engrave.map(compound).filter((mark) => mark.position.getDistance(center) > 730);

    expect(ticks).toHaveLength(181);
    ticks.forEach((tick, i) => expect(Math.abs(tick.position.subtract(center).angle)).toBeCloseTo(i));
  });

  test('the bookmark rejects lettering too small to engrave', () => {
    expect(build('G50', { length: 80 }, 'W'.repeat(48))).toBeNull();
    expect(build('G50', { length: 80 }, 'Ivy')).not.toBeNull();
  });
});
