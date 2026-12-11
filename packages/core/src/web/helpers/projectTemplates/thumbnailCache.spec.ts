import {
  createMemoryThumbnailCache,
  getThumbnailCache,
  MAX_THUMBNAIL_ENTRIES,
  pickEvictions,
  setThumbnailCache,
} from './thumbnailCache';

const record = (usedAt: number) => ({
  card: new Blob(['c']),
  checksum: 'abc',
  detail: new Blob(['d']),
  renderVersion: 1,
  usedAt,
});

describe('pickEvictions', () => {
  test('removes the least recently used beyond the bound, and nothing within it', () => {
    const entries = [
      { path: 'b', usedAt: 3 },
      { path: 'a', usedAt: 1 },
      { path: 'c', usedAt: 2 },
    ];

    expect(pickEvictions(entries, 3)).toEqual([]);
    expect(pickEvictions(entries, 1)).toEqual(['a', 'c']);
  });
});

describe('memory thumbnail cache', () => {
  test('keeps one record per path and at most the bound, dropping the least recently shown', async () => {
    const cache = createMemoryThumbnailCache();

    for (let i = 0; i <= MAX_THUMBNAIL_ENTRIES; i += 1) await cache.put(`examples/${i}.bvg`, record(100 + i));

    expect(cache.records.size).toBe(MAX_THUMBNAIL_ENTRIES);
    expect(await cache.get('examples/0.bvg')).toBeUndefined();

    // shown again: now the most recent, so the next eviction takes another
    await cache.put('examples/1.bvg', record(1000));
    await cache.put('examples/new.bvg', record(1001));
    expect(await cache.get('examples/1.bvg')).toBeDefined();
    expect(await cache.get('examples/2.bvg')).toBeUndefined();
  });
});

describe('getThumbnailCache', () => {
  afterEach(() => setThumbnailCache(undefined));

  test('keeps nothing without IndexedDB, and uses what a spec injects', () => {
    setThumbnailCache(undefined);
    // jsdom has no IndexedDB
    expect(getThumbnailCache()).toBeNull();

    const cache = createMemoryThumbnailCache();

    setThumbnailCache(cache);
    expect(getThumbnailCache()).toBe(cache);
  });
});
