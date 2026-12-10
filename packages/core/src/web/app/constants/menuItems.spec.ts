import type * as MenuItemsModule from './menuItems';

const mockIsMac = jest.fn();

jest.mock('@core/helpers/system-helper', () => ({
  isMac: () => mockIsMac(),
}));

const loadMenuItems = (): typeof MenuItemsModule => {
  let mod: typeof MenuItemsModule;

  jest.isolateModules(() => {
    mod = require('./menuItems');
  });

  return mod!;
};

describe('menuItems redo shortcut', () => {
  it('adds Ctrl+Y on Windows and Linux, keeping Shift+Ctrl+Z as the displayed key', () => {
    mockIsMac.mockReturnValue(false);

    const { menuItems, redoShortcut } = loadMenuItems();

    expect(menuItems.redo.shortcut).toEqual(['Shift+Fnkey+z', 'Fnkey+y']);
    expect(menuItems.redo.representation).toBe('Shift+Ctrl+Z');
    expect(redoShortcut).toEqual(['Shift+Fnkey+z', 'Fnkey+y']);
    expect(loadMenuItems().getToolbarShortcut('redo')).toBe('Ctrl+Shift+Z / Ctrl+Y');
  });

  it('keeps only Shift+Cmd+Z on macOS', () => {
    mockIsMac.mockReturnValue(true);

    const { menuItems, redoShortcut } = loadMenuItems();

    expect(menuItems.redo.shortcut).toEqual(['Shift+Fnkey+z']);
    expect(menuItems.redo.representation).toBe('⇧⌘Z');
    expect(redoShortcut).toEqual(['Shift+Fnkey+z']);
    expect(loadMenuItems().getToolbarShortcut('redo')).toBe('⌘⇧Z');
  });
});
