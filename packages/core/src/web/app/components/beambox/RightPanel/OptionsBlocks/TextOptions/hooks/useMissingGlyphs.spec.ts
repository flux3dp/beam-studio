import { act, renderHook } from '@testing-library/react';

import { useHistoryStore } from '@core/app/svgedit/history/historyStore';

import { useMissingGlyphs } from './useMissingGlyphs';

const mockCheckMissingGlyphsOfLoadedFont = jest.fn();
const mockGetFontOfPostscriptName = jest.fn();

jest.mock('@core/app/actions/beambox/font-funcs', () => ({
  __esModule: true,
  checkMissingGlyphsOfLoadedFont: (...args: any[]) => mockCheckMissingGlyphsOfLoadedFont(...args),
  default: { getFontOfPostscriptName: (...args: any[]) => mockGetFontOfPostscriptName(...args) },
}));

jest.mock('@core/app/svgedit/text/textedit', () => ({
  getFontFamilyData: (elem: Element) => elem.getAttribute('font-family') ?? '',
  getFontPostscriptName: (elem: Element) => elem.getAttribute('font-postscript') ?? '',
}));

const makeText = (text: string, postscriptName = 'Arimo-Regular'): SVGTextElement => {
  const elem = document.createElementNS('http://www.w3.org/2000/svg', 'text');

  elem.textContent = text;
  elem.setAttribute('font-family', 'Arimo');
  elem.setAttribute('font-postscript', postscriptName);
  document.body.appendChild(elem);

  return elem;
};

type Deferred = { promise: Promise<null | string[]>; resolve: (v: null | string[]) => void };

const deferred = (): Deferred => {
  let resolve!: (v: null | string[]) => void;
  const promise = new Promise<null | string[]>((res) => {
    resolve = res;
  });

  return { promise, resolve };
};

const bumpHistory = () => act(() => useHistoryStore.setState((s) => ({ version: s.version + 1 })));

describe('useMissingGlyphs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = '';
    useHistoryStore.setState({ version: 0 });
    mockGetFontOfPostscriptName.mockImplementation((postscriptName: string) => ({
      family: 'Arimo',
      postscriptName,
    }));
  });

  test('lists the characters the face of the selection cannot display', async () => {
    mockCheckMissingGlyphsOfLoadedFont.mockResolvedValue(['雷', '射']);

    const elem = makeText('Hello 雷射雷');
    const { result } = renderHook(() => useMissingGlyphs([elem], 'Arimo|Regular'));

    await act(async () => {});
    expect(mockCheckMissingGlyphsOfLoadedFont).toHaveBeenCalledWith(
      { family: 'Arimo', postscriptName: 'Arimo-Regular' },
      'Hello 雷射雷',
    );
    expect(result.current).toEqual(['雷', '射']);
  });

  test('checks again only after a history change, not on every render', async () => {
    mockCheckMissingGlyphsOfLoadedFont.mockResolvedValue(['雷']);

    const elem = makeText('雷');
    // a new array with the same elements on every render, as the options panel passes it
    const { rerender, result } = renderHook(() => useMissingGlyphs([elem], 'Arimo|Regular'));

    await act(async () => {});
    rerender();
    await act(async () => {});
    expect(mockCheckMissingGlyphsOfLoadedFont).toHaveBeenCalledTimes(1);

    // an edit removed the character: the old note goes at once, the new check finds nothing
    const next = deferred();

    mockCheckMissingGlyphsOfLoadedFont.mockReturnValue(next.promise);
    elem.textContent = 'Hello';
    bumpHistory();
    expect(result.current).toBeNull();

    await act(async () => next.resolve([]));
    expect(mockCheckMissingGlyphsOfLoadedFont).toHaveBeenCalledTimes(2);
    expect(result.current).toBeNull();
  });

  test('drops a result that arrives after the face changed', async () => {
    const first = deferred();

    mockCheckMissingGlyphsOfLoadedFont.mockReturnValueOnce(first.promise).mockResolvedValue(null);

    const elem = makeText('雷射');
    const { result } = renderHook(() => useMissingGlyphs([elem], 'Arimo|Regular'));

    // another face applied before the first check answered; the second check is inconclusive
    elem.setAttribute('font-postscript', 'NotoSansTC-Regular');
    bumpHistory();
    await act(async () => first.resolve(['雷', '射']));
    expect(result.current).toBeNull();
  });

  test('drops a result that arrives after the selection changed', async () => {
    const first = deferred();

    mockCheckMissingGlyphsOfLoadedFont.mockReturnValueOnce(first.promise).mockResolvedValue([]);

    const a = makeText('雷');
    const b = makeText('Hi 射');
    const { rerender, result } = renderHook(({ elems }) => useMissingGlyphs(elems, 'Arimo|Regular'), {
      initialProps: { elems: [a] },
    });

    rerender({ elems: [b] });
    await act(async () => first.resolve(['雷']));
    expect(result.current).toBeNull();
  });

  test('checks the union of texts sharing one face, in document order', async () => {
    mockCheckMissingGlyphsOfLoadedFont.mockResolvedValue(['雷', '射']);

    const a = makeText('雷');
    const b = makeText('射');

    renderHook(() => useMissingGlyphs([b, a], 'Arimo|Regular'));
    await act(async () => {});
    expect(mockCheckMissingGlyphsOfLoadedFont).toHaveBeenCalledWith(expect.anything(), '雷\n射');
  });

  test('does not check mixed faces or empty text', async () => {
    const { result } = renderHook(() =>
      useMissingGlyphs([makeText('雷', 'Arimo-Regular'), makeText('射', 'Arimo-Bold')], '-|-'),
    );

    renderHook(() => useMissingGlyphs([makeText('')], 'Arimo|Regular'));
    await act(async () => {});
    expect(mockCheckMissingGlyphsOfLoadedFont).not.toHaveBeenCalled();
    expect(result.current).toBeNull();
  });

  test('keeps only the name of a face the font lists do not know', async () => {
    mockCheckMissingGlyphsOfLoadedFont.mockResolvedValue(null);
    mockGetFontOfPostscriptName.mockReturnValue({
      family: 'Arial',
      path: '/fonts/arial.ttf',
      postscriptName: 'ArialMT',
    });

    renderHook(() => useMissingGlyphs([makeText('雷', 'Lobster-Regular')], 'Lobster|Regular'));
    await act(async () => {});
    expect(mockCheckMissingGlyphsOfLoadedFont).toHaveBeenCalledWith(
      { family: 'Arimo', postscriptName: 'Lobster-Regular' },
      '雷',
    );
  });
});
