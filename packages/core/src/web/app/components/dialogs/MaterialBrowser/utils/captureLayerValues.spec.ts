import { LayerModule } from '@core/app/constants/layer-module/layer-modules';

const mockState = jest.fn();

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: { getState: () => ({ getState: () => mockState() }) },
}));

const mockCurrentLayer = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getCurrentLayerElement: () => mockCurrentLayer() }));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getConfigKeys: () => ['power', 'speed', 'repeat', 'height'],
  getData: (layer: Record<string, unknown>, key: string) => layer[key],
}));

import { captureLayerValues, doesLayerMatchValues } from './captureLayerValues';

const single = (value: unknown) => ({ hasMultiValue: false, value });

describe('captureLayerValues', () => {
  test('a merged value of several layers is not taken: the current layer is read', () => {
    const layerA = { dpi: 'medium', height: 1, module: LayerModule.LASER_UNIVERSAL, power: 30, speed: 20 } as never;
    const layerB = { dpi: 'medium', height: 3, module: LayerModule.LASER_UNIVERSAL, power: 40, speed: 20 } as never;

    mockCurrentLayer.mockReturnValue(layerA);
    // What the panel shows for A + B: the largest height, the current layer's power
    mockState.mockReturnValue({
      dpi: single('medium'),
      height: { hasMultiValue: true, value: 3 },
      power: { hasMultiValue: true, value: 30 },
      speed: single(20),
    });

    const values = captureLayerValues(LayerModule.LASER_UNIVERSAL);

    expect(values).toEqual({ dpi: 'medium', height: 1, power: 30, speed: 20 });
    expect(doesLayerMatchValues(layerA, LayerModule.LASER_UNIVERSAL, values)).toBe(true);
    expect(doesLayerMatchValues(layerB, LayerModule.LASER_UNIVERSAL, values)).toBe(false);
  });

  test('one layer, or several that agree', () => {
    mockState.mockReturnValue({
      dpi: single('medium'),
      module: single(LayerModule.LASER_UNIVERSAL),
      power: single(40),
      repeat: single(undefined),
      speed: single(20),
    });

    expect(captureLayerValues(LayerModule.LASER_UNIVERSAL)).toEqual({ dpi: 'medium', power: 40, speed: 20 });
  });

  test('layers that disagree: the current layer values, and only matching layers count', () => {
    mockState.mockReturnValue({
      dpi: single('medium'),
      module: single(LayerModule.LASER_UNIVERSAL),
      power: { hasMultiValue: true, value: 40 },
      speed: single(20),
    });

    const layerA = { dpi: 'medium', module: LayerModule.LASER_UNIVERSAL, power: 40, speed: 20 } as never;

    mockCurrentLayer.mockReturnValue(layerA);

    const values = captureLayerValues(LayerModule.LASER_UNIVERSAL);
    const layerB = { dpi: 'medium', module: LayerModule.LASER_UNIVERSAL, power: 60, speed: 20 } as never;

    expect(values).toEqual({ dpi: 'medium', power: 40, speed: 20 });
    // Only the layer the values came from is the new preset
    expect(doesLayerMatchValues(layerA, LayerModule.LASER_UNIVERSAL, values)).toBe(true);
    expect(doesLayerMatchValues(layerB, LayerModule.LASER_UNIVERSAL, values)).toBe(false);
  });
});
