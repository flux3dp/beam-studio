import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import kits from '@core/helpers/projectTemplates/assemblies.json';
import layouts from '@core/helpers/projectTemplates/assemblyLayouts.json';
import { prepareTemplateLayers } from '@core/helpers/projectTemplates/scoreLayers';

import { corners, readGeometry, type Run, type SourceGeometry } from './partGeometry';
import { physicalParts } from './physicalParts';
import { bounds } from './placement';
import { searchOutlines } from './searchOutline';

jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({}));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGEdit: () => ({ utilities: { getPathDFromElement: () => 'M3900 700H4500V1100H3900Z' } }),
}));

const source = (kind: Run['kind'], ...paths: Array<Run['points']>): SourceGeometry => ({
  runs: paths.map((points) => ({ kind, points })),
  width: 10,
});

const line = (...points: Array<[number, number]>) => points.map(([x, y]) => ({ x, y }));
const outline = source('cut', corners(0, 0, 100, 100));

test('samples a contour around its rendered pivot and keeps that frame for placement', () => {
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const matrix = { a: 0, b: 1, c: -1, d: 0, e: 300, f: 100 } as DOMMatrix;

  group.appendChild(path);
  path.setAttribute('d', 'M10 20H110V70H10Z');
  path.setAttribute('transform-origin', '100 200');
  path.setAttribute('transform', 'rotate(90)');
  group.getScreenCTM = () => ({ inverse: () => ({ multiply: () => matrix }) }) as DOMMatrix;
  path.getScreenCTM = () => matrix;

  const part = readGeometry([path]);

  expect(part.localMatrix).toBe(matrix);
  expect(bounds(part.runs[0].points)).toEqual({ maxX: 280, maxY: 210, minX: 230, minY: 110 });
});

test('retains the coordinate frame of a CSS-positioned rectangle when applying its layout', () => {
  const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

  rect.setAttribute('x', '500');
  // jsdom does not expose SVG geometry properties in the CSS declaration.
  jest.spyOn(rect.style, 'getPropertyValue').mockImplementation((key) => (key === 'x' ? '3900px' : ''));

  const part = readGeometry([rect]);

  expect(part.localMatrix?.isIdentity).toBe(true);
  expect(bounds(part.runs[0].points).minX).toBe(3900);
});

test('units inside a cut follow the perimeter regardless of order, fill or winding', () => {
  const slot = corners(10, 10, 15, 30);
  const slots = [corners(60, 60, 80, 75), corners(60, 40, 80, 55)];
  const pieces = physicalParts([
    source('open', line([-20, 20], [120, 20])),
    source('cut', slot.reverse()),
    source('art', corners(90, 5, 110, 30)),
    source('score', corners(18, 20, 32, 50)),
    outline,
    source('cut', ...slots),
    source('art', corners(200, 50, 220, 70)),
  ]);

  expect(pieces).toHaveLength(2);
  expect(pieces[0].points).toEqual(outline.runs[0].points);
  expect(pieces[0].members).toEqual([4, 1, 0, 2, 3, 5]);
  expect(pieces[0].cutouts).toEqual([slot, ...slots]);
  expect(pieces[1].points).toEqual(corners(200, 50, 220, 70));
});

test('a notch is empty space even when every corner of a crossing slot lies inside the U', () => {
  const u = line([0, 0], [20, 0], [20, 80], [80, 80], [80, 0], [100, 0], [100, 100], [0, 100]);
  const inNotch = line([25, 30], [75, 30]);
  const pieces = physicalParts([
    source('cut', u),
    source('open', inNotch),
    source('cut', corners(12, 10, 88, 15)),
    source('art', corners(40, 50, 60, 70)),
  ]);

  expect(pieces.map((piece) => piece.members)).toEqual([[0], [1], [2], [3]]);
  expect(bounds(pieces[1].points)).toEqual({ maxX: 80, maxY: 35, minX: 20, minY: 25 });
});

test('the longest clipped stroke or greatest overlap wins between two cut parts', () => {
  const pieces = physicalParts([
    outline,
    source('cut', corners(120, 0, 220, 100)),
    source('open', line([80, 10], [180, 10])),
    source('art', corners(20, 25, 140, 50)),
  ]);

  expect(pieces.map((piece) => piece.members)).toEqual([
    [0, 3],
    [1, 2],
  ]);
});

test('a filled path and an image use their own footprint when no cut overlaps', () => {
  const triangle = line([0, 0], [30, 50], [60, 0]);
  const frame = corners(0, 0, 100, 100);
  const pieces = physicalParts([source('art', triangle), source('art', frame)]);

  expect(pieces.map((piece) => piece.points)).toEqual([triangle, frame]);
});

test.each([
  ['acrylic-monstera-plant', 0, 32, 7],
  ['acrylic-monstera-plant', 1, 543, 11],
  ['winter-wonderland-village', 0, 375, 47],
] as const)(
  'groups the %s sheet %i by physical cuts, independent of the 3D kit metadata',
  (id, sheet, count, expected) => {
    const file = join(__dirname, '../../../../assets/assets/project-templates', id, 'hexa.bvg.gz');
    const { layers } = prepareTemplateLayers(gunzipSync(readFileSync(file)).toString());
    const paths = layers.flatMap((layer) => Array.from(layer.querySelectorAll('path')));
    const cuts = paths.filter(
      (path) => path.getAttribute('fill') === 'none' && !path.closest('[data-template-score="1"]'),
    );
    const active = paths.filter((path) => Number(path.parentElement!.hasAttribute('data-canvas-id')) === sheet);
    const pieces = physicalParts(active.map((elem) => readGeometry([elem])));

    expect(active).toHaveLength(count);
    expect(pieces).toHaveLength(expected);

    const assigned = pieces.flatMap((piece) => piece.members);

    expect(new Set(assigned).size).toBe(count);
    expect(assigned).toHaveLength(count);

    // The independent assembly recipe is a test oracle, never an input to nesting.
    const kit = kits[id];
    const { order } = layouts[id].find((entry) => entry.checksums.includes(kit.checksum))!;
    const actual = pieces.map((piece) =>
      piece.members
        .map((m) => cuts.indexOf(active[m]))
        .filter((i) => i >= 0)
        .sort((a, b) => a - b),
    );

    for (const part of kit.parts) {
      const ids = part.cuts.map((i) => order[i]).sort((a, b) => a - b);

      if (active.includes(cuts[ids[0]])) expect(actual).toContainEqual(ids);
    }

    const parts = pieces.map(({ points }) => ({ label: '', points }));
    const { outlines } = searchOutlines({ parts });

    expect(outlines).toHaveLength(expected);
    expect(outlines.every((ring) => ring.length >= 3 && ring.length <= 2048)).toBe(true);
  },
);

test('a small seam reversal gets an outer search envelope without editing the actual cut', () => {
  const points = line([0, 0], [100, 0], [99.95, 0], [99.95, 80], [0, 80]);
  const original = points.map((point) => ({ ...point }));
  const parts = [{ label: 'edge', points }];
  const result = searchOutlines({ parts });

  expect(result.outlines[0]).not.toEqual(points);
  expect(bounds(result.outlines[0]).maxX).toBeGreaterThanOrEqual(100);
  expect(searchOutlines({ mergeLines: true, parts }).outlines[0]).toBe(points);
  expect(points).toEqual(original);
});

test('an isolated open stroke on a compound cut reserves space for the whole moving object', () => {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

  path.setAttribute('fill', 'none');
  path.setAttribute('d', 'M100 100H200V200H100Z M10 130L80 130');

  const compound = readGeometry([path]);

  expect(bounds(physicalParts([compound])[0].points)).toEqual({ maxX: 200, maxY: 200, minX: 10, minY: 100 });
  // An unrelated cut around just the stroke cannot claim the entire object.
  expect(physicalParts([compound, source('cut', corners(0, 100, 90, 200))])).toHaveLength(2);

  path.setAttribute('d', 'M100 100H200V200H100Z M10 130L180 130');
  expect(bounds(physicalParts([readGeometry([path])])[0].points).minX).toBe(100);
});
