const mockExportPathsToSvgCanvas = jest.fn();

jest.mock('@core/helpers/generator/exportPaths', () => ({
  exportPathsToSvgCanvas: (...args: unknown[]) => mockExportPathsToSvgCanvas(...args),
  pathItemToSvgPath: () => document.createElementNS('http://www.w3.org/2000/svg', 'path'),
}));

jest.mock('@core/helpers/generator/textToPath', () => ({ convertTextsToPath: async () => [] }));
jest.mock('@core/helpers/generator/removeDegenerateCurves', () => ({ removeDegenerateCurves: jest.fn() }));
jest.mock('paperjs-offset', () => ({ PaperOffset: { offset: () => ({}) } }));

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: class {
    isEmpty = () => false;
  },
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommandToHistory(...args),
}));

jest.mock('@core/app/svgedit/layer/layerManager', () => ({ setSelectedLayers: jest.fn() }));

const mockCreateLayer = jest.fn();

jest.mock('@core/helpers/layer/layer-helper', () => ({
  createLayer: (name: string, ...args: unknown[]) => {
    mockCreateLayer(name, ...args);

    return { layer: { id: name }, name };
  },
}));

const mockPlaceNewContent = jest.fn();

jest.mock('@core/app/svgedit/operations/placeNewContent', () => ({
  __esModule: true,
  default: (...args: unknown[]) => mockPlaceNewContent(...args),
}));

const mockShowCutSettingsNotice = jest.fn();

jest.mock('@core/app/components/Generators/cutSettingsNotice', () => ({
  getCutLayers: (names: string[]) => names.map((name) => ({ name })),
  showCutSettingsNotice: (...args: unknown[]) => mockShowCutSettingsNotice(...args),
}));

const mockSelectOnly = jest.fn();
const mockTempGroupSelectedElements = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  selectOnly: (...args: unknown[]) => mockSelectOnly(...args),
  tempGroupSelectedElements: () => mockTempGroupSelectedElements(),
}));

const mockGetState = jest.fn();

jest.mock('./useKeychainShapeStore', () => ({ getState: () => mockGetState() }));

import { exportToCanvas } from './exportToCanvas';

const NS_SVG = 'http://www.w3.org/2000/svg';

describe('KeyChainGenerator exportToCanvas', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('selects the base and engraving elements it created after adding the undo step', async () => {
    const decoration = document.createElementNS(NS_SVG, 'path');

    mockGetState.mockReturnValue({
      shape: {
        bounds: { x: 0, y: 0 },
        decorations: { emboss: [], engraving: [decoration], refPaths: [] },
        innerPath: null,
        resultBasePath: {},
      },
      sizeRatio: 1,
    });

    const base = [document.createElementNS(NS_SVG, 'path')];
    const engraving = [document.createElementNS(NS_SVG, 'path'), document.createElementNS(NS_SVG, 'path')];

    mockExportPathsToSvgCanvas.mockResolvedValueOnce(base).mockResolvedValueOnce(engraving);

    await exportToCanvas();

    expect(mockExportPathsToSvgCanvas).toHaveBeenCalledTimes(2);
    expect(mockCreateLayer.mock.calls.map(([name]) => name)).toEqual([
      'Keychain - Outline',
      'Keychain Decorations - Engraving ',
    ]);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    // base and engraving are placed in view by one offset, in the import's undo step
    expect(mockPlaceNewContent).toHaveBeenCalledTimes(1);
    expect(mockPlaceNewContent).toHaveBeenCalledWith([...base, ...engraving], mockAddCommandToHistory.mock.calls[0][0]);
    expect(mockPlaceNewContent.mock.invocationCallOrder[0]).toBeLessThan(
      mockAddCommandToHistory.mock.invocationCallOrder[0],
    );
    expect(mockSelectOnly).toHaveBeenCalledTimes(1);
    expect(mockSelectOnly).toHaveBeenCalledWith([...base, ...engraving], true);
    expect(mockTempGroupSelectedElements).toHaveBeenCalledTimes(1);
    // the outline only: this keychain has no separate emboss piece, and engraving is not cut
    expect(mockShowCutSettingsNotice).toHaveBeenCalledWith([
      { element: { id: 'Keychain - Outline' }, name: 'Keychain - Outline' },
    ]);
    expect(mockAddCommandToHistory.mock.invocationCallOrder[0]).toBeLessThan(
      mockSelectOnly.mock.invocationCallOrder[0],
    );
  });

  it('lists the outline and then the separate emboss piece as cut layers', async () => {
    const innerPath = { clone: () => innerPath };

    mockGetState.mockReturnValue({
      shape: {
        bounds: { height: 10, width: 10, x: 0, y: 0 },
        decorations: { emboss: [], engraving: [], refPaths: [] },
        innerPath,
        resultBasePath: {},
      },
      sizeRatio: 1,
    });
    mockExportPathsToSvgCanvas.mockImplementation(async () => [document.createElementNS(NS_SVG, 'path')]);

    await exportToCanvas();

    expect(mockCreateLayer.mock.calls.map(([name]) => name)).toEqual([
      'Keychain - Outline',
      'Keychain Decorations - Emboss Guide',
      'Keychain Decorations - Emboss',
    ]);
    expect(mockShowCutSettingsNotice).toHaveBeenCalledWith([
      { element: { id: 'Keychain - Outline' }, name: 'Keychain - Outline' },
      { element: { id: 'Keychain Decorations - Emboss' }, name: 'Keychain Decorations - Emboss' },
    ]);
  });
});
