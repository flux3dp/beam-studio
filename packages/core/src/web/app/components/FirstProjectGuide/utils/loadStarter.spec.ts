import type { StarterPack } from '../types';

const mockReadBundledAsset = jest.fn();
const mockSha256Hex = jest.fn();
const mockIsValidStarterSvg = jest.fn();
const mockCheckRasterStarterSvg = jest.fn();
const mockImportBvgString = jest.fn();
const mockUndo = jest.fn();
const mockHasStarterLayers = jest.fn();
const mockVerifyStarterScene = jest.fn();
const mockClear = jest.fn();
const mockSetFileName = jest.fn();
const mockSetHasUnsavedChanges = jest.fn();
const mockGetDocumentState = jest.fn();
const mockChangeWorkarea = jest.fn();
const mockAddCommandToHistory = jest.fn();
const mockResetView = jest.fn();
const mockUnapply = jest.fn();
const commands: Array<{ isEmpty: () => boolean; subCommands: unknown[]; unapply: jest.Mock }> = [];

jest.mock('./starterAsset', () => ({
  checkRasterStarterSvg: (...args: any[]) => mockCheckRasterStarterSvg(...args),
  isValidStarterSvg: (...args: any[]) => mockIsValidStarterSvg(...args),
  readBundledAsset: (...args: any[]) => mockReadBundledAsset(...args),
  sha256Hex: (...args: any[]) => mockSha256Hex(...args),
}));

jest.mock('./scene', () => ({
  verifyStarterScene: (...args: any[]) => mockVerifyStarterScene(...args),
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

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: class {
    subCommands: unknown[] = [];

    unapply = mockUnapply;

    constructor() {
      commands.push(this);
    }

    addSubCommand(command: unknown) {
      this.subCommands.push(command);
    }

    isEmpty() {
      return this.subCommands.length === 0;
    }
  },
}));

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
}));

jest.mock('@core/app/svgedit/history/utils', () => ({
  undo: (...args: any[]) => mockUndo(...args),
}));

jest.mock('@core/app/svgedit/workarea', () => ({
  resetView: (...args: any[]) => mockResetView(...args),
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
  readyCheck: 'ready',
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
const rasterPack: StarterPack = {
  ...pack,
  artwork: {
    kind: 'bm2-example-raster',
    picture: { height: 492, path: 'fixtures/fake.png', sha256: 'png', width: 492 },
    sizeUnits: 492.25606,
    source: { path: 'fixtures/source.bvg', sha256: 'src' },
  },
  copy: { en: { ...copy, name: 'Fake badge' } },
  layers: ['engraving'],
  model: 'fbm2',
  recipe: { airAssist: 100, dpi: 'medium', module: 15, passes: 1, power: 10, shading: true, speed: 300 },
};
const scene = { position: { x: 557.7, y: 300 }, signature: 'job' };
const svg = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
const load = (options: Partial<Parameters<typeof loadStarter>[1]> = {}, starterPack = pack) =>
  loadStarter(starterPack, { canImport: () => true, signal: new AbortController().signal, ...options });
const lastCommand = () => commands[commands.length - 1];

describe('loadStarter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    commands.length = 0;
    mockReadBundledAsset.mockResolvedValue(new TextEncoder().encode(svg).buffer);
    mockSha256Hex.mockResolvedValue('abc123');
    mockIsValidStarterSvg.mockReturnValue(true);
    mockCheckRasterStarterSvg.mockResolvedValue(true);
    mockImportBvgString.mockImplementation(async (_svg, { parentCmd }) => {
      parentCmd.addSubCommand('import');

      return true;
    });
    mockHasStarterLayers.mockReturnValue(true);
    mockVerifyStarterScene.mockResolvedValue(scene);
    mockGetDocumentState.mockReturnValue({ workarea: 'fbm1' });
    mockChangeWorkarea.mockReturnValue('change workarea');
  });

  test('verifies the asset, imports it as one undo step and names the new document after the project', async () => {
    const canImport = jest.fn(() => true);
    const { signal } = new AbortController();

    await expect(loadStarter(pack, { canImport, signal })).resolves.toEqual({ name: 'Fake leaf', scene: null });
    expect(mockReadBundledAsset).toHaveBeenCalledWith('starters/fake-leaf.bvg', signal);
    expect(mockIsValidStarterSvg).toHaveBeenCalledWith(svg, ['Engraving']);
    expect(mockCheckRasterStarterSvg).not.toHaveBeenCalled();
    expect(canImport).toHaveBeenCalledTimes(1);
    expect(mockImportBvgString).toHaveBeenCalledWith(svg, { parentCmd: lastCommand() });
    expect(mockAddCommandToHistory).toHaveBeenCalledWith(lastCommand());
    expect(mockResetView).toHaveBeenCalled();
    expect(mockClear).toHaveBeenCalled();
    expect(mockSetFileName).toHaveBeenCalledWith('Fake leaf');
    expect(mockSetHasUnsavedChanges).toHaveBeenCalledWith(false);
    expect(mockUnapply).not.toHaveBeenCalled();
    expect(mockUndo).not.toHaveBeenCalled();
  });

  test('names the imported layer in the user’s language, inside the same import', async () => {
    const titled = '<svg xmlns="http://www.w3.org/2000/svg"><g class="layer"><title>engraving</title></g></svg>';

    mockReadBundledAsset.mockResolvedValue(new TextEncoder().encode(titled).buffer);
    await load({}, { ...pack, layers: ['engraving'] });

    // the checks ran on the bytes as bundled; the canvas gets the editor's own word for the layer
    expect(mockIsValidStarterSvg).toHaveBeenCalledWith(titled, ['engraving']);
    expect(mockImportBvgString).toHaveBeenCalledWith(
      '<svg xmlns="http://www.w3.org/2000/svg"><g class="layer"><title>Engraving</title></g></svg>',
      { parentCmd: lastCommand() },
    );
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  test('a checksum mismatch never reaches the canvas', async () => {
    mockSha256Hex.mockResolvedValue('def456');
    await expect(load()).rejects.toThrow('checksum');
    expect(mockImportBvgString).not.toHaveBeenCalled();
  });

  test('artwork outside the contract never reaches the canvas', async () => {
    mockIsValidStarterSvg.mockReturnValue(false);
    await expect(load()).rejects.toThrow('contract');
    expect(mockImportBvgString).not.toHaveBeenCalled();
  });

  test('a document or machine change during loading cancels the import', async () => {
    await expect(load({ canImport: () => false })).rejects.toBeInstanceOf(StarterTargetChangedError);
    expect(mockImportBvgString).not.toHaveBeenCalled();
  });

  test('canceling before the import leaves the canvas alone', async () => {
    const controller = new AbortController();

    mockReadBundledAsset.mockImplementation(async () => {
      controller.abort();

      return new TextEncoder().encode(svg).buffer;
    });

    const error = await load({ signal: controller.signal }).catch((e) => e);

    expect(isAbortError(error)).toBe(true);
    expect(mockImportBvgString).not.toHaveBeenCalled();
  });

  describe('takes back only its own command, never another edit', () => {
    afterEach(() => {
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
      expect(mockUndo).not.toHaveBeenCalled();
      expect(mockSetFileName).not.toHaveBeenCalled();
    });

    test('an import that reports it was not applied', async () => {
      mockImportBvgString.mockResolvedValue(false);
      mockGetDocumentState.mockReturnValue({ workarea: 'fbm2' });

      await expect(load()).rejects.toThrow('not applied');
      // the work-area switch was the command's only change, and it is taken back
      expect(mockUnapply).toHaveBeenCalledTimes(1);
    });

    test('an import that throws', async () => {
      mockImportBvgString.mockRejectedValue(new Error('broken scene'));

      await expect(load()).rejects.toThrow('broken scene');
      // nothing was recorded, so there is nothing to take back
      expect(mockUnapply).not.toHaveBeenCalled();
    });

    test('an import canceled meanwhile', async () => {
      const controller = new AbortController();

      mockImportBvgString.mockImplementation(async (_svg, { parentCmd }) => {
        parentCmd.addSubCommand('import');
        controller.abort();

        return true;
      });

      const error = await load({ signal: controller.signal }).catch((e) => e);

      expect(isAbortError(error)).toBe(true);
      expect(mockUnapply).toHaveBeenCalledTimes(1);
    });

    test('an import with unexpected layers', async () => {
      mockHasStarterLayers.mockReturnValue(false);

      await expect(load()).rejects.toThrow('expected layers');
      expect(mockUnapply).toHaveBeenCalledTimes(1);
    });

    test('an attempt that ended while the import ran', async () => {
      await expect(load({ isCurrent: () => false })).rejects.toBeInstanceOf(StarterTargetChangedError);
      expect(mockUnapply).toHaveBeenCalledTimes(1);
    });
  });

  test('switches the work area to the pack model inside the same command, before importing', async () => {
    mockGetDocumentState.mockReturnValue({ workarea: 'fbm2' });

    await load();
    expect(mockChangeWorkarea).toHaveBeenCalledWith('fbm1');
    expect(mockChangeWorkarea.mock.invocationCallOrder[0]).toBeLessThan(
      mockImportBvgString.mock.invocationCallOrder[0],
    );
    expect(lastCommand().subCommands).toEqual(['change workarea', 'import']);
  });

  test('leaves the work area alone when it already is the pack model', async () => {
    await load();
    expect(mockChangeWorkarea).not.toHaveBeenCalled();
  });

  describe('a raster pack', () => {
    test('is checked by its raster contract and gives back the imported scene', async () => {
      mockGetDocumentState.mockReturnValue({ workarea: 'fbm2' });

      await expect(load({}, rasterPack)).resolves.toEqual({ name: 'Fake badge', scene });
      expect(mockCheckRasterStarterSvg).toHaveBeenCalledWith(svg, rasterPack);
      expect(mockIsValidStarterSvg).not.toHaveBeenCalled();
      expect(mockVerifyStarterScene).toHaveBeenCalledWith(rasterPack);
    });

    test('bytes outside the raster contract never reach the canvas', async () => {
      mockCheckRasterStarterSvg.mockResolvedValue(false);

      await expect(load({}, rasterPack)).rejects.toThrow('contract');
      expect(mockImportBvgString).not.toHaveBeenCalled();
    });

    test('an imported scene that is not the reviewed job is taken back', async () => {
      mockVerifyStarterScene.mockResolvedValue(null);

      await expect(load({}, rasterPack)).rejects.toThrow('recipe');
      expect(mockUnapply).toHaveBeenCalledTimes(1);
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });
  });
});
