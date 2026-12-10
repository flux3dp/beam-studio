const mockOn = jest.fn();

jest.mock('@core/implementations/menuEventListenerFactory', () => ({
  createMenuEventListener: () => ({ on: (...args: unknown[]) => mockOn(...args) }),
}));

const mockDelete = jest.fn();
const mockKeyboardShortcuts = jest.fn();

jest.mock('@core/app/actions/beambox/menuActions', () => ({
  DELETE: () => mockDelete(),
  KEYBOARD_SHORTCUTS: () => mockKeyboardShortcuts(),
}));
jest.mock('@core/app/actions/beambox/menuDeviceActions', () => ({}));
jest.mock('@core/app/actions/message-caller', () => ({ __esModule: true, default: {}, MessageLevel: {} }));
jest.mock('@core/helpers/device-master', () => ({}));
jest.mock('@core/helpers/exclusiveModes', () => ({
  canStartCurveEngraving: () => true,
  getActiveExclusiveMode: () => null,
  subscribeExclusiveModeGate: jest.fn(),
}));
jest.mock('@core/helpers/menubar/exampleFiles', () => ({ loadExampleFile: jest.fn() }));
jest.mock('@core/implementations/customMenuActionProvider', () => ({ getCustomMenuActions: () => ({}) }));

import { setKeyboardShortcutsOpen } from '@core/app/components/dialogs/KeyboardShortcuts/openState';
import { MenuEvents } from '@core/app/constants/ipcEvents';

import AbstractMenu from './AbstractMenu';

class TestMenu extends AbstractMenu {
  init(): void {
    this.initMenuEvents();
  }

  enable(): void {}

  disable(): void {}

  updateLanguage(): void {}
}

describe('AbstractMenu menu clicks', () => {
  new TestMenu().init();

  const [[event, onMenuClick]] = mockOn.mock.calls as [[string, (_: unknown, item: { id: string }) => void]];

  beforeEach(() => {
    jest.clearAllMocks();
    setKeyboardShortcutsOpen(false);
  });

  test('run the command', () => {
    expect(event).toBe(MenuEvents.MenuClick);
    onMenuClick(null, { id: 'DELETE' });
    expect(mockDelete).toHaveBeenCalledTimes(1);
  });

  test('run nothing but the reference itself while the keyboard shortcut reference is open', () => {
    setKeyboardShortcutsOpen(true);

    onMenuClick(null, { id: 'DELETE' });
    expect(mockDelete).not.toHaveBeenCalled();

    onMenuClick(null, { id: 'KEYBOARD_SHORTCUTS' });
    expect(mockKeyboardShortcuts).toHaveBeenCalledTimes(1);
  });
});
