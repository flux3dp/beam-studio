import { getHeldLockNames, holdLock, tryLaunch, tryWithLock } from './locks';

describe('job history locks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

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

  test.each([
    [
      { serial: '', uuid: 'A' },
      { serial: 'one', uuid: 'A' },
    ],
    [
      { serial: 'one', uuid: 'A' },
      { serial: '', uuid: 'A' },
    ],
    [
      { serial: 'one', uuid: 'A' },
      { serial: 'one', uuid: 'B' },
    ],
    [
      { serial: 'one', uuid: 'A' },
      { serial: 'two', uuid: 'A' },
    ],
  ])('the launch lock covers overlapping identities %j and %j', async (first, second) => {
    const launch = jest.fn(async () => true);

    await tryLaunch(first, async () => {
      expect(await tryLaunch(second, launch)).toEqual({ acquired: false });
      expect(launch).not.toHaveBeenCalled();
      expect(await tryLaunch({ serial: 'three', uuid: 'C' }, launch)).toEqual({ acquired: true, result: true });
    });

    expect(await tryLaunch(second, launch)).toEqual({ acquired: true, result: true });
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

  test('a serial held in another tab refuses the launch and releases the UUID', async () => {
    const launch = jest.fn(async () => true);
    const held = new Set(['job-history-launch:one']);
    const request = jest.fn(async (name: string, _options: unknown, callback: (lock: unknown) => Promise<unknown>) => {
      if (held.has(name)) return callback(null);

      held.add(name);

      try {
        return await callback({ name });
      } finally {
        held.delete(name);
      }
    });

    Object.defineProperty(navigator, 'locks', { configurable: true, value: { request } });
    expect(await tryLaunch({ serial: 'one', uuid: 'A' }, launch)).toEqual({ acquired: false });
    expect(launch).not.toHaveBeenCalled();
    expect(held).toEqual(new Set(['job-history-launch:one']));
    expect(await tryLaunch({ serial: '', uuid: 'A' }, launch)).toEqual({ acquired: true, result: true });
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
