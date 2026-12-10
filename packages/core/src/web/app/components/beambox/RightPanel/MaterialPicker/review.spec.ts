import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import en from '@core/app/lang/en';
import { useDocumentStore } from '@core/app/stores/documentStore';

// the real resolution, without the editor it would otherwise load
jest.mock('@core/helpers/layer/layer-config-helper', () =>
  jest.requireActual('@core/helpers/layer/layer-config-helper'),
);
jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));
jest.mock('@core/helpers/presets/preset-helper', () => ({}));
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({}));
jest.mock('@core/helpers/layer/full-color/toggleFullColorLayer', () => jest.fn());
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));

import type { PickerTarget } from './pickerContext';
import { getReviewRows } from './review';

const { presets: realPresets } = jest.requireActual('@core/app/constants/presets');

/** The built-in as getPresetsList merges it: the model's values, the key and the display name. */
const getBuiltin = (key: string, model: string, module: number = LayerModule.LASER_UNIVERSAL) => ({
  ...realPresets[key][model][module],
  isDefault: true,
  key,
});
const target = (name: string, values: Partial<PickerTarget> = {}): PickerTarget => ({
  diode: 0,
  dpi: 'medium',
  module: LayerModule.LASER_UNIVERSAL,
  name,
  ...values,
});
const asValues = (rows: ReturnType<typeof getReviewRows>) =>
  Object.fromEntries(rows.map(({ key, layers, value }) => [key, value ?? layers]));

describe('getReviewRows: the values the existing presets write (PRD acceptance witnesses)', () => {
  test('M1: beamo, Wood 3 mm Cutting', () => {
    useDocumentStore.setState({ workarea: 'fbm1' });

    const rows = getReviewRows(getBuiltin('wood_3mm_cutting', 'fbm1'), [target('Outline')], {
      isInch: false,
      lang: en,
    });

    expect(rows.map(({ label }) => label)).toEqual(['Power', 'Speed', 'Pass Count']);
    expect(asValues(rows)).toEqual({ power: '45 %', repeat: '1', speed: '5 mm/s' });
  });

  test('M2: Beambox II, the same Wood cut on two layers', () => {
    useDocumentStore.setState({ workarea: 'fbb2' });

    const rows = getReviewRows(getBuiltin('wood_3mm_cutting', 'fbb2'), [target('A'), target('B', { dpi: 'high' })], {
      isInch: false,
      lang: en,
    });

    expect(asValues(rows)).toEqual({ power: '15 %', repeat: '1', speed: '15 mm/s' });
  });

  test('M5: Ador 10 W and 20 W laser layers', () => {
    useDocumentStore.setState({ workarea: 'ado1' });

    const review = (module: number) =>
      asValues(
        getReviewRows(getBuiltin('wood_3mm_cutting', 'ado1', module), [target('Laser', { module: module as any })], {
          isInch: false,
          lang: en,
        }),
      );

    expect(review(LayerModule.LASER_10W_DIODE).speed).toBe('6 mm/s');
    expect(review(LayerModule.LASER_20W_DIODE).speed).toBe('8 mm/s');
  });

  test('M5: HEXA RF 60 W Wood engraving at base and high dpi varies by layer', () => {
    useDocumentStore.setState({ workarea: 'fhx2rf' });

    const rows = getReviewRows(
      getBuiltin('wood_engraving', 'fhx2rf_60'),
      [target('Base'), target('Fine', { dpi: 'high' })],
      { isInch: false, lang: en },
    );

    expect(asValues(rows)).toEqual({
      power: [
        { name: 'Base', value: '30 %' },
        { name: 'Fine', value: '14 %' },
      ],
      repeat: '1',
      speed: '600 mm/s',
    });
  });

  test('speed follows the unit setting, as the speed block does', () => {
    useDocumentStore.setState({ workarea: 'fbm1' });

    const rows = getReviewRows(getBuiltin('wood_3mm_cutting', 'fbm1'), [target('Outline')], { isInch: true, lang: en });

    expect(asValues(rows).speed).toBe('0.2 in/s');
  });

  test('shows the other settings a custom preset writes, with forced defaults', () => {
    useDocumentStore.setState({ workarea: 'fbm1' });

    const rows = getReviewRows(
      { focus: -2, height: 3, minPower: 0, name: 'Friday acrylic', power: 30, speed: 10 },
      [target('Outline')],
      { isInch: false, lang: en },
    );

    expect(asValues(rows)).toEqual({
      focus: 'Off',
      height: '3 mm',
      minPower: '0 %',
      power: '30 %',
      // not in the preset: the forced default
      repeat: '1',
      speed: '10 mm/s',
    });
  });
});
