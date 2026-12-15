import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { useStorageStore } from '@core/app/stores/storageStore';

import { getPresetDisplayParams } from './presetDisplayParams';

const context = { model: 'fbb2' as const, module: LayerModule.LASER_UNIVERSAL };
const speedPill = (values: Parameters<typeof getPresetDisplayParams>[0]) =>
  getPresetDisplayParams(values, context).find(({ label }) => label === 'Speed')!.value;

describe('getPresetDisplayParams', () => {
  afterEach(() => useStorageStore.getState().set('default-units', 'mm'));

  test('speed follows default-units like SpeedBlock (mm/s vs in/s, 2 decimals)', () => {
    expect(speedPill({ power: 50, speed: 25.4 })).toBe('25.4 mm/s');

    useStorageStore.getState().set('default-units', 'inches');
    expect(speedPill({ power: 50, speed: 25.4 })).toBe('1 in/s');
    expect(speedPill({ power: 50, speed: 7 })).toBe('0.28 in/s');
  });

  test('Promark UV shows the power its frequency stands for, and the inner engraving spacings', () => {
    const pills = (values: Parameters<typeof getPresetDisplayParams>[0], model: string) =>
      getPresetDisplayParams(values, { ...context, model: model as never }).map(({ value }) => value);

    expect(pills({ frequency: 40, speed: 200 }, 'fpm1_2_5')).toEqual(['100%', '200 mm/s', '40 kHz']);
    // Not on the fiber sources, where a missing power is just missing
    expect(pills({ frequency: 40, speed: 200 }, 'fpm1_0_20')).toEqual(['200 mm/s', '40 kHz']);
    expect(
      pills({ dottingTime: 150, frequency: 40, stlLayerSpacing: 0.04, stlPointSpacing: 0.03 }, 'fpm1_inner_engraving'),
    ).toEqual(['100%', '150 µs', '40 kHz', '0.03 mm', '0.04 mm']);
  });
});
