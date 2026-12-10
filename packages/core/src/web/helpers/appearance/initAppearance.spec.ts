import communicator from '@core/implementations/communicator';

// a real store with selector subscriptions: the central mock does not notify subscribers
jest.mock('@core/app/stores/storageStore', () => {
  const { create } = jest.requireActual('zustand');
  const { subscribeWithSelector } = jest.requireActual('zustand/middleware');

  return { useStorageStore: create(subscribeWithSelector(() => ({ appearance: undefined }))) };
});

const mockEnableStaticAppearanceTheme = jest.fn();

jest.mock('./staticTheme', () => ({
  enableStaticAppearanceTheme: () => mockEnableStaticAppearanceTheme(),
}));

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

import { useAppearanceStore } from '@core/app/stores/appearanceStore';
import { useStorageStore } from '@core/app/stores/storageStore';

import { TOKEN_STYLE_ID } from './applyAppearance';
import initAppearance from './initAppearance';

const originalMatchMedia = window.matchMedia;
let systemDark = false;
const systemListeners = new Set<(event: MediaQueryListEvent) => void>();

const setSystemDark = (matches: boolean) => {
  systemDark = matches;
  systemListeners.forEach((listener) => listener({ matches } as MediaQueryListEvent));
};

const root = document.documentElement;

describe('initAppearance', () => {
  let dispose: () => void = () => {};

  beforeEach(() => {
    jest.clearAllMocks();
    window.localStorage.clear();
    systemDark = false;
    systemListeners.clear();
    window.matchMedia = jest.fn(() => ({
      addEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) => systemListeners.add(listener),
      get matches() {
        return systemDark;
      },
      removeEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) =>
        systemListeners.delete(listener),
    })) as unknown as typeof window.matchMedia;
    mockIsWeb.mockReturnValue(true);
    useStorageStore.setState({ appearance: undefined });
    document.getElementById(TOKEN_STYLE_ID)?.remove();
    root.removeAttribute('data-appearance');
    root.style.colorScheme = '';
  });

  afterEach(() => {
    dispose();
    window.matchMedia = originalMatchMedia;
  });

  describe('development setting off (every user today)', () => {
    test('keeps the light appearance and the document untouched, and keeps the saved choice', () => {
      useStorageStore.setState({ appearance: 'dark' });
      setSystemDark(true);
      dispose = initAppearance();

      expect(useAppearanceStore.getState()).toEqual(
        expect.objectContaining({ choice: 'dark', effective: 'light', isEnabled: false }),
      );
      expect(root.hasAttribute('data-appearance')).toBe(false);
      expect(root.style.colorScheme).toBe('');
      expect(document.getElementById(TOKEN_STYLE_ID)).toBeNull();
      expect(mockEnableStaticAppearanceTheme).not.toHaveBeenCalled();
      // the desktop main process undoes a native theme it applied at launch
      expect(communicator.send).toHaveBeenCalledTimes(1);
      expect(communicator.send).toHaveBeenCalledWith('set-appearance', null);
    });

    test('ignores later saves and OS changes', () => {
      dispose = initAppearance();
      useStorageStore.setState({ appearance: 'dark' });
      setSystemDark(true);

      expect(useAppearanceStore.getState().effective).toBe('light');
      expect(systemListeners.size).toBe(0);
      expect(root.hasAttribute('data-appearance')).toBe(false);
    });
  });

  describe('development setting on', () => {
    beforeEach(() => window.localStorage.setItem('appearance-dev', 'true'));

    test('applies the saved choice before the first render and themes static popups', () => {
      useStorageStore.setState({ appearance: 'dark' });
      dispose = initAppearance();

      expect(useAppearanceStore.getState()).toEqual(
        expect.objectContaining({ choice: 'dark', effective: 'dark', isEnabled: true }),
      );
      expect(root.getAttribute('data-appearance')).toBe('dark');
      expect(document.getElementById(TOKEN_STYLE_ID)).not.toBeNull();
      expect(mockEnableStaticAppearanceTheme).toHaveBeenCalledTimes(1);
      expect(communicator.send).toHaveBeenCalledWith('set-appearance', { choice: 'dark', effective: 'dark' });
    });

    test('a new profile follows the system; a missing system signal resolves to Light', () => {
      setSystemDark(true);
      dispose = initAppearance();
      expect(useAppearanceStore.getState()).toEqual(expect.objectContaining({ choice: 'system', effective: 'dark' }));
      dispose();

      window.matchMedia = undefined as unknown as typeof window.matchMedia;
      dispose = initAppearance();
      expect(useAppearanceStore.getState()).toEqual(expect.objectContaining({ choice: 'system', effective: 'light' }));
      expect(root.getAttribute('data-appearance')).toBe('light');
    });

    test('a saved change (Apply, or a sibling desktop tab broadcast) is applied once', () => {
      dispose = initAppearance();
      jest.clearAllMocks();

      useStorageStore.setState({ appearance: 'dark' });

      expect(root.getAttribute('data-appearance')).toBe('dark');
      expect(communicator.send).toHaveBeenCalledTimes(1);
      expect(communicator.send).toHaveBeenCalledWith('set-appearance', { choice: 'dark', effective: 'dark' });
    });

    test('System follows OS changes in place; an explicit choice does not move', () => {
      useStorageStore.setState({ appearance: 'system' });
      dispose = initAppearance();

      setSystemDark(true);
      expect(root.getAttribute('data-appearance')).toBe('dark');
      setSystemDark(false);
      expect(root.getAttribute('data-appearance')).toBe('light');

      useStorageStore.setState({ appearance: 'light' });
      jest.clearAllMocks();
      setSystemDark(true);
      expect(root.getAttribute('data-appearance')).toBe('light');
      expect(useAppearanceStore.getState().systemPrefersDark).toBe(true);
      expect(communicator.send).not.toHaveBeenCalled();
    });

    test('another web tab saving or clearing the choice updates this one', () => {
      dispose = initAppearance();

      window.dispatchEvent(
        new StorageEvent('storage', { key: 'appearance', newValue: '"dark"', storageArea: window.localStorage }),
      );
      expect(useStorageStore.getState().appearance).toBe('dark');
      expect(root.getAttribute('data-appearance')).toBe('dark');

      window.dispatchEvent(
        new StorageEvent('storage', { key: 'active-lang', newValue: '"de"', storageArea: window.localStorage }),
      );
      expect(useStorageStore.getState().appearance).toBe('dark');

      // Reset clears the whole storage
      window.dispatchEvent(
        new StorageEvent('storage', { key: null, newValue: null, storageArea: window.localStorage }),
      );
      expect(useAppearanceStore.getState().choice).toBe('system');
      expect(root.getAttribute('data-appearance')).toBe('light');
    });

    test('desktop tabs leave localStorage events alone (the choice lives in electron-store)', () => {
      mockIsWeb.mockReturnValue(false);
      dispose = initAppearance();

      window.dispatchEvent(
        new StorageEvent('storage', { key: 'appearance', newValue: '"dark"', storageArea: window.localStorage }),
      );
      expect(useStorageStore.getState().appearance).toBeUndefined();
    });

    test('runs once per page', () => {
      dispose = initAppearance();
      expect(initAppearance()).toBe(dispose);
      expect(communicator.send).toHaveBeenCalledTimes(1);
    });
  });
});
