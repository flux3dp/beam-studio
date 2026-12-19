import {
  getMagicWandFilter,
  getPreviewFilter,
  getWandOverlay,
  sampleWand,
  updateWandTolerance,
  wandSummary,
} from './getMagicWandFilter';

const image = (...rows: string[]) => {
  const source = new ImageData(rows[0].length, rows.length);

  for (const [pixel, code] of [...rows.join('')].entries()) {
    if (code === '.') continue;

    source.data.set(code === 'x' ? [10, 10, 10, 255] : [255, 212, 93, 255], pixel * 4);
  }

  return source;
};

const alphas = ({ data }: ImageData) => Array.from(data.filter((_, i) => i % 4 === 3));

describe('Magic Wand selection', () => {
  it('uses a single connected region by default, without wrapping at the edge, crossing transparency or diagonals', () => {
    const source = image('oo.xo', 'xxoxx', 'o.xoo');
    const point = { tolerance: 40, x: 0.92, y: 0.01 };

    getMagicWandFilter(source, point)!(source);
    expect(alphas(source)).toEqual([0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 0, 255, 255, 255]);
    expect(getMagicWandFilter(source, point)).toBeNull();
    expect(getMagicWandFilter(source, { ...point, x: -0.1 })).toBeNull();
    expect(getMagicWandFilter(source, { ...point, x: 5 })).toBeNull();
  });

  it('uses squared RGB distance to the original sample, including partially transparent pixels', () => {
    const source = new ImageData(5, 1);

    source.data.set([0, 0, 0, 255, 24, 32, 0, 127, 24, 33, 0, 128, 0, 0, 0, 0, 0, 0, 0, 90]);

    const adjacent = sampleWand(source, { x: 0, y: 0 }, 40, { all: false })!;
    const all = { ...adjacent, all: true };

    expect(wandSummary(adjacent)).toEqual({ count: 1, wouldClear: false });
    expect(wandSummary(all)).toEqual({ count: 2, wouldClear: false });
    expect(sampleWand(source, { x: 3, y: 0 }, 40, all)).toBeNull();
    expect(sampleWand(source, { x: 2, y: 1 }, 40, all)).toBeNull();
    expect(alphas(source)).toEqual([255, 127, 128, 0, 90]);
    getPreviewFilter(all)!(source);
    expect(alphas(source)).toEqual([0, 0, 128, 0, 0]);
  });

  it('previews 12 holes and one mark, toggles just the mark and commits precisely the overlay pixels', () => {
    const source = image(
      'ooooooooooooooo',
      'oxxxxxxxxxxxxxo',
      'oxoxoxoxoxxxoxo',
      'oxxxxxxxxxxxxxo',
      'oxoxoxoxoxooooo',
      'oxxxxxxxxxooooo',
      'oxoxoxoxoxooooo',
      'oxxxxxxxxxooooo',
      'ooooooooooooooo',
    );
    const before = alphas(source);
    const point = { x: 12, y: 2 };
    const outside = sampleWand(source, { x: 0, y: 0 }, 40, { all: false })!;
    const all = { ...outside, all: true };
    const protectedMark = sampleWand(source, point, 40, all)!;

    expect(wandSummary(outside).count).toBe(1);
    expect(wandSummary(all).count).toBe(14);
    expect(wandSummary(protectedMark).count).toBe(13);
    expect(wandSummary(sampleWand(source, point, 40, protectedMark)!).count).toBe(14);
    expect(wandSummary({ ...protectedMark, all: false }).count).toBe(1);

    const changed = updateWandTolerance(protectedMark.selection, 50);
    const overlay = alphas(getWandOverlay(changed, true));

    expect(overlay[2 * source.width + 12]).toBe(0);
    expect(overlay[2 * source.width + 2]).toBe(255);
    expect(alphas(source)).toEqual(before);
    getPreviewFilter({ all: true, selection: changed })!(source);
    expect(alphas(source)).toEqual(overlay.map((alpha) => (alpha ? 0 : 255)));
    expect(alphas(source)[2 * source.width + 12]).toBe(255);
    expect(alphas(source)[2 * source.width + 1]).toBe(255);
  });

  it('retains the whole excluded mark when a sampled edge drops out of tolerance', () => {
    const source = image('xxxx');

    source.data[4] = 240;
    source.data[8] = 35;

    const preview = sampleWand(source, { x: 0, y: 0 }, 40, { all: true })!;
    const mark = sampleWand(source, { x: 2, y: 0 }, 40, preview)!;
    const reduced = updateWandTolerance(mark.selection, 20);
    const restored = updateWandTolerance(reduced, 40);

    expect(alphas(getWandOverlay(reduced, true))).toEqual([255, 0, 0, 0]);
    expect(wandSummary({ all: true, selection: restored }).count).toBe(1);
    getPreviewFilter({ all: true, selection: restored })!(source);
    expect(alphas(source)).toEqual([0, 255, 255, 255]);
  });

  it('remembers both exceptions after a temporary merge until explicitly included again', () => {
    const source = image('xxxxx');

    source.data[4] = 240;
    source.data[12] = 65;

    const preview = sampleWand(source, { x: 0, y: 0 }, 40, { all: true })!;
    const first = sampleWand(source, { x: 2, y: 0 }, 40, preview)!;
    const both = sampleWand(source, { x: 4, y: 0 }, 40, first)!;
    const merged = updateWandTolerance(both.selection, 60);
    const restored = updateWandTolerance(merged, 40);

    expect(merged.excluded.size).toBe(1);
    expect(restored.excluded.size).toBe(2);
    expect(alphas(getWandOverlay(restored, true))).toEqual([255, 0, 0, 0, 0]);

    const included = sampleWand(source, { x: 2, y: 0 }, 60, { all: true, selection: merged })!;

    expect(updateWandTolerance(included.selection, 40).excluded.size).toBe(0);
    expect(updateWandTolerance(merged, 40).excluded.size).toBe(2);
  });

  it('can resample a different color, then protects against all visible pixels or no pixels being selected', () => {
    const source = image('oooxxx', 'ooo...');
    const preview = sampleWand(source, { x: 0, y: 1 }, 40, { all: true })!;
    const resampled = sampleWand(source, { x: 3, y: 0 }, 40, preview)!;

    expect(resampled.selection.sample).toBe(3);
    expect(getPreviewFilter(sampleWand(source, { x: 5, y: 0 }, 40, resampled)!)).toBeNull();

    const flat = image('ooo...', 'ooo..o');
    const all = sampleWand(flat, { x: 0, y: 0 }, 40, { all: true })!;

    expect(wandSummary(all)).toEqual({ count: 2, wouldClear: true });
    expect(getPreviewFilter(all)).toBeNull();
    expect(getPreviewFilter({ ...all, all: false })).toBeInstanceOf(Function);
    expect(getPreviewFilter(sampleWand(flat, { x: 5, y: 1 }, 40, all)!)).toBeInstanceOf(Function);
  });
});

it('blocks a direct click that would remove every visible pixel and still permits separated matches', () => {
  const warning = jest.fn();
  const solid = image('..xx', '..xx');
  const separated = image('x.xx');
  const point = { tolerance: 40, x: 2, y: 0 };

  expect(getMagicWandFilter(solid, point, warning)).toBeNull();
  expect(warning).toHaveBeenCalledTimes(1);
  expect(alphas(solid)).toEqual([0, 0, 255, 255, 0, 0, 255, 255]);
  getMagicWandFilter(separated, point, warning)!(separated);
  expect(alphas(separated)).toEqual([255, 0, 0, 0]);
  expect(warning).toHaveBeenCalledTimes(1);
});
