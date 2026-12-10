const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));
jest.mock('@core/app/actions/beambox/font-funcs', () => ({ registerDocumentLocalFontFaces: jest.fn() }));
jest.mock('@core/app/actions/canvas/prespray-area', () => ({ togglePresprayArea: jest.fn() }));
jest.mock('@core/app/actions/canvas/rotary-axis', () => ({ toggleDisplay: jest.fn() }));
jest.mock('@core/app/svgedit/history/history', () => ({ BatchCommand: class {} }));
jest.mock('@core/app/svgedit/operations/changeWorkarea', () => jest.fn());
jest.mock('@core/app/svgedit/operations/import/innerEngravingGate', () => ({
  resolveInnerEngravingForFile: jest.fn(),
}));
jest.mock('@core/app/svgedit/stl/downgrade', () => ({ downgradeInnerEngravingElements: jest.fn() }));
jest.mock('@core/app/svgedit/workarea', () => ({ model: 'fbm1' }));
jest.mock('@core/helpers/fonts/googleFontService', () => ({ loadContextGoogleFonts: jest.fn() }));
jest.mock('@core/helpers/layer-module/change-module', () => ({ changeLayersModule: jest.fn() }));
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({}));
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({ reRenderAllImageSymbols: jest.fn() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));
jest.mock('@core/app/stores/stlStore', () => ({ useStlStore: { getState: () => ({ clear: jest.fn() }) } }));
jest.mock('@core/app/svgedit/utils/findDef', () => jest.fn());
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ getInnerEngravingCustomizedDimension: jest.fn() }));
jest.mock('@core/helpers/addOn/innerEngravingMaterial', () => ({
  MATERIAL_ATTRIBUTE: 'data-material',
  parseMaterial: jest.fn(),
}));
jest.mock('@core/helpers/exclusiveModes', () => ({ applyExclusiveModePatch: jest.fn() }));
jest.mock('@core/helpers/regulateEngraveDpi', () => ({ regulateEngraveDpiOption: jest.fn() }));
jest.mock('../../history/utils/handleHistoryActionOptions', () => ({ handleHistoryActionOptions: jest.fn() }));
jest.mock('../../layer/layerManager', () => ({}));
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
  setHasUnsavedChanges: (...args: unknown[]) => mockSetHasUnsavedChanges(...args),
}));

import { isCapturePaused } from '@core/helpers/browserCopies/signals';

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
    expect(mockSetSvgContent).toHaveBeenCalledTimes(1);
    expect(isCapturePaused()).toBe(false);
  });

  it('passes the result of a .bvg open on', async () => {
    await expect(importBvg(new Blob(['<svg>']))).resolves.toBe(false);

    expect(mockSetHasUnsavedChanges).toHaveBeenCalledWith(false);
  });
});
