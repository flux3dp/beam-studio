import type paper from 'paper';

import { readPaths } from '@core/app/svgedit/dashes/geometry';
import { dashedJobScene } from '@core/app/svgedit/dashes/jobScene';

import { KerfError } from './error';
import { isKerfJobPath, kerfJobScene } from './jobScene';

jest.mock('@core/helpers/i18n', () => ({ lang: { beambox: { right_panel: { laser_panel: {} } } } }));
jest.mock('@core/app/svgedit/canvases/scope', () => ({
  pruneToCanvas: (root: Element, id: string) => {
    for (const layer of root.querySelectorAll('g.layer[data-canvas]')) {
      if (layer.getAttribute('data-canvas') !== id) layer.remove();
    }
  },
}));

const svg = (body: string) =>
  new DOMParser().parseFromString(
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">' + body + '</svg>',
    'image/svg+xml',
  ).documentElement;
const layer = (content: string, extra = '') => '<g class="layer" data-kerf="0.2" ' + extra + '>' + content + '</g>';
const rect = '<rect id="part" x="10" y="20" width="200" height="100" stroke="#333" fill="black" fill-opacity="0"/>';
const bounds = (root: Element, selector = '#part') =>
  readPaths(root.querySelector(selector)!.getAttribute('d')!).bounds;

// Detached SVGTransformList support for jsdom.
beforeAll(() => {
  Object.defineProperty(SVGElement.prototype, 'transform', {
    configurable: true,
    get() {
      const match = this.getAttribute('transform')?.match(/^matrix\((.*)\)$/);
      const [a, b, c, d, e, f] = match ? match[1].split(/[ ,]+/).map(Number) : [];

      return { baseVal: { getItem: () => ({ matrix: { a, b, c, d, e, f } }), numberOfItems: match ? 1 : 0 } };
    },
  });
});
afterAll(() => Reflect.deleteProperty(SVGElement.prototype, 'transform'));

it('compensates a detached job once and updates the expanded bed box without changing editable geometry', () => {
  const source = svg(layer(rect, 'data-bbox="10,120,200,100"'));
  const original = source.outerHTML;
  const job = kerfJobScene(source, undefined, 'fbm1', -100);

  expect(bounds(job)).toMatchObject({ height: 102, width: 202, x: 9, y: 19 });
  expect(job.querySelector('g')!.getAttribute('data-bbox')).toEqual('9,119,202,102');
  expect(isKerfJobPath(job.querySelector('#part')!)).toBe(true);
  expect(kerfJobScene(job)).toBe(job);
  expect(source.outerHTML).toEqual(original);
});

it('uses containment across closed shapes and compound subpaths regardless of winding', () => {
  const source = svg(layer(rect + '<path id="hole" d="M30 30h40v40h-40Z M40 40v10h10v-10Z M80 32h10"/>'));
  const job = kerfJobScene(source);
  const [hole, island, open] = readPaths(job.querySelector('#hole')!.getAttribute('d')!).children as paper.Path[];

  expect(bounds(job).width).toBe(202);
  expect(hole.bounds).toMatchObject({ height: 38, width: 38, x: 31, y: 31 });
  expect(island.bounds).toMatchObject({ height: 12, width: 12, x: 39, y: 39 });
  expect(open.closed).toBe(false);
  expect(open.length).toBe(10);
  expect(open.bounds.x).toBe(80);
});

it('measures the offset in bed coordinates through a reflected, rotated and non-uniformly scaled group', () => {
  const job = kerfJobScene(svg(layer('<g transform="matrix(0 2 4 0 100 50)">' + rect + '</g>')));

  expect(bounds(job)).toMatchObject({ height: 100.5, width: 201, x: 9.5, y: 19.75 });
});

it('restores real vectors behind symbol caches and compensates scaled and translated instances separately', () => {
  const defs =
    '<defs><symbol id="icon">' +
    rect +
    '</symbol><symbol id="cache" data-origin-symbol="icon"><image/></symbol></defs>';
  const source = svg(
    defs + layer('<use href="#icon"/><use xlink:href="#cache" x="500" transform="matrix(2 0 0 2 0 0)"/>'),
  );
  const job = kerfJobScene(source);
  const outputs = Array.from(job.querySelectorAll('g.layer path'));

  expect(outputs).toHaveLength(2);
  expect(outputs.map((path) => readPaths(path.getAttribute('d')!).bounds.width)).toEqual([202, 201]);
  expect(outputs[1].closest('g[transform]')!.getAttribute('transform')).toContain('translate(500 0)');
  expect(job.querySelector('defs')!.outerHTML).toEqual(source.querySelector('defs')!.outerHTML);
  expect(source.querySelectorAll('use')).toHaveLength(2);
});

it('retains open, filled and raster work, while expanding a round dashed contour before segmentation', async () => {
  const keep =
    '<line x2="10"/><g fill="#f00"><rect width="30" height="40"/></g><path d="M10 0h12"/><image/><use data-bitmap="1"/><use data-bitmap-instance="1"/>';
  const source = svg(layer(keep + '<circle id="circle" cx="50" cy="50" r="20" stroke-dasharray="4 2"/>'));
  const cuts = kerfJobScene(source);
  const output = await dashedJobScene(cuts);

  expect(bounds(cuts, '#circle').width).toBeCloseTo(42, 1);
  expect(cuts.querySelector('g')!.innerHTML.startsWith(source.querySelector('g')!.innerHTML.split('<circle')[0])).toBe(
    true,
  );
  expect(
    (readPaths(output.querySelector('#circle')!.getAttribute('d')!).children as paper.Path[])[0].length,
  ).toBeCloseTo(4, 3);
});

it('does not combine separate layers or inactive canvases', () => {
  const root = svg(
    layer(rect) +
      layer('<path id="b" d="M30 30h10v10h-10Z"/>').replace('0.2', '0.4') +
      layer('<use href="#missing"/>', 'data-canvas="elsewhere"'),
  );
  const result = kerfJobScene(root, 'active');

  expect(bounds(result).width).toBe(202);
  expect(bounds(result, '#b').width).toBe(14);
  expect(root.querySelectorAll('g.layer')).toHaveLength(3);
  expect(result.querySelectorAll('g.layer')).toHaveLength(2);
});

it('keeps the identity fast path for zero, legacy, disabled, non-laser and specialized work areas', () => {
  for (const attrs of [
    'data-ref="1"',
    'display="none"',
    'data-repeat="0"',
    'data-fullcolor="1"',
    'data-module="5"',
    'data-module="7"',
    'data-module="-1"',
  ]) {
    const root = svg(layer(rect, attrs));

    expect(kerfJobScene(root)).toBe(root);
  }

  const legacy = svg('<g class="layer">' + rect + '</g><g class="layer" data-kerf="0">' + rect + '</g>');
  const root = svg(layer(rect));

  expect(kerfJobScene(legacy)).toBe(legacy);
  expect(kerfJobScene(root, undefined, 'fpm1')).toBe(root);
  expect(kerfJobScene(root, undefined, 'fuv1')).toBe(root);
  root.setAttribute('data-inner-engraving', 'true');
  expect(kerfJobScene(root)).toBe(root);
});

it.each([
  '<path d="M0 0L40 20L10 20L35 0Z"/>',
  '<path d="M0 0h10v10h-10Z M9 9h20v20h-20Z"/>',
  '<path d="M0 0h10v10h-10Z M11 1h10v10h-10Z"/>',
  '<path d="M0 0h10v10h-10Z M2 2h1v1h-1Z"/>',
  '<use href="#missing"/>',
  '<use id="cycle" href="#cycle"/>',
  '<g transform="matrix(0 0 0 0 1 2)">' + rect + '</g>',
  '<g clip-path="url(#mask)">' + rect + '</g>',
])('stops on ambiguous or collapsing cuts without partial changes to %s', (input) => {
  const root = svg(layer(rect) + layer(input));
  const original = root.outerHTML;

  expect(() => kerfJobScene(root)).toThrow(KerfError);
  expect(root.outerHTML).toBe(original);
});

it('refuses to compensate box generator parts twice while allowing zero on either side', () => {
  const root = svg(layer(rect));
  const group = root.querySelector('g')!;

  group.setAttribute('data-box-kit', JSON.stringify({ radius: 0, v: 1 }));
  expect(bounds(kerfJobScene(root)).width).toBe(202);
  group.setAttribute('data-box-kit', JSON.stringify({ radius: 0.1, v: 1 }));
  expect(() => kerfJobScene(root)).toThrow(/Box Generator/);
  group.setAttribute('data-kerf', '0');
  expect(kerfJobScene(root)).toBe(root);
});

it('notifies once when task preparation and path preview handle the same failure', () => {
  const error = new KerfError();
  const notify = jest.fn();

  error.reportOnce(notify);
  error.reportOnce(notify);
  expect(notify).toHaveBeenCalledTimes(1);
  expect(notify).toHaveBeenCalledWith(expect.stringContaining('Kerf compensation'));
});
