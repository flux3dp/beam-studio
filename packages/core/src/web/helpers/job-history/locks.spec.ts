import { getHeldLockNames, holdLock, tryWithLock } from './locks';

describe('job history locks', () => {
  afterEach(() => {
    delete (navigator as any).locks;
  });

  test('without the Web Locks API, one caller at a time per name in this tab', async () => {
    let release!: () => void;
    const first = tryWithLock('launch:A', () => new Promise<string>((resolve) => (release = () => resolve('sent'))));

    expect(await tryWithLock('launch:A', async () => 'second')).toEqual({ acquired: false });
    expect(await tryWithLock('launch:B', async () => 'other machine')).toEqual({
      acquired: true,
      result: 'other machine',
    });

    release();
    expect(await first).toEqual({ acquired: true, result: 'sent' });
    expect(await tryWithLock('launch:A', async () => 'again')).toEqual({ acquired: true, result: 'again' });
    expect(await getHeldLockNames()).toBeNull();
  });

  test('with the API, a lock held in another tab refuses at once instead of waiting', async () => {
    const request = jest.fn(async (_name: string, _options: unknown, callback: (lock: unknown) => Promise<unknown>) =>
      callback(null),
    );

    (navigator as any).locks = { query: jest.fn(), request };

    const fn = jest.fn();

    expect(await tryWithLock('launch:A', fn)).toEqual({ acquired: false, result: undefined });
    expect(request).toHaveBeenCalledWith('launch:A', { ifAvailable: true }, expect.any(Function));
    expect(fn).not.toHaveBeenCalled();
  });

  test('holds a lock until released, and lists the locks of every tab', async () => {
    let held: (() => void) | null = null;
    const request = jest.fn((_name: string, _options: unknown, callback: () => Promise<void>) => {
      const done = callback();

      held = () => {};

      return done;
    });

    (navigator as any).locks = {
      query: async () => ({ held: [{ name: 'job-history-observe:H-1' }] }),
      request,
    };

    const release = await holdLock('job-history-observe:H-1');

    expect(held).not.toBeNull();
    expect(request).toHaveBeenCalledWith('job-history-observe:H-1', {}, expect.any(Function));
    expect(await getHeldLockNames()).toEqual(new Set(['job-history-observe:H-1']));
    release();
  });
});
