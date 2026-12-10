import { TabEvents } from '@core/app/constants/ipcEvents';
import communicator from '@core/implementations/communicator';
import storage from '@core/implementations/storage';

import {
  completeTestEngraving,
  consumeFirstLink,
  getDecision,
  getLastOpened,
  getTaskRevision,
  getTaskStatus,
  isFirstLinkPending,
  keyForUuid,
  markFirstLinkPending,
  parseData,
  recordTaskResult,
  reloadMachineProgress,
  rememberMachine,
  retryUnsavedProgress,
  setLastOpened,
  setTaskStatus,
  STORAGE_KEY,
  useMachineProgressStore,
} from './progress';

const KEY_A = 'serial:FAKESN0001';
const KEY_B = 'serial:FAKESN0002';

const stored = () => storage.get(STORAGE_KEY);

const deviceA = { model: 'fbm1', name: 'Lab A', serial: 'FAKESN0001', uuid: 'fake-uuid-a' } as const;

describe('machine checklist progress', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    storage.clearAll();
    reloadMachineProgress();
    useMachineProgressStore.setState({ saveFailed: false, unsaved: {} });
    // the failed-write cases log the storage error on purpose
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  test('a missing decision reads as To do, and Mark as to do is an explicit decision', () => {
    expect(getTaskStatus(KEY_A, 'camera-basic')).toBe('todo');
    expect(getDecision(KEY_A, 'camera-basic')).toBeUndefined();

    setTaskStatus(KEY_A, 'camera-basic', 'skipped');
    setTaskStatus(KEY_A, 'camera-basic', 'todo');

    expect(stored()?.machines[KEY_A].tasks['camera-basic']).toMatchObject({
      rev: 2,
      source: 'operator',
      status: 'todo',
    });
  });

  test('keeps each machine apart, even with the same name', () => {
    rememberMachine(deviceA);
    rememberMachine({ ...deviceA, serial: 'FAKESN0002', uuid: 'fake-uuid-b' });
    setTaskStatus(KEY_A, 'camera-basic', 'done');

    expect(getTaskStatus(KEY_A, 'camera-basic')).toBe('done');
    expect(getTaskStatus(KEY_B, 'camera-basic')).toBe('todo');
  });

  test('a rename keeps the rows of the same serial', () => {
    rememberMachine(deviceA);
    setTaskStatus(KEY_A, 'test-engraving', 'done');
    rememberMachine({ ...deviceA, name: 'Lab A (renamed)', uuid: 'fake-uuid-new' });

    expect(stored()?.machines[KEY_A].identity).toEqual({ model: 'fbm1', name: 'Lab A (renamed)' });
    expect(getTaskStatus(KEY_A, 'test-engraving')).toBe('done');
  });

  test('promotes UUID-only rows to the serial, filling only rows the serial lacks, and keeps the alias', () => {
    rememberMachine({ ...deviceA, serial: '' });
    setTaskStatus('uuid:fake-uuid-a', 'camera-basic', 'done');
    setTaskStatus('uuid:fake-uuid-a', 'test-engraving', 'skipped');
    setTaskStatus(KEY_A, 'test-engraving', 'done');

    expect(rememberMachine(deviceA)).toBe(KEY_A);

    const data = stored()!;

    expect(data.machines['uuid:fake-uuid-a']).toBeUndefined();
    expect(data.machines[KEY_A].tasks['camera-basic']?.status).toBe('done');
    expect(data.machines[KEY_A].tasks['test-engraving']?.status).toBe('done');
    expect(data.aliases['uuid:fake-uuid-a']).toBe(KEY_A);

    // a late write made under the UUID lands on the same list
    setTaskStatus('uuid:fake-uuid-a', 'maintenance-review', 'skipped');
    expect(stored()?.machines[KEY_A].tasks['maintenance-review']?.status).toBe('skipped');
    expect(keyForUuid('fake-uuid-a')).toBe(KEY_A);
  });

  test('does not remember a placeholder identity', () => {
    expect(rememberMachine({ ...deviceA, serial: 'XXXXXXXXXX', uuid: '' })).toBeNull();
    expect(stored()).toBeUndefined();
  });

  test('decisions written by another tab in between survive', () => {
    setTaskStatus(KEY_A, 'camera-basic', 'done');

    // another tab writes a different item to the same stored value without this tab seeing it
    const other = parseData(storage.get(STORAGE_KEY));

    other.machines[KEY_A].tasks['test-engraving'] = {
      at: '2026-12-10T00:00:00.000Z',
      rev: 1,
      source: 'operator',
      status: 'skipped',
    };
    storage.set(STORAGE_KEY, other);

    setTaskStatus(KEY_A, 'maintenance-review', 'done');

    expect(stored()?.machines[KEY_A].tasks).toMatchObject({
      'camera-basic': { status: 'done' },
      'maintenance-review': { status: 'done' },
      'test-engraving': { status: 'skipped' },
    });
  });

  test("updates this tab's view when another Electron tab writes", () => {
    const handler = (communicator.on as jest.Mock).mock.calls.find(
      ([event]) => event === TabEvents.StorageValueChanged,
    )?.[1];
    const value = parseData({ machines: {}, v: 1 });

    value.machines[KEY_A] = {
      identity: {},
      tasks: { 'camera-basic': { at: '', rev: 1, source: 'operator', status: 'done' } },
    };
    handler({}, STORAGE_KEY, value);

    expect(getTaskStatus(KEY_A, 'camera-basic')).toBe('done');

    handler({}, 'other-key', parseData(undefined));
    expect(getTaskStatus(KEY_A, 'camera-basic')).toBe('done');
  });

  test('reads ignore malformed and unknown-version values', () => {
    storage.set(STORAGE_KEY, {
      machines: { [KEY_A]: { tasks: { 'camera-basic': { status: 'done' } } } },
      v: 2,
    } as never);
    reloadMachineProgress();
    expect(getTaskStatus(KEY_A, 'camera-basic')).toBe('todo');

    storage.set(STORAGE_KEY, {
      machines: { [KEY_A]: { tasks: { 'camera-basic': { source: 'operator', status: 'finished' } } } },
      v: 1,
    } as never);
    reloadMachineProgress();
    expect(getTaskStatus(KEY_A, 'camera-basic')).toBe('todo');

    storage.set(STORAGE_KEY, 'garbage' as never);
    reloadMachineProgress();
    expect(useMachineProgressStore.getState().data.machines).toEqual({});
  });

  describe('a result of an action started earlier', () => {
    test('credits the launched machine when nothing changed meanwhile', () => {
      const revision = getTaskRevision(KEY_A, 'camera-basic');

      expect(recordTaskResult(KEY_A, 'camera-basic', revision, 'calibration-result')).toBe(true);
      expect(getDecision(KEY_A, 'camera-basic')).toMatchObject({ source: 'calibration-result', status: 'done' });
      expect(getTaskStatus(KEY_B, 'camera-basic')).toBe('todo');
    });

    test('loses to a Skip or Undo made after the launch', () => {
      const revision = getTaskRevision(KEY_A, 'camera-basic');

      setTaskStatus(KEY_A, 'camera-basic', 'skipped');

      expect(recordTaskResult(KEY_A, 'camera-basic', revision, 'calibration-result')).toBe(false);
      expect(getTaskStatus(KEY_A, 'camera-basic')).toBe('skipped');
    });
  });

  describe('completeTestEngraving (first project guide)', () => {
    test('marks the row done with its source, once', () => {
      expect(completeTestEngraving(KEY_A)).toBe(true);
      expect(getDecision(KEY_A, 'test-engraving')).toMatchObject({ rev: 1, source: 'first-project', status: 'done' });

      expect(completeTestEngraving(KEY_A)).toBe(true);
      expect(getDecision(KEY_A, 'test-engraving')?.rev).toBe(1);
    });

    test('reports a failed write', () => {
      jest.spyOn(storage, 'set').mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });

      expect(completeTestEngraving(KEY_A)).toBe(false);
      expect(useMachineProgressStore.getState().saveFailed).toBe(true);
    });
  });

  describe('a denied write', () => {
    test('keeps the decision for this session, flags it, and saves it on retry', () => {
      const set = jest.spyOn(storage, 'set').mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });

      expect(setTaskStatus(KEY_A, 'camera-basic', 'skipped')).toBe(false);
      expect(getTaskStatus(KEY_A, 'camera-basic')).toBe('skipped');
      expect(useMachineProgressStore.getState().saveFailed).toBe(true);
      expect(stored()).toBeUndefined();

      expect(retryUnsavedProgress()).toBe(false);

      set.mockRestore();

      expect(retryUnsavedProgress()).toBe(true);
      expect(useMachineProgressStore.getState()).toMatchObject({ saveFailed: false, unsaved: {} });
      expect(stored()?.machines[KEY_A].tasks['camera-basic']?.status).toBe('skipped');
    });
  });

  test('last opened checklist points at a known machine only', () => {
    expect(getLastOpened()).toBeUndefined();

    setLastOpened(KEY_A);
    expect(getLastOpened()).toBeUndefined();

    rememberMachine(deviceA);
    expect(getLastOpened()).toBe(KEY_A);
  });

  test('the first-editor link is pending once and then consumed for good', () => {
    expect(isFirstLinkPending()).toBe(false);

    markFirstLinkPending();
    expect(isFirstLinkPending()).toBe(true);

    consumeFirstLink();
    expect(isFirstLinkPending()).toBe(false);

    markFirstLinkPending();
    expect(isFirstLinkPending()).toBe(false);
  });
});
