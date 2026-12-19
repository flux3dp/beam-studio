import paper from 'paper';

import { DashDensityError, readPaths, segmentPath, shapePath } from './geometry';
import { normalizeDividedDashes } from './importDashes';
import { dashedJobScene, expandGeneratedScene } from './jobScene';
import { readPattern } from './pattern';

const svg = (body: string) =>
  new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">${body}</svg>`,
    'image/svg+xml',
  ).documentElement;
const identity = new paper.Matrix();
const paths = (d: string) => readPaths(d).children as paper.Path[];

// jsdom has no SVGTransformList. Supply the matrices in the fixtures, including for detached clones.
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

test('positive and negative phase restart at each moveto', () => {
  expect(segmentPath('M0 0h20m10 5h10', [5, 5], 2, identity)).toBe('M0 0L3 0M8 0L13 0M18 0L20 0M30 5L33 5M38 5L40 5');
  expect(segmentPath('M0 0h20', [5, 5], -2, identity)).toBe('M2 0L7 0M12 0L17 0');
});
test('odd lists, all-zero arrays, and zero-length laser dots', () => {
  expect(readPattern(svg('<line stroke-dasharray="1,2,3"/>').firstElementChild!)).toEqual([1, 2, 3, 1, 2, 3]);
  expect(readPattern(svg('<line stroke-dasharray="0 0"/>').firstElementChild!)).toEqual([]);
  expect(segmentPath('M0 0h21', [0, 10], 0, identity)).toBe('M0 0L1 0M10 0L11 0M20 0L21 0');
});
test('preserves cubic segments and measures their lengths after a non-uniform transform', () => {
  const matrix = new paper.Matrix(2, 0.3, 1, 3, 4, 9);
  const result = segmentPath('M0 0C0 30 30 30 30 0', [10, 7], 0, matrix);

  expect(result).toContain('C');

  const cuts = paths(result);

  expect(cuts.length).toBeGreaterThan(3);
  cuts.forEach((cut) => cut.transform(matrix));
  cuts.slice(0, -1).forEach((cut) => expect(cut.length).toBeCloseTo(10, 3));
});
test('a dash crossing a rectangle corner or the closing seam is one subpath', () => {
  const rect = shapePath(svg('<rect width="10" height="10"/>').firstElementChild!);
  const cuts = paths(segmentPath(rect, [12, 4], 0, identity));

  expect(cuts.map((cut) => Math.round(cut.length))).toEqual([12, 20]);
});
test.each([
  '<ellipse rx="20" ry="8"/>',
  '<circle r="10"/>',
  '<rect width="30" height="20" rx="4"/>',
  '<polyline points="0,0 10,0 20,20"/>',
  '<polygon points="0,0 10,0 20,20"/>',
])('expands %s into centreline cuts', (element) => {
  const result = paths(segmentPath(shapePath(svg(element).firstElementChild!), [3, 2], 0, identity));

  expect(result.length).toBeGreaterThan(2);
  expect(result[1].length).toBeCloseTo(3, 3);
});
test.each(['none', '0', '0 0', ''])('solid array "%s" takes the byte-identical serializer path', async (value) => {
  const raw = `<svg xmlns="http://www.w3.org/2000/svg"><!-- source formatting --> <rect stroke-dasharray="${value}"/></svg>`;

  expect(await expandGeneratedScene(raw)).toBe(raw);

  const root = svg(`<g><rect stroke-dasharray="${value}"/></g>`);

  expect(await dashedJobScene(root)).toBe(root);
});
test('only the job copy changes, leaving other artwork and clips intact', async () => {
  const root = svg(
    '<g transform="matrix(2 0 0 1 0 0)"><line id="a" x2="10" stroke-dasharray="4 4"/><rect id="b" width="1"/></g><defs><clipPath><path d="M0 0L1 1" stroke-dasharray="2 1"/></clipPath></defs>',
  );
  const original = root.outerHTML;
  const scene = await dashedJobScene(root);

  expect(scene.querySelector('#a')?.tagName).toBe('path');
  expect(scene.querySelector('#a')?.getAttribute('d')).toBe('M0 0L2 0M4 0L6 0M8 0L10 0');
  expect(scene.querySelector('#a')?.hasAttribute('stroke-dasharray')).toBe(false);
  expect(scene.querySelector('#b')?.outerHTML).toBe(root.querySelector('#b')?.outerHTML);
  expect(scene.querySelector('defs')?.outerHTML).toBe(root.querySelector('defs')?.outerHTML);
  expect(root.outerHTML).toBe(original);
});
test('each scaled use receives physically spaced cuts', async () => {
  const root = svg(
    '<defs><symbol id="s"><style>#s:not([data-fullcolor="1"]) path {stroke: red;}</style><path d="M0 0h10" fill="none" stroke-dasharray="4 4"/></symbol></defs><use xlink:href="#s"/><use xlink:href="#s" transform="matrix(2 0 0 2 0 0)"/>',
  );
  const scene = await dashedJobScene(root);
  const symbols = scene.querySelectorAll('symbol path');

  expect(scene.querySelectorAll('style')[1].textContent).toContain('#s-dash-1:not(');
  expect(symbols[0].getAttribute('d')).toBe('M0 0L4 0M8 0L10 0');
  expect(symbols[1].getAttribute('d')).toBe('M0 0L2 0M4 0L6 0M8 0L10 0');
});
test('normalizes Cairo output before transforms are absorbed (class, inline and presentation input share this result)', () => {
  // Actual FluxSVG 2.7.8 divide/divide_by_layer result for source class {stroke-dasharray:2 1;stroke-dashoffset:-1}
  const root = svg(
    '<path fill="none" stroke-dasharray="7.055556 3.527778" stroke-dashoffset="7.055556" d="M 0 1 L 20 1" transform="matrix(20,0,0,20,0,0)"/>',
  );

  normalizeDividedDashes(root);

  const path = root.firstElementChild!;

  expect(readPattern(path)[0]).toBeCloseTo(40, 4);
  expect(readPattern(path)[1]).toBeCloseTo(20, 4);
  expect(Number(path.getAttribute('stroke-dashoffset'))).toBeCloseTo(40, 4);
});
test('unequal import scales preserve the actual dash lengths on horizontal and vertical subpaths', () => {
  const root = svg(
    '<path transform="matrix(2,0,0,3,0,0)" style="stroke-dasharray:7.055556 3.527778" d="M0 0h10M0 0v10"/>',
  );

  normalizeDividedDashes(root);
  expect(root.children).toHaveLength(2);
  expect(readPattern(root.children[0])[0]).toBeCloseTo(4, 4);
  expect(readPattern(root.children[1])[0]).toBeCloseTo(6, 4);
});

test('rejects a sub-resolution period before allocating an unbounded output', () => {
  expect(() => segmentPath('M0 0h1000', [1e-10, 1e-10], 0, identity)).toThrow(DashDensityError);
});

test('generated converter scenes expand dashes without changing the surrounding artwork', async () => {
  const root = svg(
    '<g data-fullcolor="1"><line x2="10" stroke-dasharray="3 2"/></g><line x2="10" stroke-dasharray="3 2"/>',
  );
  const job = new DOMParser().parseFromString(
    await expandGeneratedScene(root.outerHTML),
    'image/svg+xml',
  ).documentElement;

  expect(job.querySelector('g')?.outerHTML).toBe(root.querySelector('g')?.outerHTML);
  expect(job.lastElementChild?.getAttribute('d')).toBe('M0 0L3 0M5 0L8 0');
});

test('layer imports preserve the filled interior and its independently dashed outline', async () => {
  const root = svg(
    '<path id="combined" style="fill:blue;stroke:red;stroke-dasharray:7.055556 3.527778" d="M0 0h10v10z"/>',
  );

  normalizeDividedDashes(root);

  expect(root.children).toHaveLength(2);
  expect(root.children[0].id).toBe('combined');
  expect((root.children[0] as SVGElement).style.fill).toBe('blue');
  expect(root.children[0].getAttribute('stroke')).toBe('none');
  expect(root.children[0].hasAttribute('stroke-dasharray')).toBe(false);
  expect(root.children[1].getAttribute('fill')).toBe('none');
  expect(readPattern(root.children[1])).toEqual([2, 1]);
  expect((await dashedJobScene(root)).children[1].getAttribute('d')?.match(/M/g)?.length).toBeGreaterThan(1);
});

test.each(['display="none"', 'data-ref="1"', 'data-repeat="0"', 'style="display:none"'])(
  'skips dense lines and symbol placements on an inactive layer with %s',
  async (state) => {
    const dense = '<line x2="3000" stroke-dasharray="0.001 0.001"/>';
    const root = svg(
      `<defs><symbol id="s">${dense}</symbol></defs><g class="layer" ${state}>${dense}<use href="#s"/></g>` +
        '<g class="layer"><line x2="10" stroke-dasharray="4 4"/></g>',
    );
    const scene = await dashedJobScene(root);

    expect(scene.querySelector('g.layer:last-child path')?.getAttribute('d')).toBe('M0 0L4 0M8 0L10 0');
    expect(root.querySelector('path')).toBeNull();
    await expect(dashedJobScene(svg(`<defs><symbol id="s">${dense}</symbol></defs><use href="#s"/>`))).rejects.toThrow(
      TypeError,
    );
  },
);

test.each(['', 'transform="matrix(2,0,0,3,0,0)"'])('omits outlines entirely inside dash gaps %s', (transform) => {
  const dash = `stroke-dasharray="${(5 * 254) / 72} ${(20 * 254) / 72}" stroke-dashoffset="${(6 * 254) / 72}"`;
  const root = svg(`<g ${transform}>
    <path fill="none" stroke="red" ${dash} d="M0 5H10"/>
    <path fill="blue" stroke="red" ${dash} d="M0 0H3V3H0Z"/>
    <path fill="none" stroke="green" ${dash} d="M0 5H21"/>
  </g>`);

  normalizeDividedDashes(root);
  expect(root.querySelector('[stroke="red"]')).toBeNull();
  expect(root.querySelector('[fill="blue"][stroke="none"]')).not.toBeNull();
  expect(root.querySelector('[stroke="green"]')).not.toBeNull();
});

test('pixel lengths and user units produce the same mask and dash geometry', () => {
  const px = svg('<rect width="150px" height="200px" x="1px" y="2px"/>').firstElementChild!;
  const units = svg('<rect width="150" height="200" x="1" y="2"/>').firstElementChild!;

  expect(shapePath(px)).toBe('M1 2h150v200h-150Z');
  expect(shapePath(px)).toBe(shapePath(units));
  px.setAttribute('width', '50%');
  expect(shapePath(px)).toBe('');
});

test('uses the resolved physical width of an SVG slot', () => {
  const slot = svg('<rect width="7.9375mm" height="35"/>').firstElementChild!;

  Object.assign(slot, { width: { baseVal: { value: 30 } } });
  expect(shapePath(slot)).toBe('M0 0h30v35h-30Z');
});

test('uses an inline rectangle width when creating a guide without changing the original', () => {
  const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

  rect.setAttribute('width', '1200');
  rect.setAttribute('height', '700');
  rect.style.width = '1750px';
  expect(shapePath(rect)).toBe('M0 0h1750v700h-1750Z');
  expect(rect.getAttribute('width')).toBe('1200');
});
