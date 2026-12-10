import React from 'react';

import { act, fireEvent, render, within } from '@testing-library/react';

import type { PendingBackup } from '@core/helpers/autoSaveRecovery/types';
import type { Tab } from '@core/interfaces/Tab';

const KEY = 'auto-save-pending-backups';

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

// The record reaches the notice through the storage store, which follows the other tabs' changes.
// A real store stands in for it here (the central mock is a fixed object that never re-renders).
jest.mock('@core/app/stores/storageStore', () => {
  const useStorageStore = require('zustand').create(() => ({ 'active-lang': 'en' }));

  return {
    getStorage: (key: string) => useStorageStore.getState()[key],
    setStorage: jest.fn(),
    useStorageStore,
  };
});

// this tab is tab 2 of run-2
jest.mock('@core/implementations/communicator', () => ({ sendSync: () => 'run-2' }));

const mockGetAllTabs = jest.fn();
const mockTabsUpdatedHandlers = new Set<(tabs: Tab[]) => void>();

jest.mock('@core/app/actions/tabController', () => ({
  getAllTabs: () => mockGetAllTabs(),
  getCurrentId: () => 2,
  offTabsUpdated: (handler: (tabs: Tab[]) => void) => mockTabsUpdatedHandlers.delete(handler),
  onTabsUpdated: (handler: (tabs: Tab[]) => void) => mockTabsUpdatedHandlers.add(handler),
}));

const mockClaimRecoveryNotice = jest.fn();
const mockDiscardBackup = jest.fn();

jest.mock('@core/helpers/autoSaveRecovery/pendingBackups', () => ({
  ...jest.requireActual('@core/helpers/autoSaveRecovery/pendingBackups'),
  claimRecoveryNotice: () => mockClaimRecoveryNotice(),
  discardBackup: (...args: unknown[]) => mockDiscardBackup(...args),
}));

const mockRestoreBackup = jest.fn();

jest.mock('@core/helpers/autoSaveRecovery/restoreBackup', () => ({
  restoreBackup: (...args: unknown[]) => mockRestoreBackup(...args),
}));

import { useStorageStore } from '@core/app/stores/storageStore';

import EditorBackupRecovery from './EditorBackupRecovery';

const tab = (id: number) => ({ id }) as Tab;
const at = (iso: string) => new Date(`${iso}+08:00`).getTime();
const backup = (overrides: Partial<PendingBackup> = {}): PendingBackup => ({
  name: 'Box',
  path: '/auto-save/box.beam',
  sessionId: 'run-1',
  tabId: 2,
  writtenAt: at('2026-12-10T14:32:00'),
  ...overrides,
});
const setBackups = (backups: PendingBackup[]) => act(() => useStorageStore.setState({ [KEY]: { backups } }));

describe('EditorBackupRecovery', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now: at('2026-12-10T15:00:00') });
    mockTabsUpdatedHandlers.clear();
    mockIsWeb.mockReturnValue(false);
    mockGetAllTabs.mockReturnValue([tab(1), tab(2)]);
    mockClaimRecoveryNotice.mockReturnValue(true);
    // Discard takes the entry out of the record, as the real one does
    mockDiscardBackup.mockImplementation((discarded: PendingBackup) =>
      act(() =>
        useStorageStore.setState((state) => ({
          [KEY]: { backups: state[KEY]!.backups.filter(({ tabId }) => tabId !== discarded.tabId) },
        })),
      ),
    );
  });

  afterEach(() => jest.useRealTimers());

  it('renders nothing and asks for nothing on the web', () => {
    mockIsWeb.mockReturnValue(true);
    setBackups([backup()]);

    const { container } = render(<EditorBackupRecovery />);

    expect(container).toBeEmptyDOMElement();
    expect(mockClaimRecoveryNotice).not.toHaveBeenCalled();
  });

  it('renders nothing when no earlier run left a backup', () => {
    setBackups([backup({ sessionId: 'run-2', tabId: 3 })]);

    const { container } = render(<EditorBackupRecovery />);

    expect(mockClaimRecoveryNotice).toHaveBeenCalledTimes(1);
    expect(container).toBeEmptyDOMElement();
  });

  it('offers one backup like the web’s draft offer: name, backup time, Restore and Discard', () => {
    const leftover = backup();

    setBackups([leftover]);

    const { getByRole, queryByRole } = render(<EditorBackupRecovery />);
    const notice = getByRole('region', { name: 'Recover a draft' });

    expect(notice).toHaveTextContent('Box · Today, 2:32 PM');
    expect(queryByRole('button', { name: 'Later' })).toBeNull();

    fireEvent.click(getByRole('button', { name: 'Restore' }));
    expect(mockRestoreBackup).toHaveBeenCalledWith(leftover);

    // Esc is not an answer here: Discard gives the offer up for good
    fireEvent.keyDown(notice, { key: 'Escape' });
    expect(mockDiscardBackup).not.toHaveBeenCalled();

    fireEvent.click(getByRole('button', { name: 'Discard' }));
    expect(mockDiscardBackup).toHaveBeenCalledWith(leftover);
    expect(queryByRole('region', { name: 'Recover a draft' })).toBeNull();
  });

  it('names an untitled drawing Untitled', () => {
    setBackups([backup({ name: null })]);

    const { getByRole } = render(<EditorBackupRecovery />);

    expect(getByRole('region', { name: 'Recover a draft' })).toHaveTextContent('Untitled · Today, 2:32 PM');
  });

  it('lists several backups newest first under one heading, each with its own Restore and Discard', () => {
    const older = backup({ name: null, tabId: 3, writtenAt: at('2026-12-09T09:10:00') });
    const newer = backup({ name: 'Box', tabId: 2 });

    setBackups([older, newer]);

    const { getAllByTestId, getByRole, queryByTestId } = render(<EditorBackupRecovery />);
    const rows = getAllByTestId('backup-row');

    expect(getByRole('region', { name: 'Recover a draft' })).toBeInTheDocument();
    expect(rows.map((row) => row.textContent)).toEqual([
      'BoxToday, 2:32 PMRestoreDiscard',
      'UntitledYesterday, 9:10 AMRestoreDiscard',
    ]);

    fireEvent.click(within(rows[1]).getByRole('button', { name: 'Restore' }));
    expect(mockRestoreBackup).toHaveBeenCalledWith(older);

    fireEvent.click(within(rows[0]).getByRole('button', { name: 'Discard' }));
    expect(mockDiscardBackup).toHaveBeenCalledWith(newer);

    // the one that is left reads like a single offer again, and takes the focus the row lost
    expect(queryByTestId('backup-row')).toBeNull();
    expect(getByRole('region', { name: 'Recover a draft' })).toHaveTextContent('Untitled · Yesterday, 9:10 AM');
    expect(getByRole('button', { name: 'Restore' })).toHaveFocus();
  });

  it('tells same-named backups of the same minute apart', () => {
    setBackups([
      backup({ tabId: 2, writtenAt: at('2026-12-10T14:32:07') }),
      backup({ tabId: 3, writtenAt: at('2026-12-10T14:32:01') }),
    ]);

    const { getAllByTestId } = render(<EditorBackupRecovery />);

    expect(getAllByTestId('backup-row').map((row) => row.textContent)).toEqual([
      'BoxToday, 2:32:07 PMRestoreDiscard',
      'BoxToday, 2:32:01 PMRestoreDiscard',
    ]);
  });

  it('shows nothing in a tab that does not hold this run’s notice', () => {
    mockClaimRecoveryNotice.mockReturnValue(false);
    setBackups([backup()]);

    const { container } = render(<EditorBackupRecovery />);

    expect(mockClaimRecoveryNotice).toHaveBeenCalledTimes(1);
    expect(container).toBeEmptyDOMElement();
  });

  it('waits until a preloaded tab is opened before it asks for the notice, and asks once', () => {
    // preloaded: built at launch, not one of the window's tabs yet
    mockGetAllTabs.mockReturnValue([tab(1)]);
    setBackups([backup()]);

    const { getByRole, queryByRole } = render(<EditorBackupRecovery />);

    expect(mockClaimRecoveryNotice).not.toHaveBeenCalled();
    expect(queryByRole('region', { name: 'Recover a draft' })).toBeNull();

    act(() => mockTabsUpdatedHandlers.forEach((handler) => handler([tab(1), tab(2)])));

    expect(mockClaimRecoveryNotice).toHaveBeenCalledTimes(1);
    expect(getByRole('region', { name: 'Recover a draft' })).toBeInTheDocument();
    expect(mockTabsUpdatedHandlers.size).toBe(0);
  });

  it('follows the record: a backup answered or removed elsewhere leaves the notice', () => {
    setBackups([backup(), backup({ name: 'Tags', tabId: 3 })]);

    const { getAllByTestId, queryByRole } = render(<EditorBackupRecovery />);

    expect(getAllByTestId('backup-row')).toHaveLength(2);

    setBackups([]);
    expect(queryByRole('region', { name: 'Recover a draft' })).toBeNull();
  });
});
