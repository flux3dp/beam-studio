import i18n from '@core/helpers/i18n';

import { getMachineStatusColor, getMachineStatusText } from './machineStatus';

describe('test machineStatus', () => {
  test('colours: green only for ready', () => {
    expect(getMachineStatusColor(0)).toBe('green');
    expect(getMachineStatusColor(64)).toBe('orange');
    expect(getMachineStatusColor(128)).toBe('orange');
    expect(getMachineStatusColor(130)).toBe('orange');
    expect(getMachineStatusColor(-10)).toBe('orange');
    expect(getMachineStatusColor(-15)).toBe('orange');
    expect(getMachineStatusColor(1)).toBe('blue');
    expect(getMachineStatusColor(2)).toBe('blue');
    expect(getMachineStatusColor(68)).toBe('blue');
    expect(getMachineStatusColor(516)).toBe('blue');
    expect(getMachineStatusColor(256)).toBe('red');
    expect(getMachineStatusColor(512)).toBe('red');
    expect(getMachineStatusColor(999)).toBe('grey');
    expect(getMachineStatusColor(undefined)).toBe('grey');
  });

  test('text: machine_status first, then the device names, then Unknown', () => {
    const { lang } = i18n;

    expect(getMachineStatusText(0, lang)).toBe('Ready');
    expect(getMachineStatusText(-10, lang)).toBe('In use (preview / calibration)');
    expect(getMachineStatusText(-15, lang)).toBe('Occupied');
    expect(getMachineStatusText(130, lang)).toBe('Aborting');
    expect(getMachineStatusText(516, lang)).toBe('Reconnecting');
    expect(getMachineStatusText(1024, lang)).toBe('Change Toolhead');
    expect(getMachineStatusText(999, lang)).toBe('Unknown');
    expect(getMachineStatusText(undefined, lang)).toBe('Unknown');
  });
});
