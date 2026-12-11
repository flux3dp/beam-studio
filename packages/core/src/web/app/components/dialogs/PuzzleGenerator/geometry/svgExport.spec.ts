jest.mock('@core/app/actions/beambox/svg-editor', () => ({ updateContextPanel: jest.fn() }));
jest.mock('@core/app/actions/canvas/prespray-area', () => ({ togglePresprayArea: jest.fn() }));

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: class {
    isEmpty = () => false;
  },
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommandToHistory(...args),
}));

const mockImportedLayers = new Set<string>();

/** layers of another canvas: they take a name, but this canvas cannot find them */
/** Names other layers of the canvas being edited already show */
const mockCanvasLayers = new Set<string>();
const mockOtherCanvasLayers = new Set<string>();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getLayerByDisplayName: (name: string) =>
    mockImportedLayers.has(name) ? { getGroup: () => ({}), getName: () => name, setColor: jest.fn() } : null,
  // names are unique per canvas: another canvas's layers never count
  isLayerNameTaken: (name: string) => mockImportedLayers.has(name) || mockCanvasLayers.has(name),
  resync: jest.fn(),
  setCurrentLayer: jest.fn(),
}));

const mockImportSvgString = jest.fn();

jest.mock(
  '@core/app/svgedit/operations/import/importSvgString',
  () =>
    (...args: unknown[]) =>
      mockImportSvgString(...args),
);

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

jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/helpers/color/updateLayerColor', () => jest.fn());
jest.mock('@core/helpers/color/updateLayerColorFilter', () => jest.fn());
jest.mock('@core/helpers/image-data', () => jest.fn());
jest.mock('@core/helpers/layer/layer-helper', () => ({ createLayer: jest.fn() }));
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({ getPrintingModule: jest.fn() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));

const mockComputeExportLayout = jest.fn();

jest.mock('./puzzleGeometry', () => ({
  computeExportLayout: (...args: unknown[]) => mockComputeExportLayout(...args),
  computePuzzleGeometry: jest.fn(),
}));
jest.mock('./imageLayout', () => ({ computeImagePlacement: jest.fn() }));
jest.mock('./shapes', () => ({ drawShapeClipPath: jest.fn() }));

import { exportToCanvas } from './svgExport';

const NS_SVG = 'http://www.w3.org/2000/svg';

describe('PuzzleGenerator exportToCanvas', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockImportedLayers.clear();
    mockCanvasLayers.clear();
    mockOtherCanvasLayers.clear();
  });

  it('selects the elements of every imported layer, not the layer groups, after adding the undo step', async () => {
    const created: SVGElement[] = [];

    mockImportSvgString.mockImplementation(async (_svg: string, { layerName }: { layerName: string }) => {
      const use = document.createElementNS(NS_SVG, 'use');

      mockImportedLayers.add(layerName);
      created.push(use);

      return [use];
    });
    mockComputeExportLayout.mockReturnValue({
      boardOffsetX: 20,
      hasBorder: true,
      raisedEdgesOffsetX: 0,
      totalHeight: 10,
      totalWidth: 10,
    });

    const geometry = {
      boardBasePath: 'M0 0',
      boundaryPath: 'M1 1',
      edges: { horizontalEdges: 'M2 2', verticalEdges: 'M3 3' },
      meta: { fillsBoundingBox: true },
      raisedEdgesPath: 'M4 4',
    } as any;
    const state = { border: { enabled: true, guideLines: true }, image: { enabled: false } } as any;

    await exportToCanvas(state, { id: 'rectangle' } as any, geometry);

    expect(mockImportSvgString).toHaveBeenCalledTimes(4);
    // pins the layers the export creates, bottom to top
    expect(mockImportSvgString.mock.calls.map(([, { layerName }]) => layerName)).toEqual([
      'Board Base',
      'Guide Lines',
      'Raised Edges',
      'Puzzle Pieces',
    ]);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    // the whole result is placed in view as one piece, in the import's undo step
    expect(mockPlaceNewContent).toHaveBeenCalledTimes(1);
    expect(mockPlaceNewContent).toHaveBeenCalledWith(created, mockAddCommandToHistory.mock.calls[0][0]);
    expect(mockPlaceNewContent.mock.invocationCallOrder[0]).toBeLessThan(
      mockAddCommandToHistory.mock.invocationCallOrder[0],
    );
    expect(mockSelectOnly).toHaveBeenCalledTimes(1);
    expect(mockSelectOnly).toHaveBeenCalledWith(created, true);
    expect(mockTempGroupSelectedElements).toHaveBeenCalledTimes(1);
    // cut layers only, pieces first; guide lines are engraved
    expect(mockShowCutSettingsNotice).toHaveBeenCalledWith([
      { name: 'Puzzle Pieces' },
      { name: 'Raised Edges' },
      { name: 'Board Base' },
    ]);
    expect(mockAddCommandToHistory.mock.invocationCallOrder[0]).toBeLessThan(
      mockSelectOnly.mock.invocationCallOrder[0],
    );
  });

  it('keeps the plain names when only another canvas has puzzle layers', async () => {
    mockOtherCanvasLayers.add('Puzzle Pieces');
    mockImportSvgString.mockImplementation(async (_svg: string, { layerName }: { layerName: string }) => {
      mockImportedLayers.add(layerName);

      return [document.createElementNS(NS_SVG, 'use')];
    });
    mockComputeExportLayout.mockReturnValue({ boardOffsetX: 0, hasBorder: false, totalHeight: 10, totalWidth: 10 });

    await exportToCanvas(
      { border: { enabled: false }, image: { enabled: false } } as any,
      { id: 'rectangle' } as any,
      {
        boundaryPath: 'M1 1',
        edges: { horizontalEdges: 'M2 2', verticalEdges: '' },
        meta: { fillsBoundingBox: true },
      } as any,
    );

    expect(mockImportSvgString.mock.calls.map(([, { layerName }]) => layerName)).toEqual(['Puzzle Pieces']);
  });

  it('takes the next free suffix when this canvas already has puzzle layers', async () => {
    mockCanvasLayers.add('Puzzle Pieces');
    mockImportSvgString.mockImplementation(async (_svg: string, { layerName }: { layerName: string }) => {
      mockImportedLayers.add(layerName);

      return [document.createElementNS(NS_SVG, 'use')];
    });
    mockComputeExportLayout.mockReturnValue({ boardOffsetX: 0, hasBorder: false, totalHeight: 10, totalWidth: 10 });

    await exportToCanvas(
      { border: { enabled: false }, image: { enabled: false } } as any,
      { id: 'rectangle' } as any,
      {
        boundaryPath: 'M1 1',
        edges: { horizontalEdges: 'M2 2', verticalEdges: '' },
        meta: { fillsBoundingBox: true },
      } as any,
    );

    expect(mockImportSvgString.mock.calls.map(([, { layerName }]) => layerName)).toEqual(['Puzzle Pieces 2']);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });
});
