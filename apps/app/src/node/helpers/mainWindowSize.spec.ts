import { getMainWindowSize, MAIN_WINDOW_MIN_SIZE } from './mainWindowSize';

describe('getMainWindowSize', () => {
  const roomy = { height: 1400, width: 2560 };

  test('opens tall enough for the whole left toolbar on a roomy display', () => {
    expect(getMainWindowSize(roomy, 'darwin')).toEqual({ height: 800, width: 1300 });
    expect(getMainWindowSize(roomy, 'linux')).toEqual({ height: 800, width: 1300 });
  });

  test('adds the title and menu bar Windows draws inside the page', () => {
    expect(getMainWindowSize(roomy, 'win32')).toEqual({ height: 830, width: 1300 });
  });

  test('shrinks to the work area of a small screen', () => {
    // a 1366x768 laptop with the taskbar
    expect(getMainWindowSize({ height: 728, width: 1366 }, 'win32')).toEqual({ height: 728, width: 1300 });
    // a 1280x800 MacBook with the menu bar and Dock
    expect(getMainWindowSize({ height: 703, width: 1280 }, 'darwin')).toEqual({ height: 703, width: 1280 });
  });

  test('never goes below the minimum window size', () => {
    expect(getMainWindowSize({ height: 300, width: 640 }, 'darwin')).toEqual(MAIN_WINDOW_MIN_SIZE);
  });
});
