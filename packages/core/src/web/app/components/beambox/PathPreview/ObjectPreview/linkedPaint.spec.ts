import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { withAssembly } from '@core/helpers/projectTemplates/assembly';
import { fluxPicks } from '@core/helpers/projectTemplates/fluxPicks';

import { buildParts } from '../AssemblyLab/buildParts';
import { applyLayerColors, originalColors } from '../AssemblyLab/partColors';
import { decode, encode, place, projectFor } from '../AssemblyLab/project';
import { collectSources } from '../AssemblyLab/sources';
import type { Project } from '../AssemblyLab/types';

import { buildModel } from './geometry';
import { linkedPaint } from './linkedPaint';
import type { Appearance } from './materials';
import type { Outline } from './types';

jest.mock('uuid', () => ({ v4: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID() }));

const local: Appearance = {
  colors: false,
  material: 'wood',
  relief: true,
  thickness: 3,
  tint: 'aqua',
  transparency: 0,
};
const art = { height: 600, width: 900, x: 0, y: 0 };

async function tiger(variant: string) {
  const template = fluxPicks.find(({ id }) => id === 'layered-tiger-head')!;
  const { checksum, scene } = template.variants.find(({ id }) => id === variant)!;
  const raw = gunzipSync(readFileSync(join(__dirname, '../../../../../assets', scene))).toString();
  const drawing = withAssembly(raw, template.id, checksum, 'Tiger');
  const root = new DOMParser().parseFromString(drawing, 'image/svg+xml').documentElement;
  const layers = Array.from(root.querySelectorAll('g.layer'));
  const ids = layers.map((layer) => layer.getAttribute('data-canvas-id') || 'c0');
  const parts = buildParts(await collectSources(root, ids, new AbortController().signal), ids);
  const project = projectFor(parts, '', 'Test');

  const link = (sheet: number, saved: Project) => {
    const outlines: Outline[] = Array.from(layers[sheet].querySelectorAll('path'), (path) => ({
      d: path.getAttribute('d')!,
      layer: 'Cut',
      matrix: [0.1, 0, 0, 0.1, 0, 0],
      sourceId: path.id,
    }));
    const { pieces } = buildModel(art, outlines);

    return linkedPaint(local, ids[sheet], pieces, parts, saved);
  };

  return { ids, link, parts, project };
}

function saved(change: ReturnType<ReturnType<typeof linkedPaint>['change']>) {
  if (!('project' in change)) throw new Error('Expected an assembly edit');

  return decode(encode(change.project))!;
}

it('links the tiger nose by outline and keeps its layer, the library and extra copies independent', async () => {
  const { link, parts, project } = await tiger('hexa');
  const nose = parts.find((p) => p.name === 'Nose')!;
  const copy = { ...place(nose, [10, 0, 0]), color: '#ff00ff' };

  project.assemblies[0].instances.push(copy);

  const initial = link(0, project);
  const index = [...initial.names].find(([, name]) => name === 'Nose')![0];

  expect(new Set(initial.names.values())).toEqual(new Set(parts.map((p) => p.name)));
  expect(initial.appearance.pieceDefaults.get(index)).toBe('#ce3d32');

  const blue = saved(initial.change(index, '#0000ff'));
  const red = saved(link(0, blue).change('Cut', '#ff0000'));

  expect(originalColors(red).get(nose.id)).toBe('#0000ff');
  expect(red.assemblies[0].instances.at(-1)).toEqual(copy);
  expect(applyLayerColors(parts, red.layerColors).every((part) => part.sheets[0].color === '#ff0000')).toBe(true);
  expect(nose.sheets[0].color).toBe('#ce3d32');

  const placed = red.assemblies[0].instances.find(({ id }) => id === nose.id)!;

  placed.color = '#00ff00';
  expect(link(0, red).appearance.pieceColors.get(index)).toBe('#00ff00');

  const reset = saved(link(0, red).change(index));
  const result = link(0, reset);

  expect(result.appearance.pieceColors.has(index)).toBe(false);
  expect(result.appearance.layerColors.get('Cut')).toBe('#ff0000');
  expect(saved(result.change('Cut')).layerColors).toEqual({});
  expect(decode(encode({ ...red, layerColors: { bad: 'red' } }))).toBeNull();
});

it('paints all original panels sharing one flat outline and leaves a free copy independent', async () => {
  const { parts } = await tiger('hexa');
  const first = parts[0];
  const other = { ...first, id: first.id + '/panel/1' };
  const project = projectFor([first, other], '', 'Panels');
  const copy = { ...place(other, [30, 0, 0]), color: '#00ffff' };

  project.assemblies[0].instances.push(copy);

  const piece = { count: 6, layer: 'Cut', sourceId: first.kit!.pathIds![0], start: 0 };
  const linked = (state: Project) => linkedPaint(local, first.canvasId, [piece], [first, other], state);
  const blue = saved(linked(project).change(0, '#0000ff'));

  expect(blue.assemblies[0].instances.map(({ color }) => color)).toEqual(['#0000ff', '#0000ff', '#00ffff']);
  expect(linked(blue).appearance.pieceColors.get(0)).toBe('#0000ff');
  blue.assemblies[0].instances[0].color = '#00ff00';
  expect(linked(blue).appearance.pieceColors.has(0)).toBe(false);
});

it('isolates two Cut layers on separate canvases and leaves unlinked artwork session-local', async () => {
  const { ids, link, parts, project } = await tiger('beamo');

  expect(ids.length).toBeGreaterThan(1);

  const painted = saved(link(0, project).change('Cut', '#abcdef'));

  expect(link(1, painted).appearance.layerColors.has('Cut')).toBe(false);

  const colors = applyLayerColors(parts, painted.layerColors);

  expect(colors.filter((p) => p.canvasId !== ids[0]).every((p) => p.sheets[0].color !== '#abcdef')).toBe(true);

  const plain = linkedPaint(local, 'other', [{ count: 3, layer: 'Cut', start: 0 }], parts, painted);

  expect(plain.change(0, '#aaaaaa')).toEqual({ patch: { pieceColors: new Map([[0, '#aaaaaa']]) } });
});
