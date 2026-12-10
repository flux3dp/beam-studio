import type { FindResult } from '../types';

import { getMatchTier, normalize, searchResults } from './search';

const makeResult = (overrides: Partial<FindResult>): FindResult => ({
  activation: { type: 'location' },
  aliases: [],
  disabled: false,
  id: `command:${overrides.label}:`,
  kind: 'location',
  label: 'Label',
  order: 0,
  path: [],
  ...overrides,
});

describe('normalize', () => {
  test('ignores case, full width and extra whitespace', () => {
    expect(normalize('  Ｃａｌｉｂｒａｔｅ　  CAMERA ')).toBe('calibrate camera');
  });
});

describe('getMatchTier', () => {
  const camera = makeResult({
    aliases: ['calibrate', '校正', '相機校正'],
    enLabel: 'Calibrate Camera',
    label: '校正相機',
    path: ['機器', 'Studio', '校正'],
  });

  test('ranks exact name, prefix, words in the name, alias, then path', () => {
    expect(getMatchTier(camera, 'calibrate camera')).toBe(0);
    expect(getMatchTier(camera, 'calibrate cam')).toBe(1);
    expect(getMatchTier(camera, 'camera calibrate')).toBe(2);
    expect(getMatchTier(camera, '相機校正')).toBe(3);
    expect(getMatchTier(camera, 'studio')).toBe(4);
  });

  test('matches CJK substrings without spaces and needs every word somewhere on the row', () => {
    expect(getMatchTier(camera, '相機')).toBe(2);
    expect(getMatchTier(camera, 'camera studio')).toBe(4);
    expect(getMatchTier(camera, 'camera firmware')).toBeUndefined();
  });

  test('an empty query matches nothing', () => {
    expect(getMatchTier(camera, '   ')).toBeUndefined();
  });

  test('does not autocorrect a machine name', () => {
    const row = makeResult({ device: { name: 'Studio', uuid: 'u1' }, label: 'Machine Info' });

    expect(getMatchTier(row, 'studio')).toBe(4);
    expect(getMatchTier(row, 'studoi')).toBeUndefined();
  });
});

describe('searchResults', () => {
  const calibrateA = makeResult({
    activation: { device: { name: 'Studio', uuid: 'a' }, id: 'CALIBRATE_BEAMBOX_CAMERA', type: 'menu' },
    device: { name: 'Studio', uuid: 'a' },
    id: 'command:CALIBRATE_BEAMBOX_CAMERA:lan:a',
    label: 'Calibrate Camera',
    order: 10,
  });
  const calibrateB = makeResult({
    activation: { device: { name: 'Studio', uuid: 'b' }, id: 'CALIBRATE_BEAMBOX_CAMERA', type: 'menu' },
    device: { name: 'Studio', uuid: 'b' },
    id: 'command:CALIBRATE_BEAMBOX_CAMERA:lan:b',
    label: 'Calibrate Camera',
    order: 30,
    selected: true,
  });
  const infoA = makeResult({
    activation: { device: { name: 'Studio', uuid: 'a' }, id: 'MACHINE_INFO', type: 'menu' },
    device: { name: 'Studio', uuid: 'a' },
    id: 'command:MACHINE_INFO:lan:a',
    label: 'Calibrate Camera Info',
    order: 20,
  });

  test('the selected machine wins a tie only, and the same command stays together', () => {
    expect(searchResults([calibrateA, infoA, calibrateB], 'calibrate camera').map(({ id }) => id)).toEqual([
      calibrateB.id,
      calibrateA.id,
      infoA.id,
    ]);
  });

  test('a better match is not overtaken by the selected machine', () => {
    const exactOnA = { ...calibrateA, label: 'Calibrate' };

    expect(searchResults([calibrateB, exactOnA], 'calibrate')[0].id).toBe(exactOnA.id);
  });

  test('usable rows come before unavailable ones in the same tier', () => {
    const disabled = makeResult({ disabled: true, id: 'command:X:', label: 'Export', order: 1 });
    const enabled = makeResult({ id: 'command:Y:', label: 'Export', order: 2 });

    expect(searchResults([disabled, enabled], 'export').map(({ id }) => id)).toEqual(['command:Y:', 'command:X:']);
  });

  test('keeps the menu order otherwise', () => {
    const second = makeResult({ id: 'command:B:', label: 'Log B', order: 2 });
    const first = makeResult({ id: 'command:A:', label: 'Log A', order: 1 });

    expect(searchResults([second, first], 'log').map(({ id }) => id)).toEqual(['command:A:', 'command:B:']);
  });
});
