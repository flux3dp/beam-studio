import type { GalvoDevOverrides } from '@core/app/constants/galvo-dev-settings';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import type { EngraveDpiValue } from '@core/app/constants/resolutions';
import { valueDpiMap } from '@core/app/constants/resolutions';
import { getStorage, setStorage } from '@core/app/stores/storageStore';
import { getAllPresets, savePresetList } from '@core/helpers/presets/preset-helper';
import type { Preset } from '@core/interfaces/ILayerConfig';

import type { TestRecord } from './types';

/**
 * Saves what a record has measured as layer parameter presets, so a layer can be given them from the layer
 * panel. A layer carries one power, so the dot values and the line values become two presets. A preset saved
 * earlier under the same name is replaced. Returns the names saved.
 */
export const saveRecordPresets = (record: TestRecord): string[] => {
  const module = record.head === 'GALVO_CO2' ? LayerModule.GALVO_CO2 : LayerModule.GALVO_MOPA;
  const head = record.head === 'GALVO_CO2' ? 'CO2' : 'MOPA';
  const base = `${record.material.name} ${record.material.thicknessMm}mm ${head}`;
  const value = (key: string): number | undefined => record.parameters[key]?.value;
  const dpi = valueDpiMap[value('dpi') as EngraveDpiValue];
  const shared: Partial<Preset> = { dpi, frequency: value('frequency'), pulseWidth: value('pulseWidth') };
  const candidates: Array<{ name: string; values: Partial<Preset> }> = [
    { name: `${base} 點陣`, values: { dottingTime: value('dottingTime'), power: value('power') } },
    { name: `${base} 線`, values: { power: value('linePower'), speed: value('speed') } },
  ];
  const presets: Preset[] = candidates
    .filter(({ values }) => Object.values(values).some((v) => v !== undefined))
    .map(({ name, values }) => {
      const preset: Record<string, unknown> = { isDefault: false, module, name };

      Object.entries({ ...shared, ...values }).forEach(([key, v]) => {
        if (v !== undefined) preset[key] = v;
      });

      return preset as Preset;
    });

  if (!presets.length) return [];

  const names = new Set(presets.map((p) => p.name));

  savePresetList([...getAllPresets().filter((p) => p.isDefault || !names.has(p.name)), ...presets]);

  return presets.map((p) => p.name!);
};

/**
 * Writes the job settings a record has measured (the `galvo_*` parameters) into this computer's developer
 * settings, which every later export picks up. Fields the record has nothing for are left as they are.
 * Returns the keys written.
 */
export const applyRecordDevSettings = (record: TestRecord): string[] => {
  const measured = Object.entries(record.parameters).filter(([key]) => key.startsWith('galvo_'));

  if (!measured.length) return [];

  const stored = (getStorage('galvo-dev-settings') ?? {}) as GalvoDevOverrides;

  setStorage('galvo-dev-settings', {
    ...stored,
    ...Object.fromEntries(measured.map(([key, { value }]) => [key, value])),
  } as GalvoDevOverrides);

  return measured.map(([key]) => key);
};
