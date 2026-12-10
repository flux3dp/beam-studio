import { create } from 'zustand';

import { TabEvents } from '@core/app/constants/ipcEvents';
import communicator from '@core/implementations/communicator';
import storage from '@core/implementations/storage';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { checklistKeyOf, isGenuineUuid, isMeaningfulSerial, uuidKey } from './identity';
import type {
  ChecklistTask,
  MachineIdentity,
  MachineOnboardingData,
  MachineProgress,
  TaskDecision,
  TaskSource,
  TaskStatus,
} from './types';
import { CHECKLIST_TASKS } from './types';

export const STORAGE_KEY = 'machine-onboarding' as const;

const STATUSES: ReadonlyArray<TaskStatus> = ['done', 'skipped', 'todo'];
const SOURCES: ReadonlyArray<TaskSource> = ['calibration-result', 'first-project', 'operator'];

const emptyData = (): MachineOnboardingData => ({ aliases: {}, machines: {}, v: 1 });

const isObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const parseDecision = (raw: unknown): TaskDecision | undefined => {
  if (!isObject(raw)) return undefined;

  const { at, rev, source, status } = raw;

  if (!STATUSES.includes(status as TaskStatus) || !SOURCES.includes(source as TaskSource)) return undefined;

  return {
    at: typeof at === 'string' ? at : '',
    rev: typeof rev === 'number' && Number.isFinite(rev) ? rev : 0,
    source: source as TaskSource,
    status: status as TaskStatus,
  };
};

const parseMachine = (raw: unknown): MachineProgress | undefined => {
  if (!isObject(raw)) return undefined;

  const identity: MachineIdentity = {};

  if (isObject(raw.identity)) {
    if (typeof raw.identity.name === 'string') identity.name = raw.identity.name;

    if (typeof raw.identity.model === 'string') identity.model = raw.identity.model;
  }

  const tasks: MachineProgress['tasks'] = {};

  if (isObject(raw.tasks)) {
    for (const task of CHECKLIST_TASKS) {
      const decision = parseDecision(raw.tasks[task]);

      if (decision) tasks[task] = decision;
    }
  }

  return { identity, tasks };
};

/** Reads ignore malformed values and any version but 1: those read as an empty list, never as progress. */
export const parseData = (raw: unknown): MachineOnboardingData => {
  if (!isObject(raw) || raw.v !== 1) return emptyData();

  const data = emptyData();

  if (isObject(raw.machines)) {
    for (const [key, value] of Object.entries(raw.machines)) {
      const machine = parseMachine(value);

      if (machine) data.machines[key] = machine;
    }
  }

  if (isObject(raw.aliases)) {
    for (const [from, to] of Object.entries(raw.aliases)) {
      if (typeof to === 'string') data.aliases[from] = to;
    }
  }

  if (raw.firstLink === 'pending' || raw.firstLink === 'consumed') data.firstLink = raw.firstLink;

  if (typeof raw.lastOpened === 'string') data.lastOpened = raw.lastOpened;

  return data;
};

/** The persisted value as it is now, not as this tab last saw it: another tab may have written since. */
const readStored = (): MachineOnboardingData => {
  try {
    return parseData(storage.get(STORAGE_KEY));
  } catch (error) {
    console.error('Failed to read machine checklist progress', error);

    return emptyData();
  }
};

type UnsavedDecisions = Record<string, Partial<Record<ChecklistTask, TaskDecision>>>;

interface ProgressState {
  /** The persisted progress as last read or written by this tab */
  data: MachineOnboardingData;
  /** True while some decision of this session could not be written; cleared by a successful retry */
  saveFailed: boolean;
  /** Decisions kept for this session only because writing them failed */
  unsaved: UnsavedDecisions;
}

/**
 * Per-renderer view of the local progress. Writes always merge one item into the freshly read
 * stored value, so decisions made in other tabs (or other browser windows) survive; Electron tabs
 * and other browser windows also push their writes here as they happen.
 */
export const useMachineProgressStore = create<ProgressState>(() => ({
  data: readStored(),
  saveFailed: false,
  unsaved: {},
}));

/** Re-reads the stored progress, e.g. after another tab wrote it. */
export const reloadMachineProgress = (): void => {
  useMachineProgressStore.setState({ data: readStored() });
};

/**
 * Writes `mutate(freshly read value)`. Returns false when the write failed (storage full or denied);
 * the stored value and this tab's view then stay as they were.
 */
const commit = (mutate: (data: MachineOnboardingData) => MachineOnboardingData | null): boolean => {
  const fresh = readStored();
  const next = mutate(fresh);

  if (!next) {
    useMachineProgressStore.setState({ data: fresh });

    return true;
  }

  try {
    storage.set(STORAGE_KEY, next);
  } catch (error) {
    console.error('Failed to save machine checklist progress', error);
    useMachineProgressStore.setState({ data: fresh });

    return false;
  }

  useMachineProgressStore.setState({ data: next });

  return true;
};

export const resolveKey = (key: string, data = useMachineProgressStore.getState().data): string =>
  data.aliases[key] ?? key;

/** The decision in effect for a task: this session's unsaved one first, else the stored one. */
export const getDecision = (key: string, task: ChecklistTask): TaskDecision | undefined => {
  const { data, unsaved } = useMachineProgressStore.getState();
  const resolved = resolveKey(key, data);

  return unsaved[resolved]?.[task] ?? data.machines[resolved]?.tasks[task];
};

export const getTaskStatus = (key: string, task: ChecklistTask): TaskStatus => getDecision(key, task)?.status ?? 'todo';

/** The revision an asynchronous action captures when it starts; see `recordTaskResult`. */
export const getTaskRevision = (key: string, task: ChecklistTask): number => {
  const fresh = readStored();
  const resolved = resolveKey(key, fresh);
  const stored = fresh.machines[resolved]?.tasks[task]?.rev ?? 0;
  const unsaved = useMachineProgressStore.getState().unsaved[resolved]?.[task]?.rev ?? 0;

  return Math.max(stored, unsaved);
};

const withDecision = (
  data: MachineOnboardingData,
  key: string,
  task: ChecklistTask,
  decision: TaskDecision,
): MachineOnboardingData => {
  const machine = data.machines[key] ?? { identity: {}, tasks: {} };

  return {
    ...data,
    machines: { ...data.machines, [key]: { ...machine, tasks: { ...machine.tasks, [task]: decision } } },
  };
};

const keepUnsaved = (key: string, task: ChecklistTask, decision: TaskDecision | undefined): void => {
  useMachineProgressStore.setState(({ unsaved }) => {
    const machine = { ...unsaved[key] };

    if (decision) machine[task] = decision;
    else delete machine[task];

    const next = { ...unsaved, [key]: machine };

    if (Object.keys(machine).length === 0) delete next[key];

    return { saveFailed: Object.keys(next).length > 0, unsaved: next };
  });
};

/**
 * Records one explicit decision for one task of one machine. The last explicit choice wins for the
 * same item; other items, from this tab or another, are left as stored. Returns false when it
 * could only be kept for this session.
 */
export const setTaskStatus = (
  key: string,
  task: ChecklistTask,
  status: TaskStatus,
  source: TaskSource = 'operator',
): boolean => {
  const resolved = resolveKey(key, readStored());
  const decision: TaskDecision = {
    at: new Date().toISOString(),
    rev: getTaskRevision(resolved, task) + 1,
    source,
    status,
  };
  const saved = commit((data) => withDecision(data, resolveKey(key, data), task, decision));

  keepUnsaved(resolved, task, saved ? undefined : decision);

  return saved;
};

/**
 * Credits the result of an action that started at `launchRevision` (a calibration launched from the
 * checklist or from setup). Any decision made meanwhile wins: a Skip or Undo after the launch is not
 * overwritten by the late result. Returns true when the row is done afterwards.
 */
export const recordTaskResult = (
  key: string,
  task: ChecklistTask,
  launchRevision: number,
  source: Exclude<TaskSource, 'operator'>,
): boolean => {
  if (getTaskRevision(key, task) !== launchRevision) return false;

  return setTaskStatus(key, task, 'done', source);
};

/**
 * The completion the first project guide calls after the operator confirmed the piece: marks this
 * machine's test engraving done, source `first-project`. Idempotent: a row already done is left as
 * it is. Returns false while the result could not be saved (the caller keeps showing "not saved"
 * with a retry, see `retryUnsavedProgress`).
 */
export const completeTestEngraving = (key: string): boolean => {
  const current = getDecision(key, 'test-engraving');
  const resolved = resolveKey(key);

  if (current?.status === 'done' && !useMachineProgressStore.getState().unsaved[resolved]?.['test-engraving']) {
    return true;
  }

  return setTaskStatus(key, 'test-engraving', 'done', 'first-project');
};

/** Writes this session's unsaved decisions again. Returns true when nothing is left unsaved. */
export const retryUnsavedProgress = (): boolean => {
  const { unsaved } = useMachineProgressStore.getState();
  const entries = Object.entries(unsaved).flatMap(([key, tasks]) =>
    Object.entries(tasks).map(([task, decision]) => [key, task as ChecklistTask, decision!] as const),
  );

  if (entries.length === 0) return true;

  const saved = commit((data) =>
    entries.reduce((acc, [key, task, decision]) => withDecision(acc, resolveKey(key, acc), task, decision), data),
  );

  if (saved) useMachineProgressStore.setState({ saveFailed: false, unsaved: {} });

  return saved;
};

const mergeTasks = (target: MachineProgress['tasks'], from: MachineProgress['tasks']): MachineProgress['tasks'] => {
  const merged = { ...target };

  for (const task of CHECKLIST_TASKS) {
    if (!merged[task] && from[task]) merged[task] = from[task];
  }

  return merged;
};

/**
 * Notes a live machine: refreshes its last known name and model, and when a machine first known only
 * by UUID now reports a meaningful serial, moves its rows to the serial (filling only rows the serial
 * does not have) and keeps the UUID as an alias so late writes resolve to the same list. Returns the
 * machine's key, or null for a missing or placeholder identity.
 */
export const rememberMachine = (device: Pick<IDeviceInfo, 'model' | 'name' | 'serial' | 'uuid'>): null | string => {
  const key = checklistKeyOf(device);

  if (!key) return null;

  commit((data) => {
    let changed = false;
    const machines = { ...data.machines };
    const aliases = { ...data.aliases };

    if (isMeaningfulSerial(device.serial) && isGenuineUuid(device.uuid)) {
      const fromKey = uuidKey(device.uuid);

      if (aliases[fromKey] !== key) {
        aliases[fromKey] = key;
        changed = true;
      }

      const uuidOnly = machines[fromKey];

      if (uuidOnly) {
        const target = machines[key] ?? { identity: {}, tasks: {} };

        machines[key] = { ...target, tasks: mergeTasks(target.tasks, uuidOnly.tasks) };
        delete machines[fromKey];
        changed = true;
      }
    }

    const current = machines[key] ?? { identity: {}, tasks: {} };
    const identity: MachineIdentity = {
      model: device.model || current.identity.model,
      name: device.name || current.identity.name,
    };

    if (!machines[key] || current.identity.name !== identity.name || current.identity.model !== identity.model) {
      machines[key] = { ...current, identity };
      changed = true;
    }

    return changed ? { ...data, aliases, machines } : null;
  });

  return key;
};

/** The key of the machine a UUID belongs to, as far as this profile knows (for an offline selection). */
export const keyForUuid = (uuid: string | undefined): null | string => {
  if (!isGenuineUuid(uuid)) return null;

  const { data } = useMachineProgressStore.getState();
  const key = uuidKey(uuid);

  if (data.aliases[key]) return data.aliases[key];

  return data.machines[key] ? key : null;
};

export const getLastOpened = (): string | undefined => {
  const { data } = useMachineProgressStore.getState();
  const key = data.lastOpened ? resolveKey(data.lastOpened, data) : undefined;

  return key && data.machines[key] ? key : undefined;
};

export const setLastOpened = (key: string): void => {
  commit((data) => (data.lastOpened === key ? null : { ...data, lastOpened: key }));
};

/** First-run setup handed over to the editor: the next connected, untouched editor may show the link once. */
export const markFirstLinkPending = (): void => {
  commit((data) => (data.firstLink ? null : { ...data, firstLink: 'pending' }));
};

export const isFirstLinkPending = (): boolean => useMachineProgressStore.getState().data.firstLink === 'pending';

/** The link was shown (or dismissed): it never comes back on its own. */
export const consumeFirstLink = (): void => {
  commit((data) => (data.firstLink === 'consumed' ? null : { ...data, firstLink: 'consumed' }));
};

const handleStorageValueChanged = (_: unknown, key: string, value: unknown): void => {
  if (key === STORAGE_KEY) useMachineProgressStore.setState({ data: parseData(value) });
};

const handleWindowStorage = (event: StorageEvent): void => {
  if (event.key === STORAGE_KEY || event.key === null) reloadMachineProgress();
};

// Electron tabs forward each other's writes; other browser windows of the same profile raise `storage`.
communicator.on(TabEvents.StorageValueChanged, handleStorageValueChanged);

if (typeof window !== 'undefined') window.addEventListener('storage', handleWindowStorage);
