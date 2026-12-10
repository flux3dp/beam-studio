import { sprintf } from 'sprintf-js';

import type { MenuNode } from '@core/app/components/beambox/TopBar/useMenuData';
import { menuItems } from '@core/app/constants/menuItems';
import i18n from '@core/helpers/i18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { getWebMenuEntries, splitComputerOnlyLabel } from './menuEntries';

const lang = i18n.lang;
const t = lang.topbar.menu;

const device = {
  ipaddr: '192.168.1.23',
  model: 'fbb2',
  name: 'Studio',
  serial: 'FAKESERIAL1',
  source: 'lan',
  uuid: 'uuid-1',
} as IDeviceInfo;

describe('splitComputerOnlyLabel', () => {
  test('finds the plain name in a "computer only" label of any language', () => {
    expect(splitComputerOnlyLabel('Calibrate Camera (Computer only)', '%s (Computer only)')).toBe('Calibrate Camera');
    expect(splitComputerOnlyLabel('校正相機（僅限電腦版）', '%s（僅限電腦版）')).toBe('校正相機');
    expect(splitComputerOnlyLabel('Calibrate Camera', '%s (Computer only)')).toBeUndefined();
  });
});

describe('getWebMenuEntries', () => {
  const tree: MenuNode[] = [
    { id: 'FIND_IN_BEAM_STUDIO', label: 'Find', type: 'item' },
    { type: 'divider' },
    {
      children: [
        { hotkey: 'preferences', id: 'PREFERENCE', type: 'item' },
        {
          children: [{ id: 'HIDDEN_CHILD', label: 'Hidden child', type: 'item' }],
          label: 'Hidden',
          type: 'submenu',
          visible: false,
        },
        { id: 'HIDDEN_ITEM', label: 'Hidden item', type: 'item', visible: false },
        { disabled: true, id: 'EXPORT_TO', label: 'Export To', type: 'item' },
      ],
      label: t.file,
      type: 'submenu',
    },
    {
      children: [
        {
          children: [
            {
              children: [
                {
                  device,
                  disabled: true,
                  id: 'CALIBRATE_BEAMBOX_CAMERA',
                  label: sprintf(t.computer_only_label, t.calibrate_beambox_camera),
                  type: 'item',
                },
                {
                  device,
                  disabled: true,
                  id: 'CALIBRATE_PRINTER_MODULE',
                  label: t.calibrate_printer_module,
                  type: 'item',
                },
              ],
              id: 'CALIBRATION',
              label: t.calibration,
              type: 'submenu',
            },
          ],
          device,
          id: 'FAKESERIAL1',
          label: sprintf(t.selected_machine_label, 'Studio'),
          type: 'submenu',
        },
      ],
      label: t.machines,
      type: 'submenu',
    },
    {
      children: [{ id: 'OFFSET', label: t.offset, type: 'item' }],
      disabled: true,
      id: 'PATH',
      label: t.path,
      type: 'submenu',
    },
    {
      children: [{ id: 'SIGN_OUT', label: `${t.logout} (fake-user@example.com)`, type: 'item' }],
      label: t.account,
      type: 'submenu',
    },
    {
      children: [{ checked: true, id: 'SHOW_GRIDS', label: t.show_grids, type: 'checkbox' }],
      label: t.view,
      type: 'submenu',
    },
  ];
  const entries = getWebMenuEntries(tree, lang);
  const byId = (id: string) => entries.find((entry) => entry.id === id);

  test('skips the Find command, dividers and every hidden node with what is under it', () => {
    expect(entries.map(({ id }) => id)).toEqual([
      'PREFERENCE',
      'EXPORT_TO',
      'CALIBRATE_BEAMBOX_CAMERA',
      'CALIBRATE_PRINTER_MODULE',
      'OFFSET',
      'SIGN_OUT',
      'SHOW_GRIDS',
    ]);
  });

  test('labels hotkey items by their menu name and keeps the shortcut', () => {
    expect(byId('PREFERENCE')).toMatchObject({
      disabled: false,
      label: t.preferences,
      path: [t.file],
      shortcut: menuItems.preferences!.representation,
    });
  });

  test('a disabled ancestor disables the whole branch', () => {
    expect(byId('OFFSET')).toMatchObject({ disabled: true, path: [t.path] });
  });

  test('a machine row shows the machine name and marks the selected machine', () => {
    expect(byId('CALIBRATE_PRINTER_MODULE')).toMatchObject({
      device: { name: 'Studio', serial: 'FAKESERIAL1', source: 'lan', uuid: 'uuid-1' },
      path: [t.machines, 'Studio', t.calibration],
      reason: undefined,
      selected: true,
    });
  });

  test('a "computer only" item gets its plain name and the reason', () => {
    expect(byId('CALIBRATE_BEAMBOX_CAMERA')).toMatchObject({
      disabled: true,
      label: t.calibrate_beambox_camera,
      reason: lang.find_in_beam_studio.computer_only,
    });
  });

  test('leaves the e-mail address out of the account row', () => {
    expect(byId('SIGN_OUT')!.label).toBe(t.logout);
  });

  test('keeps the checked state of check items', () => {
    expect(byId('SHOW_GRIDS')!.checked).toBe(true);
    expect(byId('PREFERENCE')!.checked).toBeUndefined();
  });
});
