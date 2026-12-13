import { TabEvents } from '@core/app/constants/ipcEvents';
import { PENDING_BACKUPS_STORAGE_KEY as key } from '@core/helpers/autoSaveRecovery/types';

import communicator from './communicator';
import storage from './storage';

jest.mock('./communicator', () => ({ sendSync: jest.fn() }));
jest.mock('electron-store', () =>
  jest.fn(() => ({
    get store() {
      return { 'active-lang': 'en', 'auto-save-pending-backups': { backups: [{ path: 'legacy.beam' }] } };
    },
  })),
);

describe('desktop recovery index hydration', () => {
  test('loads the main index on initial read, cached lookup and settings reload', () => {
    const current = { backups: [{ path: 'new.beam' }] };
    const empty = { backups: [] };

    jest
      .mocked(communicator.sendSync)
      .mockReturnValueOnce(current)
      .mockReturnValueOnce(empty)
      .mockReturnValueOnce(empty);
    expect(storage.getStore()).toEqual({ 'active-lang': 'en', [key]: current });
    expect(storage.get(key, true)).toEqual(empty);
    expect(storage.getStore()[key]).toEqual(empty);
    expect(communicator.sendSync).toHaveBeenCalledWith(TabEvents.GetPendingBackups);
  });

  test('keeps preferences available without showing stale legacy data if the index fails', () => {
    jest.mocked(communicator.sendSync).mockReturnValueOnce(null);
    expect(storage.getStore()).toEqual({ 'active-lang': 'en', [key]: undefined });
  });
});
