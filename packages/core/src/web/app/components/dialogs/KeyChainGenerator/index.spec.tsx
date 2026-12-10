const mockAddDialogComponent = jest.fn();

jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: (...args: unknown[]) => mockAddDialogComponent(...args),
  isIdExist: () => false,
  popDialogById: jest.fn(),
}));
jest.mock('./KeyChainGenerator', () => () => null);
jest.mock('./categories', () => ({ KEYCHAIN_CATEGORIES: [{ id: 'capsule' }, { id: 'oval' }] }));

const mockReset = jest.fn();
const mockRestoreState = jest.fn();

jest.mock('./useKeychainShapeStore', () => ({
  getState: () => ({ reset: mockReset, restoreState: mockRestoreState }),
}));

import { forgetAllSettings, rememberSettings } from '@core/app/components/Generators/rememberedSettings';

import { showKeyChainGenerator } from './index';

describe('test showKeyChainGenerator', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    forgetAllSettings();
  });

  it('opens on the defaults when nothing was imported', () => {
    showKeyChainGenerator();

    expect(mockReset).toHaveBeenCalledTimes(1);
    expect(mockRestoreState).not.toHaveBeenCalled();
    expect(mockAddDialogComponent).toHaveBeenCalledTimes(1);
  });

  it('opens on the settings of the last import', () => {
    const remembered = { categoryId: 'oval', ratio: 120 };

    rememberSettings('keychain', remembered);
    showKeyChainGenerator();

    expect(mockReset.mock.invocationCallOrder[0]).toBeLessThan(mockRestoreState.mock.invocationCallOrder[0]);
    expect(mockRestoreState).toHaveBeenCalledWith(remembered);
  });

  it('falls back to the defaults when the remembered shape no longer exists', () => {
    rememberSettings('keychain', { categoryId: 'removed' });
    showKeyChainGenerator();

    expect(mockRestoreState).not.toHaveBeenCalled();
  });
});
