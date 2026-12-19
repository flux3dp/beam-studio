import { act, renderHook } from '@testing-library/react';

import { createAiImageTask, getAiImageHistory, pollTaskUntilComplete } from '@core/helpers/api/ai-image';

import { labels } from './labels';
import { decode } from './source';
import useArtwork from './useArtwork';

const mockUser = { email: 'test@example.com', info: { credit: 1 } };
const mockLogin = jest.fn();
const mockCredit = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUpCreditAlert: (...args: unknown[]) => mockCredit(...args) }));
jest.mock('@core/app/actions/dialog-caller', () => ({ showLoginDialog: () => mockLogin() }));
jest.mock('@core/helpers/api/flux-id', () => ({ getInfo: jest.fn() }));
jest.mock('@core/helpers/api/ai-image', () => ({
  createAiImageTask: jest.fn(),
  getAiImageHistory: jest.fn(),
  pollTaskUntilComplete: jest.fn(),
}));
jest.mock('../../AiGenerate/useAiGenerateStore', () => ({
  useAiGenerateStore: Object.assign(() => mockUser, { getState: () => ({ user: mockUser }) }),
}));
jest.mock('./source', () => ({
  decode: jest.fn(),
}));

const original = global.fetch;
const generated = { height: 1, pixels: new Uint8Array([45]), width: 1 };

beforeEach(() => {
  jest.clearAllMocks();
  mockUser.info.credit = 1;
  global.fetch = jest.fn().mockResolvedValue({ blob: async () => new Blob(), ok: true });
  jest.mocked(createAiImageTask).mockResolvedValue({ uuid: 'one' });
  jest.mocked(pollTaskUntilComplete).mockResolvedValue({ imageUrls: ['https://example.com/image.jpg'], success: true });
  jest.mocked(decode).mockResolvedValue(generated);
});

afterEach(() => {
  global.fetch = original;
});

test('selecting examples and switching to AI never submits a job or replaces the chosen scene', () => {
  const { result } = renderHook(() => useArtwork(labels[0]));
  const initial = result.current.raster;

  act(() => result.current.setExample('coast'));

  const coast = result.current.raster;

  expect(coast).not.toBe(initial);
  act(() => result.current.select('ai'));
  expect(result.current.raster).toBeUndefined();
  act(() => result.current.select('example'));
  expect(result.current.raster).toBe(coast);
  expect(createAiImageTask).not.toHaveBeenCalled();
});

test('guards the paid action and uses the result as artwork without sending local data', async () => {
  const { result } = renderHook(() => useArtwork(labels[0]));

  act(() => result.current.select('ai'));
  expect(createAiImageTask).not.toHaveBeenCalled();
  await act(async () => {
    await Promise.all([result.current.load(undefined, 'Coast'), result.current.load(undefined, 'Coast')]);
  });
  expect(createAiImageTask).toHaveBeenCalledTimes(1);
  expect(pollTaskUntilComplete).toHaveBeenCalledWith('one');
  expect(result.current.raster).toBe(generated);
  expect(result.current.pending).toBeNull();
});

test('switching sources discards late results, and local decode failures do not leave a stale import', async () => {
  const { result } = renderHook(() => useArtwork(labels[0]));

  act(() => result.current.select('ai'));
  await act(async () => {
    const task = result.current.load(undefined, 'Coast');

    result.current.select('image');
    await task;
  });
  expect(global.fetch).not.toHaveBeenCalled();

  const file = new File(['local'], 'test.png');

  await act(async () => result.current.load(file));
  expect(result.current.raster).toBe(generated);
  jest.mocked(decode).mockRejectedValueOnce(new Error('format'));
  await act(async () => result.current.load(file));
  expect(result.current.raster).toBeUndefined();
  expect(result.current.error).toBe(labels[0].fileError);
  expect(createAiImageTask).toHaveBeenCalledTimes(1);
});

test('the history path is free and insufficient credit cannot submit', async () => {
  mockUser.info.credit = 0;

  const { result } = renderHook(() => useArtwork(labels[0]));

  act(() => result.current.select('ai'));
  await act(async () => result.current.load(undefined, 'Coast'));
  expect(mockCredit).toHaveBeenCalledTimes(1);
  jest.mocked(getAiImageHistory).mockResolvedValue({ data: [], status: 'ok' });
  await act(async () => result.current.load());
  expect(result.current.error).toBe(labels[0].noHistory);
  expect(createAiImageTask).not.toHaveBeenCalled();
});

test('reset clears local and generated artwork and forgets the original filename', async () => {
  const { result } = renderHook(() => useArtwork(labels[0]));
  const initial = result.current.raster;

  act(() => result.current.select('image'));
  await act(async () => result.current.load(new File(['local'], 'test.png')));
  expect(result.current.filename).toBe('test.png');
  act(() => result.current.select('ai'));
  await act(async () => result.current.load(undefined, 'Coast'));
  expect(result.current.raster).toBe(generated);
  act(() => result.current.reset());
  expect(result.current.raster).toBe(initial);
  expect(result.current.hasArtwork).toBe(false);
  expect(result.current.filename).toBe('');
  for (const source of ['image', 'ai'] as const) {
    act(() => result.current.select(source));
    expect(result.current.raster).toBeUndefined();
  }
});
