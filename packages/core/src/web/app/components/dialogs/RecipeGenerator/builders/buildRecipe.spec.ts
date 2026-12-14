const mockGetFontOfPostscriptName = jest.fn();
const mockGetFontObj = jest.fn();

jest.mock('@core/app/actions/beambox/font-funcs', () => ({
  __esModule: true,
  default: { getFontOfPostscriptName: (...args: any[]) => mockGetFontOfPostscriptName(...args) },
  getFontObj: (...args: any[]) => mockGetFontObj(...args),
}));

jest.mock('@core/helpers/fonts/getDefaultFont', () => () => ({
  font_family: 'Noto Sans',
  font_postscriptName: 'NotoSans-Regular',
}));

import { buildRecipe, getDefaultFontRef, loadFont } from './buildRecipe';

// a face whose every glyph is a 600 × 700 box; it cannot draw 工
const fakeFont = {
  hasGlyphForCodePoint: (codePoint: number) => codePoint < 0x3000,
  layout: (text: string) => ({
    glyphs: Array.from(text, () => ({
      path: {
        transform: (_a: number, _b: number, _c: number, _d: number, e: number, f: number) => ({
          toSVG: () => `M${e},${f - 700}L${e + 600},${f - 700}L${e + 600},${f}L${e},${f}Z`,
        }),
      },
    })),
    positions: Array.from(text, () => ({ xAdvance: 650, xOffset: 0, yOffset: 0 })),
  }),
  unitsPerEm: 1000,
};

const coaster = { font: null, motif: 'none', shape: 'circle', sizeMm: 90, text: '' } as const;

describe('buildRecipe', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetFontOfPostscriptName.mockImplementation((postscriptName: string) => ({ family: 'X', postscriptName }));
    mockGetFontObj.mockResolvedValue(fakeFont);
  });

  test('a coaster without text needs no font at all', async () => {
    const onLoadingFont = jest.fn();
    const outcome = await buildRecipe('coaster', { ...coaster, motif: 'leaf' }, { onLoadingFont });

    expect(outcome).toMatchObject({ build: { engrave: [expect.any(String)], font: null }, ok: true });
    expect(mockGetFontObj).not.toHaveBeenCalled();
    expect(onLoadingFont).not.toHaveBeenCalled();
  });

  test('text uses the editor default font unless the user picked one, and reports it', async () => {
    const onLoadingFont = jest.fn();
    const outcome = await buildRecipe('coaster', { ...coaster, text: 'Tea' }, { onLoadingFont });

    expect(onLoadingFont).toHaveBeenCalledTimes(1);
    expect(mockGetFontObj).toHaveBeenCalledWith({ family: 'X', postscriptName: 'NotoSans-Regular' });
    expect(outcome).toMatchObject({
      build: {
        engrave: [expect.any(String)],
        font: { family: 'Noto Sans', postscriptName: 'NotoSans-Regular' },
        labels: { 0: { size: expect.any(Number), text: 'Tea' } },
      },
      ok: true,
    });

    const picked = { family: 'Lobster', postscriptName: 'Lobster-Regular' };

    expect(await buildRecipe('coaster', { ...coaster, font: picked, text: 'Tea' })).toMatchObject({
      build: { font: picked },
    });
  });

  test('a face that does not load is reported on the font field, never replaced', async () => {
    mockGetFontObj.mockResolvedValue(undefined);

    expect(await buildRecipe('coaster', { ...coaster, text: 'Tea' })).toEqual({
      issues: { font: { code: 'font_unavailable' } },
      ok: false,
    });

    // the font list would hand out another face for an unknown name: refuse it
    mockGetFontOfPostscriptName.mockReturnValue({ family: 'Arial', postscriptName: 'ArialMT' });
    mockGetFontObj.mockClear();
    mockGetFontObj.mockResolvedValue(fakeFont);

    expect(await loadFont({ family: 'Gone', postscriptName: 'Gone-Regular' })).toBeNull();
    expect(mockGetFontObj).not.toHaveBeenCalled();
  });

  test('a download error is an unavailable font too', async () => {
    mockGetFontObj.mockRejectedValue(new Error('offline'));

    expect(await loadFont(getDefaultFontRef())).toBeNull();
  });

  test('characters the face lacks block the build and are listed', async () => {
    expect(
      await buildRecipe('nameplate', { font: null, heightMm: 40, holes: 'none', text: '工作', widthMm: 120 }),
    ).toEqual({ issues: { font: { characters: ['工', '作'], code: 'missing_glyphs' } }, ok: false });
  });

  test('a nameplate outlines its name and passes fit errors through', async () => {
    const values = { font: null, heightMm: 40, holes: 'pair', text: 'Studio 12', widthMm: 120 } as const;

    expect(await buildRecipe('nameplate', values)).toMatchObject({ build: { cut: { length: 3 } }, ok: true });
    expect(await buildRecipe('nameplate', { ...values, text: 'W'.repeat(40), widthMm: 60 })).toEqual({
      issues: { text: { code: 'too_small' } },
      ok: false,
    });
  });
});
