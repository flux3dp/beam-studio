import { getDocumentGeneration } from '@core/helpers/browserCopies/signals';
import type { IFile } from '@core/interfaces/IMyCloud';

import currentFileManager from './currentFileManager';

const mockUpdateTitle = jest.fn();
const mockTopBarSetUnsavedChange = jest.fn();

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  setHasUnsavedChange: (...args) => mockTopBarSetUnsavedChange(...args),
  updateTitle: () => mockUpdateTitle(),
}));

const mockToggleAutoSave = jest.fn();

jest.mock('@core/helpers/auto-save-helper', () => ({
  toggleAutoSave: (...args) => mockToggleAutoSave(...args),
}));

describe('test currentFileManager', () => {
  beforeEach(() => {
    currentFileManager.clear();
    jest.clearAllMocks();
  });

  it('should set file name', () => {
    currentFileManager.setFileName('test');
    expect(currentFileManager.getName()).toBe('test');
    expect(mockUpdateTitle).toHaveBeenCalledTimes(1);
  });

  it('should set file name extracted from path', () => {
    currentFileManager.setFileName('/some/path/to/test.svg', { extractFromPath: true });
    expect(currentFileManager.getName()).toBe('test');
    expect(mockUpdateTitle).toHaveBeenCalledTimes(1);
  });

  it('should set local file', () => {
    currentFileManager.setLocalFile('/some/path/to/test.svg');
    expect(currentFileManager.getName()).toBe('test');
    expect(currentFileManager.getPath()).toBe('/some/path/to/test.svg');
    expect(currentFileManager.isCloudFile).toBe(false);
    expect(mockUpdateTitle).toHaveBeenCalledTimes(1);
  });

  it('should set cloud file', () => {
    currentFileManager.setCloudFile({ name: 'test', uuid: '123' } as IFile);
    expect(currentFileManager.getName()).toBe('test');
    expect(currentFileManager.getPath()).toBe('123');
    expect(currentFileManager.isCloudFile).toBe(true);
    expect(mockUpdateTitle).toHaveBeenCalledTimes(1);
  });

  it('should set cloud UUID', () => {
    currentFileManager.setCloudUUID('123');
    expect(currentFileManager.getPath()).toBe('123');
    expect(currentFileManager.isCloudFile).toBe(true);
    expect(mockUpdateTitle).toHaveBeenCalledTimes(1);
  });

  it('keeps an account binding only for the exact cloud file opened or saved', () => {
    const owner = 'a@example.com';
    const other = 'b@example.com';

    currentFileManager.setCloudFile({ name: 'test', uuid: '123' } as IFile, owner);
    expect(currentFileManager.ownsCloudFile('123', owner)).toBe(true);
    expect(currentFileManager.ownsCloudFile('123', other)).toBe(false);
    expect(currentFileManager.ownsCloudFile('other', owner)).toBe(false);
    currentFileManager.setCloudUUID('456', other);
    expect(currentFileManager.ownsCloudFile('456', other)).toBe(true);
    expect(currentFileManager.ownsCloudFile('456', owner)).toBe(false);
    currentFileManager.setCloudUUID(null);
    expect(currentFileManager.ownsCloudFile('456', other)).toBe(false);
    currentFileManager.setCloudUUID('456', other);
    currentFileManager.setLocalFile('456');
    expect(currentFileManager.ownsCloudFile('456', other)).toBe(false);
  });

  it('should clear', () => {
    currentFileManager.setFileName('test');
    expect(mockUpdateTitle).toHaveBeenCalledTimes(1);
    currentFileManager.clear();
    expect(currentFileManager.getName()).toBe(null);
    expect(currentFileManager.getPath()).toBe(null);
    expect(currentFileManager.isCloudFile).toBe(false);
    expect(mockUpdateTitle).toHaveBeenCalledTimes(2);
  });

  test('a cleared or cloud-replaced document is a new document generation for the web drafts', () => {
    const generation = getDocumentGeneration();

    currentFileManager.clear();
    expect(getDocumentGeneration()).toBe(generation + 1);

    currentFileManager.setCloudFile({ name: 'cloud', uuid: 'uuid' } as IFile);
    expect(getDocumentGeneration()).toBe(generation + 2);

    // naming, saving and binding a cloud uuid keep the same document
    currentFileManager.setFileName('named');
    currentFileManager.setCloudUUID('uuid-2');
    currentFileManager.setHasUnsavedChanges(true);
    expect(getDocumentGeneration()).toBe(generation + 2);
  });

  test('setHasUnsavedChanges', () => {
    currentFileManager.setHasUnsavedChanges(true);
    expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
    expect(mockTopBarSetUnsavedChange).toHaveBeenCalledTimes(1);
    expect(mockTopBarSetUnsavedChange).toHaveBeenCalledWith(true);
    expect(mockToggleAutoSave).toHaveBeenCalledTimes(1);
    expect(mockToggleAutoSave).toHaveBeenCalledWith(true);
  });

  describe('hasConfirmedLocalName', () => {
    it('starts unconfirmed and keeps the value it is given', () => {
      expect(currentFileManager.hasConfirmedLocalName).toBe(false);
      currentFileManager.setHasConfirmedLocalName(true);
      expect(currentFileManager.hasConfirmedLocalName).toBe(true);
    });

    it('stays confirmed when the name changes or artwork makes the document dirty', () => {
      currentFileManager.setHasConfirmedLocalName(true);
      currentFileManager.setFileName('renamed');
      currentFileManager.setHasUnsavedChanges(true);
      expect(currentFileManager.hasConfirmedLocalName).toBe(true);
    });

    it.each([
      ['clear', () => currentFileManager.clear()],
      ['setLocalFile', () => currentFileManager.setLocalFile('/some/path/to/test.beam')],
      ['setCloudFile', () => currentFileManager.setCloudFile({ name: 'cloud', uuid: 'uuid' } as IFile)],
    ])('is reset by %s', (_, change) => {
      currentFileManager.setHasConfirmedLocalName(true);
      change();
      expect(currentFileManager.hasConfirmedLocalName).toBe(false);
    });
  });
});
