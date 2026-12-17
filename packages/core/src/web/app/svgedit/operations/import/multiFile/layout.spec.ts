import type { NestJob, NestResult } from '@core/app/components/dialogs/smartNest/placement';
import { trySwiftray } from '@core/app/components/dialogs/smartNest/swiftray';
import { getBBoxFromElements } from '@core/app/svgedit/utils/getBBox';

import { measureDesign, OversizedDesignError, planLayout } from './layout';
import type { MultiFileOptions } from './types';

jest.mock('@core/app/components/dialogs/smartNest/swiftray', () => ({ trySwiftray: jest.fn() }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({ getBBoxFromElements: jest.fn() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({}));

const options: MultiFileOptions = {
  gapX: 2,
  gapY: 3,
  height: 100,
  mergeBy: 'name',
  mode: 'auto',
  nesting: false,
  width: 100,
};
const nesting = { ...options, nesting: true };
const design = (width: number, height: number) => ({ height, width, x: 17, y: 58 });
const move = (id: number, x = 0, y = 0, rotation = 0) => ({ id, rotation, x, y });
const mockNest = jest.mocked(trySwiftray);

beforeEach(() => {
  mockNest.mockReset();
});

describe('multi-file automatic arrangement', () => {
  test('places the largest bounding boxes first with stable ties, independent row and column gaps, and no edge gap', async () => {
    const files = [design(400, 350), design(600, 600), design(380, 400), design(600, 370), design(380, 400)];

    expect(await planLayout(files, options)).toEqual([
      [
        { index: 1, rotation: 0, x: 0, y: 0 },
        { index: 3, rotation: 0, x: 0, y: 630 },
      ],
      [
        { index: 2, rotation: 0, x: 0, y: 0 },
        { index: 4, rotation: 0, x: 400, y: 0 },
        { index: 0, rotation: 0, x: 0, y: 430 },
      ],
    ]);
    expect(mockNest).not.toHaveBeenCalled();
  });

  test('keeps exact fits on the sheet and never drops or reorders equal-sized overflow designs', async () => {
    const files = Array.from({ length: 50 }, () => design(490, 485));
    const pages = await planLayout(files, options);

    expect(pages).toHaveLength(13);
    expect(pages[0]).toEqual([
      { index: 0, rotation: 0, x: 0, y: 0 },
      { index: 1, rotation: 0, x: 510, y: 0 },
      { index: 2, rotation: 0, x: 0, y: 515 },
      { index: 3, rotation: 0, x: 510, y: 515 },
    ]);
    expect(pages.flat().map(({ index }) => index)).toEqual(files.map((_, i) => i));
  });

  test('reports the original index of an oversized design before publishing anything', async () => {
    const files = [design(100, 20), design(1000.1, 500)];

    await expect(planLayout(files, options)).rejects.toBeInstanceOf(OversizedDesignError);
    await expect(planLayout(files, options)).rejects.toMatchObject({ index: 1 });
    await expect(planLayout(files, nesting)).rejects.toMatchObject({ index: 1 });
    expect(mockNest).not.toHaveBeenCalled();
  });

  test('separate mode keeps order without forcing a fit, rotation or nesting', async () => {
    const files = [design(30, 40), design(2000, 100)];

    expect(await planLayout(files, { ...nesting, mode: 'separate' })).toEqual([
      [{ index: 0, rotation: 0, x: 0, y: 0 }],
      [{ index: 1, rotation: 0, x: 0, y: 0 }],
    ]);
    expect(mockNest).not.toHaveBeenCalled();
  });

  test('requires a finite sheet and nonnegative gaps', async () => {
    await expect(planLayout([design(30, 40)], { ...options, gapX: -1 })).rejects.toThrow();
    await expect(planLayout([design(30, 40)], { ...options, height: Number.NaN })).rejects.toThrow();
  });
});

const solve = (answer: NestResult) => {
  mockNest.mockImplementation((_job, receive, finish) => {
    receive(answer);
    finish();

    return jest.fn();
  });
};

describe('whole-design nesting', () => {
  test('uses a single post-rotation origin per file and validates each sheet independently', async () => {
    solve({ paths: [], placements: [[move(1, 500, 0, 90), move(0, 1000, 1000, 180)], [move(2, 0, 600, 270)]] });

    const files = [design(400, 500), design(400, 500), design(600, 700)];

    expect(await planLayout(files, nesting)).toEqual([
      [
        { index: 1, rotation: 90, x: 0, y: 0 },
        { index: 0, rotation: 180, x: expect.closeTo(600), y: 500 },
      ],
      [{ index: 2, rotation: 270, x: expect.closeTo(0), y: expect.closeTo(0) }],
    ]);
  });

  test('can use the recess of a vector outline while preserving hidden layers and using the larger requested gap', async () => {
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    group.setAttribute('class', 'layer');
    group.setAttribute('display', 'none');
    group.innerHTML = '<path d="M17 58H517V158H117V558H17Z" fill="none"/>';
    jest.mocked(getBBoxFromElements).mockImplementationOnce(() => {
      expect(group.getAttribute('display')).toBe('inline');

      return design(500, 500);
    });

    const geometry = measureDesign([group.querySelector('path')!], true);

    expect(group.getAttribute('display')).toBe('none');
    expect(geometry.outline).toContainEqual({ x: 100, y: 100 });

    solve({ paths: [], placements: [[move(0), move(1, 130, 130)]] });

    const pages = await planLayout([geometry, geometry], { ...nesting, height: 63, width: 63 });

    expect(pages).toEqual([
      [
        { index: 0, rotation: 0, x: 0, y: 0 },
        { index: 1, rotation: 0, x: 130, y: 130 },
      ],
    ]);
    expect(mockNest.mock.calls[0][0]).toMatchObject<Partial<NestJob>>({
      boundary: { maxX: 660, maxY: 660, minX: -30, minY: -30 },
      rotations: 4,
      spacing: 30,
    });
  });

  test('includes the sampled arc tolerance and keeps disconnected layers inside one envelope', () => {
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    group.innerHTML = '<circle cx="267" cy="308" r="250"/><path d="M700 58 H717 V558 H700 Z"/>';
    jest.mocked(getBBoxFromElements).mockReturnValueOnce(design(500, 500)).mockReturnValueOnce(design(700, 500));

    const circle = group.querySelector('circle')!;
    const round = measureDesign([circle], true).outline!;
    const both = measureDesign([circle, group.querySelector('path')!], true).outline!;

    expect(Math.min(...round.map(({ x }) => x))).toBeLessThan(0);
    expect(Math.max(...round.map(({ x }) => x))).toBeGreaterThan(500);
    expect(Math.min(...both.map(({ x }) => x))).toBeLessThan(0);
    expect(Math.max(...both.map(({ x }) => x))).toBeGreaterThan(700);
  });

  test('reserves a full box for a bitmap and restores hidden layers even after measurement failure', () => {
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    group.setAttribute('class', 'layer');
    group.setAttribute('display', 'none');
    group.innerHTML = '<image width="50" height="40"/>';
    jest.mocked(getBBoxFromElements).mockReturnValueOnce(design(50, 40)).mockReturnValueOnce(design(0, 0));
    expect(measureDesign([group.querySelector('image')!], true)).toEqual(design(50, 40));
    expect(() => measureDesign([group.querySelector('image')!], true)).toThrow();
    expect(group.getAttribute('display')).toBe('none');
  });

  test.each<[string, NestResult]>([
    ['missing', { paths: [{ id: 0 }], placements: [[move(1)]] }],
    ['overlap', { paths: [], placements: [[move(0), move(1)]] }],
    ['duplicate', { paths: [], placements: [[move(0), move(0, 500)]] }],
    ['out of bounds', { paths: [], placements: [[move(0), move(1, 601)]] }],
    ['insufficient gap', { paths: [], placements: [[move(0), move(1, 429)]] }],
  ])('rejects %s worker results and falls back to a complete layout', async (_, result) => {
    solve(result);
    expect(await planLayout([design(400, 1000), design(400, 1000)], nesting)).toEqual([
      [
        { index: 0, rotation: 0, x: 0, y: 0 },
        { index: 1, rotation: 0, x: 430, y: 0 },
      ],
    ]);
  });

  test('stops the running nesting worker immediately when the preview settings change', async () => {
    const stop = jest.fn();
    const controller = new AbortController();

    mockNest.mockReturnValueOnce(stop);

    const layout = planLayout([design(100, 100), design(100, 100)], nesting, controller.signal);

    controller.abort();
    expect(stop).toHaveBeenCalledTimes(1);
    await expect(layout).resolves.toHaveLength(1);
  });

  test('terminates a stalled search and retains quarter-turn placement for a tall design', async () => {
    jest.useFakeTimers();

    try {
      const stop = jest.fn();

      mockNest.mockReturnValueOnce(stop);

      const plan = planLayout([design(400, 900), design(100, 100)], { ...nesting, height: 60 });

      jest.advanceTimersByTime(5000);
      expect(stop).toHaveBeenCalledTimes(1);
      expect((await plan)[0][0]).toEqual({ index: 0, rotation: 90, x: 0, y: 0 });
    } finally {
      jest.useRealTimers();
    }
  });
});
