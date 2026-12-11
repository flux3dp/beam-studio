import { beamGoPresetNames } from './beamgo-presets';
import { presetNames } from './presetNames';
import presets from './presets';

test('every preset key has display-name parts', () => {
  // BeamGo presets carry their own supplied names (see getPresetName)
  const missing = Object.keys(presets).filter((key) => !presetNames[key] && !beamGoPresetNames[key]);

  expect(missing).toEqual([]);
});

test('every BeamGo preset has both names and a mode', () => {
  for (const { mode, nameEn, nameZh } of Object.values(beamGoPresetNames)) {
    expect(nameEn).toBeTruthy();
    expect(nameZh).toBeTruthy();
    expect(['cut', 'fill', 'line']).toContain(mode);
  }
});
