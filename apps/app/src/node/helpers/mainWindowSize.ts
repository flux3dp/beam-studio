interface Size {
  height: number;
  width: number;
}

export const MAIN_WINDOW_MIN_SIZE: Readonly<Size> = { height: 400, width: 800 };

const PREFERRED_WIDTH = 1300;
// What sits above the left toolbar in the editor: the 40px tab bar and the 36px standard toolbar.
const EDITOR_CHROME_HEIGHT = 40 + 36;
// Windows draws its 30px title and menu bar inside the page, above the tab bar (frame: false).
const WINDOWS_TITLE_BAR_HEIGHT = 30;
// The tallest left toolbar (15 buttons when the pass-through tool is on, FLUX 101 with its badge and Beamy
// included) needs 687px at its regular 12px spacing; the rest keeps FLUX 101 and Beamy apart from the
// drawing tools. Over 720px tall the window also stays out of the toolbar's tighter short-window spacing.
const LEFT_TOOLBAR_HEIGHT = 724;

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(value, max));

/**
 * The size a new main window opens at: tall enough for every left toolbar button at its comfortable spacing,
 * shrunk to the display's work area on smaller screens (never below the window's minimum size).
 */
export const getMainWindowSize = (workArea: Size, platform: NodeJS.Platform = process.platform): Size => {
  const preferredHeight =
    EDITOR_CHROME_HEIGHT + LEFT_TOOLBAR_HEIGHT + (platform === 'win32' ? WINDOWS_TITLE_BAR_HEIGHT : 0);

  return {
    height: clamp(preferredHeight, MAIN_WINDOW_MIN_SIZE.height, workArea.height),
    width: clamp(PREFERRED_WIDTH, MAIN_WINDOW_MIN_SIZE.width, workArea.width),
  };
};
