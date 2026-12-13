import paper from 'paper';

import { SCENE_PER_MM } from '../../dialogs/RecipeGenerator/constants';

import { buildStack, defaults } from './build';
import type { Settings } from './build';
import type { Raster } from './contours';
import { animalFrame, frameLayout, framePath } from './frames';
import { scene } from './scenes';

const path = (pathData: string) => new paper.Path({ insert: false, pathData });
const sheets = (art: Raster, values: Partial<Settings>) => {
  const stack = buildStack(art, { ...defaults, ...values }, 'Sheet');

  if (typeof stack === 'string') throw new Error(stack);

  return stack;
};

const square = (tone: (x: number, y: number) => number): Raster => ({
  adaptive: true,
  height: 240,
  pixels: Uint8Array.from({ length: 240 * 240 }, (_, i) => tone(i % 240, Math.floor(i / 240))),
  width: 240,
});

beforeAll(() => paper.setup(document.createElement('canvas')));

describe.each(['eagle', 'bear', 'rounded'] as const)('%s cut frame', (frame) => {
  const rim = animalFrame(frame) ? 4 : 8;

  test.each([
    ['alpine', [2, 5]],
    ['coast', [3, 6]],
    ['village', [4]],
  ] as const)('keeps %s supported across sheet counts', (id, counts) => {
    const art = scene(id);

    for (const layers of counts) {
      const stack = sheets(art, { frame, layers, rim });
      const { cut, pages, parts } = stack;
      const backing = pages[0].map((i) => cut[i]);

      expect(pages).toHaveLength(layers);
      expect(new Set(pages.map((page) => page.map((i) => cut[i]).join(' '))).size).toBe(layers);
      expect(stack.bridges).toBe(0);
      expect(backing).toHaveLength(animalFrame(frame) ? 1 : 3);
      expect(cut.every((d) => /^M[^MZ]+Z$/.test(d))).toBe(true);
      parts.forEach(({ cuts, name, position, thickness }, i) => {
        expect(cuts).toEqual(pages[i]);
        expect(name).toBe(`Sheet ${i + 1}/${layers}`);
        expect(position).toEqual([0, 0, (i + 0.5) * thickness]);
        expect(cuts.slice(-backing.length).map((k) => cut[k])).toEqual(backing);
      });
    }
  });

  test('cuts a single outer loop with supported, disjoint openings and a continuous rim', () => {
    const { cut, heightMm, pages, widthMm } = sheets(scene('village'), { frame, layers: 6, rim });
    const outline = path(cut[pages[0].at(-1)!]);

    expect(outline.closed).toBe(true);
    expect(outline.getIntersections(outline)).toHaveLength(0);
    expect(outline.bounds.width).toBeCloseTo(widthMm * SCENE_PER_MM);
    expect(outline.bounds.height).toBeCloseTo(heightMm * SCENE_PER_MM);
    for (const page of pages.slice(1)) {
      const holes = page.slice(0, -pages[0].length).map((i) => path(cut[i]));

      expect(holes.length).toBeGreaterThan(0);
      for (const hole of holes) {
        expect(hole.closed).toBe(true);
        expect(hole.getIntersections(hole)).toHaveLength(0);
        expect(outline.intersects(hole)).toBe(false);
        expect(outline.contains(hole.firstSegment.point)).toBe(true);
        expect(holes.some((p) => p !== hole && (p.intersects(hole) || p.contains(hole.firstSegment.point)))).toBe(
          false,
        );

        let minimum = Infinity;

        for (let i = 0; i < 24; i++) {
          const point = hole.getPointAt((hole.length * i) / 24);

          minimum = Math.min(minimum, point.getDistance(outline.getNearestPoint(point)));
        }
        expect(minimum).toBeGreaterThanOrEqual(rim * SCENE_PER_MM - 0.01);
      }
    }
  });

  test('keeps six tones in a square poster and bridges a floating focal shape to the actual frame', () => {
    const poster = square((_, y) => 255 - 51 * Math.floor(y / 40));
    const original = poster.pixels.slice();
    const stack = sheets(poster, { frame, layers: 6, rim });

    expect(stack.pages).toHaveLength(6);
    expect(stack.heightMm).toBeCloseTo(stack.widthMm * (animalFrame(frame) ? 2 / 3 : 1));
    expect(poster.pixels.every((v, i) => v === original[i])).toBe(true);

    const subject = square((x, y) => (x > 95 && x < 145 && y > 90 && y < 150 ? 0 : 255));
    const single = sheets(subject, { frame, rim });

    expect(single.bridges).toBe(1);
    expect(single.pages).toHaveLength(2);
    expect(single.pages[1]).toHaveLength(single.pages[0].length + 1);
    expect(buildStack(subject, { ...defaults, discard: true, frame, rim }, '')).toBe('flat');
  });
});

describe.each(['bear', 'eagle'] as const)('Placement inside a %s outline', (frame) => {
  test('uses more than a repeated edge pixel in the extended sides of a square poster', () => {
    const art = square((x) => x);
    const frameImage = frameLayout(art, { ...defaults, frame }).place({
      field: art.pixels,
      pixels: art.pixels.map((x) => Number(x < 128)),
    });

    expect(new Set(frameImage.field!.slice(195, 238)).size).toBeGreaterThan(6);
  });

  test('moves the subject by a fraction of the finished width and height without resizing the frame', () => {
    const art = square((x, y) => Number(Math.abs(x - 120) < 35 && Math.abs(y - 120) < 35));
    const center = frameLayout(art, { ...defaults, frame });
    const moved = frameLayout(art, { ...defaults, frame, panX: 10, panY: -10 });
    const larger = frameLayout(art, { ...defaults, frame, zoom: 140 });
    const pixels = center.place(art).pixels;
    const translated = moved.place(art).pixels;

    expect(moved.opening!.every((v, i) => v === center.opening![i])).toBe(true);
    expect(translated.indexOf(1) - pixels.indexOf(1)).toBe(24 - 16 * 240);
    expect(larger.place(art).pixels.filter(Boolean).length).toBeGreaterThan(pixels.filter(Boolean).length * 1.8);
    expect(buildStack(art, { ...defaults, frame, panY: -21 }, '')).toBe('size');
    expect(buildStack(art, { ...defaults, frame, panX: 21 }, '')).toBe('size');
    expect(buildStack(art, { ...defaults, frame, zoom: 69 }, '')).toBe('size');
    expect(buildStack(art, { ...defaults, frame, zoom: 141 }, '')).toBe('size');
  });
});

describe('Rounded corners', () => {
  test.each([4, 8, 20, 300])('keeps both pins centered in a 6 mm rim at radius %i', (radius) => {
    const { cut, pages } = sheets(scene('alpine'), { frame: 'rounded', radius, rim: 6 });
    const outline = path(cut[2]);

    expect(outline.getIntersections(outline)).toHaveLength(0);
    for (const pin of [path(cut[0]), path(cut[1])]) {
      const { center, width } = pin.bounds;

      expect(outline.contains(center)).toBe(true);
      expect(center.getDistance(outline.getNearestPoint(center)) - width / 2).toBeCloseTo(1.5 * SCENE_PER_MM);
      for (const page of pages.slice(1)) {
        for (const i of page.slice(0, -3)) {
          const opening = path(cut[i]);

          expect(opening.contains(center)).toBe(false);
          expect(center.getDistance(opening.getNearestPoint(center)) - width / 2).toBeGreaterThanOrEqual(
            1.5 * SCENE_PER_MM - 0.01,
          );
        }
      }
    }
  });

  test('caps oversized corners at a true circle without duplicate vertices', () => {
    const circle = path(framePath('rounded', 120, 120, 300));

    expect(circle.closed).toBe(true);
    expect(circle.getIntersections(circle)).toHaveLength(0);
    expect(circle.segments).toHaveLength(4);
    expect(circle.bounds.width).toBeCloseTo(120);
  });
});

test('keeps the top of a tall generated lighthouse clear of the upper bear rim', () => {
  const art = square((x, y) => (x > 172 && x < 194 && y > 21 && y < 155 ? 12 : 255));
  const plane = { pixels: art.pixels.map((v) => Number(v < 128)) };
  const form = { ...defaults, frame: 'bear' as const, rim: 4 };
  const manual = frameLayout(art, form);
  const poster = frameLayout({ ...art, poster: true }, form);
  const clipped = manual.place(plane).pixels.indexOf(1);
  const placed = poster.place(plane).pixels.indexOf(1);

  expect(manual.opening![clipped]).toBeLessThan(128);
  expect(poster.opening![placed - 2 * 240]).toBeGreaterThan(128);
  expect(poster.opening).toEqual(manual.opening);
});
