import { v4 as uuid } from 'uuid';

import dialog from '@core/implementations/dialog';

import type { Chart, Profile, Source } from './model';
import { chartError, defaultChart, validName } from './model';

export const PROFILE_KEY = 'beam-studio.gradient-profiles.v1';

const chartKey = 'beam-studio.gradient-chart.v1';
const format = 'beam-studio-gradient';
const fail = (code = 'invalid'): never => {
  throw new Error(code);
};

const nameOf = (name: string) => (validName(name) ? name.trim().normalize('NFC') : fail());
const cleanChart = (value: unknown): Chart => {
  if (!value || typeof value !== 'object') return fail();

  const chart = value as Chart;

  if (chartError(chart, false)) return fail();

  return {
    columns: chart.columns,
    material: nameOf(chart.material),
    settings: chart.settings.map(({ power, speed }) => ({ power, speed })),
    size: chart.size,
  };
};

const series = (values: number[], max: number, ascending = true) => {
  if (!Array.isArray(values) || values.length !== 256 || (ascending && values[0] !== 0)) return fail();

  for (let i = 0; i < 256; i++) {
    const v = values[i];

    if (
      !Number.isFinite(v) ||
      v < 0 ||
      v > max ||
      (max === 255 && !Number.isInteger(v)) ||
      (ascending && i > 0 && v < values[i - 1])
    ) {
      return fail();
    }
  }

  return values;
};

// Rebuild the record from an allowlist. Never persist images or arbitrary input properties.
const validate = (value: unknown): Profile => {
  if (!value || typeof value !== 'object') return fail();

  const { chart, createdAt, id, name, rows, source } = value as Profile;
  const normalized = cleanChart(chart);

  if (
    typeof id !== 'string' ||
    !/^[\w-]{1,80}$/.test(id) ||
    typeof createdAt !== 'string' ||
    !Number.isFinite(Date.parse(createdAt)) ||
    !['camera', 'demo', 'file'].includes(source) ||
    !Array.isArray(rows) ||
    rows.length !== normalized.settings.length
  ) {
    return fail();
  }

  return {
    chart: normalized,
    createdAt: new Date(createdAt).toISOString(),
    id,
    name: nameOf(name),
    rows: rows.map((row) => {
      if (!row || !Number.isFinite(row.contrast) || row.contrast < 0.06 || row.contrast > 1) return fail();

      const response = series(row.response, 1);

      if (Math.abs(response[255] - row.contrast) > 1e-8) return fail();

      // A sorted but unrelated LUT (even an all-zero table) is not a valid inverse.
      const lut = series(row.lut, 255);
      let upper = 0;

      for (let i = 0; i < 256; i++) {
        const target = (row.contrast * i) / 255;

        while (upper < 255 && response[upper] < target) upper++;

        const closest = Math.min(
          Math.abs(response[upper] - target),
          Math.abs(response[Math.max(0, upper - 1)] - target),
        );

        if (Math.abs(response[lut[i]] - target) > closest + 1e-8) return fail();
      }

      return { contrast: row.contrast, lut, raw: series(row.raw, 1, false), response };
    }),
    source,
  };
};

const read = (key: string) => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return fail('storage');
  }
};

const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    fail('storage');
  }
};

export const loadProfiles = (): Profile[] => {
  const data = read(PROFILE_KEY) ?? [];

  if (!Array.isArray(data) || data.length > 48) return fail('storage');

  try {
    const profiles = data.map(validate);

    if (new Set(profiles.map((p) => p.id)).size !== profiles.length) return fail('storage');

    return profiles;
  } catch {
    return fail('storage');
  }
};

const persist = (records: Profile[], profile: Profile) => {
  const clean = validate(profile);

  if (records.some((p) => p.id === clean.id)) return fail('duplicate');

  if (records.length >= 48) return fail('limit');

  if (records.some((p) => p.name.toLowerCase() === clean.name.toLowerCase())) return fail('duplicate');

  write(PROFILE_KEY, [clean, ...records]);

  return clean;
};

export const saveProfile = (name: string, chart: Chart, source: Source, rows: Profile['rows']) =>
  persist(loadProfiles(), { chart, createdAt: new Date().toISOString(), id: uuid(), name, rows, source });

export const renameProfile = (id: string, name: string) => {
  const profiles = loadProfiles();
  const profile = profiles.find((p) => p.id === id);

  if (!profile) return fail();

  return persist(
    profiles.filter((p) => p.id !== id),
    { ...profile, name },
  );
};

export const deleteProfile = (id: string) => {
  const profiles = loadProfiles();

  if (!profiles.some((p) => p.id === id)) return fail();

  write(
    PROFILE_KEY,
    profiles.filter((p) => p.id !== id),
  );
};

export const exportProfile = async (profile: Profile) => {
  const record = validate(profile);
  const file = record.name.replace(/[<>:"/\\|?*]/g, '_') + '.gradient.json';
  const payload = JSON.stringify({ format, profile: record, version: 1 });

  await dialog.writeFileDialog(() => payload, file, file, [{ extensions: ['json'], name: 'JSON' }]);
};

export const importProfile = async (file: File) => {
  if (!file.size || file.size > 128 * 1024) return fail('invalid');

  let profile: Profile;

  try {
    const data = JSON.parse(await file.text()) as null | { format?: unknown; profile?: unknown; version?: unknown };

    if (data?.format !== format || data.version !== 1) return fail();

    profile = validate(data.profile);
  } catch {
    return fail();
  }

  return persist(loadProfiles(), { ...profile, id: uuid() });
};

export const rememberChart = (chart: Chart) => write(chartKey, cleanChart(chart));

export const loadChart = (): Chart => {
  try {
    return cleanChart(read(chartKey));
  } catch {
    return defaultChart();
  }
};
