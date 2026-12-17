import { SVGPathData } from 'svg-pathdata';

import type { Piece } from '../types';

import { detect } from './detect';
import { changeThickness, dimensions, inner, layout, slots, valid } from './geometry';

// 120 × 70 art.js tray, 5 mm margins, 12 mm joints at 28% and 72%.
const base =
  'M0 0H120V70H0Z' +
  'M29.8 5h12v3h-12ZM29.8 62h12v3h-12ZM78.2 5h12v3h-12ZM78.2 62h12v3h-12Z' +
  'M5 17.12h3v12h-3ZM112 17.12h3v12h-3ZM5 40.88h3v12h-3ZM112 40.88h3v12h-3Z';
const front = 'M0 0H110V39H85.2v3h-12v-3H36.8v3h-12v-3H0Z';
const side = 'M0 0H54V39H44.88v3h-12v-3H21.12v3h-12v-3H0Z';

const pieces = (paths = [side, front, base, side, front]): Piece[] =>
  paths.map((d, i) => ({
    d,
    height: 0,
    id: 'id' + i,
    layer: 'cut',
    selected: false,
    width: 0,
    x: 0,
    y: 0,
  }));

describe('tray reconstruction', () => {
  it('matches walls, slots and source IDs independently of input order', () => {
    const { ids, tray } = detect(pieces())!;

    expect(ids).toEqual(['id2', 'id1', 'id4', 'id0', 'id3']);
    expect(tray).toMatchObject({ depth: 70, height: 42, length: 12, rimX: 5, rimY: 5, thickness: 3, width: 120 });
    expect(inner(tray)).toBe(104);
  });

  it('accepts separately drawn holes, explicit closing segments and rotated pieces', () => {
    const parts = pieces([...base.split(/(?=M)/), front, side, front, side]);

    parts.forEach((p, i) => {
      p.d =
        new SVGPathData(p.d)
          .toAbs()
          .normalizeHVZ()
          .rotate(((i < 9 ? 1 : i) * Math.PI) / 2)
          .translate(100, 50)
          .round(1000)
          .encode() + 'Z';
    });

    expect(detect(parts)?.tray.width).toBe(120);
  });

  it.each([
    [base.replace('29.8', '30.8'), front, front, side, side],
    [base.replaceAll('h12v3', 'h12v3.15'), front, front, side, side],
    [base, front, front, side],
    [base, front, front, side, side, base],
    [base, front, front, side, side.replace('21.12', '22')],
    [base, front, front, side, side.slice(0, -1)],
    [base, front, front, side, side.replace('H54', 'Q0 0 54 0')],
    [base, front, front, side, side.replace('V39', 'V38')],
  ])('rejects unsupported set %#', (...paths: string[]) => {
    expect(detect(pieces(paths))).toBeNull();
  });

  it('rejects ambiguous wall pairs even if their outlines match the holes', () => {
    const tray = detect(pieces())!.tray;
    const ambiguous = layout({ ...tray, depth: 126 });

    expect(detect(pieces(ambiguous.panels.map(({ d }) => d)))).toBeNull();
  });

  it('updates tab depth, side length, inner/outer widths and clears stale trial clearance', () => {
    const tray = { ...detect(pieces())!.tray, slot: 3.1 };
    const outside = changeThickness(tray, 4, false);
    const inside = changeThickness(tray, 4, true);

    expect(inner(outside)).toBe(102);
    expect(inside.width).toBe(122);
    expect(inner(inside)).toBe(104);
    expect(inside.slot).toBe(4);
    expect(dimensions(inside)).toEqual({ frontWidth: 112, sideWidth: 52 });

    const output = layout(inside);

    expect(output.width).toBe(185);
    expect(output.height).toBe(170);
    expect(detect(pieces(output.panels.map(({ d }) => d)))?.tray).toMatchObject({ thickness: 4, width: 122 });
  });

  it('applies trial clearance only to all eight holes and guards invalid joints', () => {
    const tray = detect(pieces())!.tray;
    const changed = { ...tray, slot: 3.1 };

    expect(layout(changed).panels.slice(1)).toEqual(layout(tray).panels.slice(1));
    slots(changed).forEach(([[x, y], , [r, b]]) => expect(Math.min(r - x, b - y)).toBeCloseTo(3.1));
    expect(valid({ ...tray, height: 3 })).toBe(false);
    expect(valid({ ...tray, width: 26 })).toBe(false);
    expect(valid({ ...tray, rimX: 2, slot: 11 })).toBe(false);
  });
});
