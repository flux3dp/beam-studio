const mockPopUp = jest.fn();
const mockPopById = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popById: (...args: unknown[]) => mockPopById(...args),
  popUp: (...args: unknown[]) => mockPopUp(...args),
}));

const mockShowDxfDpiSelector = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showDxfDpiSelector: (...args: unknown[]) => mockShowDxfDpiSelector(...args),
}));

const mockOpenNonstopProgress = jest.fn();
const mockProgressPopById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: (...args: unknown[]) => mockOpenNonstopProgress(...args),
  popById: (...args: unknown[]) => mockProgressPopById(...args),
}));

jest.mock('@core/app/svgedit/history/history', () => ({ InsertElementCommand: jest.fn() }));
jest.mock('@core/app/svgedit/history/HistoryCommandFactory', () => ({
  createBatchCommand: () => ({ addSubCommand: jest.fn() }),
}));

const mockSetSelectedLayers = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  setSelectedLayers: (...args: unknown[]) => mockSetSelectedLayers(...args),
}));
jest.mock('@core/app/svgedit/utils/findDef', () => jest.fn());
jest.mock('@core/app/svgedit/workarea', () => ({ height: 3000, width: 3000 }));

const mockReadAlertConfig = jest.fn();

jest.mock('@core/helpers/api/alert-config', () => ({
  read: (...args: unknown[]) => mockReadAlertConfig(...args),
  write: jest.fn(),
}));
jest.mock('@core/helpers/layer/deleteLayer', () => ({ removeDefaultLayerIfEmpty: jest.fn() }));
jest.mock('@core/helpers/layer/layer-helper', () => ({ createLayer: jest.fn() }));

const mockParseString = jest.fn();
const mockToSVG = jest.fn();

jest.mock('@core/helpers/requirejs-helper', () => async () => ({
  parseString: (...args: unknown[]) => mockParseString(...args),
  toSVG: (...args: unknown[]) => mockToSVG(...args),
}));
jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({ makeImageSymbol: jest.fn() }));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommandToHistory(...args),
}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({ getBBox: jest.fn() }));
jest.mock('@core/app/svgedit/utils/href', () => ({ setHref: jest.fn() }));

import importDxf from './importDxf';

const makeDxfBlob = () => new Blob(['0\nSECTION\n2\nENTITIES\n0\nLINE\n0\nENDSEC\n0\nEOF\n']);

const parsedWithUnit = (insunits?: number) => ({
  entities: [{ type: 'LINE' }],
  header: insunits === undefined ? {} : { insunits },
});

describe('test importDxf', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockReadAlertConfig.mockReturnValue(true);
    mockToSVG.mockReturnValue({ bbox: { height: 10, width: 20 }, outputLayers: {} });
  });

  it.each([
    [1, 25.4],
    [2, 304.8],
    [4, 1],
    [5, 10],
    [6, 1000],
    [undefined, 1],
  ])('offers the millimetres per drawing unit of $INSUNITS %s as the default', async (insunits, expected) => {
    mockParseString.mockReturnValue(parsedWithUnit(insunits));
    mockShowDxfDpiSelector.mockResolvedValue(expected);

    expect(await importDxf(makeDxfBlob())).toBe(true);
    expect(mockShowDxfDpiSelector).toHaveBeenCalledWith(expected);
    expect(mockToSVG).toHaveBeenCalledWith(expect.anything(), expected * 10);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  it('adds nothing when the unit dialog is cancelled', async () => {
    mockParseString.mockReturnValue(parsedWithUnit(4));
    mockShowDxfDpiSelector.mockResolvedValue(null);

    expect(await importDxf(makeDxfBlob())).toBe(false);
    expect(mockToSVG).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });
});
