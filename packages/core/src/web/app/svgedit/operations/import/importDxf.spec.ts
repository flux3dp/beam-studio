const mockPopUp = jest.fn();
const mockPopUpError = jest.fn();
const mockPopById = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popById: (...args: unknown[]) => mockPopById(...args),
  popUp: (...args: unknown[]) => mockPopUp(...args),
  popUpError: (...args: unknown[]) => mockPopUpError(...args),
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

const mockLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getCurrentLayer: () => ({ appendChildren: (elems: Element[]) => mockLayer.append(...elems) }),
  // every DXF layer already shows on the canvas being edited
  getLayerByDisplayName: (name: string) => ({ getName: () => name }),
  setCurrentLayer: () => true,
  setSelectedLayers: (...args: unknown[]) => mockSetSelectedLayers(...args),
}));

const mockDefs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');

jest.mock('@core/app/svgedit/utils/findDef', () => () => mockDefs);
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
const mockFakeDxf2Svg = {
  parseString: (...args: unknown[]) => mockParseString(...args),
  toSVG: (...args: unknown[]) => mockToSVG(...args),
};
let mockDxf2Svg: unknown = mockFakeDxf2Svg;

jest.mock('@core/helpers/requirejs-helper', () => async () => mockDxf2Svg);
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (globalSVG: unknown) => void) => {
    let id = 0;

    callback({ Canvas: { getNextId: () => `svg_${(id += 1)}`, updateElementColor: jest.fn() } });
  },
}));
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({ makeImageSymbol: async () => null }));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommandToHistory(...args),
}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({ getBBox: () => ({ height: 0, width: 0, x: 0, y: 0 }) }));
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
    mockDxf2Svg = mockFakeDxf2Svg;
    mockReadAlertConfig.mockReturnValue(true);
    mockToSVG.mockReturnValue({ bbox: { height: 10, width: 20 }, outputLayers: {} });
  });

  it.each([1, 2, 4, 5, 6, undefined])(
    'hands $INSUNITS %s and the measured drawing to the unit dialog, then converts at its factor',
    async (insunits) => {
      mockParseString.mockReturnValue(parsedWithUnit(insunits));
      mockToSVG.mockReturnValueOnce({ bbox: { height: 1, width: 2 }, outputLayers: {} });
      mockShowDxfDpiSelector.mockResolvedValue(25.4);

      expect(await importDxf(makeDxfBlob())).toBe('imported');
      expect(mockShowDxfDpiSelector).toHaveBeenCalledWith({ bbox: { height: 1, width: 2 }, insunits });
      expect(mockToSVG).toHaveBeenNthCalledWith(1, expect.anything(), 1);
      expect(mockToSVG).toHaveBeenNthCalledWith(2, expect.anything(), 254);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    },
  );

  it('still offers the dialog without a preview when the drawing cannot be measured', async () => {
    mockParseString.mockReturnValue(parsedWithUnit(4));
    mockToSVG.mockImplementationOnce(() => {
      throw new Error('cannot measure');
    });
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockShowDxfDpiSelector.mockResolvedValue(1);

    expect(await importDxf(makeDxfBlob())).toBe('imported');
    expect(mockShowDxfDpiSelector).toHaveBeenCalledWith({ bbox: null, insunits: 4 });
  });

  it('adds nothing when the unit dialog is cancelled', async () => {
    mockParseString.mockReturnValue(parsedWithUnit(4));
    mockShowDxfDpiSelector.mockResolvedValue(null);

    expect(await importDxf(makeDxfBlob())).toBe('cancelled');
    // only the measurement for the preview, no conversion
    expect(mockToSVG).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(mockPopUpError).not.toHaveBeenCalled();
  });

  it('shows the translated progress caption while converting', async () => {
    mockParseString.mockReturnValue(parsedWithUnit(4));
    mockShowDxfDpiSelector.mockResolvedValue(1);

    await importDxf(makeDxfBlob());

    expect(mockOpenNonstopProgress).toHaveBeenCalledWith({
      caption: 'Loading image, please wait...',
      id: 'loading_image',
    });
  });

  it.each([
    ['cannot be parsed', () => null, 'Couldn’t read this DXF file.'],
    [
      'makes the parser throw',
      () => {
        throw new Error('broken');
      },
      'Couldn’t read this DXF file.',
    ],
    ['has no entities', () => ({ entities: [], header: {} }), 'This DXF file contains no artwork to import.'],
  ])('shows a translated error when the file %s', async (_, parse, message) => {
    mockParseString.mockImplementation(parse);
    jest.spyOn(console, 'error').mockImplementation(() => {});

    expect(await importDxf(makeDxfBlob())).toBe('failed');
    expect(mockPopUpError).toHaveBeenCalledWith({ message });
    expect(mockShowDxfDpiSelector).not.toHaveBeenCalled();
  });

  it('stays quiet about a failure when silent', async () => {
    mockParseString.mockReturnValue(null);

    expect(await importDxf(makeDxfBlob(), { silent: true })).toBe('failed');
    expect(mockPopUpError).not.toHaveBeenCalled();
  });

  describe('imported size for each unit the dialog offers (real DXF converter)', () => {
    // a 2 x 1 drawing-unit line from (0, 0) to (2, 1), with no unit header
    const LINE_2_BY_1 = [
      '0',
      'SECTION',
      '2',
      'ENTITIES',
      '0',
      'LINE',
      '8',
      '0',
      '10',
      '0',
      '20',
      '0',
      '30',
      '0',
      '11',
      '2',
      '21',
      '1',
      '31',
      '0',
      '0',
      'ENDSEC',
      '0',
      'EOF',
      '',
    ].join('\n');

    beforeEach(() => {
      mockDxf2Svg = require('../../../../../../public/js/lib/dxf2svg.js');
      mockDefs.innerHTML = '';
      mockLayer.innerHTML = '';
      // the converter logs a missing layer table for this minimal file
      jest.spyOn(console, 'log').mockImplementation(() => {});
    });

    it.each([
      ['mm', 1],
      ['cm', 10],
      ['m', 1000],
      ['in', 25.4],
      ['ft', 304.8],
      ['custom 2.5', 2.5],
    ])('imports a 2 x 1 drawing in %s at 2 x 1 times the unit, in millimetres', async (_, factor) => {
      mockShowDxfDpiSelector.mockResolvedValue(factor);

      expect(await importDxf(new Blob([LINE_2_BY_1]))).toBe('imported');
      expect(mockShowDxfDpiSelector).toHaveBeenCalledWith({ bbox: { height: 1, width: 2 }, insunits: undefined });

      // canvas units are 0.1 mm: the line spans 2 x factor mm by 1 x factor mm
      const d = mockDefs.querySelector('symbol path')!.getAttribute('d')!;
      const [x0, y0, x1, y1] = d.match(/-?[\d.]+/g)!.map(Number);

      expect(Math.abs(x1 - x0) / 10).toBeCloseTo(2 * factor, 6);
      expect(Math.abs(y1 - y0) / 10).toBeCloseTo(factor, 6);
      expect(mockLayer.querySelectorAll('use')).toHaveLength(1);
    });
  });
});
