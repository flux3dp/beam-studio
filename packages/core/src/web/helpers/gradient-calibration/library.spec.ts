import {
  deleteProfile,
  importProfile,
  loadChart,
  loadProfiles,
  PROFILE_KEY,
  rememberChart,
  renameProfile,
  saveProfile,
} from './library';
import type { Chart } from './model';
import { chartError, chartSize, defaultChart } from './model';

jest.mock('@core/app/actions/beambox/constant', () => ({ galvoModels: new Set(['fpm1', 'fbg1']) }));
jest.mock('@core/app/constants/layer-module/module-boundary', () => ({
  getModuleBoundary: () => ({ bottom: 10, left: 10, right: 10, top: 10 }),
}));
jest.mock('@core/app/constants/workarea-constants', () => ({
  getWorkarea: () => ({ height: 300, maxSpeed: 200, minSpeed: 0.5, width: 400 }),
}));
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({ getDefaultModule: () => 15 }));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));
jest.mock('@core/app/stores/curveEngravingStore', () => ({
  useCurveEngravingStore: { getState: () => ({ hasData: false }) },
}));
jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: { getState: () => ({ fast_gradient: mockFast }) },
}));
jest.mock('@core/app/stores/documentStore', () => ({
  useDocumentStore: { getState: () => ({ workarea: mockModel }) },
}));
jest.mock('@core/implementations/dialog', () => ({}));
jest.mock('uuid', () => ({ v4: () => String(++mockId) }));

let mockModel = 'fbm1';
let mockId = 0;
let mockFast = true;
const chart: Chart = { columns: 32, material: ' Birch ', settings: [{ power: 30, speed: 150 }], size: 4 };
const lut = Array.from({ length: 256 }, (_, i) => i);
const response = lut.map((i) => i / 255);
const row = { contrast: 1, lut, raw: response, response };
const save = () => saveProfile(' Birch ', chart, 'demo', [row]);
const asFile = (profile: unknown, version = 1, size = 5000) =>
  ({ size, text: async () => JSON.stringify({ format: 'beam-studio-gradient', profile, version }) }) as File;

beforeEach(() => {
  mockModel = 'fbm1';
  mockFast = true;
  localStorage.clear();
});

it('sets a faster high-power pair, retains chart settings and checks the usable work area', () => {
  const defaults = defaultChart();

  expect(defaults.settings).toEqual([
    { power: 35, speed: 200 },
    { power: 18, speed: 67 },
  ]);
  expect(chartSize({ ...chart, size: 10 })).toEqual({ height: 200, width: 380 });
  expect(chartError({ ...chart, size: 10 })).toBeNull();
  expect(chartError({ ...defaults, material: 'Oak', size: 10 })).toBe('bounds');
  expect(chartError({ ...chart, settings: [...chart.settings, ...chart.settings] })).toBe('duplicate');
  expect(chartError({ ...chart, settings: [{ power: 25, speed: 201 }] })).toBe('settings');
  expect(chartError({ ...chart, settings: [] })).toBe('settings');
  expect(chartError({ ...chart, size: Number.NaN })).toBe('size');
  expect(chartError({ ...chart, material: '  ' })).toBe('material');
  rememberChart(chart);
  expect(loadChart()).toEqual({ ...chart, material: 'Birch' });
});

it.each(['fbg1', 'fpm1'])('disallows PWM chart insertion for %s while retaining portable library access', (model) => {
  mockModel = model;
  expect(chartError(chart)).toBe('unsupported');
  expect(chartError(chart, false)).toBeNull();
});

it('prevents monochrome fallback when Faster Gradient Engraving is off', () => {
  mockFast = false;
  expect(chartError(chart)).toBe('fastGradient');
});

it('keeps simulation labels across a rename and import without accepting arbitrary fields or collisions', async () => {
  const record = save();

  expect(record.name).toBe('Birch');
  expect(() => save()).toThrow('duplicate');

  const renamed = renameProfile(record.id, 'Oak');
  const imported = await importProfile(asFile({ ...record, image: 'private' }));

  expect(imported).not.toHaveProperty('image');
  expect(imported.id).not.toBe(renamed.id);
  expect(imported.source).toBe('demo');
  expect(loadProfiles()).toEqual([imported, renamed]);
  deleteProfile(renamed.id);
  expect(loadProfiles()).toEqual([imported]);
});

it('rejects invalid, nonmonotonic and inconsistent curves without altering prior data', async () => {
  const record = save();
  const candidate = { ...record, name: 'Test' };

  for (const patch of [
    { raw: [] },
    { response: [0, 0.8, 0.1, ...response.slice(3)] },
    { lut: lut.map(() => 0) },
    { contrast: 0.75 },
    { lut: [0, 0.5, ...lut.slice(2)] },
  ]) {
    await expect(importProfile(asFile({ ...candidate, rows: [{ ...row, ...patch }] }))).rejects.toThrow('invalid');
  }
  await expect(importProfile(asFile(candidate, 2))).rejects.toThrow('invalid');
  await expect(importProfile(asFile(candidate, 1, 128 * 1024 + 1))).rejects.toThrow('invalid');
  await expect(importProfile(asFile({ ...candidate, chart: { ...chart, settings: [null] } }))).rejects.toThrow(
    'invalid',
  );
  expect(loadProfiles()).toEqual([record]);
});

it('never overwrites unreadable storage and handles a quota failure', () => {
  localStorage.setItem(PROFILE_KEY, '{');
  expect(save).toThrow('storage');
  expect(localStorage.getItem(PROFILE_KEY)).toBe('{');
  localStorage.clear();

  const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('quota');
  });

  try {
    expect(save).toThrow('storage');
  } finally {
    setItem.mockRestore();
  }
  expect(loadProfiles()).toEqual([]);
});
