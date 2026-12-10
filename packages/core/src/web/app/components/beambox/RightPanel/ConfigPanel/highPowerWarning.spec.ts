import { LayerModule } from '@core/app/constants/layer-module/layer-modules';

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getLayerElementByName: jest.fn(),
}));

import { getHighPowerWarning } from './highPowerWarning';

const layer = (power: number, extra: { diode?: number; module?: number; visible?: boolean } = {}) => ({
  diode: 0,
  module: LayerModule.LASER_UNIVERSAL,
  power,
  visible: true,
  ...extra,
});

describe('getHighPowerWarning', () => {
  it('starts strictly above 70%', () => {
    expect(getHighPowerWarning('fbb1b', [layer(70)])).toBeNull();
    expect(getHighPowerWarning('fbb1b', [layer(70.1)])).toBe('tube');
  });

  it('ignores layers using the diode laser', () => {
    expect(getHighPowerWarning('fbm1', [layer(100, { diode: 1 })])).toBeNull();
  });

  it('is never shown on high power models', () => {
    expect(getHighPowerWarning('fhexa1', [layer(100)])).toBeNull();
  });

  it('asks to check the setting when only infrared layers qualify', () => {
    expect(getHighPowerWarning('fbm2', [layer(80, { module: LayerModule.LASER_1064 })])).toBe('module');
  });

  it('warns about the tube when any qualifying layer is not infrared', () => {
    expect(getHighPowerWarning('fbm2', [layer(80), layer(80, { module: LayerModule.LASER_1064 })])).toBe('tube');
  });

  it('ignores hidden layers', () => {
    expect(getHighPowerWarning('fbb1b', [layer(80, { visible: false }), layer(5)])).toBeNull();
  });
});
