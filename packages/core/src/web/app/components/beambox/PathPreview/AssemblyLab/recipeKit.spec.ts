import { SVGPathData } from 'svg-pathdata';

import type { RecipeBuild, RecipePart } from '@core/app/components/dialogs/RecipeGenerator/types';
import {
  cutAttribute,
  kitAttribute,
  partSignature,
  type RecipePage,
  recipeSheets,
  recordRecipeKit,
} from '@core/helpers/generator/recipeKit';

import { buildParts } from './buildParts';
import { decode, encode, projectFor } from './project';
import { collectSources } from './sources';

jest.mock('uuid', () => ({ v4: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID() }));

const part: RecipePart = {
  color: '#00aadd',
  cuts: [0, 1],
  name: 'Window',
  position: [0, 0, 4.5],
  rotation: [0, 0, 0, 1],
  thickness: 3,
};
const frame: RecipeBuild = {
  cut: ['M20 30h30v40h-30z', 'M0 0H90Q100 0 100 10V100H0Z', 'M0 0H100V100H0Z'],
  engrave: [],
  font: null,
  heightMm: 10,
  pages: [[0, 1], [2]],
  parts: [part, { ...part, color: undefined, cuts: [2], name: 'Base', position: [0, 0, 1.5] }],
  widthMm: 10,
};

const element = <T extends 'g' | 'path' | 'svg' | 'title'>(tag: T) =>
  document.createElementNS('http://www.w3.org/2000/svg', tag);
const read = (root: Element, ids = ['c0']) => collectSources(root, ids, new AbortController().signal);

function kit() {
  const root = element('svg');
  const sheets = recipeSheets(frame).map((indices, i) => {
    const layer = element('g');
    const title = element('title');

    title.textContent = 'Frame ' + i;
    layer.classList.add('layer');

    if (i) layer.setAttribute('display', 'none');

    layer.append(title);
    root.append(layer);

    const created = indices.map((index) => {
      const path = element('path');

      path.setAttribute('d', frame.cut[index]);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', '#000');
      layer.append(path);

      return path;
    });

    return { created, indices, layer: { element: layer } };
  });

  recordRecipeKit('Frame', frame.parts!, sheets);

  return { back: sheets[1].layer.element, front: sheets[0].layer.element, root };
}

it('tolerates the browser scale precision but rejects resized parts', () => {
  const sign = (scale: number) => partSignature([{ d: frame.cut[0], matrix: [scale, 0, 0, scale, 0, 0] }]);

  expect(sign(Math.fround(0.1))).toBe(sign(0.1));
  expect(() => sign(0.11)).toThrow();
});

it('accepts the explicit closing edges inserted by prepareSvg on each subpath', () => {
  const sign = (d: string) => partSignature([{ d, matrix: [0.1, 0, 0, 0.1, 0, 0] }]);
  const saved = sign('m655,2670l0,-660l516.79568,0l0,660zM700 2200h20v20h-20z');
  const loaded = sign('M655 2670V2010H1171.79568V2670L655 2670ZM700 2200H720V2220H700L700 2200Z');

  expect(loaded).toBe(saved);
  expect(sign('M655 2670V2010H1171.79568V2670L650 2670ZM700 2200H720V2220H700L700 2200Z')).not.toBe(saved);
});

it('uses measured art and all pages, reopens translated paths with stable identities and preserves edited poses', async () => {
  const { front, root } = kit();
  const before = root.outerHTML;
  const parts = buildParts(await read(root), ['c0']);

  expect(root.outerHTML).toEqual(before);
  expect(parts).toHaveLength(2);
  expect(parts[0]).toMatchObject({ depth: 3, height: 10, name: 'Window', width: 10 });
  expect(parts[0].sheets[0].contours).toHaveLength(2);
  expect(parts[0].sheets[0].color).toBe('#00aadd');

  const project = projectFor(parts, '', 'Assembly');

  expect(project.assemblies).toHaveLength(1);
  expect(project.assemblies[0].instances.map((i) => i.position[2])).toEqual([4.5, 1.5]);
  project.assemblies[0].instances[1].position = [8, 3, 1.5];
  front.append(front.querySelector('path')!);
  root.querySelectorAll('path').forEach((path) => {
    path.setAttribute(
      'd',
      new SVGPathData(path.getAttribute('d')!).toAbs().translate(14.1278, 37.5).toRel().round(100000).encode(),
    );
  });

  const reopened = new DOMParser().parseFromString(new XMLSerializer().serializeToString(root), 'image/svg+xml');
  const restored = buildParts(await read(reopened.documentElement), ['c0']);

  expect(restored.map(({ id }) => id)).toEqual(parts.map(({ id }) => id));
  expect(projectFor(restored, encode(project), 'Assembly')).toEqual(decode(encode(project)));
});

it('retains temporary selection members and distinguishes independent kit imports', async () => {
  const { front, root } = kit();
  const temp = element('g');

  temp.setAttribute('data-tempgroup', 'true');
  front.querySelectorAll('path').forEach((path) => {
    path.setAttribute('data-original-layer', 'Frame 0');
    temp.append(path);
  });

  const second = kit();

  second.front.querySelector('title')!.textContent = 'A second kit';
  root.append(temp, ...Array.from(second.root.children));

  const parts = buildParts(await read(root), ['c0']);

  expect(parts).toHaveLength(4);
  expect(projectFor(parts, '', 'Assembly').assemblies).toHaveLength(2);
});

it.each([
  'missing page',
  'zero-power page',
  'duplicate page',
  'corrupt JSON',
  'moved hole',
  'missing index',
  'dashed',
  'hidden',
  'foreign page',
])('falls back to ordinary visible art after %s', async (action) => {
  const { back, front, root } = kit();
  const hole = front.querySelector('path')!;

  if (action === 'missing page') back.remove();

  if (action === 'zero-power page') back.setAttribute('data-strength', '0');

  if (action === 'duplicate page') root.append(back.cloneNode(true));

  if (action === 'corrupt JSON') back.setAttribute(kitAttribute, '{');

  if (action === 'moved hole') hole.setAttribute('d', 'M21 30h30v40h-30z');

  if (action === 'missing index') hole.removeAttribute(cutAttribute);

  if (action === 'dashed') hole.setAttribute('stroke-dasharray', '4 1');

  if (action === 'hidden') hole.setAttribute('display', 'none');

  if (action === 'foreign page') back.setAttribute('data-canvas-id', 'c1');

  const sources = await read(root);

  expect(sources).toHaveLength(1);
  expect(sources[0].kit).toBeUndefined();
});

it.each([
  { thickness: -1 },
  { stitchMm: 0.55 },
  { panels: [] },
  { panels: [{ ...part, d: 'M0 0H10V10' }] },
  { panels: [{ ...part, d: 'M0 0H10V10Z', rotation: [0, 0, 0, 0] }] },
  { panels: [{ ...part, d: 'M0 0H10V10Z' }] }, // Valid faces are still forbidden on non-template pages.
  { position: ['0', 1, 2] },
  { rotation: [0, 0, 1, 1] },
  { color: 'red' },
  { cuts: [0, 0] },
  { cuts: [0] },
  { cuts: [1, 0] },
  { name: '' },
])('ignores invalid saved part %o', async (override) => {
  const { front, root } = kit();
  const data = JSON.parse(front.getAttribute(kitAttribute)!) as RecipePage;

  Object.assign(data.parts[0], override);
  front.setAttribute(kitAttribute, JSON.stringify(data));
  expect((await read(root))[0].kit).toBeUndefined();
});

it('never enables a hidden kit or synthesizes missing canvases', async () => {
  const { front, root } = kit();

  expect(await read(root, ['c0', 'c1'])).toEqual([]);
  front.setAttribute('display', 'none');
  expect(await read(root)).toEqual([]);
});

it.each([
  { pages: [] },
  {
    pages: [
      [0, 1],
      [1, 2],
    ],
  },
  { pages: [[0, 1]] },
  { pages: [[0], [1, 2]] },
  { pages: [[0, 1, 2, 3]] },
  { engrave: ['M0 0L1 1Z'] },
  { parts: [] },
  { parts: [part, part] },
  { parts: [part] },
])('rejects invalid layouts before importing %o', (override) => {
  expect(() => recipeSheets({ ...frame, ...override })).toThrow();
});
