import { useDocumentStore } from '@core/app/stores/documentStore';

import type { StarterPack } from '../types';

const mockFile = {
  hasUnsavedChanges: false,
  isCloudFile: false,
  name: null as null | string,
  path: null as null | string,
};
const mockIsFreshDocument = jest.fn();
const mockGetAllLayerNames = jest.fn();

jest.mock('@core/app/svgedit/currentFileManager', () => ({
  getHasUnsavedChanges: () => mockFile.hasUnsavedChanges,
  getName: () => mockFile.name,
  getPath: () => mockFile.path,
  get isCloudFile() {
    return mockFile.isCloudFile;
  },
}));

jest.mock('@core/app/svgedit/freshDocumentStore', () => ({
  isFreshDocument: () => mockIsFreshDocument(),
}));

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayerNames: () => mockGetAllLayerNames(),
}));

import { hasStarterLayers, isPristineDocument, isStarterDocument } from './document';

const pack = { layers: ['Engraving'], model: 'fbm1' } as StarterPack;

describe('FirstProjectGuide document checks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.assign(mockFile, { hasUnsavedChanges: false, isCloudFile: false, name: null, path: null });
    mockIsFreshDocument.mockReturnValue(true);
    mockGetAllLayerNames.mockReturnValue(['Engraving']);
    useDocumentStore.setState({ workarea: 'fbm1' });
  });

  test('a fresh, unnamed, unbound document with nothing to save is pristine', () => {
    expect(isPristineDocument()).toBe(true);
  });

  test.each([
    ['edited', () => mockIsFreshDocument.mockReturnValue(false)],
    ['named', () => (mockFile.name = 'Customer order')],
    ['saved to disk', () => (mockFile.path = '/fake/path/order.beam')],
    ['a cloud file', () => (mockFile.isCloudFile = true)],
    ['unsaved', () => (mockFile.hasUnsavedChanges = true)],
  ])('a document that is %s is not pristine', (_, arrange) => {
    arrange();
    expect(isPristineDocument()).toBe(false);
  });

  test('starter layers need the pack model and exactly its layers', () => {
    expect(hasStarterLayers(pack)).toBe(true);
    mockGetAllLayerNames.mockReturnValue(['Engraving', 'Layer 2']);
    expect(hasStarterLayers(pack)).toBe(false);
    mockGetAllLayerNames.mockReturnValue(['Engraving']);
    useDocumentStore.setState({ workarea: 'fbb2' });
    expect(hasStarterLayers(pack)).toBe(false);
  });

  test('the loaded starter is recognized until its name, binding or freshness changes', () => {
    mockIsFreshDocument.mockReturnValue(false);
    mockFile.name = 'Leaf';
    expect(isStarterDocument(pack, 'Leaf')).toBe(true);
    expect(isStarterDocument(pack, null)).toBe(false);

    mockFile.name = 'Other file';
    expect(isStarterDocument(pack, 'Leaf')).toBe(false);

    mockFile.name = 'Leaf';
    mockFile.path = '/fake/path/leaf.beam';
    expect(isStarterDocument(pack, 'Leaf')).toBe(false);

    mockFile.path = null;
    // File > New makes the document fresh again
    mockIsFreshDocument.mockReturnValue(true);
    expect(isStarterDocument(pack, 'Leaf')).toBe(false);
  });
});
