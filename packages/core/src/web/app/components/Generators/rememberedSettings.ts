/**
 * The settings of each generator's last successful import, kept in memory for this editor tab only:
 * a reload, a restart or a new tab starts from the defaults again. Cancelled or failed imports never
 * write here, so reopening a generator shows what was last imported, whichever entry opened it.
 */
import type { ProjectId } from './Projects/types';

export type GeneratorKey =
  | 'box-export'
  | 'coaster'
  | 'code'
  | 'keychain'
  | 'nameplate'
  | 'puzzle'
  | 'stamp'
  | ProjectId;

const memory = new Map<GeneratorKey, unknown>();

export const getRememberedSettings = <T>(key: GeneratorKey): T | undefined => memory.get(key) as T | undefined;

export const rememberSettings = <T>(key: GeneratorKey, settings: T): void => {
  memory.set(key, settings);
};

/** Forgets every generator's settings; for tests */
export const forgetAllSettings = (): void => {
  memory.clear();
};

const stableStringify = (value: unknown): string =>
  JSON.stringify(value, (_, val: unknown) =>
    val && typeof val === 'object' && !Array.isArray(val)
      ? Object.fromEntries(Object.entries(val as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
      : val,
  );

/** Whether two plain settings objects hold the same values, whatever the order of their keys */
export const isSameSettings = (a: unknown, b: unknown): boolean => stableStringify(a) === stableStringify(b);
