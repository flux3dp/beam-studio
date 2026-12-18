/**
 * Machines menu of the native menu: order, selected marker and the per-machine submenu grouping.
 * Electron's Menu / MenuItem are replaced by plain objects that keep the tree, nothing is rendered.
 */
import en from '@core/app/lang/en';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

class FakeMenuItem {
  [key: string]: any;

  constructor(options: Record<string, any>) {
    Object.assign(this, options);

    if (Array.isArray(options.submenu)) {
      this.submenu = FakeMenu.buildFromTemplate(options.submenu);
    }
  }
}

class FakeMenu {
  static buildFromTemplate = (template: any[]): FakeMenu => {
    const menu = new FakeMenu();

    template.forEach((item) => menu.append(item instanceof FakeMenuItem ? item : new FakeMenuItem(item)));

    return menu;
  };

  static setApplicationMenu = jest.fn();

  items: FakeMenuItem[] = [];

  append(item: FakeMenuItem): void {
    this.items.push(item);
  }

  insert(pos: number, item: FakeMenuItem): void {
    this.items.splice(pos, 0, item);
  }
}

jest.mock('electron', () => ({
  app: { getVersion: () => '2.0.0' },
  ipcMain: { on: jest.fn() },
  Menu: FakeMenu,
  MenuItem: FakeMenuItem,
  shell: { openExternal: jest.fn() },
}));

jest.mock('./helpers/i18n', () => ({
  lang: jest.requireActual('@core/app/lang/en').default,
  reloadActiveLang: jest.fn(),
}));

jest.mock('./helpers/tabHelper', () => ({
  getFocusedView: () => null,
  getTabManager: () => ({ isAtWelcomeTab: false }),
}));

jest.mock('./menu/fileMenu', () => ({
  buildFileMenu: () => ({ id: '_file', label: 'File', submenu: [] }),
  updateRecentMenu: jest.fn(),
}));

import MenuManager from './menu-manager';

const makeDevice = (overrides: Partial<IDeviceInfo>): IDeviceInfo =>
  ({
    model: 'fbm2',
    name: 'machine',
    serial: 'serial',
    source: 'lan',
    uuid: 'uuid',
    version: '5.0.0',
    ...overrides,
  }) as IDeviceInfo;

const getMachinesMenu = (manager: MenuManager): FakeMenuItem[] =>
  (manager.appmenu as any).items.find((item: FakeMenuItem) => item.id === '_machines').submenu.items;

const summarize = (items: FakeMenuItem[]): string[] =>
  items.map((item) => (item.type === 'separator' ? '---' : item.id));

describe('MenuManager machines menu', () => {
  test('without machines: only the two commands', () => {
    const manager = new MenuManager();

    expect(summarize(getMachinesMenu(manager))).toEqual(['ADD_NEW_MACHINE', 'NETWORK_TESTING']);
  });

  test('selected machine marked in place, every machine by name, after a separator', () => {
    const manager = new MenuManager();
    const devices = [
      makeDevice({ name: 'Zulu', serial: 'SZ', uuid: 'uz' }),
      makeDevice({ name: 'Alpha', serial: 'SA', uuid: 'ua' }),
      makeDevice({ name: 'Mike', serial: 'SM', uuid: 'um' }),
    ];

    devices.forEach((device) => manager.updateDevice(device.uuid, device));

    expect(getMachinesMenu(manager).map((item) => item.label ?? '---')).toEqual([
      en.topbar.menu.add_new_machine,
      en.beambox.network_testing_panel.network_testing,
      '---',
      'Alpha',
      'Mike',
      'Zulu',
    ]);

    manager.setSelectedDevice({ source: 'lan', uuid: 'um' });
    expect(
      getMachinesMenu(manager)
        .slice(3)
        .map((item) => item.label),
    ).toEqual(['Alpha', 'Mike (selected)', 'Zulu']);

    manager.setSelectedDevice(null);
    expect(
      getMachinesMenu(manager)
        .slice(3)
        .map((item) => item.label),
    ).toEqual(['Alpha', 'Mike', 'Zulu']);
  });

  test('same uuid from another source is not marked', () => {
    const manager = new MenuManager();

    manager.updateDevice('u1', makeDevice({ name: 'A', source: 'lan', uuid: 'u1' }));
    manager.updateDevice('u1', makeDevice({ name: 'A', source: 'h2h', uuid: 'u1' }));
    manager.setSelectedDevice({ source: 'h2h', uuid: 'u1' });

    const rows = getMachinesMenu(manager).slice(3);

    expect(rows.map((item) => [item.id, item.label])).toEqual([
      ['device:lan:u1', 'A'],
      ['device:h2h:u1', 'A (selected)'],
    ]);
  });

  test('removing the last machine drops the separator', () => {
    const manager = new MenuManager();
    const device = makeDevice({ name: 'A', uuid: 'u1' });

    manager.updateDevice('u1', device);
    manager.removeDevice('u1', device);

    expect(summarize(getMachinesMenu(manager))).toEqual(['ADD_NEW_MACHINE', 'NETWORK_TESTING']);
  });

  test('beamo II submenu: grouping and Advanced children', () => {
    const manager = new MenuManager();

    manager.updateDevice('u1', makeDevice({ model: 'fbm2', name: 'B2', uuid: 'u1' }));

    const machine = getMachinesMenu(manager)[3];

    expect(summarize(machine.submenu.items)).toEqual([
      'DASHBOARD',
      'MACHINE_INFO',
      'DEVICE_MAINTENANCE_CHECKLIST',
      '---',
      'CALIBRATION',
      '---',
      'UPDATE_FIRMWARE',
      'DEVICE_ADVANCED',
    ]);

    const advanced = machine.submenu.items[7];

    expect(advanced.label).toBe(en.initialize.connection_tags.advanced);
    expect(summarize(advanced.submenu.items)).toEqual([
      'DOWNLOAD_LOG',
      'CAMERA_CALIBRATION_DATA',
      '---',
      'UPDATE_MAINBOARD',
      'UPDATE_PRINTER_BOARD',
    ]);
    expect(summarize(advanced.submenu.items[0].submenu.items)).toEqual([
      'LOG_NETWORK',
      'LOG_HARDWARE',
      'LOG_DISCOVER',
      'LOG_USB',
      'LOG_USBLIST',
      'LOG_CAMERA',
      'LOG_PLAYER',
      'LOG_ROBOT',
      'LOG_LIGHTBURN',
    ]);
  });

  test('beamo has no printer board; Promark ends at Calibration', () => {
    const manager = new MenuManager();

    manager.updateDevice('u1', makeDevice({ model: 'fbm1', name: 'A', uuid: 'u1' }));
    manager.updateDevice('u2', makeDevice({ model: 'fpm1', name: 'B', uuid: 'u2' }));

    const [beamo, promark] = getMachinesMenu(manager).slice(3);
    const advanced = beamo.submenu.items.find((item: FakeMenuItem) => item.id === 'DEVICE_ADVANCED');

    expect(summarize(advanced.submenu.items)).toEqual(['DOWNLOAD_LOG', '---', 'UPDATE_MAINBOARD']);
    expect(summarize(promark.submenu.items)).toEqual([
      'DASHBOARD',
      'MACHINE_INFO',
      'DEVICE_MAINTENANCE_CHECKLIST',
      'PROMARK_SETTINGS',
      'Z_AXIS_ADJUSTMENT',
      'CONNECTION_TEST',
      '---',
      'CALIBRATION',
    ]);
  });

  test('a click still carries the machine it was built for', () => {
    const manager = new MenuManager();
    const onClick = jest.fn();

    manager.on('menu-click', onClick);
    manager.updateDevice('u1', makeDevice({ name: 'A', serial: 'S1', uuid: 'u1' }));
    manager.setSelectedDevice({ source: 'lan', uuid: 'u1' });

    const advanced = getMachinesMenu(manager)[3].submenu.items.find(
      (item: FakeMenuItem) => item.id === 'DEVICE_ADVANCED',
    );
    const mainboard = advanced.submenu.items.find((item: FakeMenuItem) => item.id === 'UPDATE_MAINBOARD');

    mainboard.click(mainboard);

    expect(onClick).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'UPDATE_MAINBOARD', machineName: 'A', serial: 'S1', source: 'lan', uuid: 'u1' }),
      expect.anything(),
    );
  });
});

describe('MenuManager help menu', () => {
  const originalPlatform = process.platform;
  const setPlatform = (platform: string) => Object.defineProperty(process, 'platform', { value: platform });
  const getHelpMenu = (manager: MenuManager): FakeMenuItem[] =>
    (manager.appmenu as any).items.find((item: FakeMenuItem) => item.id === '_help').submenu.items;

  afterEach(() => setPlatform(originalPlatform));

  test('Windows and Linux: About first, the channel switch in Software', () => {
    setPlatform('win32');

    expect(summarize(getHelpMenu(new MenuManager()))).toEqual([
      'FIND_IN_BEAM_STUDIO',
      '---',
      'ABOUT_BEAM_STUDIO',
      '---',
      'START_TUTORIAL',
      'START_UI_INTRO',
      'MACHINE_CHECKLIST',
      'START_101_COURSE',
      'KEYBOARD_SHORTCUTS',
      '---',
      'ASK_BEAMY',
      'HELP_CENTER',
      'CONNECTION_ISSUE_GUIDE',
      'MAINTENANCE_CHECKLIST',
      'RECENT_ERRORS',
      '---',
      'BUG_REPORT',
      'CONTACT_US',
      'FORUM',
      'FOLLOW_US',
      '---',
      'CHANGE_LOGS',
      'UPDATE_BS',
      'SWITCH_VERSION',
      'PLUGIN',
      'DEV_TOOL',
      'BEAM_STUDIO_API',
    ]);
  });

  test('macOS: About stays in the app menu, no leading separator, no channel switch here', () => {
    setPlatform('darwin');

    const items = getHelpMenu(new MenuManager());
    const ids = summarize(items);

    expect(ids.slice(0, 3)).toEqual(['FIND_IN_BEAM_STUDIO', '---', 'START_TUTORIAL']);
    expect(ids).not.toContain('ABOUT_BEAM_STUDIO');
    expect(ids).not.toContain('SWITCH_VERSION');
    expect(ids.at(-1)).toBe('BEAM_STUDIO_API');
    expect(ids.join(',')).not.toContain('---,---');
    expect(items.find((item) => item.id === 'DEV_TOOL')!.accelerator).toBe('Cmd+Option+J');
    expect(items.find((item) => item.id === 'ASK_BEAMY')!.label).toBe(en.beamy.ask_assistant);
    // the in-app reference, through the renderer, instead of the online article
    expect(typeof items.find((item) => item.id === 'KEYBOARD_SHORTCUTS')!.click).toBe('function');
    expect(items.find((item) => item.id === 'CONNECTION_ISSUE_GUIDE')!.label).toBe(
      en.connection_issue_guide.alert_link,
    );
    // editor only: disabled until the editor attaches the menu, like the tutorials
    expect(items.find((item) => item.id === 'MACHINE_CHECKLIST')).toMatchObject({
      enabled: false,
      label: en.machine_checklist.title,
    });
  });
});

describe('MenuManager edit menu', () => {
  test('Array and Smart Nest follow Ungroup, disabled until a selection allows them', () => {
    const edit = (new MenuManager().appmenu as any).items.find((item: FakeMenuItem) => item.id === '_edit').submenu
      .items as FakeMenuItem[];
    const ids = summarize(edit);
    const ungroup = ids.indexOf('UNGROUP');

    expect(ids.slice(ungroup, ungroup + 7)).toEqual([
      'UNGROUP',
      'ARRAY',
      'SMART_NEST',
      'SAME_WIDTH',
      'SAME_HEIGHT',
      '---',
      'PATH',
    ]);

    const t = en.beambox.right_panel.object_panel.actions_panel;

    expect(edit[ungroup + 1]).toMatchObject({ enabled: false, label: t.array });
    expect(edit[ungroup + 2]).toMatchObject({ enabled: false, label: t.smart_nest });
  });
});

test('View contains both localized toolbar checkboxes and Edit exposes both size commands', () => {
  const roots = (new MenuManager().appmenu as unknown as FakeMenu).items;
  const toolbar = roots
    .find((item) => item.id === '_view')!
    .submenu.items.find((item: FakeMenuItem) => item.id === 'TOOLBARS');

  expect(toolbar.label).toBe(en.compatibility_toolbar!.toolbars);
  expect(toolbar.submenu.items).toMatchObject([
    { id: 'STANDARD_TOOLBAR', label: en.compatibility_toolbar!.standard, type: 'checkbox' },
    {
      checked: true,
      enabled: false,
      id: 'ARRANGE_BUTTONS',
      label: en.compatibility_toolbar!.arrange_buttons,
      type: 'checkbox',
    },
    { type: 'separator' },
    // checked until the renderer reports the stored value: the bar is on unless turned off
    { checked: true, id: 'LAYER_COLOR_BAR', label: en.layer_color_bar!.title, type: 'checkbox' },
  ]);

  const edit = roots.find((item) => item.id === '_edit')!.submenu.items;

  expect(edit).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ enabled: false, id: 'SAME_WIDTH', label: en.compatibility_toolbar!.same_width }),
      expect.objectContaining({ enabled: false, id: 'SAME_HEIGHT', label: en.compatibility_toolbar!.same_height }),
    ]),
  );
});

describe('MenuManager Find in Beam Studio', () => {
  const originalPlatform = process.platform;
  const setPlatform = (platform: string) => Object.defineProperty(process, 'platform', { value: platform });
  const getHelpMenu = (manager: MenuManager): FakeMenuItem[] =>
    (manager.appmenu as any).items.find((item: FakeMenuItem) => item.id === '_help').submenu.items;

  afterEach(() => setPlatform(originalPlatform));

  test('first in Help, with ⌘K / Ctrl+K, disabled until the editor enables it', () => {
    setPlatform('darwin');

    const [mac] = getHelpMenu(new MenuManager());

    expect(mac).toMatchObject({
      accelerator: 'Cmd+K',
      enabled: false,
      id: 'FIND_IN_BEAM_STUDIO',
      label: en.find_in_beam_studio.menu_item,
    });

    setPlatform('win32');
    expect(getHelpMenu(new MenuManager())[0].accelerator).toBe('Ctrl+K');
  });

  test('no other menu item uses the K accelerator', () => {
    for (const platform of ['darwin', 'win32']) {
      setPlatform(platform);

      const accelerators: string[] = [];
      const collect = (items: FakeMenuItem[]) =>
        items.forEach((item) => {
          if (item.accelerator) accelerators.push(item.accelerator);

          if (item.submenu?.items) collect(item.submenu.items);
        });

      collect((new MenuManager().appmenu as any).items);
      expect(accelerators.filter((accelerator) => /\+K$/i.test(accelerator))).toEqual([
        platform === 'darwin' ? 'Cmd+K' : 'Ctrl+K',
      ]);
    }
  });

  test('the accelerator asks the renderer to check focus first; a click opens it as asked', () => {
    const manager = new MenuManager();
    const onClick = jest.fn();
    const [find] = getHelpMenu(manager);

    manager.on('menu-click', onClick);

    find.click(find, undefined, { triggeredByAccelerator: true });
    expect(onClick).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'FIND_IN_BEAM_STUDIO_SHORTCUT' }),
      expect.anything(),
    );

    find.click(find, undefined, { triggeredByAccelerator: false });
    expect(onClick).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'FIND_IN_BEAM_STUDIO' }), expect.anything());
  });

  describe('snapshot and activation', () => {
    const setup = () => {
      const manager = new MenuManager();

      manager.updateDevice('u1', makeDevice({ model: 'fbb2', name: 'Studio', serial: 'S1', uuid: 'u1' }));

      const entries = manager.getFindSnapshot(7);
      const machineInfo = entries.find((entry) => entry.id === 'MACHINE_INFO')!;
      const item = getMachinesMenu(manager)[3].submenu.items.find((row: FakeMenuItem) => row.id === 'MACHINE_INFO');

      item.click = jest.fn();

      return { entries, item, machineInfo, manager };
    };

    test('lists the native entries with their machine, and never Find itself', () => {
      const { entries, machineInfo } = setup();

      expect(machineInfo).toMatchObject({
        device: { model: 'fbb2', name: 'Studio', serial: 'S1', source: 'lan', uuid: 'u1' },
        path: [en.topbar.menu.machines, 'Studio'],
      });
      expect(entries.some((entry) => entry.id === 'FIND_IN_BEAM_STUDIO')).toBe(false);
      expect(entries.some((entry) => entry.id === 'DEV_TOOL')).toBe(false);
    });

    test('clicks the very item once, for the tab that asked', () => {
      const { item, machineInfo, manager } = setup();

      expect(manager.activateFindEntry(8, machineInfo.token)).toBe(false);
      expect(item.click).not.toHaveBeenCalled();

      const again = manager.getFindSnapshot(7).find((entry) => entry.id === 'MACHINE_INFO')!;

      expect(manager.activateFindEntry(7, again.token)).toBe(true);
      expect(item.click).toHaveBeenCalledTimes(1);
      // one use per token
      expect(manager.activateFindEntry(7, again.token)).toBe(false);
      expect(item.click).toHaveBeenCalledTimes(1);
    });

    test('refuses a machine that left or was replaced by a same-name one', () => {
      const { machineInfo, manager } = setup();

      manager.removeDevice('u1', makeDevice({ uuid: 'u1' }));
      manager.updateDevice('u2', makeDevice({ model: 'fbb2', name: 'Studio', serial: 'S2', uuid: 'u2' }));

      expect(manager.activateFindEntry(7, machineInfo.token)).toBe(false);
    });

    test('refuses an entry that is disabled now, and tokens of an older snapshot', () => {
      const { item, machineInfo, manager } = setup();

      item.enabled = false;
      expect(manager.activateFindEntry(7, machineInfo.token)).toBe(false);

      item.enabled = true;

      const older = manager.getFindSnapshot(7).find((entry) => entry.id === 'MACHINE_INFO')!;

      manager.getFindSnapshot(7);
      expect(manager.activateFindEntry(7, older.token)).toBe(false);
      expect(item.click).not.toHaveBeenCalled();
    });
  });
});
