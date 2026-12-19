import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { create } from 'fontkit';
import paper from 'paper';

import { recipeSheets, recordRecipeKit } from '@core/helpers/generator/recipeKit';

import { buildParts } from '../../beambox/PathPreview/AssemblyLab/buildParts';
import { detectCollisions } from '../../beambox/PathPreview/AssemblyLab/collision';
import { collisionInput } from '../../beambox/PathPreview/AssemblyLab/kinematics';
import { decode, encode, projectFor } from '../../beambox/PathPreview/AssemblyLab/project';
import { collectSources } from '../../beambox/PathPreview/AssemblyLab/sources';
import { SCENE_PER_MM } from '../../dialogs/RecipeGenerator/constants';
import type { RecipeBuild } from '../../dialogs/RecipeGenerator/types';

import { previewParts } from './assemblyPreview';
import { buildProject } from './build';
import { projects } from './catalog';
import { defaultForm, selectStyle } from './form';

jest.mock('uuid', () => ({ v4: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID() }));
jest.mock('../../beambox/PathPreview/AssemblyLab/view', () => ({ createView: jest.fn() }));
jest.mock('@core/app/actions/beambox/font-funcs', () => ({ getFontObj: () => mockFont }));
jest.mock('../../dialogs/RecipeGenerator/builders/buildRecipe', () => ({ loadFont: () => mockFont }));

const mockFont = create(readFileSync(resolve(__dirname, '../../../../assets/assets/fonts/Montserrat-Medium.ttf')));
const pieces: Record<string, number> = {
  G05: 7,
  G08: 2,
  G09: 6,
  G10: 4,
  G16: 2,
  G17: 3,
  G20: 4,
  G23: 2,
  G24: 3,
  G37: 6,
  G39: 28,
  G40: 11,
  G41: 6,
  G43: 12,
  G44: 10,
  G45: 2,
  G46: 3,
  G52: 7,
  G53: 8,
  G54: 6,
  G55: 25,
  G56: 19,
};
const ns = 'http://www.w3.org/2000/svg';

beforeAll(() => paper.setup(document.createElement('canvas')));

async function compare(build: RecipeBuild, count: number) {
  const preview = previewParts(build);
  const svg = document.createElementNS(ns, 'svg');

  svg.setAttribute('viewBox', [0, 0, build.widthMm * SCENE_PER_MM, build.heightMm * SCENE_PER_MM].join(' '));

  const layer = (page: number) => {
    const group = document.createElementNS(ns, 'g');

    group.classList.add('layer');

    if (page) group.setAttribute('display', 'none');

    svg.append(group);

    return group;
  };
  const add = (group: SVGGElement, d: string, mark = false) => {
    const path = document.createElementNS(ns, 'path');

    path.setAttribute('d', d);
    path.setAttribute('stroke', mark ? 'none' : 'black');
    path.setAttribute('fill', mark ? 'black' : 'none');
    group.append(path);

    return path;
  };
  const sheets = recipeSheets(build).map((indices, page) => {
    const element = layer(page);
    const created = indices.map((index) => add(element, build.cut[index]));
    const engrave = build.engravePages?.[page] ?? (page ? [] : build.engrave.map((_, i) => i));
    const marks = engrave.length ? layer(page) : undefined;

    if (marks) for (const index of engrave) add(marks, build.engrave[index], true);

    return { created, indices, layer: { element }, marks };
  });

  recordRecipeKit('Project', build.parts!, sheets, {
    template: build.parts!.some((p) => !!p.panels),
    viewDirection: build.viewDirection,
  });

  const root = new DOMParser().parseFromString(
    new XMLSerializer().serializeToString(svg),
    'image/svg+xml',
  ).documentElement;
  const parts = buildParts(await collectSources(root, ['c0'], new AbortController().signal), ['c0']);
  const project = projectFor(parts, '', 'Assembly');
  const [assembly] = project.assemblies;

  expect(assembly.instances).toHaveLength(count);
  expect(preview).toHaveLength(count);
  expect(parts).toHaveLength(count);
  expect(decode(encode(project))).toEqual(project);

  const library = new Map(parts.map((part) => [part.id, part]));

  for (const expected of preview) {
    const actual = parts.find(
      (part) =>
        part.name === expected.name && part.kit?.pose.position.every((n, i) => n === expected.kit?.pose.position[i]),
    );

    expect(actual?.kit?.engravingColor).toEqual(expected.kit?.engravingColor);
    expect(actual?.kit?.interior).toEqual(expected.kit?.interior);
    expect(actual?.kit?.viewDirection).toEqual(expected.kit?.viewDirection);
    expect(actual?.kit?.pose.rotation).toEqual(expected.kit?.pose.rotation);
    expect(
      assembly.instances
        .find((instance) => instance.partId === actual?.id)
        ?.position.every((coordinate, index) => coordinate === expected.kit?.pose.position[index]),
    ).toBe(true);
    expect(actual?.sheets[0].color).toEqual(expected.sheets[0].color);
    expect(actual?.sheets[0].material).toEqual(expected.sheets[0].material);
    expect(actual?.sheets[0].opacity).toEqual(expected.sheets[0].opacity);
    expect(actual?.sheets[0].art?.paths).toEqual(expected.sheets[0].art?.paths);
    expect(
      Buffer.from(actual!.sheets[0].positions.buffer).equals(Buffer.from(expected.sheets[0].positions.buffer)),
    ).toBe(true);

    const uv = expected.sheets[0].uv;

    if (uv) expect(Buffer.from(actual!.sheets[0].uv!.buffer).equals(Buffer.from(uv.buffer))).toBe(true);
  }
  expect(detectCollisions(collisionInput(assembly, library))).toEqual([]);
}

test.each(projects)('$id preserves kit geometry on reopening or stays a flat project', async (project) => {
  const result = await buildProject(project, defaultForm(project));

  if (!('build' in result)) throw new Error(JSON.stringify(result));

  const count = pieces[project.id];

  if (count) await compare(result.build, count);
  else expect(result.build.parts).toBeUndefined();
});

test('the print frame includes a caption on the right sheet when the backing is split', async () => {
  const project = projects.find((p) => p.id === 'G15')!;
  const form = defaultForm(project);

  Object.assign(form.dimensions, { back: '2', layout: '1', separate: '1' });

  const result = await buildProject(project, form);

  if (!('build' in result)) throw new Error(JSON.stringify(result));

  await compare(result.build, 3);
});

test.each([
  [0, 6],
  [1, 5],
  [2, 6],
  [3, 9],
  [4, 14],
  [5, 7],
  [6, 10],
  [7, 6],
])('paper style %i reopens as a folded shell with its display window', async (style, faces) => {
  const project = projects.find((p) => p.id === 'G54')!;
  const form = defaultForm(project);

  Object.assign(form.dimensions, { style: String(style), window: '1' });

  const result = await buildProject(project, form);

  if (!('build' in result)) throw new Error(JSON.stringify(result));

  await compare(result.build, faces);
  expect(previewParts(result.build).filter((piece) => piece.sheets[0].contours.length > 1)).toHaveLength(
    style === 5 ? 6 : 1,
  );
});

test.each([4, 5].flatMap((style) => Array.from({ length: 10 }, (_, i) => [style, i + 3])))(
  'folds carton %i with %i sides without interference',
  async (style, sides) => {
    const project = projects.find((p) => p.id === 'G54')!;
    const form = defaultForm(project);

    Object.assign(form.dimensions, {
      height: '38.5',
      sides: String(sides),
      stock: '0.8',
      style: String(style),
      window: '2',
    });

    const result = await buildProject(project, form);

    if (!('build' in result)) throw new Error(JSON.stringify(result));

    await compare(result.build, (sides + 1) * (style === 4 ? 2 : 1));
  },
);

test.each(['G53', 'G55', 'G56'])('%s separates pieces only in the inspection view', async (id) => {
  const project = projects.find((p) => p.id === id)!;
  const form = defaultForm(project);

  if (id === 'G53') form.dimensions.lid = '1';

  const result = await buildProject(project, form);

  if (!('build' in result)) throw new Error(JSON.stringify(result));

  const original = structuredClone(result.build);
  const parts = previewParts(result.build, true);
  const library = new Map(parts.map((piece) => [piece.id, piece]));
  const instances = parts.map((piece) => ({ ...piece.kit!.pose, anchors: [], id: piece.id, partId: piece.id }));

  expect(instances.some((item, i) => item.position.some((v, j) => v !== original.parts![i].position[j]))).toBe(true);
  expect(detectCollisions(collisionInput({ id, instances, joints: [], name: id }, library))).toEqual([]);
  expect(result.build).toEqual(original);
  await compare(result.build, parts.length);
});

test.each([19, 16, 16, 21, 11, 21, 17, 13].map((pieces, style) => ({ pieces, style })))(
  'house $style preserves its recommended proportions, interior shading and street view on reopen',
  async ({ pieces, style }) => {
    const project = projects.find((p) => p.id === 'G56')!;
    const form = defaultForm(project);

    form.dimensions = selectStyle(project, form, project.fields[0], String(style));

    const result = await buildProject(project, form);

    if (!('build' in result)) throw new Error(JSON.stringify(result));

    expect(result.build.viewDirection).toHaveLength(3);
    expect(result.build.parts?.every((p) => p.interior)).toBe(true);
    await compare(result.build, pieces);
  },
);

describe.each([0, 1])('Vehicle construction %i', (construction) => {
  const shell = [25, 24, 23, 22, 22, 21, 20, 20, 26, 24, 24, 28];

  test.each(shell.map((count, style) => ({ count, style })))(
    'style $style preserves its engraving, poses and clearances on reopen',
    async ({ count, style }) => {
      const project = projects.find((p) => p.id === 'G55')!;
      const form = defaultForm(project);

      Object.assign(form.dimensions, { construction: String(construction), style: String(style) });

      const result = await buildProject(project, form);

      if (!('build' in result)) throw new Error(JSON.stringify(result));

      await compare(result.build, construction ? (style === 6 ? 19 : [0, 1, 8, 11].includes(style) ? 20 : 16) : count);
    },
  );

  test.each([
    { boom: '45', bucket: '-20', style: '6' },
    { passenger: '1', style: '7' },
  ])('reopens customized style $style', async (settings) => {
    const project = projects.find((p) => p.id === 'G55')!;
    const form = defaultForm(project);

    Object.assign(form.dimensions, settings, { construction: String(construction) });

    const result = await buildProject(project, form);

    if (!('build' in result)) throw new Error(JSON.stringify(result));

    await compare(result.build, settings.style === '6' ? (construction ? 19 : 20) : construction ? 16 : shell[7]);
  });
});
