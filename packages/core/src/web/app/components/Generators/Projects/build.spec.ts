import { readFileSync } from 'fs';
import { resolve } from 'path';

import { create } from 'fontkit';
import paper from 'paper';

import { buildProject } from './build';
import { projects } from './catalog';
import { defaultForm } from './form';

const mockGetFont = jest.fn();

jest.mock('@core/app/actions/beambox/font-funcs', () => ({ getFontObj: (face: unknown) => mockGetFont(face) }));
jest.mock('../../dialogs/RecipeGenerator/builders/buildRecipe', () => ({
  loadFont: () => {
    throw new Error('No remote lookup for bundled fonts');
  },
}));

beforeAll(() => paper.setup(document.createElement('canvas')));

const face = create(readFileSync(resolve(__dirname, '../../../../assets/assets/fonts/Montserrat-Medium.ttf')));

beforeEach(() => {
  jest.clearAllMocks();
  mockGetFont.mockResolvedValue(face);
});

test.each(projects)('$id resolves a finite, ready drawing from its default form', async (project) => {
  const result = await buildProject(project, defaultForm(project));

  if (!('build' in result)) throw new Error(JSON.stringify(result));

  expect(result.build.cut.length).toBeGreaterThan(0);
  expect(result.build.widthMm).toBeLessThanOrEqual(300);
  expect(result.build.heightMm).toBeLessThanOrEqual(210);
  expect(mockGetFont).toHaveBeenCalledTimes(project.text || project.numbered ? 1 : 0);
});
test('bundled Lobster goes to local assets and missing glyphs never yield an incomplete name', async () => {
  const project = projects.find((p) => p.id === 'G03')!;
  const result = await buildProject(project, {
    ...defaultForm(project),
    font: { family: 'Lobster', postscriptName: 'Lobster-Regular' },
    text: 'Sara\n芳',
  });

  expect(mockGetFont).toHaveBeenCalledWith(expect.objectContaining({ postscriptName: 'Lobster-Regular' }));
  expect(result).toEqual({ fontIssue: { characters: ['芳'], code: 'missing_glyphs' } });
});

test('ticket captions and serials move with their own panels and remain individually editable', async () => {
  const project = projects.find(({ id }) => id === 'G13')!;
  const result = await buildProject(project, defaultForm(project));

  if (!('build' in result)) throw new Error(JSON.stringify(result));

  const labels = Object.values(result.build.labels!);

  expect(labels.map(({ text }) => text)).toEqual([
    'JAZZ NIGHT',
    '001',
    'JAZZ NIGHT',
    '002',
    'JAZZ NIGHT',
    '003',
    'JAZZ NIGHT',
    '004',
  ]);
  expect(labels[2].x - labels[0].x).toBeCloseTo(830);
  expect(labels[4].y - labels[0].y).toBeCloseTo(350);
  expect(labels.every(({ size }) => size > 0)).toBe(true);
});

test('a ruler rotated to fit the work area also rotates the editable graduations', async () => {
  const project = projects.find(({ id }) => id === 'G51')!;
  const result = await buildProject(project, defaultForm(project), { height: 600, width: 80 });

  if (!('build' in result)) throw new Error(JSON.stringify(result));

  const labels = Object.values(result.build.labels!);

  expect(labels.length).toBeGreaterThan(3);
  expect(labels.every(({ angle }) => angle === 90)).toBe(true);
  expect(labels[1].y).toBeGreaterThan(labels[0].y);
});
