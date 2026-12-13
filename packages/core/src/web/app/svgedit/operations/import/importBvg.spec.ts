const mockPopUp = jest.fn();
const mockGetRevision = jest.fn();
const mockRollback = jest.fn();
const mockRender = jest.fn();
const mockClearStl = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));
jest.mock('@core/app/actions/beambox/font-funcs', () => ({ registerDocumentLocalFontFaces: jest.fn() }));
jest.mock('@core/app/actions/canvas/prespray-area', () => ({ togglePresprayArea: jest.fn() }));
jest.mock('@core/app/actions/canvas/rotary-axis', () => ({ toggleDisplay: jest.fn() }));
jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: class {
    addSubCommand = jest.fn();
    isEmpty = () => !this.addSubCommand.mock.calls.length;
    unapply = () => mockRollback();
  },
  InsertElementCommand: class {},
  RemoveElementCommand: class {},
}));
jest.mock('@core/app/svgedit/operations/changeWorkarea', () => jest.fn());
jest.mock('@core/app/svgedit/operations/import/innerEngravingGate', () => ({
  resolveInnerEngravingForFile: async () => ({ innerEngraving: false, workarea: null }),
}));
jest.mock('@core/app/svgedit/stl/downgrade', () => ({ downgradeInnerEngravingElements: jest.fn() }));
jest.mock('@core/app/svgedit/workarea', () => ({ model: 'fbm2' }));
jest.mock('@core/helpers/fonts/googleFontService', () => ({ loadContextGoogleFonts: jest.fn() }));
jest.mock('@core/helpers/layer-module/change-module', () => ({ changeLayersModule: jest.fn() }));

const mockHasModuleLayer = jest.fn();

jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({
  getDefaultModule: () => 1,
  getLayersByModule: () => [],
  hasModuleLayer: (...args: unknown[]) => mockHasModuleLayer(...args),
}));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  isPromarkUV: () => false,
  postPresetChange: jest.fn(),
  toggleModuleAfterWorkareaChange: jest.fn(),
  writeDataLayer: jest.fn(),
}));

const mockChangeMultipleDocumentStoreValues = jest.fn();

jest.mock('@core/app/stores/documentStore', () => ({
  changeMultipleDocumentStoreValues: (...args: unknown[]) => mockChangeMultipleDocumentStoreValues(...args),
  useDocumentStore: { getState: () => ({ workarea: 'fbm2' }) },
}));
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({ reRenderAllImageSymbols: () => mockRender() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (svg: unknown) => void) =>
    callback({ Edit: { utilities: { moveDefsOutfromSvgContent: () => {} } } }),
}));
jest.mock('@core/app/stores/stlStore', () => ({ useStlStore: { getState: () => ({ clear: () => mockClearStl() }) } }));
jest.mock('@core/app/svgedit/utils/findDef', () => () => {
  const parent = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');

  parent.appendChild(defs);

  return defs;
});
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ getInnerEngravingCustomizedDimension: jest.fn() }));
jest.mock('@core/helpers/addOn/innerEngravingMaterial', () => ({
  MATERIAL_ATTRIBUTE: 'data-material',
  parseMaterial: jest.fn(),
}));
jest.mock('@core/helpers/exclusiveModes', () => ({ applyExclusiveModePatch: jest.fn() }));
jest.mock('@core/helpers/regulateEngraveDpi', () => ({ regulateEngraveDpiOption: jest.fn() }));

const mockHandleHistoryActionOptions = jest.fn();

jest.mock('../../history/utils/handleHistoryActionOptions', () => ({
  handleHistoryActionOptions: (...args: unknown[]) => mockHandleHistoryActionOptions(...args),
}));
jest.mock('../../layer/layerManager', () => ({ resync: jest.fn(), setSelectedLayers: jest.fn() }));
jest.mock('../../selection', () => ({ clearSelection: jest.fn() }));

const mockSetSvgContent = jest.fn();

jest.mock(
  './setSvgContent',
  () =>
    (...args: unknown[]) =>
      mockSetSvgContent(...args),
);

const mockSetHasUnsavedChanges = jest.fn();

jest.mock('@core/app/svgedit/currentFileManager', () => ({
  getRevision: () => mockGetRevision(),
  setHasUnsavedChanges: (...args: unknown[]) => mockSetHasUnsavedChanges(...args),
}));

import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { isCapturePaused } from '@core/helpers/browserCopies/signals';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import importBvg, { importBvgString } from './importBvg';

describe('importBvg result', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSetSvgContent.mockImplementation(() => {
      // the scene reader runs with web draft capture paused
      expect(isCapturePaused()).toBe(true);

      return null;
    });
  });

  it('resolves false, leaving the canvas as it was, when the SVG cannot be loaded', async () => {
    await expect(importBvgString('<svg>')).resolves.toBe(false);

    expect(mockPopUp).toHaveBeenCalledWith(expect.objectContaining({ id: 'load SVG fail' }));
    expect(mockSetSvgContent).not.toHaveBeenCalled();
    expect(isCapturePaused()).toBe(false);
  });

  it('passes the result of a .bvg open on', async () => {
    await expect(importBvg(new Blob(['<svg>']))).resolves.toBe(false);

    expect(mockSetHasUnsavedChanges).not.toHaveBeenCalled();
  });
});

describe('importBvg module add-ons', () => {
  // part of a larger load (a .beam file), so the scene is not laid out again here
  const parentCmd = {} as unknown as IBatchCommand;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSetSvgContent.mockReturnValue({ isEmpty: () => true });
    mockChangeMultipleDocumentStoreValues.mockReturnValue({});
  });

  const opened = () => {
    const [batchCmd] = mockHandleHistoryActionOptions.mock.calls[0];

    // the document values read from the file are written first, in a call of their own
    const moduleCalls = mockChangeMultipleDocumentStoreValues.mock.calls.filter(([payload]) => 'enable-4c' in payload);

    return { batchCmd, moduleCalls };
  };

  // undoing the load gives the previous document its modules back, and with them beamo II's printing band
  it('turns printing on for a file with printing layers as part of the load', async () => {
    const scene = `<svg><g class="layer" data-module="${LayerModule.PRINTER_4C}"/></svg>`;

    await expect(importBvgString(scene, { parentCmd })).resolves.toBe(true);

    const { batchCmd, moduleCalls } = opened();

    expect(moduleCalls).toEqual([[{ 'enable-4c': true, 'enable-1064': false }, { parentCmd: batchCmd }]]);
  });

  it('turns the 1064 laser on, and printing off, for a file with 1064 layers as part of the load', async () => {
    mockHasModuleLayer.mockImplementation(([module]: unknown[]) => module === LayerModule.LASER_1064);

    await expect(importBvgString('<svg></svg>', { parentCmd })).resolves.toBe(true);

    const { batchCmd, moduleCalls } = opened();

    expect(moduleCalls).toEqual([[{ 'enable-4c': false, 'enable-1064': true }, { parentCmd: batchCmd }]]);
  });

  it("leaves the document's modules as they are for a laser-only file", async () => {
    mockHasModuleLayer.mockReturnValue(false);

    await expect(importBvgString('<svg></svg>', { parentCmd })).resolves.toBe(true);
    expect(opened().moduleCalls).toEqual([]);
  });
});

describe('BVG replacement transaction', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetRevision.mockReturnValue(1);
    mockChangeMultipleDocumentStoreValues.mockReturnValue({});
    mockSetSvgContent.mockReturnValue({ isEmpty: () => false });
    mockHasModuleLayer.mockReturnValue(false);
  });

  it('does not replace the scene if there was an edit during FileReader', async () => {
    const reading = importBvg(new Blob(['<svg/>']));

    mockGetRevision.mockReturnValue(2);

    await expect(reading).resolves.toBe(false);
    expect(mockSetSvgContent).not.toHaveBeenCalled();
    expect(mockClearStl).not.toHaveBeenCalled();
    expect(mockSetHasUnsavedChanges).not.toHaveBeenCalled();
  });

  it('waits for workarea confirmation before swapping SVG and rejects a superseded load', async () => {
    const scene = `<svg><g class="layer" data-module="${LayerModule.PRINTER}"/></svg>`;

    const captureWhileAsking: boolean[] = [];

    mockPopUp.mockImplementationOnce(({ onYes }) => {
      captureWhileAsking.push(isCapturePaused());
      mockGetRevision.mockReturnValue(2);
      onYes();
    });

    await expect(importBvgString(scene)).resolves.toBe(false);
    expect(captureWhileAsking).toEqual([false]);
    expect(mockSetSvgContent).not.toHaveBeenCalled();
    expect(mockHandleHistoryActionOptions).not.toHaveBeenCalled();
  });

  it('unapplies the whole pending batch and retains meshes if symbol rendering fails', async () => {
    mockRender.mockRejectedValueOnce(new Error('Invalid symbol'));

    await expect(importBvgString('<svg/>', { parentCmd: {} as IBatchCommand })).resolves.toBe(false);
    expect(mockRollback).toHaveBeenCalledTimes(1);
    expect(mockClearStl).not.toHaveBeenCalled();
    expect(mockHandleHistoryActionOptions).not.toHaveBeenCalled();
    expect(isCapturePaused()).toBe(false);
  });
});
