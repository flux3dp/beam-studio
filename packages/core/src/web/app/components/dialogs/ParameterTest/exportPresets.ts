import type { GalvoDevOverrides } from '@core/app/constants/galvo-dev-settings';
import { galvoDevDefaults } from '@core/app/constants/galvo-dev-settings';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import type { EngraveDpiValue } from '@core/app/constants/resolutions';
import { valueDpiMap } from '@core/app/constants/resolutions';
import { getStorage, setStorage } from '@core/app/stores/storageStore';
import { getAllPresets, savePresetList } from '@core/helpers/presets/preset-helper';
import type { Preset } from '@core/interfaces/ILayerConfig';

import { PICTURE_ONLY_KEYS, TEST_DEFAULTS } from './constants';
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
 * A set of job settings made consistent: the longest jump delay is never under the shortest, and the scale a
 * coupon varied the start compensation by (a layer-only key) becomes the table it stands for -- the default
 * table with every debt multiplied.
 */
export const normaliseDevSettings = (settings: Record<string, unknown>, stored: GalvoDevOverrides = {}): GalvoDevOverrides => {
  const { galvo_start_comp_gain_scale: scale, ...rest } = settings;
  const result = { ...rest } as Record<string, unknown>;

  if (typeof scale === 'number') {
    result.galvo_start_comp = scale > 0;
    result.galvo_start_comp_idle = galvoDevDefaults.galvo_start_comp_idle;
    result.galvo_start_comp_gain = galvoDevDefaults.galvo_start_comp_gain
      .split(',')
      .map((v) => Math.round(Number(v) * scale))
      .join(',');
  }

  if (typeof result.galvo_jump_delay_min === 'number') {
    const max = Number(result.galvo_jump_delay_max ?? stored.galvo_jump_delay_max ?? galvoDevDefaults.galvo_jump_delay_max);

    result.galvo_jump_delay_max = Math.max(max, result.galvo_jump_delay_min);
  }

  return result as GalvoDevOverrides;
};

/** The job settings a record has measured so far (its `galvo_*` parameters), as developer settings. */
export const recordDevSettings = (record: TestRecord, stored: GalvoDevOverrides = {}): GalvoDevOverrides =>
  normaliseDevSettings(
    Object.fromEntries(
      Object.entries(record.parameters)
        .filter(([key]) => key.startsWith('galvo_'))
        .map(([key, { value }]) => [key, value]),
    ),
    stored,
  );

/**
 * Writes the job settings a record has measured (the `galvo_*` parameters) into this computer's developer
 * settings, which every later export picks up. Fields the record has nothing for are left as they are.
 * Returns the keys written.
 */
export const applyRecordDevSettings = (record: TestRecord): string[] => {
  const measured = Object.entries(record.parameters).filter(([key]) => key.startsWith('galvo_'));

  if (!measured.length) return [];

  const stored = (getStorage('galvo-dev-settings') ?? {}) as GalvoDevOverrides;

  const settings = recordDevSettings(record, stored);

  setStorage('galvo-dev-settings', { ...stored, ...settings } as GalvoDevOverrides);

  return Object.keys(settings);
};

/** The developer settings a record builds on: what it took over when it was made (an older record: what is stored now). */
export const recordDevBase = (record: TestRecord, stored: GalvoDevOverrides | null | undefined): Record<string, unknown> =>
  record.devBase ?? { ...stored };

/**
 * Every job setting a coupon of a test is exported with, lowest first: the test defaults, what the record took
 * over from the developer settings, what the record has measured, `extra` (a row's own setting). Whatever is
 * not named falls to the exporter's default. The tone range 3-1 measures goes to the finished picture only.
 */
export const couponDevSettings = (
  record: TestRecord,
  testId: string,
  stored: GalvoDevOverrides | null | undefined,
  extra: Record<string, unknown> = {},
): Record<string, unknown> => {
  const base = recordDevBase(record, stored);
  const measured = Object.fromEntries(
    Object.entries(record.parameters)
      .filter(([key]) => key.startsWith('galvo_') && (testId === '5-1' || !PICTURE_ONLY_KEYS.includes(key)))
      .map(([key, { value }]) => [key, value]),
  );

  return { ...TEST_DEFAULTS, ...base, ...normaliseDevSettings({ ...measured, ...extra }, base as GalvoDevOverrides) };
};
