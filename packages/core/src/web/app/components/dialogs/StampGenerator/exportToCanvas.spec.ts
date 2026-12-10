const mockExportPathsToSvgCanvas = jest.fn();

jest.mock('@core/helpers/generator/exportPaths', () => ({
  exportPathsToSvgCanvas: (...args: unknown[]) => mockExportPathsToSvgCanvas(...args),
  pathItemToSvgPath: () => document.createElementNS('http://www.w3.org/2000/svg', 'path'),
}));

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

jest.mock('./useStampStore', () => ({ getState: () => mockGetState() }));

import { exportToCanvas } from './exportToCanvas';

const NS_SVG = 'http://www.w3.org/2000/svg';

describe('StampGenerator exportToCanvas', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetState.mockReturnValue({
      shape: { bounds: { x: 0, y: 0 }, cut: {}, engrave: [{}, {}], group: { scale: jest.fn() } },
      sizeRatio: 1,
      state: { flipHorizontal: false },
    });
  });

  it('selects every element created on both layers after adding the undo step', async () => {
    const engraved = [document.createElementNS(NS_SVG, 'path'), document.createElementNS(NS_SVG, 'path')];
    const outline = [document.createElementNS(NS_SVG, 'path')];

    mockExportPathsToSvgCanvas.mockResolvedValueOnce(engraved).mockResolvedValueOnce(outline);

    await exportToCanvas();

    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockSelectOnly).toHaveBeenCalledTimes(1);
    expect(mockSelectOnly).toHaveBeenCalledWith([...engraved, ...outline], true);
    expect(mockTempGroupSelectedElements).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory.mock.invocationCallOrder[0]).toBeLessThan(
      mockSelectOnly.mock.invocationCallOrder[0],
    );
  });

  it('does not touch the selection when nothing was created', async () => {
    mockExportPathsToSvgCanvas.mockResolvedValue([]);

    await exportToCanvas();

    expect(mockSelectOnly).not.toHaveBeenCalled();
  });
});
