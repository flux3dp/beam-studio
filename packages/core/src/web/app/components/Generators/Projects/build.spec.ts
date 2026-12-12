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
