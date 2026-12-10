import { DIODE_PRESET_KEY, getPresetUnavailableReason } from './presetAvailability';

const diodePreset = { isDefault: true, key: DIODE_PRESET_KEY };
const documentReason = 'Enable Diode Laser in Document Settings to use this preset.';
const layerReason = 'Turn on Diode Laser for each selected layer to use this preset.';

describe('getPresetUnavailableReason', () => {
  test('diode preset with Diode Laser off in Document Settings', () => {
    expect(getPresetUnavailableReason(diodePreset, { diode: { value: 1 }, isDiodeEnabled: false })).toBe(
      documentReason,
    );
  });

  test('diode preset with a selected layer that has diode off', () => {
    expect(getPresetUnavailableReason(diodePreset, { diode: { value: 0 }, isDiodeEnabled: true })).toBe(layerReason);
    // merged value is on when any layer is on; hasMultiValue means another one is off
    expect(
      getPresetUnavailableReason(diodePreset, { diode: { hasMultiValue: true, value: 1 }, isDiodeEnabled: true }),
    ).toBe(layerReason);
  });

  test('diode preset with diode on in the document and on every selected layer', () => {
    expect(getPresetUnavailableReason(diodePreset, { diode: { value: 1 }, isDiodeEnabled: true })).toBeNull();
  });

  test('other presets and a custom preset with the same key are always available', () => {
    const context = { diode: { value: 0 }, isDiodeEnabled: false };

    expect(getPresetUnavailableReason({ isDefault: true, key: 'wood_engraving' }, context)).toBeNull();
    expect(getPresetUnavailableReason({ isDefault: false, key: DIODE_PRESET_KEY }, context)).toBeNull();
    expect(getPresetUnavailableReason(undefined, context)).toBeNull();
  });
});
