import { act, renderHook, waitFor } from '@testing-library/react';

import { analyzeSvg } from '@core/app/svgedit/operations/import/importSvg/preview/analyzeSvg';
import type { ImportType } from '@core/interfaces/ImportSvg';

import { useSvgPreview } from './useSvgPreview';

jest.mock('@core/app/svgedit/operations/import/importSvg/preview/analyzeSvg', () => ({ analyzeSvg: jest.fn() }));

const original = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL };
const parse = () => new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg"/>', 'image/svg+xml');

beforeEach(() => {
  let count = 0;

  URL.createObjectURL = jest.fn(() => 'blob:test-' + count++);
  URL.revokeObjectURL = jest.fn();
  jest.mocked(analyzeSvg).mockReset();
});

afterEach(() => {
  Object.assign(URL, original);
});

it('prepares the file once and releases every object URL even after toggling', async () => {
  const doc = parse();

  jest
    .mocked(analyzeSvg)
    .mockResolvedValue({ colors: 2, grouped: 'grouped', layers: 1, outline: 'outline', source: 'source' });

  const { rerender, result, unmount } = renderHook((mode: ImportType) => useSvgPreview(doc, false, mode), {
    initialProps: 'layer' as ImportType,
  });

  await waitFor(() => expect(result.current.kind).toBe('grouped'));

  const grouped = result.current.url;

  rerender('nolayer');
  expect(result.current.kind).toBe('outline');
  expect(result.current.url).not.toBe(grouped);
  rerender('color');
  expect(result.current).toMatchObject({ colors: 2, kind: 'source', layers: 1 });
  rerender('layer');
  expect(result.current.url).toBe(grouped);
  expect(analyzeSvg).toHaveBeenCalledTimes(1);
  unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalledTimes(3);
});

it('never displays a wireframe for a printing module', async () => {
  const doc = parse();

  jest.mocked(analyzeSvg).mockResolvedValue({ outline: 'outline', source: 'source' });

  const { result } = renderHook(() => useSvgPreview(doc, true, 'nolayer'));

  await waitFor(() => expect(result.current.status).toBe('ready'));
  expect(result.current.kind).toBe('source');
  expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
});

it('does not allocate URLs for abandoned work', async () => {
  let finish!: (value: { source: string }) => void;
  const pending = new Promise<{ source: string }>((resolve) => {
    finish = resolve;
  });
  const doc = parse();

  jest.mocked(analyzeSvg).mockReturnValue(pending);

  const { unmount } = renderHook(() => useSvgPreview(doc, false, 'color'));

  await waitFor(() => expect(analyzeSvg).toHaveBeenCalled());
  unmount();
  await act(async () => {
    finish({ source: 'late' });
    await pending;
  });
  expect(URL.createObjectURL).not.toHaveBeenCalled();
});

it('keeps a dense source available without the analysis pass and handles a missing image API', async () => {
  const file = new Blob(['<svg/>'], { type: 'image/svg+xml' });
  const { rerender, result } = renderHook((doc: Blob) => useSvgPreview(doc, false, 'nolayer'), { initialProps: file });

  await waitFor(() => expect(result.current.status).toBe('ready'));
  expect(analyzeSvg).not.toHaveBeenCalled();
  expect(result.current.kind).toBe('source');
  URL.createObjectURL = jest.fn(() => {
    throw new Error('unavailable');
  });
  rerender(new Blob());
  await waitFor(() => expect(result.current.status).toBe('unavailable'));
  expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
});
