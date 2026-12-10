import langZhTw from '@core/app/lang/zh-tw';
import i18n from '@core/helpers/i18n';

import type { MenuEntry } from '../types';

import { getCommandResults } from './commandResults';

const lang = i18n.lang;
const t = lang.find_in_beam_studio;

const studioA = {
  ipaddr: '192.168.1.23',
  model: 'fbb2' as const,
  name: 'Studio',
  serial: 'FAKESERIAL1',
  source: 'lan',
  uuid: 'uuid-a',
};
const studioB = { ...studioA, ipaddr: '192.168.1.24', serial: 'FAKESERIAL2', uuid: 'uuid-b' };

const makeEntry = (overrides: Partial<MenuEntry>): MenuEntry => ({
  disabled: false,
  id: 'X',
  label: 'X',
  order: 0,
  path: [],
  ...overrides,
});

describe('getCommandResults', () => {
  test('runs only the reviewed commands; every other leaf shows its menu location', () => {
    const [preference, offset, mainboard] = getCommandResults(
      [
        makeEntry({ id: 'PREFERENCE', label: 'Preferences', path: ['File'] }),
        makeEntry({ id: 'OFFSET', label: 'Offset', order: 1 }),
        makeEntry({ device: studioA, id: 'UPDATE_MAINBOARD', label: 'Manually Update Mainboard Firmware…', order: 2 }),
      ],
      { isOnline: true, lang },
    );

    expect(preference).toMatchObject({ activation: { id: 'PREFERENCE', type: 'menu' }, kind: 'command' });
    expect(offset).toMatchObject({ activation: { type: 'location' }, kind: 'location' });
    expect(mainboard).toMatchObject({
      activation: { type: 'location' },
      aliases: ['firmware', '韌體'],
      kind: 'location',
    });
  });

  test('tells same-name machines apart by model and address, then by serial when those match too', () => {
    const results = getCommandResults(
      [
        makeEntry({ device: studioA, id: 'MACHINE_INFO', label: 'Machine Info', path: ['Machines', 'Studio'] }),
        makeEntry({
          device: studioB,
          id: 'MACHINE_INFO',
          label: 'Machine Info',
          order: 1,
          path: ['Machines', 'Studio'],
        }),
        makeEntry({ device: { ...studioA, ipaddr: '10.55.0.1' }, id: 'LOG_NETWORK', label: 'Network', order: 2 }),
        makeEntry({ device: { ...studioB, ipaddr: '10.55.0.1' }, id: 'LOG_NETWORK', label: 'Network', order: 3 }),
      ],
      { isOnline: true, lang },
    );

    expect(results.map(({ deviceIdentity }) => deviceIdentity)).toEqual([
      'Beambox II · 192.168.1.23',
      'Beambox II · 192.168.1.24',
      'Beambox II · USB · FAKESERIAL1',
      'Beambox II · USB · FAKESERIAL2',
    ]);
    expect(results.map(({ id }) => id)).toEqual([
      'command:MACHINE_INFO:lan:uuid-a',
      'command:MACHINE_INFO:lan:uuid-b',
      'command:LOG_NETWORK:lan:uuid-a',
      'command:LOG_NETWORK:lan:uuid-b',
    ]);
  });

  test('only shows the location when the serial-first dispatcher could reach another listing', () => {
    const [wifi] = getCommandResults(
      [
        makeEntry({ device: studioA, id: 'MACHINE_INFO', label: 'Machine Info' }),
        makeEntry({
          device: { ...studioA, source: 'h2h', uuid: 'uuid-usb' },
          id: 'MACHINE_INFO',
          label: 'Machine Info',
        }),
      ],
      { isOnline: true, lang },
    );

    expect(wifi.activation).toEqual({ type: 'location' });
  });

  test('the Help Center link opens externally, and not while offline', () => {
    const entry = makeEntry({ id: 'HELP_CENTER', label: 'Help Center', url: 'https://example.com/hc' });
    const [online] = getCommandResults([entry], { isOnline: true, lang });
    const [offline] = getCommandResults([entry], { isOnline: false, lang });

    expect(online).toMatchObject({
      activation: { type: 'external', url: 'https://example.com/hc' },
      disabled: false,
      external: true,
      kind: 'help-center',
    });
    expect(offline).toMatchObject({ disabled: true, reason: t.needs_internet });
  });

  test('a disabled entry keeps its own reason, or says it is unavailable in this view', () => {
    const [own, generic] = getCommandResults(
      [
        makeEntry({ disabled: true, id: 'A', reason: t.computer_only }),
        makeEntry({ disabled: true, id: 'B', order: 1 }),
      ],
      { isOnline: true, lang },
    );

    expect(own.reason).toBe(t.computer_only);
    expect(generic.reason).toBe(t.unavailable_in_view);
  });

  test('one result per command and target, even if the menu reaches it twice', () => {
    const results = getCommandResults(
      [
        makeEntry({ id: 'IMPORT_EXAMPLE_PROMARK', path: ['Promark Desktop'] }),
        makeEntry({ id: 'IMPORT_EXAMPLE_PROMARK', order: 1, path: ['Promark MOPA'] }),
      ],
      { isOnline: true, lang },
    );

    expect(results).toHaveLength(1);
  });

  test('carries the English name and path of a Traditional Chinese menu', () => {
    const zh = langZhTw.topbar.menu;
    const [result] = getCommandResults(
      [
        makeEntry({
          device: studioA,
          id: 'LOG_NETWORK',
          label: zh.log.network,
          path: [zh.machines, 'Studio', langZhTw.initialize.connection_tags.advanced, zh.download_log],
        }),
      ],
      { isOnline: true, lang: langZhTw },
    );

    expect(result.enPath).toEqual(['Machines', '', 'Advanced', 'Export Machine Logs']);
    expect(result.aliases).toEqual(expect.arrayContaining(['日誌', '網路']));
  });
});
