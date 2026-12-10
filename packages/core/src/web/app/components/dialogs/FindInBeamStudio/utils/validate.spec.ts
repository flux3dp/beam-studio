import type { IDeviceInfo } from '@core/interfaces/IDevice';

import type { FindResult, MenuEntry } from '../types';

import { validateMenuResult } from './validate';

const machineB = { name: 'Studio', serial: 'FAKESERIAL2', source: 'lan', uuid: 'uuid-b' };

const calibrateB: FindResult = {
  activation: { device: machineB, id: 'CALIBRATE_BEAMBOX_CAMERA', type: 'menu' },
  aliases: [],
  device: machineB,
  disabled: false,
  id: 'command:CALIBRATE_BEAMBOX_CAMERA:lan:uuid-b',
  kind: 'command',
  label: 'Calibrate Camera',
  order: 0,
  path: [],
};

const entryB: MenuEntry = {
  device: machineB,
  disabled: false,
  id: 'CALIBRATE_BEAMBOX_CAMERA',
  label: 'Calibrate Camera',
  order: 0,
  path: [],
};

const live =
  (overrides: Partial<IDeviceInfo> = {}) =>
  () =>
    ({ ...machineB, ...overrides }) as IDeviceInfo;

describe('validateMenuResult', () => {
  test('passes when the command and its machine are still there', () => {
    expect(validateMenuResult(calibrateB, [entryB], live())).toBeUndefined();
  });

  test('a command without a machine only needs to be in the menu and enabled', () => {
    const preference: FindResult = { ...calibrateB, activation: { id: 'PREFERENCE', type: 'menu' }, device: undefined };

    expect(
      validateMenuResult(preference, [{ ...entryB, device: undefined, id: 'PREFERENCE' }], () => null),
    ).toBeUndefined();
    expect(validateMenuResult(preference, [], () => null)).toBe('command');
    expect(
      validateMenuResult(preference, [{ ...entryB, device: undefined, disabled: true, id: 'PREFERENCE' }], () => null),
    ).toBe('command');
  });

  test('fails when the machine left the menu, even if a same-name machine took its place', () => {
    const replacement = { ...entryB, device: { ...machineB, serial: 'FAKESERIAL3', uuid: 'uuid-c' } };

    expect(validateMenuResult(calibrateB, [replacement], live({ uuid: 'uuid-c' }))).toBe('machine');
  });

  test('fails when discovery no longer has the machine, or has another one under its uuid', () => {
    expect(validateMenuResult(calibrateB, [entryB], () => null)).toBe('machine');
    expect(validateMenuResult(calibrateB, [entryB], live({ source: 'h2h' }))).toBe('machine');
    expect(validateMenuResult(calibrateB, [entryB], live({ serial: 'FAKESERIAL9' }))).toBe('machine');
  });

  test('fails when the entry became disabled', () => {
    expect(validateMenuResult(calibrateB, [{ ...entryB, disabled: true }], live())).toBe('command');
  });

  test('fails when the serial is now listed under a second source', () => {
    const usb = { ...entryB, device: { ...machineB, source: 'h2h', uuid: 'uuid-usb' } };

    expect(validateMenuResult(calibrateB, [entryB, usb], live())).toBe('machine');
  });

  test('settings, links and locations need no check', () => {
    expect(validateMenuResult({ ...calibrateB, activation: { type: 'location' } }, [], () => null)).toBeUndefined();
  });
});
