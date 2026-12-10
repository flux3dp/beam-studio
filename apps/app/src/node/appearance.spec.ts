/**
 * Native side of the appearance (design-tokens-and-dark-mode PRD): nativeTheme.themeSource and the loading
 * background follow what the renderers report, and nothing changes for a profile without a saved choice.
 */
import { MiscEvents } from '@core/app/constants/ipcEvents';

import type * as AppearanceModule from './appearance';

const nativeThemeMock = { shouldUseDarkColors: false, themeSource: 'system' };
const ipcHandlers: Record<string, (event: unknown, ...args: unknown[]) => void> = {};
const mockStoreGet = jest.fn();

jest.mock('electron', () => ({
  get ipcMain() {
    return {
      on: (event: string, handler: (event: unknown, ...args: unknown[]) => void) => {
        ipcHandlers[event] = handler;
      },
    };
  },
  get nativeTheme() {
    return nativeThemeMock;
  },
}));

jest.mock('electron-store', () => jest.fn(() => ({ get: (key: string) => mockStoreGet(key) })));

const makeWindow = () => ({ isDestroyed: jest.fn(() => false), setBackgroundColor: jest.fn() });

describe('native appearance', () => {
  let appearance: typeof AppearanceModule;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    nativeThemeMock.themeSource = 'system';
    nativeThemeMock.shouldUseDarkColors = false;
    appearance = require('./appearance');
  });

  test('a profile without a saved choice keeps the native theme and default backgrounds', () => {
    mockStoreGet.mockReturnValue(undefined);
    appearance.initNativeAppearanceFromStore();

    expect(mockStoreGet).toHaveBeenCalledWith('appearance');
    expect(nativeThemeMock.themeSource).toBe('system');
    expect(appearance.getNativeBackgroundColor()).toBeUndefined();

    // renderers with the development setting off report null: still nothing to do
    const window = makeWindow();

    nativeThemeMock.themeSource = 'light';
    appearance.registerAppearanceEvents(() => window as any);
    ipcHandlers[MiscEvents.SetAppearance]({}, null);
    expect(nativeThemeMock.themeSource).toBe('light');
    expect(window.setBackgroundColor).not.toHaveBeenCalled();
  });

  test('a saved choice sets the native theme and loading background before the first window', () => {
    mockStoreGet.mockReturnValue('dark');
    appearance.initNativeAppearanceFromStore();

    expect(nativeThemeMock.themeSource).toBe('dark');
    expect(appearance.getNativeAppearance()).toEqual({ choice: 'dark', effective: 'dark' });
    expect(appearance.getNativeBackgroundColor()).toBe('#181b20');
  });

  test('saved System resolves through the OS; an unknown saved value changes nothing', () => {
    nativeThemeMock.shouldUseDarkColors = true;
    appearance.initNativeAppearance('system');
    expect(appearance.getNativeAppearance()).toEqual({ choice: 'system', effective: 'dark' });

    jest.resetModules();
    appearance = require('./appearance');
    nativeThemeMock.themeSource = 'system';
    appearance.initNativeAppearance('sepia');
    expect(appearance.getNativeAppearance()).toBeNull();
  });

  test('follows the renderers: explicit override, back to System, and off again', () => {
    const window = makeWindow();

    appearance.registerAppearanceEvents(() => window as any);

    ipcHandlers[MiscEvents.SetAppearance]({}, { choice: 'dark', effective: 'dark' });
    expect(nativeThemeMock.themeSource).toBe('dark');
    expect(window.setBackgroundColor).toHaveBeenLastCalledWith('#181b20');

    ipcHandlers[MiscEvents.SetAppearance]({}, { choice: 'system', effective: 'light' });
    expect(nativeThemeMock.themeSource).toBe('system');
    expect(window.setBackgroundColor).toHaveBeenLastCalledWith('#f0f0f0');

    // the development setting was turned off: Electron's default again
    ipcHandlers[MiscEvents.SetAppearance]({}, null);
    expect(nativeThemeMock.themeSource).toBe('system');
    expect(appearance.getNativeBackgroundColor()).toBeUndefined();
  });

  test('ignores malformed messages and destroyed windows', () => {
    expect(appearance.toNativeAppearance({ choice: 'dark', effective: 'dim' })).toBeNull();
    expect(appearance.toNativeAppearance({ choice: 'sepia', effective: 'dark' })).toBeNull();
    expect(appearance.toNativeAppearance('dark')).toBeNull();
    expect(appearance.toNativeAppearance({ choice: 'light', effective: 'light' })).toEqual({
      choice: 'light',
      effective: 'light',
    });

    const window = makeWindow();

    window.isDestroyed.mockReturnValue(true);
    appearance.applyNativeAppearance({ choice: 'dark', effective: 'dark' }, window as any);
    expect(window.setBackgroundColor).not.toHaveBeenCalled();
    expect(nativeThemeMock.themeSource).toBe('dark');
  });
});
