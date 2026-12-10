import { sprintf } from 'sprintf-js';

import { workareaConstants } from '@core/app/constants/workarea-constants';
import i18n from '@core/helpers/i18n';
import type { ILang } from '@core/interfaces/ILang';

import type { JobLayer, JobRecord, MachineSnapshot } from './types';

/** The source extension says nothing (it is always the same); the full name stays stored */
export const getDisplayName = (name: string, lang: ILang = i18n.lang): string =>
  name.replace(/\.(beam|bvg|fc|gcode)$/i, '').trim() || lang.topbar.untitled;

export const getStatusLabel = ({ status }: Pick<JobRecord, 'status'>, lang: ILang = i18n.lang): string =>
  lang.job_history.status[status];

/** `%s run` / `%s runs` style keys: `<key>_one` / `<key>_other` */
export const formatCount = (
  count: number,
  key: 'job_count' | 'layer_count' | 'run_count',
  lang: ILang = i18n.lang,
): string =>
  sprintf(lang.job_history[`${key}_${count === 1 ? 'one' : 'other'}` as `${typeof key}_one`], formatNumber(count));

const getLocale = (): string | undefined => {
  const lang = i18n.getActiveLang?.();

  if (!lang) return undefined;

  try {
    return Intl.getCanonicalLocales(lang)[0];
  } catch {
    return undefined;
  }
};

export const formatNumber = (value: number): string => {
  try {
    return new Intl.NumberFormat(getLocale()).format(value);
  } catch {
    return String(value);
  }
};

/** Short local date and time for lists; Details adds the timezone */
export const formatDateTime = (time: number, { withZone = false }: { withZone?: boolean } = {}): string => {
  const options: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(withZone ? { timeZoneName: 'short' } : {}),
  };

  try {
    return new Intl.DateTimeFormat(getLocale(), options).format(time);
  } catch {
    return new Date(time).toLocaleString();
  }
};

/** 06:45, 1:02:03 */
export const formatClock = (seconds: number): string => {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
};

export const formatBytes = (bytes: number): string => {
  const megabytes = bytes / (1024 * 1024);

  try {
    return new Intl.NumberFormat(getLocale(), {
      maximumFractionDigits: megabytes < 10 ? 1 : 0,
      style: 'unit',
      unit: 'megabyte',
    }).format(megabytes);
  } catch {
    return `${megabytes.toFixed(1)} MB`;
  }
};

/** Elapsed between two known boundaries, pauses included; unknown when either is missing */
export const getElapsedSeconds = ({ endedAt, startedAt }: Pick<JobRecord, 'endedAt' | 'startedAt'>): null | number =>
  endedAt !== undefined && startedAt !== undefined && endedAt >= startedAt ? (endedAt - startedAt) / 1000 : null;

/** Up to six layer colours, then how many more */
export const MAX_LAYER_DOTS = 6;

export const getLayerStrip = (layers: JobLayer[] | undefined): null | { dots: JobLayer[]; overflow: number } => {
  if (!layers || layers.length === 0) return null;

  return { dots: layers.slice(0, MAX_LAYER_DOTS), overflow: Math.max(0, layers.length - MAX_LAYER_DOTS) };
};

/** The model's name, or the raw model code for a model this version does not know */
export const getModelLabel = (model: string): string =>
  (workareaConstants as Record<string, undefined | { label: string }>)[model]?.label ?? model;

/**
 * The machine as a person tells it apart: its name, and where another machine has the same name, its
 * model and the end of its serial.
 */
export const getMachineLabel = (machine: MachineSnapshot, others: MachineSnapshot[] = []): string => {
  const hasNamesake = others.some(
    (other) => other.name === machine.name && (other.serial || other.uuid) !== (machine.serial || machine.uuid),
  );

  if (!hasNamesake) return machine.name;

  const id = machine.serial || machine.uuid;

  return `${machine.name} · ${getModelLabel(machine.model)} · …${id.slice(-4)}`;
};

/** One entry per physical machine (by serial, else UUID), with its latest snapshot */
export const getKnownMachines = (records: JobRecord[]): MachineSnapshot[] => {
  const machines = new Map<string, MachineSnapshot>();

  records.forEach(({ machine }) => {
    const key = machine.serial || machine.uuid;

    if (!machines.has(key)) machines.set(key, machine);
  });

  return [...machines.values()];
};

export const getMachineKey = (machine: Pick<MachineSnapshot, 'serial' | 'uuid'>): string =>
  machine.serial || machine.uuid;

/** Where a target is confirmed: name and model, and the end of the serial when a namesake exists */
export const getMachineTitle = (machine: MachineSnapshot, others: MachineSnapshot[] = []): string => {
  const base = `${machine.name} · ${getModelLabel(machine.model)}`;
  const id = getMachineKey(machine);
  const hasNamesake = others.some((other) => other.name === machine.name && getMachineKey(other) !== id);

  return hasNamesake ? `${base} · …${id.slice(-4)}` : base;
};
