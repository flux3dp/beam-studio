import paper from 'paper';

import { SCENE_PER_MM } from '../../dialogs/RecipeGenerator/constants';

import { buildStack, defaults } from './build';
import { scene, type Scene } from './scenes';

const scenes: Scene[] = ['alpine', 'coast', 'village'];

beforeAll(() => paper.setup(document.createElement('canvas')));

describe.each(scenes)('%s shadowbox', (id) => {
  const raster = scene(id);

  test.each([2, 3, 4, 5, 6])('all %i sheets retain distinct supported silhouettes', (layers) => {
    const stack = buildStack(raster, { ...defaults, layers }, 'Sheet');

    if (typeof stack === 'string') throw new Error(stack);

    expect(stack.pages).toHaveLength(layers);
    expect(stack.bridges).toBe(0);
    expect(stack.widthMm).toBe(148);
    expect(stack.heightMm).toBeCloseTo(104);

    const sheets = stack.pages.map((indices) => indices.map((i) => stack.cut[i]).join(' '));

    expect(new Set(sheets).size).toBe(layers);
    expect(stack.cut.every((path) => path.startsWith('M') && path.endsWith('Z'))).toBe(true);
  });

  test('each default panel reveals at least 10% of the artwork through the next cut', () => {
    const stack = buildStack(raster, { ...defaults, pin: 0 }, 'Sheet');

    if (typeof stack === 'string') throw new Error(stack);

    const w = stack.widthMm - 2 * defaults.rim;
    const h = stack.heightMm - 2 * defaults.rim;
    const aperture = w * h * SCENE_PER_MM ** 2;
    // Each sheet ends with the identical rectangular outline. All earlier
    // paths are voids. With no pins, only the scene contributes to their area.
    const openings = stack.pages.map((indices) =>
      indices.slice(0, -1).reduce((total, index) => {
        const path = new paper.Path({ insert: false, pathData: stack.cut[index] });

        return total + Math.abs(path.area);
      }, 0),
    );

    openings.forEach((area, i) => {
      expect((openings[i + 1] ?? aperture) - area).toBeGreaterThan(aperture * 0.1);
    });
  });
});
