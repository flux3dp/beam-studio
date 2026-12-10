const mockExportPathsToSvgCanvas = jest.fn();

jest.mock('@core/helpers/generator/exportPaths', () => ({
  exportPathsToSvgCanvas: (...args: unknown[]) => mockExportPathsToSvgCanvas(...args),
  pathItemToSvgPath: () => document.createElementNS('http://www.w3.org/2000/svg', 'path'),
}));

jest.mock('@core/helpers/generator/textToPath', () => ({ convertTextsToPath: async () => [] }));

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

jest.mock('@core/helpers/layer/layer-helper', () => ({
  createLayer: (name: string) => ({ name }),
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
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockSelectOnly).toHaveBeenCalledTimes(1);
    expect(mockSelectOnly).toHaveBeenCalledWith([...base, ...engraving], true);
    expect(mockTempGroupSelectedElements).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory.mock.invocationCallOrder[0]).toBeLessThan(
      mockSelectOnly.mock.invocationCallOrder[0],
    );
  });
});
