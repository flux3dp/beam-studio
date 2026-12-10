/**
 * The in-app keyboard shortcut reference (core KeyboardShortcuts/shortcutList.ts) lists the desktop
 * app's keys by hand: every row tied to a native menu item must contain that item's accelerators, on
 * macOS and on Windows / Linux, so the reference cannot drift from the menus.
 */
class FakeMenuItem {
  [key: string]: any;

  constructor(options: Record<string, any>) {
    Object.assign(this, options);

    if (Array.isArray(options.submenu)) this.submenu = FakeMenu.buildFromTemplate(options.submenu);
  }
}

class FakeMenu {
  static buildFromTemplate = (template: any[]): FakeMenu => {
    const menu = new FakeMenu();

    template.forEach((item) => menu.items.push(item instanceof FakeMenuItem ? item : new FakeMenuItem(item)));

    return menu;
  };

  static setApplicationMenu = jest.fn();

  // only read by the recent-files refresh, which has nothing to do here
  static getApplicationMenu = () => null;

  items: FakeMenuItem[] = [];

  append(item: FakeMenuItem): void {
    this.items.push(item);
  }
}

jest.mock('electron', () => ({
  app: { getVersion: () => '2.0.0' },
  ipcMain: { on: jest.fn() },
  Menu: FakeMenu,
  MenuItem: FakeMenuItem,
  shell: { openExternal: jest.fn() },
}));
jest.mock('electron-store', () => jest.fn());
jest.mock('./helpers/i18n', () => ({
  lang: jest.requireActual('@core/app/lang/en').default,
  reloadActiveLang: jest.fn(),
}));
jest.mock('./helpers/tabHelper', () => ({
  getFocusedView: () => null,
  getTabManager: () => ({ isAtWelcomeTab: false }),
}));

let mockIsMac = true;

jest.mock('@core/helpers/system-helper', () => ({ isMac: () => mockIsMac }));

type Combo = string[];

const normalizeToken = (token: string): string => {
  if (['Cmd', 'CmdOrCtrl', 'Command', 'CommandOrControl', 'Control', 'Ctrl'].includes(token)) return 'Mod';

  if (token === 'Option') return 'Alt';

  if (token === 'Plus') return '+';

  return token.length === 1 ? token.toUpperCase() : token;
};

/** 'CmdOrCtrl++' and 'Shift+Cmd+S' to sorted tokens */
const parseAccelerator = (accelerator: string): string => {
  const tokens = accelerator.endsWith('++') ? [...accelerator.slice(0, -2).split('+'), '+'] : accelerator.split('+');

  return tokens.map(normalizeToken).sort().join(' ');
};

const comboKey = (combo: Combo): string => combo.map(normalizeToken).sort().join(' ');

const collect = (items: FakeMenuItem[], into = new Map<string, string[]>()): Map<string, string[]> => {
  for (const item of items) {
    if (item.id && item.accelerator) into.set(item.id, [...(into.get(item.id) ?? []), item.accelerator]);

    if (item.submenu?.items) collect(item.submenu.items, into);
  }

  return into;
};

const originalPlatform = process.platform;

afterAll(() => Object.defineProperty(process, 'platform', { value: originalPlatform }));

describe.each(['darwin', 'win32'])('keyboard shortcut reference on %s', (platform) => {
  test('desktop keys contain every accelerator of the native menu item', () => {
    Object.defineProperty(process, 'platform', { value: platform });
    mockIsMac = platform === 'darwin';

    jest.isolateModules(() => {
      const MenuManager = require('./menu-manager').default;
      const { getShortcutGroups } = require('@core/app/components/dialogs/KeyboardShortcuts/shortcutList');
      const accelerators = collect(new MenuManager().appmenu.items);
      const rows = getShortcutGroups().flatMap((group: any) => group.rows);
      const checked = rows.filter((row: any) => row.nativeId);

      expect(checked.length).toBeGreaterThan(15);

      for (const row of checked) {
        const native = accelerators.get(row.nativeId) ?? [];
        const listed = row.desktop.map(comboKey);

        expect({ id: row.id, native: native.length > 0 }).toEqual({ id: row.id, native: true });
        native.forEach((accelerator: string) =>
          expect({ id: row.id, listed }).toEqual({
            id: row.id,
            listed: expect.arrayContaining([parseAccelerator(accelerator)]),
          }),
        );
      }
    });
  });

  test('cut, copy and paste use the system roles', () => {
    Object.defineProperty(process, 'platform', { value: platform });
    mockIsMac = platform === 'darwin';

    jest.isolateModules(() => {
      const MenuManager = require('./menu-manager').default;
      const edit = new MenuManager().appmenu.items.find((item: FakeMenuItem) => item.id === '_edit');
      const roles = Object.fromEntries(edit.submenu.items.map((item: FakeMenuItem) => [item.id, item.role]));

      expect(roles).toMatchObject({ COPY: 'copy', CUT: 'cut', PASTE: 'paste' });
    });
  });
});
