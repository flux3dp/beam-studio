import { LayerModule } from '@core/app/constants/layer-module/layer-modules';

const mockGetData = jest.fn();
const mockWriteDataLayer = jest.fn();

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (...args: unknown[]) => mockGetData(...args),
  writeDataLayer: (...args: unknown[]) => mockWriteDataLayer(...args),
}));
jest.mock('@core/helpers/layer/full-color/toggleFullColorLayer', () => jest.fn());
jest.mock('@core/helpers/presets/preset-helper', () => ({ getDefaultPreset: jest.fn() }));

import { applyHighQuality, getHighQualityBacklash } from './sideEffects';

const layer = {} as Element;
const batchCmd = {} as any;
const mockLayer = (data: Record<string, unknown>) => mockGetData.mockImplementation((_, key: string) => data[key]);

describe('test getHighQualityBacklash', () => {
  it.each([
    [50, 0.08],
    [100, 0.08],
    [100.5, 0.16],
    [199.9, 0.16],
    [200, 0.24],
    [750, 0.24],
  ])('speed %s gives %s', (speed, expected) => {
    expect(getHighQualityBacklash('fbm2', speed, LayerModule.LASER_UNIVERSAL)).toBe(expected);
  });

  it('is fixed for the 1064 module', () => {
    expect(getHighQualityBacklash('fbm2', 50, LayerModule.LASER_1064)).toBe(0.1);
    expect(getHighQualityBacklash('fbm2', 300, LayerModule.LASER_1064)).toBe(0.1);
  });

  it('has no recommendation for other models or non-laser modules', () => {
    expect(getHighQualityBacklash('fhx2rf', 150, LayerModule.LASER_UNIVERSAL)).toBeNull();
    expect(getHighQualityBacklash('fbm2', 150, LayerModule.PRINTER_4C)).toBeNull();
  });
});

describe('test applyHighQuality', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fills the recommended backlash when turned on for an fbm2 laser layer', () => {
    mockLayer({ module: LayerModule.LASER_UNIVERSAL, speed: 150 });
    applyHighQuality(layer, true, 'fbm2', batchCmd);
    expect(mockWriteDataLayer.mock.calls).toEqual([
      [layer, 'highQuality', true, { batchCmd }],
      [layer, 'backlash', 0.16, { batchCmd }],
    ]);
  });

  it('clears backlash and one-way engraving when turned off', () => {
    mockLayer({ highQuality: true, module: LayerModule.LASER_UNIVERSAL, speed: 150 });
    applyHighQuality(layer, false, 'fbm2', batchCmd);
    expect(mockWriteDataLayer.mock.calls).toEqual([
      [layer, 'highQuality', false, { batchCmd }],
      [layer, 'backlash', 0, { batchCmd }],
      [layer, 'oneWayEngraving', false, { batchCmd }],
    ]);
  });

  it('leaves a layer already in the requested state untouched', () => {
    mockLayer({ module: LayerModule.LASER_UNIVERSAL, speed: 150 });
    applyHighQuality(layer, false, 'fbm2', batchCmd);
    mockLayer({ highQuality: true, module: LayerModule.LASER_UNIVERSAL, speed: 150 });
    applyHighQuality(layer, true, 'fbm2', batchCmd);
    expect(mockWriteDataLayer).not.toHaveBeenCalled();
  });

  it('only writes highQuality on other models and on non-laser layers', () => {
    mockLayer({ module: LayerModule.LASER_UNIVERSAL, speed: 150 });
    applyHighQuality(layer, true, 'fhx2rf', batchCmd);
    mockLayer({ module: LayerModule.PRINTER_4C, speed: 150 });
    applyHighQuality(layer, true, 'fbm2', batchCmd);
    expect(mockWriteDataLayer.mock.calls).toEqual([
      [layer, 'highQuality', true, { batchCmd }],
      [layer, 'highQuality', true, { batchCmd }],
    ]);
  });
});
