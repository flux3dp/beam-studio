import paper from 'paper';

import { SCENE_PER_MM } from '../../dialogs/RecipeGenerator/constants';

import { buildStack, defaults } from './build';
import { connect } from './contours';
import { scene, type Scene } from './scenes';
import { cutPlanes } from './tones';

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

  test('full detail uses independent artwork with no loose shapes or specks', () => {
    const planes = [...cutPlanes(raster, 6, false, 0, 0)];

    expect(planes).toHaveLength(5);
    planes.forEach(({ pixels }, i) => {
      expect(pixels.every((v, j) => v === raster.planes?.[i][j])).toBe(true);

      const copy = pixels.slice();

      expect(connect({ ...raster, pixels: copy }, 0, 32)).toBe(0);
      expect(copy.every((v, j) => v === pixels[j])).toBe(true);
    });
    // A full silhouette can reach into open sky on the preceding sheet.
    // Re-thresholding the flattened preview would repeat that silhouette.
    expect(planes.some(({ pixels }, i) => i > 0 && pixels.some((v, j) => v && !planes[i - 1].pixels[j]))).toBe(true);
  });

  test.each([2, 3, 4, 5, 6])('each of %i sheets contributes at least 10%% of the visible image', (layers) => {
    const planes = [...cutPlanes(raster, layers, false, 0, 2)];
    const visible = new Uint32Array(layers);

    // Count the frontmost material, including the solid backing seen
    // through the openings. Adjacent aperture areas need not be nested.
    for (let i = 0; i < raster.pixels.length; i++) {
      let j = planes.length;

      while (j > 0 && !planes[j - 1].pixels[i]) j--;

      visible[j]++;
    }

    visible.forEach((area) => expect(area).toBeGreaterThan(raster.pixels.length * 0.1));
  });

  test('the traced cutouts have no self-intersections or tiny holes', () => {
    const stack = buildStack(raster, { ...defaults, layers: 6, pin: 0 }, 'Sheet');

    if (typeof stack === 'string') throw new Error(stack);

    for (const page of stack.pages) {
      // Exclude the common rectangular outline at the end of each page.
      for (const index of page.slice(0, -1)) {
        const path = new paper.Path({ insert: false, pathData: stack.cut[index] });

        expect(path.getIntersections(path)).toHaveLength(0);
        expect(Math.abs(path.area)).toBeGreaterThan(10 * SCENE_PER_MM ** 2);
      }
    }
  });
});
