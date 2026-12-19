import paper from 'paper';

import type { CoasterShape, Flourish } from '../types';

import { buildCoasterGeometry } from './buildCoaster';
import { buildNameplateGeometry } from './buildNameplate';
import { compound } from './geometry';
import { clearDiameterMm } from './ornaments';

const styles: Flourish[] = ['laurel', 'fleur', 'spark', 'deco', 'wave', 'alpine'];
const shapes: CoasterShape[] = ['circle', 'rounded-square', 'scallop', 'hexagon', 'octagon', 'shield'];
const square = 'M0 0 H100 V100 H0 Z';

beforeAll(() => paper.setup(document.createElement('canvas')));

describe('ornament clearance', () => {
  test('the scenery on a 90 mm hexagon clears a centred 60 mm cup and sparse mode keeps the skyline', () => {
    for (const sparse of [true, false]) {
      const result = buildCoasterGeometry(
        {
          font: null,
          frame: 'line',
          motif: 'none',
          shape: 'hexagon',
          sizeMm: 90,
          text: '',
          trim: { accent: 'alpine', sparse },
        },
        null,
      );

      if (!result.ok) throw new Error(JSON.stringify(result.issues));

      const { engrave, rimCount } = result.build;

      expect(rimCount).toBe(2);
      expect(clearDiameterMm(engrave, 900)).toBeGreaterThan(60);
      expect(compound(engrave[1]).bounds.bottom > 450).toBe(!sparse);
    }
  });

  test('the pendant matches the requested width and height of the lily', () => {
    const result = buildNameplateGeometry(
      {
        font: null,
        frame: 'double',
        heightMm: 40,
        holes: 'pair',
        text: 'A',
        trim: { accent: 'fleur', depth: 5.5, span: 64 },
        widthMm: 120,
      },
      square,
    );

    if (!result.ok) throw new Error(JSON.stringify(result.issues));

    const [top, bottom] = result.build.engrave.slice(-2).map(compound);

    expect(top.bounds.width).toBeCloseTo(640);
    expect(top.bounds.height).toBeCloseTo(55);
    expect(bottom.bounds.height).toBeCloseTo(top.bounds.height);
    expect(bottom.bounds.bottom).toBeCloseTo(400 - top.bounds.top);
  });

  test.each(styles)('%s respects the cut, motif and border on each coaster', (accent) => {
    for (const shape of shapes) {
      for (const sizeMm of [40, 90, 150]) {
        const result = buildCoasterGeometry(
          {
            font: null,
            frame: 'double',
            leftIcon: 'square',
            motif: 'none',
            shape,
            sizeMm,
            text: '',
            trim: { accent, depth: 8, inset: 3.5, weight: 0.7 },
          },
          null,
          { square },
        );

        if (!result.ok) throw new Error(JSON.stringify(result.issues));

        const { cut, engrave } = result.build;
        const [art, outer, inner, decoration] = engrave.map(compound);
        const outline = compound(cut[0]);

        expect(cut).toHaveLength(1);
        expect(decoration.children.length).toBeGreaterThan(0);
        expect(decoration.getIntersections().filter((hit) => hit.path !== hit.intersection.path)).toHaveLength(0);
        expect(decoration.children.every((item) => (item as paper.Path).closed)).toBe(true);
        for (const part of [art, outer, inner, outline]) {
          if (decoration.intersects(part)) {
            throw new Error(`${shape} ${sizeMm} ${accent} intersects ${[art, outer, inner, outline].indexOf(part)}`);
          }
        }
      }
    }
  });

  test.each(styles)('%s clears the mounting holes and keeps native text for small and tall plates', (accent) => {
    for (const [widthMm, heightMm] of [
      [60, 20],
      [60, 80],
      [200, 20],
      [120, 40],
    ]) {
      for (const position of ['top', 'both', 'bottom'] as const) {
        const result = buildNameplateGeometry(
          {
            font: null,
            frame: 'double',
            heightMm,
            holes: 'pair',
            leftIcon: 'a',
            rightIcon: 'a',
            text: 'A',
            trim: { accent, depth: 8, inset: 3.5, position, weight: 0.7 },
            widthMm,
          },
          { d: square, em: 100, text: 'A' },
          { a: square },
        );

        if (!result.ok) throw new Error(JSON.stringify(result.issues));

        const { cut, engrave, labels } = result.build;

        expect(cut).toHaveLength(3);
        expect(engrave).toHaveLength(position === 'both' ? 7 : 6);
        expect(labels?.[0].text).toBe('A');

        const marks = engrave.map(compound);

        for (const [i, item] of marks.entries()) {
          for (const other of [...cut.map(compound), ...marks.slice(0, i)]) {
            if (item.intersects(other)) {
              throw new Error(
                `${widthMm} × ${heightMm} ${position} ${accent} path ${i} overlaps path ${marks.indexOf(other)}`,
              );
            }
          }
        }
      }
    }
  });
});
