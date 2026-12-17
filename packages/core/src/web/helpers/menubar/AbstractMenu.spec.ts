import { registerMeasurePoints, stopMeasurePoints } from '@core/app/components/beambox/MeasurePoints/openState';
import { setSampleDialogOpen } from '@core/app/components/dialogs/MaterialTestGeneratorPanel/samples/openState';

const mockOn = jest.fn();

jest.mock('@core/implementations/menuEventListenerFactory', () => ({
  createMenuEventListener: () => ({ on: (...args: unknown[]) => mockOn(...args) }),
}));

const mockDialogOpen = jest.fn((_id: string) => false);

jest.mock('@core/app/actions/dialog-controller', () => ({
  isIdExist: (id: string) => mockDialogOpen(id),
}));

const mockDelete = jest.fn();
const mockUndo = jest.fn();
const mockKeyboardShortcuts = jest.fn();
const mockFind = jest.fn();

jest.mock('@core/app/actions/beambox/menuActions', () => ({
  DELETE: () => mockDelete(),
  FIND_IN_BEAM_STUDIO: () => mockFind(),
  KEYBOARD_SHORTCUTS: () => mockKeyboardShortcuts(),
  UNDO: () => mockUndo(),
}));

const mockCalibrationProject = jest.fn();
const mockGetDevice = jest.fn();

jest.mock('@core/app/actions/beambox/menuDeviceActions', () => ({
  __esModule: true,
  checkCalibrationProject: () => mockCalibrationProject(),
  default: { CALIBRATE_BEAMBOX_CAMERA: jest.fn(), DASHBOARD: jest.fn() },
}));
jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: jest.fn() },
  MessageLevel: {},
}));
jest.mock('@core/helpers/device-master', () => ({ getDiscoveredDevice: () => mockGetDevice() }));
jest.mock('@core/helpers/exclusiveModes', () => ({
  canStartCurveEngraving: () => true,
  getActiveExclusiveMode: () => null,
  subscribeExclusiveModeGate: jest.fn(),
}));
jest.mock('@core/helpers/menubar/exampleFiles', () => ({ loadExampleFile: jest.fn() }));
jest.mock('@core/implementations/customMenuActionProvider', () => ({ getCustomMenuActions: () => ({}) }));

import { setFindInBeamStudioOpen } from '@core/app/components/dialogs/FindInBeamStudio/openState';
import { setKeyboardShortcutsOpen } from '@core/app/components/dialogs/KeyboardShortcuts/openState';
import { MenuEvents } from '@core/app/constants/ipcEvents';

import { beginWarp, cancelWarp, useWarpDraft } from '@core/app/svgedit/warp/draft';

import { hashMap } from '@core/helpers/hashHelper';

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
    setFindInBeamStudioOpen(false);
  });

  test('Welcome checks for a project before device discovery only for calibration', () => {
    const originalHash = location.hash;

    try {
      location.hash = hashMap.welcome;
      mockCalibrationProject.mockReturnValue(false);
      onMenuClick(null, { id: 'CALIBRATE_BEAMBOX_CAMERA' });
      expect(mockCalibrationProject).toHaveBeenCalledTimes(1);
      expect(mockGetDevice).not.toHaveBeenCalled();
      onMenuClick(null, { id: 'DASHBOARD' });
      expect(mockGetDevice).toHaveBeenCalledTimes(1);
      location.hash = hashMap.editor;
      onMenuClick(null, { id: 'CALIBRATE_BEAMBOX_CAMERA' });
      expect(mockGetDevice).toHaveBeenCalledTimes(2);
      expect(mockCalibrationProject).toHaveBeenCalledTimes(1);
    } finally {
      location.hash = originalHash;
    }
  });

  test('run the command', () => {
    expect(event).toBe(MenuEvents.MenuClick);
    onMenuClick(null, { id: 'DELETE' });
    expect(mockDelete).toHaveBeenCalledTimes(1);
  });

  test('protects the original layer while comparing a sample', () => {
    setSampleDialogOpen(true);
    try {
      onMenuClick(null, { id: 'DELETE' });
      onMenuClick(null, { id: 'UNDO' });
      expect(mockDelete).not.toHaveBeenCalled();
      expect(mockUndo).not.toHaveBeenCalled();
    } finally {
      setSampleDialogOpen(false);
    }
  });

  test('measurement blocks native edits and can be closed from View', () => {
    const close = jest.fn();

    registerMeasurePoints(close);
    try {
      onMenuClick(null, { id: 'DELETE' });
      onMenuClick(null, { id: 'UNDO' });
      expect(mockDelete).not.toHaveBeenCalled();
      expect(mockUndo).not.toHaveBeenCalled();
      onMenuClick(null, { id: 'MEASURE_POINTS' });
      expect(close).toHaveBeenCalledTimes(1);
    } finally {
      stopMeasurePoints();
    }
  });

  test.each(['image-crop', 'paste-with-layers', 'export-selected-svg'])(
    'native accelerators cannot edit under %s',
    (dialog) => {
      mockDialogOpen.mockImplementation((id) => id === dialog);
      try {
        onMenuClick(null, { id: 'DELETE' });
        onMenuClick(null, { id: 'UNDO' });
        expect(mockDelete).not.toHaveBeenCalled();
        expect(mockUndo).not.toHaveBeenCalled();
      } finally {
        mockDialogOpen.mockReturnValue(false);
      }
      onMenuClick(null, { id: 'DELETE' });
      onMenuClick(null, { id: 'UNDO' });
      expect(mockDelete).toHaveBeenCalledTimes(1);
      expect(mockUndo).toHaveBeenCalledTimes(1);
    },
  );

  test('native editing commands leave the draft intact and another command cancels it before dispatch', () => {
    const element = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

    beginWarp({ element, mode: 'warp' });
    try {
      onMenuClick(null, { id: 'DELETE' });
      expect(mockDelete).not.toHaveBeenCalled();
      expect(useWarpDraft.getState().draft?.element).toBe(element);
      onMenuClick(null, { id: 'KEYBOARD_SHORTCUTS' });
      expect(mockKeyboardShortcuts).toHaveBeenCalledTimes(1);
      expect(useWarpDraft.getState().draft).toBeNull();
    } finally {
      cancelWarp();
    }
  });

  test('run nothing but the reference itself while the keyboard shortcut reference is open', () => {
    setKeyboardShortcutsOpen(true);

    onMenuClick(null, { id: 'DELETE' });
    expect(mockDelete).not.toHaveBeenCalled();

    onMenuClick(null, { id: 'KEYBOARD_SHORTCUTS' });
    expect(mockKeyboardShortcuts).toHaveBeenCalledTimes(1);
  });

  test('run nothing but Find itself while Find in Beam Studio is open', () => {
    setFindInBeamStudioOpen(true);

    // e.g. a native Delete or Undo accelerator pressed in the search field
    onMenuClick(null, { id: 'DELETE' });
    expect(mockDelete).not.toHaveBeenCalled();

    onMenuClick(null, { id: 'FIND_IN_BEAM_STUDIO' });
    expect(mockFind).toHaveBeenCalledTimes(1);

    setFindInBeamStudioOpen(false);
    onMenuClick(null, { id: 'DELETE' });
    expect(mockDelete).toHaveBeenCalledTimes(1);
  });
});
