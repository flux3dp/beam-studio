import paper from 'paper';
import { SVGPathData as SVG } from 'svg-pathdata';

import { closedContours, makeShapes } from '../../beambox/PathPreview/ObjectPreview/geometry';
import { SCENE_PER_MM } from '../../dialogs/RecipeGenerator/constants';

import { buildStack, defaults, type Settings } from './build';
import { frameLayout, framePath } from './frames';
import { makeOutline, sampleOutline } from './outline';
import { scene } from './scenes';

const path = (pathData: string) => new paper.Path({ insert: false, pathData });

beforeAll(() => paper.setup(document.createElement('canvas')));

describe('Custom perimeter selection', () => {
  test('keeps curve commands, measures their extrema and leaves the active canvas untouched', () => {
    const project = paper.project;
    const original = 'M-50 20q50-60 100 0c0 40-100 40-100 0';
    const outline = makeOutline(original)!;

    expect(paper.project).toBe(project);
    expect(outline).toMatchObject({ height: 60, omitted: false, width: 100 });
    expect(outline.d).toMatch(/^M0 30Q.+C.+Z$/);
    expect(path(outline.d).closed).toBe(true);
    expect(path(outline.d).area).toBeCloseTo(path(original).area);
  });

  test('retains the largest closed area, ignoring a wide stroke, a hole and detached islands', () => {
    const outline = makeOutline('M-100 9L500 90 M0 0h60v1h-60z m20 10v30h20v-30z m5 5h5v5h-5z')!;

    expect(outline).toMatchObject({ height: 30, omitted: true, width: 20 });
    expect(outline.d).toMatch(/^M0 0[^MZ]+Z$/);
    expect(path(outline.d).area).toBeCloseTo(-600);
  });

  test('removes coincident vertices without mistaking them for a crossing', () => {
    const outline = makeOutline('M0 0L10 0L10 0V10H0L0 0L0 0Z')!;
    const perimeter = path(outline.d);

    expect(perimeter.segments).toHaveLength(4);
    expect(perimeter.intersects(perimeter)).toBe(false);
  });

  test('keeps the exact rotation and aspect ratio of elliptical arcs', () => {
    const rotated = new SVG('M-36 0 A36 12 0 0 1 36 0 A36 12 0 0 1 -36 0Z')
      .rotate(Math.PI / 6)
      .translate(50, 30)
      .encode();
    const outline = makeOutline(rotated)!;
    const { minX, minY } = new SVG(outline.d).getBounds();

    expect(outline.d.match(/A/g)).toHaveLength(2);
    expect(outline.width).toBeCloseTo(Math.sqrt(3 * 36 ** 2 + 12 ** 2));
    expect(outline.height).toBeCloseTo(Math.sqrt(36 ** 2 + 3 * 12 ** 2));
    expect(minX).toBeCloseTo(0);
    expect(minY).toBeCloseTo(0);
  });

  test.each([
    '',
    'broken',
    'M0 0L0 18L20 18',
    'M0 0L30 0Z',
    'M0 0L20 15L0 20L30 0Z',
    'M0 0H61V10H0Z',
    'M0 0H10V61H0Z',
    'M0 0H1e309V50H0Z',
    'M0 0H1e8V1e8H0Z',
    'M0 0H1e-12V1e-12H0Z',
    'M0 0H50A1e-250 1e-250 0 0 0 60 60H0Z',
    'M0 0H50A1e-8 1e6 0 0 0 60 60H0Z',
  ])('rejects unusable geometry %s', (d) => {
    expect(makeOutline(d)).toBeNull();
  });

  test('limits parser input and command count', () => {
    expect(makeOutline('M0 0H1V1H0Z' + ' '.repeat(256_000))).toBeNull();
    expect(makeOutline('M0 0H1V1H0Z' + 'M0 0'.repeat(4096))).toBeNull();
  });

  test.each(['M0 0H10V60H0Z', 'M0 0H60V10H0Z', 'M0 0H17V31H0Z'])(
    'samples the inset on a bounded grid without stretching %s',
    (d) => {
      const outline = makeOutline(d)!;
      const { height, points, width } = sampleOutline(outline);

      expect(height / width).toBeCloseTo(outline.height / outline.width);
      expect(height * width).toBeLessThanOrEqual(240 ** 2 + 1e-6);
      expect(Math.max(width, height)).toBeLessThanOrEqual(384);
      expect(points).toHaveLength(4);
    },
  );
});

const settings = { ...defaults, frame: 'custom' as const, rim: 4 };
const bands = (width: number, height: number) => ({
  height,
  pixels: Uint8Array.from(
    { length: width * height },
    (_, i) => 255 - Math.floor((6 * Math.floor(i / width)) / height) * 51,
  ),
  width,
});
const square = makeOutline('M0 0H100V100H0Z')!;

test.each(['bear', 'eagle'] as const)('fills the center of a %s with a square poster without stretching', (frame) => {
  const art = bands(240, 240);
  const pixels = art.pixels.map((_, i) => Number(i % 240 >= 60 && i % 240 < 180 && i >= 60 * 240 && i < 180 * 240));
  const placed = frameLayout(art, { ...settings, frame }).place({ pixels });
  const rows = Array.from(
    { length: placed.height },
    (_, i) => placed.pixels.slice(i * placed.width, (i + 1) * placed.width).filter(Boolean).length,
  );
  const side = rows.filter(Boolean).length;

  expect(side).toBeGreaterThanOrEqual(75);
  expect(Math.abs(Math.max(...rows) - side)).toBeLessThanOrEqual(1);
});

describe('Custom cut sheets', () => {
  test.each([
    ['M0 0H60V10H0Z', 240, 40],
    ['M0 0H10V60H0Z', 40, 240],
    ['M0 0H17V31H0Z', 102, 186],
  ] as const)('keeps the true aspect ratio of %s for all six sheets', (d, width, height) => {
    const outline = makeOutline(d)!;
    const build = buildStack(bands(width, height), { ...settings, layers: 6, outline, width }, 'Panel');

    if (typeof build === 'string') throw new Error(build);

    expect(build.widthMm).toBe(width);
    expect(build.heightMm).toBeCloseTo(height);
    expect(build.pages).toHaveLength(6);
    expect(build.pages[0]).toHaveLength(1);
    expect(new Set(build.pages.map((page) => page.map((i) => build.cut[i]).join(' '))).size).toBe(6);
    expect(build.parts.map(({ cuts }) => cuts)).toEqual(build.pages);

    const { bounds } = path(build.cut[0]);

    expect(bounds.width).toBeCloseTo(width * SCENE_PER_MM);
    expect(bounds.height).toBeCloseTo(height * SCENE_PER_MM);
  });

  test.each([
    'M0 60A80 60 0 0 1 160 60A80 60 0 0 1 0 60ZM60 60H80V80H60Z',
    'M0 0H80L100 30L120 0H200V130H0Z',
    new SVG('M0 0H110V80H0Z')
      .normalizeHVZ(false)
      .rotate(Math.PI / 7)
      .encode(),
  ])('cuts the same continuous rim around every assembly part of %s', (d) => {
    const outline = makeOutline(d)!;
    const build = buildStack(scene('village'), { ...settings, outline, pin: Number.NaN }, 'Sheet');

    if (typeof build === 'string') throw new Error(build);

    const { cut, pages } = build;
    const rim = path(cut[0]);
    const unit = 1 / SCENE_PER_MM;

    expect(pages[0]).toHaveLength(1);
    expect(cut.every((data) => /^M[^MZ]+Z$/.test(data))).toBe(true);
    for (const page of pages) {
      expect(cut[page.at(-1)!]).toBe(cut[0]);

      const loops = closedContours(page.map((i) => ({ d: cut[i], matrix: [unit, 0, 0, unit, 0, 0] })));
      const parts = makeShapes(loops);

      expect(parts).toHaveLength(1);
      expect(parts[0].holes).toHaveLength(page.length - 1);
      for (const index of page.slice(0, -1)) {
        const hole = path(cut[index]);

        expect(hole.intersects(hole)).toBe(false);
        expect(hole.intersects(rim)).toBe(false);
        for (let k = 0; k < 16; k++) {
          const point = hole.getPointAt((k * hole.length) / 16);

          expect(rim.contains(point)).toBe(true);
          expect(point.getDistance(rim.getNearestPoint(point))).toBeGreaterThanOrEqual(settings.rim * SCENE_PER_MM);
        }
      }
    }
  });

  test('pans and zooms only the subject, leaving the outer path and aperture fixed', () => {
    const art = bands(240, 240);
    const plane = {
      pixels: art.pixels.map((_, i) =>
        Number(Math.abs((i % 240) - 120) < 24 && Math.abs(Math.floor(i / 240) - 120) < 24),
      ),
    };
    const place = (values: Partial<Settings>) => frameLayout(art, { ...settings, outline: square, ...values });
    const center = place({});
    const moved = place({ panX: 10, panY: -10 });
    const larger = place({ zoom: 140 });
    const original = center.place(plane);

    expect(moved.opening!.every((v, i) => v === center.opening![i])).toBe(true);
    expect(moved.place(plane).pixels.indexOf(1) - original.pixels.indexOf(1)).toBe(24 - 24 * 240);
    expect(larger.place(plane).pixels.filter(Boolean).length).toBeGreaterThan(
      original.pixels.filter(Boolean).length * 1.8,
    );
    expect(path(framePath('custom', 240, 160, 0, square)).bounds.width).toBeCloseTo(160);
  });

  test('blocks missing, malformed, self-intersecting and excessively thin settings before import', () => {
    const art = scene('alpine');
    const thin = makeOutline('M0 0L100 94L100 100L0 6Z');

    expect(thin).toBeTruthy();
    for (const outline of [null, thin, { ...square, width: Infinity }, { ...square, d: 'M0 0L100 60L0 100L100 0Z' }]) {
      expect(buildStack(art, { ...settings, outline }, '')).toBe('frame');
    }

    expect(buildStack(art, { ...settings, outline: square, rim: 18, width: 40 }, '')).toBe('frame');
    expect(buildStack(art, { ...settings, outline: square, panY: 21 }, '')).toBe('size');
    expect(buildStack(art, { ...settings, outline: square, zoom: 141 }, '')).toBe('size');
  });
});
