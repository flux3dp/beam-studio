import fs from 'fs';
import path from 'path';

import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { LaserType } from '@core/app/constants/promark-constants';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useDocumentStore } from '@core/app/stores/documentStore';

const mockGetDefaultModule = jest.fn();
const mockGetPrintingModule = jest.fn();

jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({
  getDefaultModule: () => mockGetDefaultModule(),
  getPrintingModule: () => mockGetPrintingModule(),
}));

const mockGetPromarkInfo = jest.fn();
const mockGetBeamGoWatt = jest.fn(() => 10);

jest.mock('@core/helpers/device/beamgo/settings', () => ({ getBeamGoWatt: () => mockGetBeamGoWatt() }));

const mockIsInnerEngravingActive = jest.fn(() => false);

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  isInnerEngravingActive: () => mockIsInnerEngravingActive(),
}));

jest.mock('@core/helpers/device/promark/promark-info', () => ({
  getPromarkInfo: (...args) => mockGetPromarkInfo(...args),
}));

import {
  applyPreset,
  baseConfig,
  booleanConfig,
  cloneLayerConfig,
  getConfigKeys,
  getData,
  getDefaultConfig,
  getLayerConfig,
  getLayerDpmm,
  getLayersConfig,
  getPromarkLimit,
  initLayerConfig,
  innerEngravingConfigKeys,
  postPresetChange,
  presetRelatedConfigs,
  resolvePresetConfig,
  timeRelatedConfigs,
  toggleModuleAfterWorkareaChange,
  writeData,
  writeDataLayer,
} from './layer-config-helper';
import type { ConfigKey } from '@core/interfaces/ILayerConfig';

const mockGetAllPresets = jest.fn();
const mockGetDefaultPreset = jest.fn();

jest.mock('@core/helpers/presets/preset-helper', () => ({
  getAllPresets: () => mockGetAllPresets(),
  getDefaultPreset: (name) => mockGetDefaultPreset(name),
}));

const mockGetAllLayers = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayers: () => mockGetAllLayers(),
  getDocumentLayers: () => mockGetAllLayers(),
}));

const mockToggleFullColorLayer = jest.fn();

jest.mock(
  '@core/helpers/layer/full-color/toggleFullColorLayer',
  () =>
    (...args) =>
      mockToggleFullColorLayer(...args),
);

const defaultConfigs = Object.keys(baseConfig).reduce((acc, key) => {
  acc[key] = { value: baseConfig[key] };

  return acc;
}, {});

const optionalConfigs: ConfigKey[] = [
  'amAngleMap',
  'colorCurvesMap',
  'printingBotPadding',
  'printingTopPadding',
] as const;

optionalConfigs.forEach((key) => {
  defaultConfigs[key] = { value: undefined };
});

booleanConfig.forEach((key) => {
  defaultConfigs[key] = { value: false };
});
// inner engraving keys are not read outside inner engraving
innerEngravingConfigKeys.forEach((key) => {
  delete defaultConfigs[key];
});

Object.assign(defaultConfigs, {
  clipRect: { value: undefined },
  color: { value: '#333333' },
  materialId: { value: undefined },
  presetId: { value: undefined },
});

// Boolean without initLayerConfig will be false
// Update expected value when initLayerConfig is called
const trueConfigs = {
  biDirectional: { value: true },
  scEnable: { value: true },
};

const defaultMultiValueConfigs = Object.keys(defaultConfigs).reduce((acc, key) => {
  acc[key] = { hasMultiValue: false, value: defaultConfigs[key].value };

  return acc;
}, {});

const mockLayer = {
  getAttribute: jest.fn(),
  removeAttribute: jest.fn(),
  setAttribute: jest.fn(),
};

describe('test layer-config-helper', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <g class="layer"></g>
      <g class="layer" data-color="#333333" ><title>layer 1</title></g>
      <g class="layer" data-color="#333333"><title>layer 2</title></g>
      <g class="layer" data-color="#333333"><title>layer 3</title></g>
    `;
    jest.resetAllMocks();
    mockGetBeamGoWatt.mockReturnValue(10);
    useDocumentStore.setState({ workarea: 'fbm1' });
    useGlobalPreferenceStore.setState({ engrave_dpi: 'high', 'multipass-compensation': false });
    mockGetAllLayers.mockReturnValue([
      { getGroup: () => mockLayer },
      { getGroup: () => mockLayer },
      { getGroup: () => mockLayer },
    ]);
  });

  it('should return null layer when layer does not exist', () => {
    expect(getLayerConfig('layer 0')).toBeNull();
  });

  test('BeamGo layers use watt-specific defaults and exclude unsupported laser controls', () => {
    useDocumentStore.setState({ workarea: 'fbg1' });
    expect(getDefaultConfig()).toMatchObject({
      fillInterval: 0.1,
      frequency: 10,
      power: 80,
      pulseWidth: 0,
      qPulseWidth: 0,
      repeat: 1,
      speed: 300,
    });
    mockGetBeamGoWatt.mockReturnValue(20);
    expect(getDefaultConfig()).toMatchObject({ fillInterval: 0.1, power: 80, repeat: 1, speed: 600 });
    expect(getConfigKeys(LayerModule.LASER_UNIVERSAL)).not.toEqual(
      expect.arrayContaining(['qPulseWidth', 'wobbleStep']),
    );
  });

  test('initLayerConfig', () => {
    const layer1 = document.querySelectorAll('g')[1] as SVGGElement;

    initLayerConfig(layer1);
    expect(getLayerConfig('layer 1')).toEqual({ ...defaultConfigs, ...trueConfigs });
  });

  test('retains Score Only as a layer flag without affecting job time or preset selection', () => {
    const group = document.querySelectorAll('g')[1];

    expect(getData(group, 'scoreOnly')).toBe(false);
    writeDataLayer(group, 'scoreOnly', true);
    expect(group.getAttribute('data-template-score')).toBe('1');
    cloneLayerConfig('layer 2', 'layer 1');
    expect(getLayerConfig('layer 2')?.scoreOnly.value).toBe(true);
    writeDataLayer(group, 'scoreOnly', false);
    expect(group.hasAttribute('data-template-score')).toBe(false);
    expect(timeRelatedConfigs.has('scoreOnly')).toBe(false);
    expect(presetRelatedConfigs.has('scoreOnly')).toBe(false);
  });

  test('merges only on opt-in and preserves the option on reopen and duplication independently of presets', () => {
    const group = document.querySelectorAll('g')[1];

    expect(getData(group, 'commonLine')).toBe(false);
    writeDataLayer(group, 'commonLine', true);

    const reopened = new DOMParser().parseFromString(group.outerHTML, 'image/svg+xml').documentElement;

    expect(reopened.getAttribute('data-common-line')).toBe('1');
    expect(getData(reopened, 'commonLine')).toBe(true);
    cloneLayerConfig('layer 2', 'layer 1');
    expect(getLayerConfig('layer 2')?.commonLine.value).toBe(true);
    writeDataLayer(group, 'commonLine', false);
    expect(group.hasAttribute('data-common-line')).toBe(false);
    expect(timeRelatedConfigs.has('commonLine')).toBe(true);
    expect(presetRelatedConfigs.has('commonLine')).toBe(false);
  });

  test('reads zero from old layers, persists the full kerf and retains it on duplication', () => {
    const group = document.querySelectorAll('g')[1];

    expect(getData(group, 'kerf')).toBe(0);
    writeDataLayer(group, 'kerf', 0.185);
    expect(group.getAttribute('data-kerf')).toBe('0.185');
    expect(getLayerConfig('layer 1')?.kerf.value).toBe(0.185);
    cloneLayerConfig('layer 2', 'layer 1');
    expect(getLayerConfig('layer 2')?.kerf.value).toBe(0.185);
    expect(timeRelatedConfigs.has('kerf')).toBe(true);
    expect(presetRelatedConfigs.has('kerf')).toBe(false);
  });

  test('initLayerConfig with module', () => {
    const layer1 = document.querySelectorAll('g')[1] as SVGGElement;

    useDocumentStore.setState({ workarea: 'ado1' });
    mockGetDefaultModule.mockReturnValue(LayerModule.LASER_10W_DIODE);
    initLayerConfig(layer1);
    expect(getLayerConfig('layer 1')).toEqual({
      ...defaultConfigs,
      ...trueConfigs,
      module: { value: 1 },
    });
  });

  test('write zstep data', () => {
    writeData('layer 1', 'zStep', 1);
    expect(getLayerConfig('layer 1')).toEqual({
      ...defaultConfigs,
      zStep: { value: 1 },
    });
  });

  test('cloneLayerConfig', () => {
    writeData('layer 1', 'speed', 30);
    cloneLayerConfig('layer 3', 'layer 1');
    expect(getLayerConfig('layer 3')).toEqual({
      ...defaultConfigs,
      speed: { value: 30 },
    });
  });

  test('cloneLayerConfig copies zero values', () => {
    // 0 is falsy: a power of 0 must not be dropped in favor of the default
    writeData('layer 1', 'power', 0);
    cloneLayerConfig('layer 3', 'layer 1');
    expect(getLayerConfig('layer 3')).toEqual({
      ...defaultConfigs,
      power: { value: 0 },
    });
  });

  test('cloneLayerConfig from a detached element', () => {
    writeData('layer 1', 'speed', 30);

    const layer1 = document.querySelectorAll('g')[1] as SVGGElement;

    // the base layer may already be deleted from the document (e.g. the
    // replaced Print and Cut layer); its element still carries the config
    layer1.remove();
    cloneLayerConfig('layer 3', layer1);
    expect(getLayerConfig('layer 3')).toEqual({
      ...defaultConfigs,
      speed: { value: 30 },
    });
  });

  test('getLayersConfig', () => {
    expect(getLayersConfig(['layer 0', 'layer 1', 'layer 2', 'layer 3'])).toEqual(defaultMultiValueConfigs);
    writeData('layer 1', 'speed', 30);
    expect(getLayersConfig(['layer 0', 'layer 1', 'layer 2', 'layer 3'])).toEqual({
      ...defaultMultiValueConfigs,
      speed: { hasMultiValue: true, value: 30 },
    });
  });

  test('getLayersConfig with diode and height', () => {
    writeData('layer 1', 'diode', 1);
    writeData('layer 1', 'height', -1);
    writeData('layer 1', 'power', 20);

    expect(getLayersConfig(['layer 0', 'layer 1', 'layer 2', 'layer 3'])).toEqual({
      ...defaultMultiValueConfigs,
      diode: { hasMultiValue: true, value: 1 },
      height: { hasMultiValue: true, value: -1 },
      power: { hasMultiValue: true, value: 20 },
    });
    writeData('layer 1', 'height', 1);
    expect(getLayersConfig(['layer 0', 'layer 1', 'layer 2', 'layer 3'])).toEqual({
      ...defaultMultiValueConfigs,
      diode: { hasMultiValue: true, value: 1 },
      height: { hasMultiValue: true, value: 1 },
      power: { hasMultiValue: true, value: 20 },
    });
    expect(getLayersConfig(['layer 0', 'layer 1', 'layer 2', 'layer 3'], 'layer 2')).toEqual({
      ...defaultMultiValueConfigs,
      diode: { hasMultiValue: true, value: 1 },
      height: { hasMultiValue: true, value: 1 },
      power: { hasMultiValue: true, value: 15 },
    });
  });

  test('getLayerConfig of printing layer', () => {
    writeData('layer 1', 'module', 5);
    expect(getLayerConfig('layer 1')).toEqual({
      ...defaultConfigs,
      module: { value: 5 },
      speed: { value: 60 },
    });
    writeData('layer 1', 'speed', 30, { applyPrinting: true });
    expect(getLayerConfig('layer 1')).toEqual({
      ...defaultConfigs,
      module: { value: 5 },
      printingSpeed: { value: 30 },
      speed: { value: 30 },
    });
  });

  test('toggleModuleAfterWorkareaChange to workarea without module', () => {
    mockGetAllLayers.mockReturnValue([
      { getGroup: () => mockLayer },
      { getGroup: () => mockLayer },
      { getGroup: () => mockLayer },
    ]);

    mockLayer.getAttribute.mockReturnValue('5');
    mockGetDefaultModule.mockReturnValue(15);
    toggleModuleAfterWorkareaChange();
    expect(mockToggleFullColorLayer).toHaveBeenCalledTimes(3);
    expect(mockLayer.setAttribute).toHaveBeenCalledTimes(3);
    expect(mockLayer.setAttribute).toHaveBeenNthCalledWith(1, 'data-module', '15');
    expect(mockLayer.setAttribute).toHaveBeenNthCalledWith(2, 'data-module', '15');
    expect(mockLayer.setAttribute).toHaveBeenNthCalledWith(3, 'data-module', '15');
  });

  test('toggleModuleAfterWorkareaChange to workarea with module', () => {
    useDocumentStore.setState({ workarea: 'ado1' });
    mockGetAllLayers.mockReturnValue([
      { getGroup: () => mockLayer },
      { getGroup: () => mockLayer },
      { getGroup: () => mockLayer },
    ]);

    mockLayer.getAttribute.mockReturnValue('15');
    mockGetDefaultModule.mockReturnValue(1);
    toggleModuleAfterWorkareaChange();
    expect(mockToggleFullColorLayer).not.toHaveBeenCalled();
    expect(mockLayer.setAttribute).toHaveBeenCalledTimes(3);
    expect(mockLayer.setAttribute).toHaveBeenNthCalledWith(1, 'data-module', '1');
    expect(mockLayer.setAttribute).toHaveBeenNthCalledWith(2, 'data-module', '1');
    expect(mockLayer.setAttribute).toHaveBeenNthCalledWith(3, 'data-module', '1');
  });

  test('getConfigKeys', () => {
    expect(getConfigKeys(LayerModule.LASER_UNIVERSAL)).toEqual([
      'speed',
      'power',
      'minPower',
      'repeat',
      'height',
      'zStep',
      'focus',
      'focusStep',
    ]);
    expect(getConfigKeys(LayerModule.PRINTER)).toEqual([
      'speed',
      'ink',
      'multipass',
      'cRatio',
      'mRatio',
      'yRatio',
      'kRatio',
      'printingStrength',
      'halftone',
      'wInk',
      'wSpeed',
      'wMultipass',
      'wRepeat',
      'repeat',
    ]);
    useDocumentStore.setState({ workarea: 'fpm1' });
    expect(getConfigKeys(LayerModule.PRINTER)).toEqual([
      'speed',
      'power',
      'repeat',
      'pulseWidth',
      'qPulseWidth',
      'frequency',
      'fillInterval',
      'fillAngle',
      'biDirectional',
      'crossHatch',
      'fillInterleave',
      'fillDwellTime',
      'fillDwellAdaptive',
      'focus',
      'focusStep',
      'dottingTime',
      'wobbleStep',
      'wobbleDiameter',
    ]);
  });

  test('getPromarkLimit', () => {
    mockGetPromarkInfo.mockReturnValue({ laserType: LaserType.Desktop, watt: 20 });
    expect(getPromarkLimit()).toEqual({
      frequency: { max: 60, min: 27 },
    });
    mockGetPromarkInfo.mockReturnValue({ laserType: LaserType.MOPA, watt: 60 });
    expect(getPromarkLimit()).toEqual({
      frequency: { max: 3000, min: 1 },
      pulseWidth: { max: 500, min: 2 },
    });
    mockGetPromarkInfo.mockReturnValue({ laserType: LaserType.MOPA, watt: 100 });
    expect(getPromarkLimit()).toEqual({
      frequency: { max: 4000, min: 1 },
      pulseWidth: { max: 500, min: 2 },
    });
    mockGetPromarkInfo.mockReturnValue({ laserType: LaserType.UV, watt: 5 });
    expect(getPromarkLimit()).toEqual({
      frequency: { max: 200, min: 30 },
      power: { max: 100, min: expect.closeTo(15.556, 3) },
      qPulseWidth: { max: 1365, min: 0.021 },
    });
  });

  describe('inner engraving layer parameters', () => {
    beforeEach(() => {
      useDocumentStore.setState({ workarea: 'fpm1' });
      mockGetPromarkInfo.mockReturnValue({ laserType: LaserType.UV, watt: 5 });
      mockIsInnerEngravingActive.mockReturnValue(true);
    });

    afterEach(() => mockIsInnerEngravingActive.mockReturnValue(false));

    test('defaults are the contour-dotting preset, with the power its frequency stands for', () => {
      expect(getDefaultConfig()).toMatchObject({
        dottingTime: 150,
        frequency: 110,
        // halfway between 100kHz (2.2W) and 120kHz (1.8W) of 4.5W
        power: expect.closeTo(44.444, 3),
        speed: 180,
        stlLayerSpacing: 0.04,
        stlMinLayerSpacing: 0,
        stlMode: 'dot',
        stlPointSpacing: 0.03,
        stlSolid: false,
      });
    });

    test('the keys only join Promark layers while inner engraving is on', () => {
      expect(getConfigKeys(LayerModule.LASER_UNIVERSAL)).toEqual(expect.arrayContaining(innerEngravingConfigKeys));

      mockIsInnerEngravingActive.mockReturnValue(false);
      expect(getConfigKeys(LayerModule.LASER_UNIVERSAL)).not.toContain('stlMode');
      expect(getDefaultConfig()).not.toHaveProperty('stlMode');
    });

    test('reads and writes them on the layer under the Swiftray names', () => {
      const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

      expect(getData(layer, 'stlMode')).toBe('dot');
      writeDataLayer(layer, 'stlMode', 'line');
      writeDataLayer(layer, 'stlLayerSpacing', 0.05);
      writeDataLayer(layer, 'stlSolid', true);
      expect(layer.getAttribute('data-stl-mode')).toBe('line');
      expect(layer.getAttribute('data-stl-layer-spacing')).toBe('0.05');
      expect(layer.getAttribute('data-stl-solid')).toBe('1');
      expect(getData(layer, 'stlMode')).toBe('line');
      expect(getData(layer, 'stlSolid')).toBe(true);
    });
  });

  describe('Promark UV power and frequency', () => {
    const createUvLayer = () => document.createElementNS('http://www.w3.org/2000/svg', 'g');

    beforeEach(() => {
      useDocumentStore.setState({ workarea: 'fpm1' });
      mockGetPromarkInfo.mockReturnValue({ laserType: LaserType.UV, watt: 5 });
    });

    test('defaults agree: the weakest output, 200kHz', () => {
      expect(getDefaultConfig()).toMatchObject({
        frequency: 200,
        power: expect.closeTo(15.56, 1),
        pulseWidth: 13,
        qPulseWidth: 1,
      });
    });

    test('Desktop defaults are unchanged', () => {
      mockGetPromarkInfo.mockReturnValue({ laserType: LaserType.Desktop, watt: 20 });
      expect(getDefaultConfig()).toMatchObject({ frequency: 27, power: 15 });
    });

    test.each([
      [LaserType.Desktop, 20, 27, 500],
      [LaserType.Desktop, 30, 30, 500],
      [LaserType.Desktop, 50, 45, 500],
      [LaserType.MOPA, 20, 25, 500],
      [LaserType.MOPA, 60, 40, 500],
      [LaserType.MOPA, 100, 55, 500],
      [LaserType.UV, 5, 200, 13],
    ])('source defaults of laser type %p %pW', (laserType, watt, frequency, pulseWidth) => {
      mockGetPromarkInfo.mockReturnValue({ laserType, watt });
      expect(getDefaultConfig()).toMatchObject({ frequency, pulseWidth });
    });

    test('applyPreset names the layer inside the batch and drops the Material Browser refs', () => {
      const layer = createUvLayer();
      const batchCmd = { addSubCommand: jest.fn() };

      writeDataLayer(layer, 'materialId', 'wood');
      writeDataLayer(layer, 'presetId', 'wood_3mm_cutting');
      applyPreset(layer, { isDefault: true, key: 'acrylic_3mm_cutting', power: 40, speed: 20 }, { batchCmd } as never);

      expect(getData(layer, 'configName')).toBe('acrylic_3mm_cutting');
      expect(getData(layer, 'materialId')).toBeUndefined();
      expect(getData(layer, 'presetId')).toBeUndefined();
      // Undo must take the name and the refs back together with the values
      expect(
        batchCmd.addSubCommand.mock.calls.map(([cmd]) => Object.keys(cmd.newValues ?? {})[0]).filter(Boolean),
      ).toEqual(expect.arrayContaining(['data-configName', 'data-materialId', 'data-presetId']));
    });

    test('applyPreset derives the frequency from a preset with only power', () => {
      const layer = createUvLayer();

      applyPreset(layer, { power: 40, speed: 1000 });
      expect(getData(layer, 'power')).toBe(40);
      expect(getData(layer, 'frequency')).toBeCloseTo(120);
    });

    test('applyPreset lets the power win over the frequency a custom preset also carries', () => {
      const layer = createUvLayer();

      // a custom preset saved on another source: 30 kHz would read as 100% on UV
      applyPreset(layer, { frequency: 30, power: 20, speed: 1000 });
      expect(getData(layer, 'frequency')).toBeCloseTo(180);
      expect(getData(layer, 'power')).toBeCloseTo(20);
    });

    test('applyPreset derives the power from a frequency-only preset, as the default UV presets are', () => {
      const layer = createUvLayer();

      applyPreset(layer, { frequency: 110, speed: 1000 });
      expect(getData(layer, 'frequency')).toBe(110);
      expect(getData(layer, 'power')).toBeCloseTo(44.4, 1);
    });

    test('applyPreset clamps a power below the weakest UV output', () => {
      const layer = createUvLayer();

      applyPreset(layer, { power: 5, speed: 1000 });
      expect(getData(layer, 'frequency')).toBe(200);
      expect(getData(layer, 'power')).toBeCloseTo(15.56, 1);
    });

    test('postPresetChange makes every UV layer follow its power, clamped to the UV range', () => {
      const low = createUvLayer();
      const mid = createUvLayer();

      writeDataLayer(low, 'power', 15);
      writeDataLayer(low, 'frequency', 27);
      writeDataLayer(mid, 'power', 50);
      writeDataLayer(mid, 'frequency', 30);
      mockGetAllLayers.mockReturnValue([{ getGroup: () => low }, { getGroup: () => mid }]);
      mockGetAllPresets.mockReturnValue([]);

      postPresetChange();

      expect(getData(low, 'frequency')).toBe(200);
      expect(getData(low, 'power')).toBeCloseTo(15.56, 1);
      expect(getData(mid, 'frequency')).toBeCloseTo(98.3, 1);
      expect(getData(mid, 'power')).toBe(50);
    });

    test('at 100% a frequency already in the 30–40kHz band is kept, elsewhere it becomes 40kHz', () => {
      const kept = createUvLayer();
      const reset = createUvLayer();
      const applied = createUvLayer();

      writeDataLayer(kept, 'power', 100);
      writeDataLayer(kept, 'frequency', 35);
      writeDataLayer(reset, 'power', 100);
      writeDataLayer(reset, 'frequency', 27);
      writeDataLayer(applied, 'frequency', 32);
      mockGetAllLayers.mockReturnValue([{ getGroup: () => kept }, { getGroup: () => reset }]);
      mockGetAllPresets.mockReturnValue([]);

      // what opening a file runs (importBvg)
      postPresetChange();
      expect(getData(kept, 'frequency')).toBe(35);
      expect(getData(kept, 'power')).toBe(100);
      expect(getData(reset, 'frequency')).toBe(40);

      // a power-only preset at 100% keeps the layer's own in-band frequency
      applyPreset(applied, { power: 100, speed: 1000 });
      expect(getData(applied, 'frequency')).toBe(32);
      expect(getData(applied, 'power')).toBe(100);

      // a custom preset carrying both keeps its own in-band frequency
      applyPreset(applied, { frequency: 38, power: 100, speed: 1000 });
      expect(getData(applied, 'frequency')).toBe(38);
    });

    test('postPresetChange only clamps the frequency on the other Promark sources', () => {
      mockGetPromarkInfo.mockReturnValue({ laserType: LaserType.Desktop, watt: 20 });

      const layer = createUvLayer();

      writeDataLayer(layer, 'power', 15);
      writeDataLayer(layer, 'frequency', 10);
      mockGetAllLayers.mockReturnValue([{ getGroup: () => layer }]);
      mockGetAllPresets.mockReturnValue([]);

      postPresetChange();

      expect(getData(layer, 'frequency')).toBe(27);
      expect(getData(layer, 'power')).toBe(15);
    });

    test('a preset after PLA turns its line dwell off', () => {
      const layer = createUvLayer();

      applyPreset(layer, { fillDwellTime: 50000, frequency: 40, speed: 300 });
      expect(getData(layer, 'fillDwellTime')).toBe(50000);
      applyPreset(layer, { fillDwellTime: -50000, frequency: 40, speed: 400 });
      expect(getData(layer, 'fillDwellTime')).toBe(-50000);
    });

    test('applyPreset leaves other Promark sources alone', () => {
      mockGetPromarkInfo.mockReturnValue({ laserType: LaserType.MOPA, watt: 60 });

      const layer = createUvLayer();

      applyPreset(layer, { power: 40, speed: 1000 });
      expect(getData(layer, 'power')).toBe(40);
      expect(layer.getAttribute('data-frequency')).toBeNull();
    });
  });

  test('getLayerDpmm', () => {
    const layer1 = document.querySelectorAll('g')[1] as SVGGElement;

    // laser layer: dpi option resolved against current workarea
    writeData('layer 1', 'dpi', 'detailed');
    expect(getLayerDpmm(layer1)).toBe(50);
    useDocumentStore.setState({ workarea: 'fhx2rf' });
    expect(getLayerDpmm(layer1)).toBe(40);

    // printing layer: fixed printer dpmm regardless of dpi
    writeData('layer 1', 'module', LayerModule.PRINTER);
    expect(getLayerDpmm(layer1)).toBeCloseTo(300 / 25.4);
    writeData('layer 1', 'module', LayerModule.PRINTER_4C);
    expect(getLayerDpmm(layer1)).toBeCloseTo(600 / 25.4);
    writeData('layer 1', 'module', LayerModule.UV_WHITE_INK);
    expect(getLayerDpmm(layer1)).toBeCloseTo(96 / 25.4);

    // no layer: falls back to medium
    expect(getLayerDpmm(null)).toBe(10);
  });

  test('baseConfig when multipass-compensation changed', () => {
    jest.resetModules();

    const { baseConfig } = require('./layer-config-helper');
    const { mockSubscribe } = require('__mocks__/@core/app/stores/globalPreferenceStore');

    expect(mockSubscribe).toHaveBeenCalledTimes(2);

    const selector = mockSubscribe.mock.calls[0][0];
    const handler = mockSubscribe.mock.calls[0][1];

    handler(selector({ 'multipass-compensation': true }));
    expect(baseConfig.ink).toEqual(3);
    expect(baseConfig.wInk).toEqual(-12);

    handler(selector({ 'multipass-compensation': false }));
    expect(baseConfig.ink).toEqual(1);
    expect(baseConfig.wInk).toEqual(-4);
  });
});

describe('preset resolution shared by applyPreset, the panel and the material picker', () => {
  const { BatchCommand } = jest.requireActual('@core/app/svgedit/history/history');
  const createLayer = (attrs: Record<string, string>) => {
    const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    Object.entries(attrs).forEach(([key, value]) => layer.setAttribute(key, value));

    return layer;
  };

  beforeEach(() => {
    useDocumentStore.setState({ workarea: 'fbm1' });
  });

  test('resolves the dpi overrides, defaults the forced keys and clamps the speed', () => {
    const preset = {
      dpiOverrides: { high: { power: 14 } },
      isDefault: true,
      key: 'wood_engraving',
      power: 30,
      speed: 6000,
    };

    expect(resolvePresetConfig(preset, { dpi: 'medium', module: LayerModule.LASER_UNIVERSAL })).toEqual({
      power: 30,
      repeat: baseConfig.repeat,
      speed: 300,
    });
    expect(resolvePresetConfig(preset, { dpi: 'high', module: LayerModule.LASER_UNIVERSAL })).toEqual({
      power: 14,
      repeat: baseConfig.repeat,
      speed: 300,
    });
  });

  test('keeps keys the preset carries and leaves out the ones it omits', () => {
    expect(
      resolvePresetConfig(
        { focus: 2, name: 'Friday acrylic', power: 40, repeat: 3, speed: 8 },
        {
          dpi: undefined,
          module: LayerModule.LASER_UNIVERSAL,
        },
      ),
    ).toEqual({ focus: 2, power: 40, repeat: 3, speed: 8 });
  });

  test('applyPreset writes the preset name in the same undo step as the values', () => {
    const layer = createLayer({ 'data-configName': 'old preset', 'data-speed': '20', 'data-strength': '10' });
    const batchCmd = new BatchCommand('Change layer preset');

    applyPreset(layer, { isDefault: true, key: 'wood_3mm_cutting', power: 45, speed: 5 }, { batchCmd });
    expect(layer.getAttribute('data-configName')).toBe('wood_3mm_cutting');
    expect(layer.getAttribute('data-strength')).toBe('45');
    expect(layer.getAttribute('data-speed')).toBe('5');
    expect(layer.getAttribute('data-repeat')).toBe('1');

    // what one undo puts back: the old values and the old preset name
    const restored = Object.assign({}, ...batchCmd.stack.map((cmd: any) => cmd.oldValues));

    expect(restored).toEqual({
      'data-configName': 'old preset',
      'data-repeat': null,
      'data-speed': '20',
      'data-strength': '10',
    });
  });

  test("applyPreset resolves the overrides for each layer's own dpi", () => {
    const preset = {
      dpiOverrides: { high: { power: 14 } },
      isDefault: true,
      key: 'wood_engraving',
      power: 30,
      speed: 600,
    };
    const base = createLayer({ 'data-dpi': 'medium' });
    const high = createLayer({ 'data-dpi': 'high' });

    applyPreset(base, preset);
    applyPreset(high, preset);
    expect(base.getAttribute('data-strength')).toBe('30');
    expect(high.getAttribute('data-strength')).toBe('14');
    expect(high.hasAttribute('data-dpiOverrides')).toBe(false);
  });
});

// sanitizeSvg strips any attribute on <g> that is not whitelisted, so a layer config
// attribute missing from that list is silently lost when the file is reopened.
test('every layer config attribute is whitelisted in sanitize.js', () => {
  const read = (p: string) => fs.readFileSync(path.join(__dirname, p), 'utf8');
  const dataAttrs = (source: string) => [...source.matchAll(/'(data-[A-Za-z0-9-]+)'/g)].map(([, attr]) => attr);
  const sanitize = read('../../../../public/js/lib/svgeditor/sanitize.js');
  const gWhiteList = sanitize.slice(sanitize.indexOf('    g: ['), sanitize.indexOf('    image: ['));
  const whitelisted = new Set(dataAttrs(gWhiteList));

  expect(dataAttrs(read('./layer-config-helper.ts')).filter((attr) => !whitelisted.has(attr))).toEqual([]);
});
