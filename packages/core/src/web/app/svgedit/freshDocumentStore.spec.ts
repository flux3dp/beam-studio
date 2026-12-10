import type { IFile } from '@core/interfaces/IMyCloud';

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  setHasUnsavedChange: jest.fn(),
  updateTitle: jest.fn(),
}));
jest.mock('@core/helpers/auto-save-helper', () => ({ toggleAutoSave: jest.fn() }));

import currentFileManager from './currentFileManager';
import { isFreshDocument, markFreshDocument, retireFreshDocument } from './freshDocumentStore';

describe('fresh document', () => {
  beforeEach(() => {
    currentFileManager.clear();
    markFreshDocument();
  });

  it('starts fresh and can be retired and marked again', () => {
    expect(isFreshDocument()).toBe(true);
    retireFreshDocument();
    expect(isFreshDocument()).toBe(false);
    markFreshDocument();
    expect(isFreshDocument()).toBe(true);
  });

  it.each([
    ['naming the document (open, save, tab rename)', () => currentFileManager.setFileName('coaster')],
    ['binding it to a local file', () => currentFileManager.setLocalFile('/designs/coaster.beam')],
    ['binding it to a cloud file', () => currentFileManager.setCloudFile({ name: 'c', uuid: 'u' } as IFile)],
    ['an unsaved change', () => currentFileManager.setHasUnsavedChanges(true)],
  ])('is retired by %s', (_, change) => {
    change();
    expect(isFreshDocument()).toBe(false);
  });

  it('is not brought back by clearing the dirty flag or the file identity', () => {
    currentFileManager.setHasUnsavedChanges(true);
    currentFileManager.setHasUnsavedChanges(false);
    expect(isFreshDocument()).toBe(false);

    currentFileManager.clear();
    expect(isFreshDocument()).toBe(false);
  });

  it('is not retired by resetting a fresh document', () => {
    currentFileManager.clear();
    currentFileManager.setHasUnsavedChanges(false);
    expect(isFreshDocument()).toBe(true);
  });
});
