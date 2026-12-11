import type { StarterPack } from '../types';

const mockReadBundledAsset = jest.fn();
const mockSha256Hex = jest.fn();
const mockIsValidStarterSvg = jest.fn();
const mockImportBvgString = jest.fn();
const mockUndo = jest.fn();
const mockHasStarterLayers = jest.fn();
const mockClear = jest.fn();
const mockSetFileName = jest.fn();
const mockSetHasUnsavedChanges = jest.fn();
const mockGetDocumentState = jest.fn();
const mockUnapplyWorkarea = jest.fn();
const mockChangeWorkarea = jest.fn();

jest.mock('./starterAsset', () => ({
  isValidStarterSvg: (...args: any[]) => mockIsValidStarterSvg(...args),
  readBundledAsset: (...args: any[]) => mockReadBundledAsset(...args),
  sha256Hex: (...args: any[]) => mockSha256Hex(...args),
}));

jest.mock('@core/app/svgedit/operations/import/importBvg', () => ({
  importBvgString: (...args: any[]) => mockImportBvgString(...args),
}));

jest.mock('@core/app/stores/documentStore', () => ({
  useDocumentStore: { getState: () => mockGetDocumentState() },
}));

jest.mock('@core/app/svgedit/operations/changeWorkarea', () => ({
  __esModule: true,
  default: (...args: any[]) => mockChangeWorkarea(...args),
}));

jest.mock('@core/app/svgedit/history/utils', () => ({
  undo: (...args: any[]) => mockUndo(...args),
}));

jest.mock('@core/app/svgedit/currentFileManager', () => ({
  clear: (...args: any[]) => mockClear(...args),
  setFileName: (...args: any[]) => mockSetFileName(...args),
  setHasUnsavedChanges: (...args: any[]) => mockSetHasUnsavedChanges(...args),
}));

jest.mock('./document', () => ({
  hasStarterLayers: (...args: any[]) => mockHasStarterLayers(...args),
}));

import { isAbortError, StarterTargetChangedError } from './errors';
import { loadStarter } from './loadStarter';

const copy = {
  acknowledgment: 'ack',
  description: 'desc',
  focusSteps: [],
  material: 'mat',
  name: 'Fake leaf',
  safety: [],
};
const pack: StarterPack = {
  approvedReview: 'fake-review-1',
  asset: { path: 'starters/fake-leaf.bvg', sha256: 'ABC123' },
  copy: { en: copy },
  id: 'fake-leaf',
  layers: ['Engraving'],
  model: 'fbm1',
  revision: 1,
};
const svg = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';

describe('loadStarter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockReadBundledAsset.mockResolvedValue(new TextEncoder().encode(svg).buffer);
    mockSha256Hex.mockResolvedValue('abc123');
    mockIsValidStarterSvg.mockReturnValue(true);
    mockImportBvgString.mockResolvedValue(undefined);
    mockHasStarterLayers.mockReturnValue(true);
    mockGetDocumentState.mockReturnValue({ workarea: 'fbm1' });
    mockChangeWorkarea.mockReturnValue({ unapply: mockUnapplyWorkarea });
  });

  test('verifies the asset, imports it and names the new document after the project', async () => {
    const canImport = jest.fn(() => true);
    const { signal } = new AbortController();

    await expect(loadStarter(pack, { canImport, signal })).resolves.toBe('Fake leaf');
    expect(mockReadBundledAsset).toHaveBeenCalledWith('starters/fake-leaf.bvg', signal);
    expect(mockIsValidStarterSvg).toHaveBeenCalledWith(svg, ['Engraving']);
    expect(canImport).toHaveBeenCalledTimes(1);
    expect(mockImportBvgString).toHaveBeenCalledWith(svg);
    expect(mockClear).toHaveBeenCalled();
    expect(mockSetFileName).toHaveBeenCalledWith('Fake leaf');
    expect(mockSetHasUnsavedChanges).toHaveBeenCalledWith(false);
    expect(mockUndo).not.toHaveBeenCalled();
  });

  test('a checksum mismatch never reaches the canvas', async () => {
    mockSha256Hex.mockResolvedValue('def456');
    await expect(loadStarter(pack, { canImport: () => true, signal: new AbortController().signal })).rejects.toThrow(
      'checksum',
    );
    expect(mockImportBvgString).not.toHaveBeenCalled();
  });

  test('artwork outside the contract never reaches the canvas', async () => {
    mockIsValidStarterSvg.mockReturnValue(false);
    await expect(loadStarter(pack, { canImport: () => true, signal: new AbortController().signal })).rejects.toThrow(
      'contract',
    );
    expect(mockImportBvgString).not.toHaveBeenCalled();
  });

  test('a document or machine change during loading cancels the import', async () => {
    const promise = loadStarter(pack, { canImport: () => false, signal: new AbortController().signal });

    await expect(promise).rejects.toBeInstanceOf(StarterTargetChangedError);
    expect(mockImportBvgString).not.toHaveBeenCalled();
  });

  test('canceling before the import leaves the canvas alone', async () => {
    const controller = new AbortController();

    mockReadBundledAsset.mockImplementation(async () => {
      controller.abort();

      return new TextEncoder().encode(svg).buffer;
    });

    const error = await loadStarter(pack, { canImport: () => true, signal: controller.signal }).catch((e) => e);

    expect(isAbortError(error)).toBe(true);
    expect(mockImportBvgString).not.toHaveBeenCalled();
  });

  test('an import canceled meanwhile or with unexpected layers is undone', async () => {
    const controller = new AbortController();

    mockImportBvgString.mockImplementation(async () => controller.abort());

    const canceled = await loadStarter(pack, { canImport: () => true, signal: controller.signal }).catch((e) => e);

    expect(isAbortError(canceled)).toBe(true);
    expect(mockUndo).toHaveBeenCalledTimes(1);

    mockImportBvgString.mockResolvedValue(undefined);
    mockHasStarterLayers.mockReturnValue(false);
    await expect(loadStarter(pack, { canImport: () => true, signal: new AbortController().signal })).rejects.toThrow(
      'expected layers',
    );
    expect(mockUndo).toHaveBeenCalledTimes(2);
    expect(mockSetFileName).not.toHaveBeenCalled();
  });

  test('switches the work area to the pack model before importing, and back when the import is undone', async () => {
    mockGetDocumentState.mockReturnValue({ workarea: 'fbm2' });
    mockHasStarterLayers.mockReturnValue(false);

    await expect(loadStarter(pack, { canImport: () => true, signal: new AbortController().signal })).rejects.toThrow(
      'expected layers',
    );
    expect(mockChangeWorkarea).toHaveBeenCalledWith('fbm1');
    expect(mockChangeWorkarea.mock.invocationCallOrder[0]).toBeLessThan(
      mockImportBvgString.mock.invocationCallOrder[0],
    );
    expect(mockUndo).toHaveBeenCalledTimes(1);
    expect(mockUnapplyWorkarea).toHaveBeenCalledTimes(1);
  });

  test('leaves the work area alone when it already is the pack model', async () => {
    await loadStarter(pack, { canImport: () => true, signal: new AbortController().signal });
    expect(mockChangeWorkarea).not.toHaveBeenCalled();
  });
});
