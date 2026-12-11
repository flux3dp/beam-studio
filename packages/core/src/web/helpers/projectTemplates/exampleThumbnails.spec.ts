const mockReadBundledAsset = jest.fn();
const mockSha256Hex = jest.fn();

jest.mock('./assets', () => ({
  readBundledAsset: (...args: unknown[]) => mockReadBundledAsset(...args),
  sha256Hex: (...args: unknown[]) => mockSha256Hex(...args),
}));

const mockRenderExampleThumbnail = jest.fn();

jest.mock('./renderExampleThumbnail', () => ({
  renderExampleThumbnail: (...args: unknown[]) => mockRenderExampleThumbnail(...args),
  THUMBNAIL_RENDER_VERSION: 2,
}));

jest.mock('@core/helpers/menubar/exampleFiles', () => ({ getExampleFileUrl: (path: string) => `url:${path}` }));
jest.mock('@core/helpers/menubar/exampleList', () => ({
  getExamples: () => ({ IMPORT_EXAMPLE: 'examples/badge.bvg', IMPORT_EXAMPLE_BEAMO_2_PRINT: '' }),
}));

import {
  getExampleThumbnailPath,
  requestExampleThumbnail,
  settleExampleThumbnails,
  useExampleThumbnailStore,
} from './exampleThumbnails';
import { createMemoryThumbnailCache, setThumbnailCache } from './thumbnailCache';

// jsdom's Blob cannot be read back: each one is named instead
const blobNames = new WeakMap<Blob, string>();
const images = (name: string) => {
  const card = new Blob([]);
  const detail = new Blob([]);

  blobNames.set(card, `${name}-card`);
  blobNames.set(detail, `${name}-detail`);

  return { card, detail };
};
const getState = (path: string) => useExampleThumbnailStore.getState().thumbnails[path];

describe('example thumbnails', () => {
  let cache: ReturnType<typeof createMemoryThumbnailCache>;
  let urlCount = 0;
  const urls = new Map<string, Blob>();

  beforeAll(() => {
    // each failure is logged; the cases below expect them
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    URL.createObjectURL = jest.fn((blob: Blob) => {
      urlCount += 1;

      const url = `blob:${urlCount}`;

      urls.set(url, blob);

      return url;
    });
    URL.revokeObjectURL = jest.fn((url: string) => urls.delete(url));
  });

  beforeEach(() => {
    jest.clearAllMocks();
    useExampleThumbnailStore.setState({ thumbnails: {} });
    cache = createMemoryThumbnailCache();
    setThumbnailCache(cache);
    mockReadBundledAsset.mockResolvedValue(new TextEncoder().encode('<svg/>').buffer);
    mockSha256Hex.mockResolvedValue('hash-1');
    mockRenderExampleThumbnail.mockResolvedValue(images('drawn'));
  });

  afterAll(() => setThumbnailCache(undefined));

  const blobText = (url: string) => blobNames.get(urls.get(url)!);

  test('draws an example once, from its own file, and keeps both sizes for next time', async () => {
    requestExampleThumbnail('examples/badge.bvg');
    expect(getState('examples/badge.bvg')).toEqual({ status: 'loading' });

    // asked again by the detail while the card's request runs: nothing more is read or drawn
    requestExampleThumbnail('examples/badge.bvg');
    await settleExampleThumbnails();

    expect(mockReadBundledAsset).toHaveBeenCalledTimes(1);
    expect(mockReadBundledAsset).toHaveBeenCalledWith('url:examples/badge.bvg');
    expect(mockRenderExampleThumbnail).toHaveBeenCalledWith('<svg/>');

    const state = getState('examples/badge.bvg');

    expect(state.status).toBe('ready');

    if (state.status !== 'ready') return;

    expect(blobText(state.card)).toBe('drawn-card');
    expect(blobText(state.detail)).toBe('drawn-detail');
    expect(cache.records.get('examples/badge.bvg')).toMatchObject({ checksum: 'hash-1', renderVersion: 2 });
  });

  test('a cached picture of the same bytes is shown without drawing, and marked as just used', async () => {
    await cache.put('examples/badge.bvg', { ...images('cached'), checksum: 'hash-1', renderVersion: 2, usedAt: 1 });

    requestExampleThumbnail('examples/badge.bvg');
    await settleExampleThumbnails();

    const state = getState('examples/badge.bvg');

    expect(state.status === 'ready' && blobText(state.card)).toBe('cached-card');
    expect(mockRenderExampleThumbnail).not.toHaveBeenCalled();
    expect(cache.records.get('examples/badge.bvg')!.usedAt).toBeGreaterThan(1);
  });

  test('a changed file shows the cached picture first, then the redrawn one in its place', async () => {
    await cache.put('examples/badge.bvg', { ...images('cached'), checksum: 'old', renderVersion: 2, usedAt: 1 });

    let finishDrawing: (value: unknown) => void = () => {};

    mockRenderExampleThumbnail.mockReturnValueOnce(
      new Promise((resolve) => {
        finishDrawing = resolve;
      }),
    );
    requestExampleThumbnail('examples/badge.bvg');

    await new Promise((resolve) => setTimeout(resolve, 10));

    const shown = getState('examples/badge.bvg');
    const shownCard = shown.status === 'ready' ? blobText(shown.card) : shown.status;

    finishDrawing(images('redrawn'));
    await settleExampleThumbnails();

    const state = getState('examples/badge.bvg');

    expect(shownCard).toBe('cached-card');

    expect(state.status === 'ready' && blobText(state.detail)).toBe('redrawn-detail');
    // the replaced pictures are released
    expect(shown.status === 'ready' && urls.has(shown.card)).toBe(false);
    expect(cache.records.get('examples/badge.bvg')!.checksum).toBe('hash-1');
  });

  test('a picture from an older renderer is drawn again', async () => {
    await cache.put('examples/badge.bvg', { ...images('cached'), checksum: 'hash-1', renderVersion: 1, usedAt: 1 });

    requestExampleThumbnail('examples/badge.bvg');
    await settleExampleThumbnails();

    expect(mockRenderExampleThumbnail).toHaveBeenCalledTimes(1);
    expect(cache.records.get('examples/badge.bvg')!.renderVersion).toBe(2);
  });

  test('offline, a cached picture still shows; without one the preview has failed', async () => {
    mockReadBundledAsset.mockRejectedValue(new Error('offline'));
    await cache.put('examples/badge.bvg', { ...images('cached'), checksum: 'hash-1', renderVersion: 2, usedAt: 1 });

    requestExampleThumbnail('examples/badge.bvg');
    requestExampleThumbnail('examples/hexa_example.bvg');
    await settleExampleThumbnails();

    expect(getState('examples/badge.bvg').status).toBe('ready');
    expect(getState('examples/hexa_example.bvg')).toEqual({ status: 'failed' });
  });

  test('a file that cannot be drawn fails, and nothing is stored for it', async () => {
    mockRenderExampleThumbnail.mockRejectedValue(new Error('Not an svg drawing'));

    requestExampleThumbnail('examples/badge.bvg');
    await settleExampleThumbnails();

    expect(getState('examples/badge.bvg')).toEqual({ status: 'failed' });
    expect(cache.records.size).toBe(0);
  });

  test('examples are read and drawn one at a time, in the order asked', async () => {
    const order: string[] = [];

    mockReadBundledAsset.mockImplementation(async (url: string) => {
      order.push(`read ${url}`);

      return new TextEncoder().encode(url).buffer;
    });
    mockRenderExampleThumbnail.mockImplementation(async (text: string) => {
      order.push(`draw ${text}`);

      return images(text);
    });

    requestExampleThumbnail('examples/a.bvg');
    requestExampleThumbnail('examples/b.bvg');
    await settleExampleThumbnails();

    expect(order).toEqual([
      'read url:examples/a.bvg',
      'draw url:examples/a.bvg',
      'read url:examples/b.bvg',
      'draw url:examples/b.bvg',
    ]);
  });

  test('without a cache the picture is still drawn for the session', async () => {
    setThumbnailCache(null);

    requestExampleThumbnail('examples/badge.bvg');
    await settleExampleThumbnails();

    expect(getState('examples/badge.bvg').status).toBe('ready');
  });

  test('a machine example card stands for its file; a template has its own preview', () => {
    expect(
      getExampleThumbnailPath({
        exampleKey: 'IMPORT_EXAMPLE',
        key: 'example:IMPORT_EXAMPLE:fbm1',
        kind: 'machine-example',
        workarea: 'fbm1',
      }),
    ).toBe('examples/badge.bvg');
    expect(
      getExampleThumbnailPath({
        exampleKey: 'IMPORT_EXAMPLE_BEAMO_2_PRINT',
        key: 'example:IMPORT_EXAMPLE_BEAMO_2_PRINT:fbm1',
        kind: 'machine-example',
        workarea: 'fbm1',
      }),
    ).toBeUndefined();
    expect(getExampleThumbnailPath({ kind: 'template' } as any)).toBeUndefined();
  });
});
