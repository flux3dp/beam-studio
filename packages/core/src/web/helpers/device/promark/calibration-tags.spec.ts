import {
  buildTagScene,
  getTagCorners,
  getTagOuterCorners,
  pairTags,
  TAG_LAYOUT,
  TAG_SIZE_MM,
} from './calibration-tags';

const layer = { fillInterval: 0.03, frequency: 27, power: 60, pulseWidth: 500, speed: 3000 };

describe('Promark calibration tags', () => {
  test.each(Object.keys(TAG_LAYOUT).map(Number))('the %i mm layout is symmetric about the field centre', (width) => {
    const [near, far] = TAG_LAYOUT[width];

    expect(near + far + TAG_SIZE_MM).toBe(width);
    expect(near).toBeGreaterThan(0);
    expect(far - near).toBeGreaterThan(TAG_SIZE_MM);
  });

  test('corners run clockwise from each tag top-left, with ids 0 / 1 / 2 / 3 in the corners', () => {
    expect(getTagCorners(220)).toEqual([
      {
        corners: [
          [20, 20],
          [40, 20],
          [40, 40],
          [20, 40],
        ],
        id: 0,
      },
      {
        corners: [
          [180, 20],
          [200, 20],
          [200, 40],
          [180, 40],
        ],
        id: 1,
      },
      {
        corners: [
          [20, 180],
          [40, 180],
          [40, 200],
          [20, 200],
        ],
        id: 2,
      },
      {
        corners: [
          [180, 180],
          [200, 180],
          [200, 200],
          [180, 200],
        ],
        id: 3,
      },
    ]);
  });

  test('the outer corners are the corners of the tag area', () => {
    expect(getTagOuterCorners(70)).toEqual([
      [10, 10],
      [60, 10],
      [10, 60],
      [60, 60],
    ]);
  });

  test('the scene places each tag in scene px with the layer parameters', () => {
    const scene = buildTagScene(70, layer);
    const doc = new DOMParser().parseFromString(scene, 'image/svg+xml');
    const paths = Array.from(doc.querySelectorAll('path'));

    expect(doc.documentElement.getAttribute('width')).toBe('700');
    expect(paths.map((path) => path.getAttribute('transform'))).toEqual([
      `translate(100 100) scale(${200 / 6})`,
      `translate(400 100) scale(${200 / 6})`,
      `translate(100 400) scale(${200 / 6})`,
      `translate(400 400) scale(${200 / 6})`,
    ]);

    const g = doc.querySelector('g')!;

    expect(g.getAttribute('data-speed')).toBe('3000');
    expect(g.getAttribute('data-strength')).toBe('60');
    expect(g.getAttribute('data-fillInterval')).toBe('0.03');
  });

  test('every tag keeps its engraved border: full first and last row, first and last cell of the rows between', () => {
    const doc = new DOMParser().parseFromString(buildTagScene(220, layer), 'image/svg+xml');

    doc.querySelectorAll('path').forEach((path) => {
      const runs = [...path.getAttribute('d')!.matchAll(/M(\d) (\d)h(\d)/g)].map(([, x, y, w]) => [+x, +y, +w]);

      expect(runs).toContainEqual([0, 0, 6]);
      expect(runs).toContainEqual([0, 5, 6]);
      [1, 2, 3, 4].forEach((row) => {
        expect(runs.some(([x, y]) => y === row && x === 0)).toBe(true);
        expect(runs.some(([x, y, w]) => y === row && x + w === 6)).toBe(true);
      });
    });
  });
});

describe('pairTags', () => {
  const tag = (id: number, x = id) => ({
    corners: [
      [x, 0],
      [x + 1, 0],
      [x + 1, 1],
      [x, 1],
    ] as Array<[number, number]>,
    id,
  });

  test('pairs the corners of each id with its bed corners, in layout order, ignoring other ids', () => {
    const res = pairTags([tag(3), tag(23), tag(1), tag(2), tag(0)], 220);

    expect(res.success).toBe(true);

    if (!res.success) return;

    expect(res.imgPoints.slice(0, 4)).toEqual(tag(0).corners);
    expect(res.imgPoints.slice(12)).toEqual(tag(3).corners);
    expect(res.refPoints).toEqual(getTagCorners(220).flatMap(({ corners }) => corners));
  });

  test('a missing tag fails with the number found and starts the manual steps from the found tags', () => {
    // an image that is an affine map of the bed: the missing corner is placed exactly
    const toImage = ([x, y]: [number, number]): [number, number] => [2 * x + 0.5 * y + 100, -0.3 * x + 3 * y + 50];
    const seen = getTagCorners(220)
      .filter(({ id }) => id !== 2)
      .map(({ corners, id }) => ({ corners: corners.map(toImage), id }));
    const [tl, tr, bl, br] = getTagOuterCorners(220);
    // a found tag gives its own outer corner, not the fit's: moved a little, it stays where it was found
    const movedTl: [number, number] = [toImage(tl)[0] + 0.4, toImage(tl)[1]];

    seen[0].corners[0] = movedTl;

    const res = pairTags(seen, 220);

    expect(res).toMatchObject({ found: 3, reason: 'NOT_ENOUGH_MARKS', success: false });

    const { initialPoints } = res as { initialPoints: Array<[number, number]> };

    expect(initialPoints[0]).toEqual(movedTl);
    [toImage(tr), toImage(bl), toImage(br)].forEach(([x, y], i) => {
      expect(initialPoints[i + 1][0]).toBeCloseTo(x, 0);
      expect(initialPoints[i + 1][1]).toBeCloseTo(y, 0);
    });
  });

  test('with no tag found there is nothing to start the manual steps from', () => {
    expect(pairTags([tag(23)], 220)).toEqual({
      found: 0,
      initialPoints: undefined,
      reason: 'NOT_ENOUGH_MARKS',
      success: false,
    });
  });

  test('a repeated id fails rather than picking one', () => {
    expect(pairTags([tag(0), tag(1), tag(2), tag(3), tag(1, 50)], 220)).toEqual({
      found: 4,
      reason: 'DUPLICATE_TAG',
      success: false,
    });
  });
});
