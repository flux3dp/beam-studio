const mockOn = jest.fn((_keys: string[], _handler: () => void) => jest.fn());

jest.mock('@core/helpers/shortcuts', () => ({ on: (keys: string[], handler: () => void) => mockOn(keys, handler) }));
jest.mock('@core/app/actions/beambox/svgeditor-function-wrapper', () => ({}));
jest.mock('@core/app/actions/canvas/clickSelect', () => ({ clickSelect: jest.fn() }));
jest.mock('@core/app/stores/canvas/utils/mouseMode', () => ({ leaveNodeEditing: jest.fn(), setMouseMode: jest.fn() }));
// the canvas's Enter-to-add-a-shape handler lives in the same module; it is not under test here
jest.mock('@core/app/svgedit/operations/insertKeyboardShape', () => ({ insertKeyboardShape: jest.fn() }));
jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: jest.fn() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));

import { WEB_FIND_SHORTCUT } from '@core/app/components/dialogs/FindInBeamStudio/constants';
import { menuItems } from '@core/app/constants/menuItems';
import { registerCanvasShortcuts } from '@core/app/stores/canvas/utils/registerCanvasShortcuts';

import { fromMenuItem, getShortcutGroups } from './shortcutList';

const rows = getShortcutGroups().flatMap((group) => group.rows);
const find = (id: string) => rows.find((row) => row.id === id)!;

describe('shortcutList', () => {
  test('web keys of menu commands are the ones the web app registers', () => {
    expect(fromMenuItem('save_as')).toEqual([['Shift', 'Mod', 'S']]);
    expect(fromMenuItem('zoom_in')).toEqual([
      ['Mod', '+'],
      ['Mod', '='],
    ]);
    // the macOS spelling of the same key press is not a second shortcut
    expect(fromMenuItem('clear_scene')).toEqual([['Alt', 'N']]);
    expect(find('new').web).toEqual(fromMenuItem('clear_scene'));
    expect(find('machine_setup').web).toEqual([['Alt', 'M']]);
    expect(menuItems.preferences!.shortcut).toEqual(['Fnkey+k']);
  });

  test('Find in Beam Studio: the key the web opener registers, next to the desktop accelerator', () => {
    expect(WEB_FIND_SHORTCUT).toBe('Fnkey+/');
    expect(find('find').web).toEqual([['Mod', '/']]);
    expect(find('find').desktop).toEqual([['Mod', 'K']]);
    // the browser keeps ⌘K / Ctrl+K for Preferences
    expect(find('preferences').web).toEqual([['Mod', 'K']]);
  });

  test('tool keys are the ones the canvas registers', () => {
    registerCanvasShortcuts();

    const registered = mockOn.mock.calls.flatMap(([keys]) => keys.map((key) => key.toUpperCase()));

    for (const id of ['select', 'image', 'elements', 'rectangle', 'oval', 'line', 'pen', 'end_path_preview']) {
      const key = find(id).web![0][0];

      expect(registered).toContain(key.toUpperCase());
    }
  });

  test('every row has keys for the app it applies to', () => {
    for (const row of rows) {
      expect(row.desktop?.length).toBeGreaterThan(0);

      if (!row.desktopOnly) expect(row.web?.length).toBeGreaterThan(0);
    }
  });
});
