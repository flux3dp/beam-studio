import { beamGoPresetNames } from './beamgo-presets';
import { materialDefs } from './material-catalog/mapping';
import { presetNames } from './presetNames';
import presets from './presets';

test('every preset key has display-name parts', () => {
  // BeamGo presets are named after their material (see getPresetName)
  const missing = Object.keys(presets).filter((key) => !presetNames[key] && !beamGoPresetNames[key]);

  expect(missing).toEqual([]);
});

test('every BeamGo preset has a named material and a mode', () => {
  for (const { materialId, mode } of Object.values(beamGoPresetNames)) {
    expect(materialDefs.find(({ id }) => id === materialId)?.nameKey).toBeTruthy();
    expect(['cut', 'fill', 'line']).toContain(mode);
  }
});
