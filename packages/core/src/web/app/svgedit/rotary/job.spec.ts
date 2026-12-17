import { SVGPathData } from 'svg-pathdata';

import { renderBitmap } from '../warp/bitmap';

import { defaults, project } from './geometry';
import { applyRotary } from './job';
import { defaultRing } from './ring';

jest.mock('../warp/bitmap', () => ({ renderBitmap: jest.fn() }));

const p = project({ diameter: 80, object: { ...defaults, length: 120, rightDiameter: 40, shape: 'cone' } }, true, 120);
const box = { height: 200, width: 1200, x: 200, y: 300 };
const bed = { height: 1000, width: 2000, x: 0, y: 0 };
const svg = (content: string) => {
  const root = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  root.id = 'svgcontent';
  root.innerHTML = '<g class="layer" data-strength="30" data-bbox="200,300,1200,200">' + content + '</g>';

  return root;
};
const convert = (root: Element, projection = p) =>
  applyRotary(root, projection, box, bed, new AbortController().signal, jest.fn());

test('converts closed and open shapes to paths, keeps process attributes, ignores non-output layers, and never accumulates', async () => {
  const live = svg(
    '<rect id="mark" x="200" y="300" width="1200" height="200" fill="none" stroke="red"/><path d="M200 300Q800 700 1400 300"/>',
  );

  live.insertAdjacentHTML(
    'beforeend',
    '<g class="layer" data-repeat="0"><text>skip</text></g><g class="layer" data-strength="0"><text>skip</text></g>',
  );

  const original = live.outerHTML;
  const tasks = [live.cloneNode(true) as Element, live.cloneNode(true) as Element];

  for (const root of tasks) {
    await convert(root);

    const path = root.querySelector('path#mark')!;

    expect(path.getAttribute('d')).toMatch(/^M200 300.*Z$/);
    expect(path.getAttribute('stroke')).toBe('red');
    expect(root.querySelectorAll('path')[1].getAttribute('d')).not.toContain('Z');
    expect(root.querySelector('.layer')?.getAttribute('data-bbox')).toBe('200,200,1200,400');

    const { maxY, minY } = new SVGPathData(path.getAttribute('d')!).getBounds();

    expect([minY, maxY]).toEqual([200, 600]);
    expect(root.querySelectorAll('text')).toHaveLength(2);
  }
  expect(tasks[0].outerHTML).toBe(tasks[1].outerHTML);
  expect(live.outerHTML).toBe(original);
});

it.each(['opacity="0.0"', 'style="opacity:0"', 'visibility="collapse"', 'style="visibility:collapse"'])(
  'ignores hidden artwork under %s when compensating the visible design',
  async (attrs) => {
    const root = svg(`<g ${attrs}><text>unoutlined</text></g><path id="mark" d="M200 300H1400"/>`);

    await convert(root);
    expect(root.querySelector('#mark')?.getAttribute('d')).toMatch(/^M200 300/);
  },
);

test('uses the job bitmap and the vector projection with identical coordinates', async () => {
  const root = svg(
    '<image x="200" y="300" width="1200" height="200" href="data:image/png;base64,input" origImage="other"/>',
  );

  jest
    .mocked(renderBitmap)
    .mockResolvedValueOnce({ box: { ...box, height: 400, y: 200 }, display: 'output', pixels: 1, source: 'output' });
  await convert(root, { ...p, offsetX: 20 });
  expect(renderBitmap).toHaveBeenCalledWith(
    expect.objectContaining({
      box,
      image: expect.objectContaining({ source: 'data:image/png;base64,input' }),
      rotary: p,
    }),
    expect.anything(),
    expect.anything(),
  );

  const image = root.querySelector('image')!;

  expect(image.getAttribute('y')).toBe('200');
  expect(image.getAttribute('height')).toBe('400');
  expect(image.getAttribute('xlink:href')).toBe('output');
  expect(image.hasAttribute('origImage')).toBe(false);
});

test('a preview offset alone preserves the original curve and its transform', async () => {
  const root = svg('<path d="M200 300H1400" transform="rotate(12)"/>');

  await convert(root, { ...p, autoWarp: false, length: 140, offsetX: 5 });
  expect(root.querySelector('path')!.getAttribute('transform')).toBe('rotate(12)');
  expect(root.querySelector('g')!.getAttribute('data-bbox')).toBe('200,300,1200,200');
});

test('refuses partial compensation, double warp, off-stock and off-bed tasks', async () => {
  await expect(convert(svg('<text>missing outline</text>'))).rejects.toThrow();
  await expect(convert(svg('<image data-trapezoid="1"/>'))).rejects.toThrow();
  await expect(convert(svg('<path d="M200 300H1400"/>'), { ...p, length: 119 })).rejects.toThrow();
  await expect(convert(svg('<path d="M200 300H1400"/>'), { ...p, right: 5 })).rejects.toThrow();
});

test('projects the full inner design about one centre, retains image/vector registration and rejects rim occlusion', async () => {
  const root = svg(
    '<path d="M200 300H240"/><image x="200" y="300" width="40" height="200" transform="translate(0 0)"/>',
  );
  const group = root.querySelector('g')!;

  group.setAttribute('data-bbox', '200,300,40,60');

  const object = { ...defaults, ring: { ...defaultRing, offsetX: 10, tilt: 60 }, shape: 'ring' as const };
  const projection = project({ diameter: 80, object }, true, 4);
  const run = (ringTilt: number) =>
    applyRotary(root, { ...projection, ringTilt }, { ...box, width: 40 }, bed, new AbortController().signal, jest.fn());

  await expect(run(10)).rejects.toThrow('Rotary placement');
  expect(root.querySelector('path')!.hasAttribute('transform')).toBe(false);
  await run(60);

  const matrix = root.querySelector('path')!.getAttribute('transform')!;
  const values = matrix.slice(7, matrix.indexOf(')')).split(' ').map(Number);

  [0.5, 0, 0, -1, 110, 800].forEach((n, i) => expect(values[i]).toBeCloseTo(n));
  expect(root.querySelector('image')!.getAttribute('transform')).toBe(matrix + 'translate(0 0)');

  const bbox = group.getAttribute('data-bbox')!.split(',').map(Number);

  [210, 440, 20, 60].forEach((n, i) => expect(bbox[i]).toBeCloseTo(n));
});

it('turning off inner tilt correction retains the opposite tangent for paths and images', async () => {
  const root = svg('<path d="M200 300H240"/><image x="200" y="300" width="40" height="200"/>');
  const ring = { ...defaultRing, tilt: 30, warp: false };
  const projection = project({ diameter: 80, object: { ...defaults, ring, shape: 'ring' } }, true, 4);

  await applyRotary(root, projection, { ...box, width: 40 }, bed, new AbortController().signal, jest.fn());
  for (const element of root.querySelectorAll('path,image')) {
    expect(element.getAttribute('transform')?.trim()).toBe('matrix(1 0 0 -1 0 800)');
  }
});

it('projects both ends of the cone without shifting the design centre', async () => {
  const root = svg('<path d="M200 300H1400"/>');

  await convert(root, { ...p, coneTilt: 9.5, offsetX: 30 });

  const { maxX, minX } = new SVGPathData(root.querySelector('path')!.getAttribute('d')!).getBounds();

  expect((maxX + minX) / 2).toBeCloseTo(800);
  expect(maxX - minX).toBeCloseTo(Math.hypot(1200, 200), 2);
});
