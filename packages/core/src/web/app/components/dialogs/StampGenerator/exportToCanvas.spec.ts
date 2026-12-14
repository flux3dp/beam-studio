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

  it('mirrors live text in its fitted box without changing preview text', async () => {
    const text = document.createElementNS(NS_SVG, 'text');
    const item = { bounds: { height: 30, left: 60, right: 100, top: 5, width: 40 } };

    text.textContent = 'Seal';
    mockGetState.mockReturnValue({
      shape: {
        bounds: { x: 0, y: 0 },
        cut: {},
        engrave: [item],
        group: { scale: jest.fn() },
        lettering: new Map([[item, { bounds: { height: 10, width: 20, x: 5, y: 3 }, text }]]),
      },
      sizeRatio: 1,
      state: { flipHorizontal: true },
    });
    mockExportPathsToSvgCanvas.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    await exportToCanvas();

    const [label] = mockExportPathsToSvgCanvas.mock.calls[0][0];

    expect(label.localName).toBe('text');
    expect(label.textContent).toBe('Seal');
    expect(label).toHaveAttribute('transform', 'matrix(-2 0 0 3 110 -4)');
    expect(text).not.toHaveAttribute('transform');
  });

  it('selects every element created on both layers after adding the undo step', async () => {
    const engraved = [document.createElementNS(NS_SVG, 'path'), document.createElementNS(NS_SVG, 'path')];
    const outline = [document.createElementNS(NS_SVG, 'path')];

    mockExportPathsToSvgCanvas.mockResolvedValueOnce(engraved).mockResolvedValueOnce(outline);

    await exportToCanvas();

    expect(mockCreateLayer.mock.calls.map(([name]) => name)).toEqual(['Stamp - Engrave', 'Stamp - Outline']);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    // both layers are placed in view by one offset, in the import's undo step
    expect(mockPlaceNewContent).toHaveBeenCalledTimes(1);
    expect(mockPlaceNewContent).toHaveBeenCalledWith(
      [...engraved, ...outline],
      mockAddCommandToHistory.mock.calls[0][0],
    );
    expect(mockPlaceNewContent.mock.invocationCallOrder[0]).toBeLessThan(
      mockAddCommandToHistory.mock.invocationCallOrder[0],
    );
    expect(mockSelectOnly).toHaveBeenCalledTimes(1);
    expect(mockSelectOnly).toHaveBeenCalledWith([...engraved, ...outline], true);
    expect(mockShowCutSettingsNotice).toHaveBeenCalledWith([
      { element: { id: 'Stamp - Outline' }, name: 'Stamp - Outline' },
    ]);
    expect(mockTempGroupSelectedElements).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory.mock.invocationCallOrder[0]).toBeLessThan(
      mockSelectOnly.mock.invocationCallOrder[0],
    );
  });

  it('does not touch the selection when nothing was created', async () => {
    mockExportPathsToSvgCanvas.mockResolvedValue([]);

    await exportToCanvas();

    expect(mockSelectOnly).not.toHaveBeenCalled();
    expect(mockPlaceNewContent).not.toHaveBeenCalled();
    expect(mockShowCutSettingsNotice).not.toHaveBeenCalled();
  });
});
