import type { IDeviceInfo } from '@core/interfaces/IDevice';

import type { NativeMenuItemLike, NativeMenuLike } from './findMenuSnapshot';
import { formatAccelerator, projectNativeMenu, resolveNativeChain } from './findMenuSnapshot';

const device = {
  ipaddr: '192.168.1.23',
  model: 'fbb2',
  name: 'Studio',
  serial: 'FAKESERIAL1',
  source: 'lan',
  uuid: 'uuid-1',
} as IDeviceInfo;

const submenu = (items: NativeMenuItemLike[]) => ({ items });

const buildMenu = (): NativeMenuLike => ({
  items: [
    {
      label: 'Beam Studio',
      submenu: submenu([
        { accelerator: 'Cmd+,', id: 'PREFERENCE', label: 'Preferences' },
        { type: 'separator' },
        { label: 'Services', role: 'services', submenu: submenu([]) },
        { label: 'Hide', role: 'hide' },
        { accelerator: 'Cmd+R', id: 'RELOAD_APP', label: 'Reload' },
      ]),
    },
    {
      id: '_file',
      label: 'File',
      submenu: submenu([
        {
          enabled: false,
          id: 'RECENT',
          label: 'Open Recent',
          submenu: submenu([{ id: 'OPEN_RECENT_1', label: 'secret plan.beam' }]),
        },
        { accelerator: 'Shift+Cmd+S', id: 'SAVE_AS', label: 'Save As...' },
      ]),
    },
    {
      id: '_edit',
      label: 'Edit',
      submenu: submenu([
        { id: 'COPY', label: 'Copy', role: 'copy' },
        { accelerator: 'Ctrl+Y', id: 'REDO', label: 'Redo', visible: false },
        {
          enabled: false,
          id: 'PATH',
          label: 'Path',
          submenu: submenu([{ id: 'OFFSET', label: 'Offset' }]),
        },
        { checked: true, id: 'SHOW_GRIDS', label: 'Show Grids', type: 'checkbox' },
      ]),
    },
    {
      id: '_machines',
      label: 'Machines',
      submenu: submenu([
        {
          id: 'device:lan:uuid-1',
          label: 'Studio (selected)',
          submenu: submenu([
            { id: 'MACHINE_INFO', label: 'Machine Info' },
            {
              id: 'CALIBRATION',
              label: 'Calibration',
              submenu: submenu([{ id: 'CALIBRATE_BEAMBOX_CAMERA', label: 'Calibrate Camera' }]),
            },
            { id: 'CARTRIDGE_CHIP_SETTING', label: 'Cartridge Chip Setting' },
          ]),
        },
      ]),
    },
    {
      id: '_account',
      label: 'Account',
      submenu: submenu([{ id: 'SIGN_OUT', label: 'Sign Out (fake-user@example.com)' }]),
    },
    {
      label: 'Window',
      role: 'window',
      submenu: submenu([
        { label: 'Minimize', role: 'minimize' },
        { id: 'RESET_LAYOUT', label: 'Reset Layout' },
      ]),
    },
    {
      id: '_help',
      label: 'Help',
      role: 'help',
      submenu: submenu([
        { accelerator: 'Cmd+K', id: 'FIND_IN_BEAM_STUDIO', label: 'Find in Beam Studio…' },
        { accelerator: 'Cmd+Option+J', id: 'DEV_TOOL', label: 'Debug Tool' },
        { id: 'HELP_CENTER', label: 'Help Center' },
      ]),
    },
  ],
});

const project = (menu = buildMenu(), isMac = true) =>
  projectNativeMenu(menu, {
    getDevice: (id) => (id === 'device:lan:uuid-1' ? device : undefined),
    isMac,
    isSelected: ({ source, uuid }) => source === 'lan' && uuid === 'uuid-1',
    logoutLabel: 'Sign Out',
    revision: 3,
  });

describe('formatAccelerator', () => {
  test('writes the keys as the menu of each OS shows them', () => {
    expect(formatAccelerator('Shift+Cmd+S', true)).toBe('⇧⌘S');
    expect(formatAccelerator('Shift+Ctrl+S', false)).toBe('Shift+Ctrl+S');
    expect(formatAccelerator('CmdOrCtrl+Plus', true)).toBe('⌘+');
    expect(formatAccelerator('CmdOrCtrl++', false)).toBe('Ctrl++');
    expect(formatAccelerator('Cmd+Option+J', true)).toBe('⌘⌥J');
  });
});

describe('projectNativeMenu', () => {
  const { entries, refs } = project();
  const byId = (id: string) => entries.find((entry) => entry.id === id);

  test('only what the user can reach: no OS roles, hidden items, developer items, recent files or Find itself', () => {
    expect(entries.map(({ id }) => id)).toEqual([
      'PREFERENCE',
      'SAVE_AS',
      'OFFSET',
      'SHOW_GRIDS',
      'MACHINE_INFO',
      'CALIBRATE_BEAMBOX_CAMERA',
      'SIGN_OUT',
      'RESET_LAYOUT',
      'HELP_CENTER',
    ]);
  });

  test('labels, paths and shortcuts as the menu shows them', () => {
    expect(byId('PREFERENCE')).toMatchObject({
      disabled: false,
      label: 'Preferences',
      path: ['Beam Studio'],
      shortcut: '⌘,',
    });
    expect(byId('SAVE_AS')).toMatchObject({ path: ['File'], shortcut: '⇧⌘S' });
    expect(byId('RESET_LAYOUT')!.path).toEqual(['Window']);
  });

  test('a disabled parent disables what is under it, check items keep their state', () => {
    expect(byId('OFFSET')).toMatchObject({ disabled: true, path: ['Edit', 'Path'] });
    expect(byId('SHOW_GRIDS')).toMatchObject({ checked: true, disabled: false });
  });

  test('machine entries carry the machine by source and uuid, with its name in the path', () => {
    expect(byId('CALIBRATE_BEAMBOX_CAMERA')).toMatchObject({
      device: {
        ipaddr: '192.168.1.23',
        model: 'fbb2',
        name: 'Studio',
        serial: 'FAKESERIAL1',
        source: 'lan',
        uuid: 'uuid-1',
      },
      path: ['Machines', 'Studio', 'Calibration'],
      selected: true,
    });
  });

  test('the account row leaves the e-mail address out', () => {
    expect(byId('SIGN_OUT')!.label).toBe('Sign Out');
  });

  test('tokens are opaque per snapshot and map to the chain of items', () => {
    const token = byId('CALIBRATE_BEAMBOX_CAMERA')!.token;

    expect(token.startsWith('3.')).toBe(true);
    expect(refs.get(token)).toEqual({
      chain: ['id:_machines', 'id:device:lan:uuid-1', 'id:CALIBRATION', 'id:CALIBRATE_BEAMBOX_CAMERA'],
      deviceMenuId: 'device:lan:uuid-1',
      serial: 'FAKESERIAL1',
    });
    expect(refs.get(byId('RESET_LAYOUT')!.token)!.chain).toEqual(['label:Window', 'id:RESET_LAYOUT']);
  });
});

describe('resolveNativeChain', () => {
  const chain = ['id:_machines', 'id:device:lan:uuid-1', 'id:CALIBRATION', 'id:CALIBRATE_BEAMBOX_CAMERA'];

  test('finds the live item', () => {
    expect(resolveNativeChain(buildMenu(), chain)!.label).toBe('Calibrate Camera');
  });

  test('refuses an item whose machine is gone, even if a same-name machine took its place', () => {
    const menu = buildMenu();
    const machines = menu.items.find(({ id }) => id === '_machines')!.submenu!;

    machines.items[0].id = 'device:lan:uuid-2';

    expect(resolveNativeChain(menu, chain)).toBeUndefined();
  });

  test('refuses an item that, or whose parent, is now disabled or hidden', () => {
    const menu = buildMenu();
    const calibration = menu.items
      .find(({ id }) => id === '_machines')!
      .submenu!.items[0].submenu!.items.find(({ id }) => id === 'CALIBRATION')!;

    calibration.enabled = false;
    expect(resolveNativeChain(menu, chain)).toBeUndefined();

    calibration.enabled = true;
    calibration.visible = false;
    expect(resolveNativeChain(menu, chain)).toBeUndefined();
  });
});
