import { LayerModule } from '@core/app/constants/layer-module/layer-modules';

const mockGetData = jest.fn();
const mockWriteDataLayer = jest.fn();

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (...args: unknown[]) => mockGetData(...args),
  writeDataLayer: (...args: unknown[]) => mockWriteDataLayer(...args),
}));
jest.mock('@core/helpers/layer/full-color/toggleFullColorLayer', () => jest.fn());
jest.mock('@core/helpers/presets/preset-helper', () => ({ getDefaultPreset: jest.fn() }));
// no material ref on these layers: the legacy dpiOverrides path is the one under test
jest.mock('@core/helpers/materials/material-apply', () => ({ getLayerMaterialPresetValues: () => null }));

import {
  applyBacklashOverride,
  applyHighQuality,
  applyMinPaddingOverride,
  getBacklashOverrideChanges,
  getHighQualityBacklash,
  getHighQualityChanges,
  getHighQualityMinPadding,
  getMinPaddingOverrideChanges,
} from './sideEffects';

const layer = {} as Element;
const batchCmd = {} as any;
const mockLayer = (data: Record<string, unknown>) => mockGetData.mockImplementation((_, key: string) => data[key]);
const laser = LayerModule.LASER_UNIVERSAL;
const written = () => Object.fromEntries(mockWriteDataLayer.mock.calls.map(([, key, value]) => [key, value]));

describe('test getHighQualityBacklash', () => {
  it.each([
    [50, 0.08],
    [99.9, 0.08],
    [100, 0.16],
    [199.9, 0.16],
    [200, 0.24],
    [299.9, 0.24],
    [300, 0.32],
    [750, 0.32],
  ])('speed %s gives %s', (speed, expected) => {
    expect(getHighQualityBacklash('fbm2', speed, laser)).toBe(expected);
  });

  it('is at least 0.1 for the 1064 module', () => {
    expect(getHighQualityBacklash('fbm2', 50, LayerModule.LASER_1064)).toBe(0.1);
    expect(getHighQualityBacklash('fbm2', 150, LayerModule.LASER_1064)).toBe(0.16);
    expect(getHighQualityBacklash('fbm2', 300, LayerModule.LASER_1064)).toBe(0.32);
  });

  it.each([
    // [4c, 1064, module, speed, expected]: the backends' expected_module decides
    [true, false, laser, 50, 0.08],
    [true, false, laser, 150, 0.16],
    [true, false, laser, 500, 0.32],
    [false, true, laser, 50, 0.1],
    [false, true, laser, 150, 0.16],
    [false, true, laser, 300, 0.32],
    [true, true, laser, 50, 0.08],
    [true, true, LayerModule.LASER_1064, 50, 0.1],
  ])('with 4C %s and 1064 %s, module %s at %s gives %s', (has4c, has1064, module, speed, expected) => {
    expect(getHighQualityBacklash('fbm2', speed, module, { 'enable-4c': has4c, 'enable-1064': has1064 })).toBe(
      expected,
    );
  });

  it('is null for other models or non-laser modules', () => {
    expect(getHighQualityBacklash('fhx2rf', 150, laser)).toBeNull();
    expect(getHighQualityBacklash('fbm2', 150, LayerModule.PRINTER_4C)).toBeNull();
  });
});

describe('test getHighQualityMinPadding', () => {
  const none = { 'enable-4c': false, 'enable-1064': false };

  it('is 20 for fbm2 laser layers only, 30 from 300 mm/s', () => {
    expect(getHighQualityMinPadding('fbm2', 299, laser, none)).toBe(20);
    expect(getHighQualityMinPadding('fbm2', 300, laser, none)).toBe(30);
    expect(getHighQualityMinPadding('fbm2', 150, LayerModule.PRINTER_4C, none)).toBeNull();
    expect(getHighQualityMinPadding('fhx2rf', 150, laser, none)).toBeNull();
  });

  it('is at least the add-on padding', () => {
    const addOns = (has4c: boolean, has1064: boolean) => ({ 'enable-4c': has4c, 'enable-1064': has1064 });

    expect(getHighQualityMinPadding('fbm2', 150, laser, addOns(true, false))).toBe(20);
    expect(getHighQualityMinPadding('fbm2', 300, laser, addOns(true, false))).toBe(30);
    expect(getHighQualityMinPadding('fbm2', 150, laser, addOns(false, true))).toBe(25);
    expect(getHighQualityMinPadding('fbm2', 300, laser, addOns(false, true))).toBe(30);
    expect(getHighQualityMinPadding('fbm2', 150, LayerModule.LASER_1064, addOns(true, true))).toBe(25);
  });
});

describe('test override changes', () => {
  const highQualityLayer = { highQuality: true, module: laser, speed: 150 };

  it('starts the backlash override from the automatic value', () => {
    expect(getBacklashOverrideChanges(true, 'fbm2', highQualityLayer)).toEqual({
      backlash: 0.16,
      backlashOverride: true,
    });
    // no automatic value of its own: not high quality, or another model
    expect(getBacklashOverrideChanges(true, 'fbm2', { ...highQualityLayer, highQuality: false }).backlash).toBe(0);
    expect(getBacklashOverrideChanges(true, 'fhx2rf', highQualityLayer).backlash).toBe(0);
  });

  it('starts the min padding override from the automatic value', () => {
    expect(getMinPaddingOverrideChanges(true, 'fbm2', highQualityLayer)).toEqual({
      minPadding: 20,
      minPaddingOverride: true,
    });
    expect(getMinPaddingOverrideChanges(true, 'fbm2', { ...highQualityLayer, highQuality: false }).minPadding).toBe(0);
  });

  it('clears the value when an override is turned off', () => {
    expect(getBacklashOverrideChanges(false, 'fbm2', highQualityLayer)).toEqual({
      backlash: 0,
      backlashOverride: false,
    });
    expect(getMinPaddingOverrideChanges(false, 'fbm2', highQualityLayer)).toEqual({
      minPadding: 0,
      minPaddingOverride: false,
    });
  });

  it('writes them to the layer from its own values', () => {
    mockLayer({ highQuality: true, module: laser, speed: 300 });
    applyBacklashOverride(layer, true, 'fbm2', batchCmd);
    applyMinPaddingOverride(layer, true, 'fbm2', batchCmd);
    expect(written()).toEqual({ backlash: 0.32, backlashOverride: true, minPadding: 30, minPaddingOverride: true });
    expect(mockWriteDataLayer).toHaveBeenLastCalledWith(layer, expect.anything(), expect.anything(), { batchCmd });
  });
});

describe('test high quality changes', () => {
  beforeEach(() => jest.clearAllMocks());

  it('only sets highQuality when turned on', () => {
    expect(getHighQualityChanges(true, 'fbm2', laser)).toEqual({ highQuality: true });
  });

  it('clears the settings of a high quality layer when turned off on fbm2', () => {
    expect(getHighQualityChanges(false, 'fbm2', laser)).toEqual({
      backlash: 0,
      backlashOverride: false,
      highQuality: false,
      minPadding: 0,
      minPaddingOverride: false,
      oneWayEngraving: false,
    });
  });

  it('only sets highQuality on other models and on non-laser layers', () => {
    expect(getHighQualityChanges(false, 'fhx2rf', laser)).toEqual({ highQuality: false });
    expect(getHighQualityChanges(false, 'fbm2', LayerModule.PRINTER_4C)).toEqual({ highQuality: false });
  });

  it('writes the changes to a layer whose state differs', () => {
    mockLayer({ highQuality: true, module: laser, speed: 150 });
    applyHighQuality(layer, false, 'fbm2', batchCmd);
    expect(written()).toEqual(getHighQualityChanges(false, 'fbm2', laser));
  });

  it('leaves a layer already in the requested state untouched', () => {
    mockLayer({ module: laser, speed: 150 });
    applyHighQuality(layer, false, 'fbm2', batchCmd);
    mockLayer({ highQuality: true, module: laser, speed: 150 });
    applyHighQuality(layer, true, 'fbm2', batchCmd);
    expect(mockWriteDataLayer).not.toHaveBeenCalled();
  });
});
