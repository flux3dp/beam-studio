import { getSystemPrefersDark, isAppearanceDevEnabled, watchSystemAppearance } from './system';

const originalMatchMedia = window.matchMedia;

const mockMatchMedia = (matches: boolean) => {
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  const query = {
    addEventListener: jest.fn((_: string, listener: (event: MediaQueryListEvent) => void) => listeners.add(listener)),
    matches,
    removeEventListener: jest.fn((_: string, listener: (event: MediaQueryListEvent) => void) =>
      listeners.delete(listener),
    ),
  };

  window.matchMedia = jest.fn(() => query) as unknown as typeof window.matchMedia;

  return {
    change: (next: boolean) => listeners.forEach((listener) => listener({ matches: next } as MediaQueryListEvent)),
    listeners,
    query,
  };
};

describe('appearance system signals', () => {
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    window.localStorage.clear();
    jest.restoreAllMocks();
  });

  test('the development setting is the localStorage flag appearance-dev = true', () => {
    expect(isAppearanceDevEnabled()).toBe(false);
    window.localStorage.setItem('appearance-dev', 'false');
    expect(isAppearanceDevEnabled()).toBe(false);
    window.localStorage.setItem('appearance-dev', 'true');
    expect(isAppearanceDevEnabled()).toBe(true);
  });

  test('unreadable storage leaves the development setting off', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });

    expect(isAppearanceDevEnabled()).toBe(false);
  });

  test('reads the OS preference through prefers-color-scheme', () => {
    mockMatchMedia(true);
    expect(getSystemPrefersDark()).toBe(true);
    expect(window.matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)');
    mockMatchMedia(false);
    expect(getSystemPrefersDark()).toBe(false);
  });

  test('no matchMedia means no system signal', () => {
    window.matchMedia = undefined as unknown as typeof window.matchMedia;

    expect(getSystemPrefersDark()).toBeUndefined();
    expect(watchSystemAppearance(jest.fn())).toEqual(expect.any(Function));
  });

  test('reports OS changes until unsubscribed', () => {
    const media = mockMatchMedia(false);
    const listener = jest.fn();
    const unsubscribe = watchSystemAppearance(listener);

    media.change(true);
    expect(listener).toHaveBeenCalledWith(true);

    unsubscribe();
    expect(media.listeners.size).toBe(0);
  });
});
