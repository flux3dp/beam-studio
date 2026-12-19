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

const mockClearSelection = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: () => mockClearSelection() }));

const mockSetSelectedLayers = jest.fn();

const mockLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getCurrentLayer: () => ({ appendChildren: (elems: Element[]) => mockLayer.append(...elems) }),
  // every DXF layer already shows on the canvas being edited
  getLayerByDisplayName: (name: string) => ({ getGroup: () => mockLayer, getName: () => name }),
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

const mockChangeLayersColor = jest.fn();
const mockCreateLayer = jest.fn();
const mockIsUnused = jest.fn();

jest.mock(
  '@core/helpers/layer/changeLayersColor',
  () =>
    (...args: unknown[]) =>
      mockChangeLayersColor(...args),
);
jest.mock('@core/helpers/layer/deleteLayer', () => ({
  isUnusedImportLayer: (...args: unknown[]) => mockIsUnused(...args),
  removeDefaultLayerIfEmpty: jest.fn(),
}));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({}));
jest.mock('@core/helpers/layer/layer-helper', () => ({
  createLayer: (...args: unknown[]) => mockCreateLayer(...args),
}));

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

const mockMakeImageSymbol = jest.fn();

jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({
  makeImageSymbol: (...args: unknown[]) => mockMakeImageSymbol(...args),
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommandToHistory(...args),
}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({ getBBox: () => ({ height: 0, width: 0, x: 0, y: 0 }) }));
jest.mock('@core/app/svgedit/utils/href', () => ({ setHref: jest.fn() }));

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import i18n from '@core/helpers/i18n';
import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';
import { BatchCommand } from '@core/app/svgedit/history/history';

import importDxf from './importDxf';
import { importDxfFromText } from './importDxfFromClipboard';

const makeDxfBlob = () => new Blob(['0\nSECTION\n2\nENTITIES\n0\nLINE\n0\nENDSEC\n0\nEOF\n']);

const convertedLayer = { paths: ['<path d="M0 0L1 1"/>'], rgbCode: '#000000' };

const parsedWithUnit = (insunits?: number) => ({
  entities: [{ type: 'LINE' }],
  header: insunits === undefined ? {} : { insunits },
});

describe('test importDxf', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDxf2Svg = mockFakeDxf2Svg;
    mockMakeImageSymbol.mockResolvedValue(null);
    mockDefs.replaceChildren();
    mockLayer.replaceChildren();
    mockReadAlertConfig.mockReturnValue(true);
    mockToSVG.mockReturnValue({ bbox: { height: 10, width: 20 }, outputLayers: { Cut: convertedLayer } });
  });

  afterEach(() => jest.restoreAllMocks());

  it.each([1, 2, 4, 5, 6, undefined])(
    'hands $INSUNITS %s and the measured drawing to the unit dialog, then converts at its factor',
    async (insunits) => {
      mockParseString.mockReturnValue(parsedWithUnit(insunits));
      mockToSVG.mockReturnValueOnce({ bbox: { height: 1, width: 2 }, outputLayers: {} });
      mockShowDxfDpiSelector.mockResolvedValue({ factor: 25.4, omitCenterlines: false });

      expect(await importDxf(makeDxfBlob())).toBe('imported');
      expect(mockShowDxfDpiSelector).toHaveBeenCalledWith({ bbox: { height: 1, width: 2 }, insunits });
      expect(mockToSVG).toHaveBeenNthCalledWith(1, expect.anything(), 1);
      expect(mockToSVG).toHaveBeenNthCalledWith(2, expect.anything(), 254, false);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    ['data-lock', 'true'],
    ['display', 'none'],
    ['data-ref', '1'],
  ])('creates an editable destination for a matching layer with %s=%s', async (key, value) => {
    mockLayer.setAttribute(key, value);
    mockCreateLayer.mockReturnValueOnce({ name: 'Cut 2' });
    mockParseString.mockReturnValue(parsedWithUnit(4));
    mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });

    try {
      expect(await importDxf(makeDxfBlob())).toBe('imported');
      expect(mockCreateLayer).toHaveBeenCalledWith('Cut', expect.objectContaining({ hexCode: '#000000' }));
      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Cut 2']);
    } finally {
      mockLayer.removeAttribute(key);
    }
  });

  it.each([true, false])('uses the source color on an untouched default layer only (unused %s)', async (unused) => {
    const name = i18n.lang.beambox.right_panel.layer_panel.layer1;

    mockParseString.mockReturnValue(parsedWithUnit(4));
    mockIsUnused.mockReturnValueOnce(unused);
    mockChangeLayersColor.mockReturnValue(new BatchCommand('Color'));
    mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });
    mockToSVG.mockReturnValue({
      bbox: { height: 10, width: 20 },
      outputLayers: { [name]: { ...convertedLayer, rgbCode: '#FFFF00' } },
    });

    expect(await importDxf(makeDxfBlob())).toBe('imported');
    expect(mockSetSelectedLayers).toHaveBeenCalledWith([name]);

    if (unused) expect(mockChangeLayersColor).toHaveBeenCalledWith([name], '#FFFF00');
    else expect(mockChangeLayersColor).not.toHaveBeenCalled();

    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  it('respects source order for numeric layer names', async () => {
    const layerNames = ['Score', '12', 'Cut'];

    mockParseString.mockReturnValue(parsedWithUnit(4));
    mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });
    mockToSVG.mockReturnValue({
      bbox: { height: 10, width: 20 },
      layerNames,
      outputLayers: Object.fromEntries(layerNames.map((name) => [name, convertedLayer])),
    });

    expect(await importDxf(makeDxfBlob())).toBe('imported');
    expect(mockSetSelectedLayers).toHaveBeenCalledWith(layerNames);
  });

  it('reuses unit and text choices within one import, with no standalone history steps', async () => {
    const batch = {};
    const parentCmd = new BatchCommand('Import Files');

    mockParseString.mockReturnValue(parsedWithUnit(4));
    mockShowDxfDpiSelector.mockResolvedValue({ factor: 25.4, includeText: true, omitCenterlines: true });

    for (const file of [makeDxfBlob(), makeDxfBlob()]) {
      await expect(importDxf(file, { batch, parentCmd })).resolves.toBe('imported');
    }

    expect(mockShowDxfDpiSelector).toHaveBeenCalledTimes(1);
    expect(mockToSVG.mock.calls.filter(([, scale, include]) => scale === 254 && include)).toHaveLength(2);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(parentCmd.isEmpty()).toBe(false);
  });

  it('keeps the only label of a later drawing when the first drawing offered no text choice', async () => {
    mockParseString.mockReturnValue(parsedWithUnit(4));
    mockToSVG.mockReturnValueOnce({
      bbox: { height: 5, width: 10 },
      geometry: { height: 0, width: 0 },
      outputLayers: { Cut: convertedLayer },
      textCount: 1,
    });

    const batch = { selection: { factor: 1, omitCenterlines: false } };

    await expect(importDxf(makeDxfBlob(), { batch })).resolves.toBe('imported');
    expect(mockToSVG).toHaveBeenLastCalledWith(expect.anything(), 10, true);
    expect(mockShowDxfDpiSelector).not.toHaveBeenCalled();
  });

  it('still offers the dialog without a preview when the drawing cannot be measured', async () => {
    mockParseString.mockReturnValue(parsedWithUnit(4));
    mockToSVG.mockImplementationOnce(() => {
      throw new Error('cannot measure');
    });
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });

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
    expect(mockClearSelection).not.toHaveBeenCalled();
  });

  it.each(['document', 'canvas'])('discards a pending unit choice after the %s changes', async (kind) => {
    mockParseString.mockReturnValue(parsedWithUnit(4));
    mockShowDxfDpiSelector.mockImplementationOnce(async () => {
      if (kind === 'document') notifyDocumentReplaced();
      else useCanvasesStore.setState({ activeCanvasId: 'c-back' });

      return { factor: 1, omitCenterlines: false };
    });

    expect(await importDxf(makeDxfBlob())).toBe('cancelled');
    expect(mockLayer.childElementCount).toBe(0);
    expect(mockDefs.childElementCount).toBe(0);
    expect(mockClearSelection).not.toHaveBeenCalled();
    expect(mockSetSelectedLayers).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  it('does not finalize a pending preview against the next document', async () => {
    mockParseString.mockReturnValue(parsedWithUnit(4));
    mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });
    mockMakeImageSymbol.mockImplementationOnce(async () => {
      notifyDocumentReplaced();

      return null;
    });

    expect(await importDxf(makeDxfBlob())).toBe('cancelled');
    expect(mockSetSelectedLayers).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  it('shows the translated progress caption while converting', async () => {
    mockParseString.mockReturnValue(parsedWithUnit(4));
    mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });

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

  it.each([
    ['empty', {}],
    ['missing paths', { Art: { paths: [] } }],
    ['non-finite', { Art: { paths: ['<path d="M0 0LNaN 1"/>'] } }],
  ])('does not change history when conversion produces %s geometry', async (_, outputLayers) => {
    mockParseString.mockReturnValue(parsedWithUnit(4));
    mockToSVG.mockReturnValue({ bbox: { height: 1, width: 1 }, outputLayers });
    mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });

    expect(await importDxf(makeDxfBlob())).toBe('failed');
    expect(mockPopUpError).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  it('handles final conversion errors before adding layers', async () => {
    mockParseString.mockReturnValue(parsedWithUnit(4));
    mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });
    mockToSVG.mockReturnValueOnce({ bbox: { height: 1, width: 1 } }).mockImplementationOnce(() => {
      throw new Error('conversion failed');
    });
    jest.spyOn(console, 'error').mockImplementation(() => {});

    expect(await importDxf(makeDxfBlob())).toBe('failed');
    expect(mockPopUpError).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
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

    const header = (version: string) =>
      `0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\n${version}\n9\n$DWGCODEPAGE\n3\nANSI_950\n9\n$INSUNITS\n70\n1\n0\nENDSEC\n`;
    const layerDrawing = (prefix: string, ...layer: Array<string | Uint8Array<ArrayBuffer>>) => {
      const [before, after] = LINE_2_BY_1.replace('8\n0\n', '8\n@\n').split('@');

      return new Blob([prefix, before, ...layer, after]);
    };
    const block = '0\nBLOCK\n2\nPart\n10\n3\n20\n2\n0\nLINE\n8\n0\n10\n3\n20\n2\n11\n5\n21\n3\n0\nENDBLK\n';
    const drawing = (entities: string, blocks = block) =>
      new Blob([`0\nSECTION\n2\nBLOCKS\n${blocks}0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${entities}0\nENDSEC\n0\nEOF`]);

    it('undo and redo include the DXF source and keep unrelated definitions', async () => {
      mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });
      mockDefs.innerHTML = '<symbol id="existing"/>';
      expect(await importDxf(new Blob([LINE_2_BY_1]))).toBe('imported');
      expect(mockDefs.childElementCount).toBe(2);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);

      const batch: BatchCommand = mockAddCommandToHistory.mock.calls[0][0];
      const beforeUndo = mockDefs.innerHTML;

      expect(mockMakeImageSymbol).toHaveBeenCalledWith(mockDefs.lastElementChild, { parentCmd: batch });
      batch.unapply();
      expect(mockLayer.childElementCount).toBe(0);
      expect(mockDefs.childElementCount).toBe(1);
      expect(mockDefs.firstElementChild?.id).toBe('existing');
      batch.apply();
      expect(mockDefs.innerHTML).toBe(beforeUndo);
      expect(mockLayer.querySelectorAll('use')).toHaveLength(1);
      expect(mockClearSelection).toHaveBeenCalledTimes(1);
    });

    it('recognizes padded sections, comments, CR line endings and case-insensitive header keys', async () => {
      const text = (header('AC1027') + LINE_2_BY_1)
        .replace('ENTITIES', ' entities \n999\nAC1009')
        .replace('$INSUNITS', ' $insunits ')
        .replace('LINE', ' line  ')
        .replaceAll('\n', '\r');

      mockShowDxfDpiSelector.mockResolvedValue({ factor: 25.4, omitCenterlines: false });
      mockReadAlertConfig.mockReturnValue(false);
      expect(await importDxf(new Blob(['\uFEFF\n', text]))).toBe('imported');
      expect(mockShowDxfDpiSelector).toHaveBeenCalledWith({ bbox: { height: 1, width: 2 }, insunits: 1 });
      expect(mockPopUp).not.toHaveBeenCalled();
    });

    it('uses the declared legacy Big5 code page and preserves escaped layer names', async () => {
      const file = layerDrawing(header('AC1009'), new Uint8Array([0xb9, 0xcf]), '\\U+5C64');

      mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });
      mockReadAlertConfig.mockReturnValue(false);
      expect(await importDxf(file)).toBe('imported');
      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['圖層']);
      expect(mockPopUp).toHaveBeenCalledWith(expect.objectContaining({ id: 'skip_dxf_version_warning' }));
    });

    it.each([
      ['R2004 Big5', header('AC1018'), '繪'],
      ['R2007 UTF-8', header('AC1021'), 'ø'],
      ['UTF-8 BOM', `\uFEFF${header('AC1018')}`, 'ø'],
      ['headerless UTF-8', '', 'ø'],
    ])('resolves ambiguous bytes C3 B8 as %s', async (_, prefix, name) => {
      mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });

      expect(await importDxf(layerDrawing(prefix, new Uint8Array([0xc3, 0xb8])))).toBe('imported');
      expect(mockSetSelectedLayers).toHaveBeenCalledWith([name]);
      expect(mockDefs.querySelectorAll('path')).toHaveLength(1);
    });

    it('preserves already decoded clipboard text even with an old Big5 header', async () => {
      mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });

      expect(await importDxfFromText(header('AC1018') + LINE_2_BY_1.replace('8\n0\n', '8\nø\n'))).toBe(true);
      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['ø']);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    });

    it('retains the Windows-1252 fallback when no code page is given', async () => {
      mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });

      expect(await importDxf(layerDrawing('', new Uint8Array([0xe9])))).toBe('imported');
      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['é']);
    });

    it.each([
      ['modern UTF-8', header('AC1027'), [0xb9, 0xcf]],
      ['undecodable Big5', header('AC1018'), [0xb9]],
      ['unknown code page', header('AC1018').replace('ANSI_950', 'UNKNOWN'), [0xb9, 0xcf]],
    ])('rejects invalid bytes in %s before the unit dialog or canvas changes', async (_, prefix, bytes) => {
      jest.spyOn(console, 'error').mockImplementation(() => {});

      expect(await importDxf(layerDrawing(prefix, new Uint8Array(bytes)))).toBe('failed');
      expect(mockShowDxfDpiSelector).not.toHaveBeenCalled();
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
      expect(mockDefs.children).toHaveLength(0);
    });

    it.each(['ANSI_950', 'UNKNOWN'])('keeps valid UTF-8 if the %s decoder cannot read the file', async (page) => {
      const prefix = header('AC1018').replace('ANSI_950', page);

      mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });
      expect(await importDxf(layerDrawing(prefix, '圖'))).toBe('imported');
      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['圖']);
    });

    it.each([
      ['AC1234', ''],
      ['設計', header('AC1027')],
      ['A\uFFFDB', header('AC1027')],
    ])('reads UTF-8 layer name %s without inferring a version from it', async (name, prefix) => {
      mockReadAlertConfig.mockReturnValue(false);
      mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });
      expect(await importDxf(layerDrawing(prefix, name))).toBe('imported');
      expect(mockSetSelectedLayers).toHaveBeenCalledWith([name]);
      expect(mockPopUp).not.toHaveBeenCalled();
    });

    it('positions a rotated non-uniform block array relative to the drawing and its base point', async () => {
      const anchor = '0\nLINE\n8\nAxis\n10\n0\n20\n0\n11\n1\n21\n1\n';
      const insert = '0\nINSERT\n8\nCut\n2\npart\n10\n20\n20\n10\n41\n2\n42\n3\n50\n90\n70\n2\n71\n2\n44\n8\n45\n5\n';

      mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });
      expect(await importDxf(drawing(anchor + insert))).toBe('imported');
      expect(mockShowDxfDpiSelector).toHaveBeenCalledWith({ bbox: { height: 22, width: 20 }, insunits: undefined });
      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Axis', 'Cut']);
      expect(mockDefs.querySelectorAll('path')).toHaveLength(5);

      const paths = Array.from(mockDefs.querySelectorAll('path'), (node) => node.getAttribute('d'));

      expect(paths).toContain('M200,120 L170,80 ');
      expect(paths).toContain('M150,40 L120,0 ');
    });

    it.each([false, true])('omits only the outlying centerlines when requested (%s)', async (omitCenterlines) => {
      const extents =
        '0\nSECTION\n2\nHEADER\n9\n$EXTMIN\n10\n0\n20\n0\n30\n0\n9\n$EXTMAX\n10\n12\n20\n6\n30\n0\n0\nENDSEC\n';
      const line = (type: string, x1: number, x2: number) =>
        ['0', 'LINE', '8', 'Part', '6', type, '10', x1, '20', 1, '11', x2, '21', 2, ''].join('\n');
      const entities =
        line('CENTERX2', -100, 200) +
        line('center2', 40, -20) +
        line('CENTER', 1, 11) +
        line('Continuous', -1, 13) +
        '0\nTEXT\n1\nLabel\n';

      mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines });
      expect(await importDxf(new Blob([extents, drawing(entities)]))).toBe('imported');
      expect(mockShowDxfDpiSelector).toHaveBeenCalledWith(
        expect.objectContaining({
          bbox: { height: 1, width: 300 },
          centerlines: { bbox: { height: 1, width: 14 }, count: 2 },
        }),
      );
      expect(mockDefs.querySelectorAll('path')).toHaveLength(omitCenterlines ? 2 : 4);
      expect(mockPopUp).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('TEXT') }));
    });

    const anchor = '0\nLINE\n8\nPart\n10\n0\n20\n0\n11\n100\n21\n100\n';

    it.each([true, false])(
      'includes visible text only when selected (%s) and keeps model paths',
      async (includeText) => {
        const label = '0\nMTEXT\n8\nPart\n10\n120\n20\n40\n40\n2\n71\n1\n3\n{\\fArial;\\U+5716}\\P\n1\n<path/> & NaN\n';
        const excluded =
          '0\nATTRIB\n70\n1\n1\nHidden\n0\nVIEWPORT\n67\n1\n0\nLINE\n67\n1\n10\n0\n20\n0\n11\n900\n21\n900\n';

        mockShowDxfDpiSelector.mockResolvedValue({ factor: 2, includeText, omitCenterlines: false });
        expect(await importDxf(drawing(anchor + label + excluded))).toBe('imported');
        expect(mockShowDxfDpiSelector).toHaveBeenCalledWith(
          expect.objectContaining({
            bbox: { height: 100, width: 100 },
            excluded: 'ATTRIB × 1, LINE × 1, VIEWPORT × 1',
            text: expect.objectContaining({ count: 1 }),
          }),
        );
        expect(mockShowDxfDpiSelector.mock.calls[0][0].text.bbox.width).toBeGreaterThan(120);
        expect(mockDefs.querySelectorAll('path')).toHaveLength(1);
        expect(mockDefs.querySelectorAll('text')).toHaveLength(Number(includeText));
        expect(mockPopUp).not.toHaveBeenCalled();

        if (includeText) {
          const text = mockDefs.querySelector('text')!;

          expect(text.getAttribute('font-size')).toBe('40');
          expect(text.getAttribute('transform')).toBe('matrix(1 0 0 1 2400 1200)');
          expect(Array.from(text.querySelectorAll('tspan'), (span) => span.textContent)).toEqual([
            '圖',
            '<path/> & NaN',
          ]);
        }
      },
    );

    it('places attached values in their supplied frame and rotates only constant definitions with a block', async () => {
      const fields =
        '0\nBLOCK\n2\nLabel\n10\n1\n20\n1\n' +
        '0\nATTDEF\n2\nA\n70\n2\n10\n2\n20\n1\n40\n1\n1\nconstant\n' +
        '0\nATTDEF\n2\nB\n70\n2\n10\n3\n20\n1\n40\n1\n1\ndefault\n' +
        '0\nATTDEF\n2\nC\n70\n0\n10\n4\n20\n1\n40\n1\n1\nprompt\n0\nENDBLK\n';
      const refs =
        '0\nINSERT\n8\nPart\n2\nLabel\n66\n1\n10\n10\n20\n15\n41\n2\n42\n3\n50\n90\n' +
        '0\nATTRIB\n2\nb\n10\n30\n20\n20\n40\n2\n1\nplaced\n0\nSEQEND\n';

      mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, includeText: true, omitCenterlines: false });
      expect(await importDxf(drawing(anchor + refs, fields))).toBe('imported');

      const labels = Array.from(mockDefs.querySelectorAll('text'));

      expect(labels.map((label) => label.textContent)).toEqual(['constant', 'placed']);
      expect(labels[0].getAttribute('transform')).toBe('matrix(0 -2 3 0 100 830)');
      expect(labels[1].getAttribute('transform')).toBe('matrix(1 0 0 1 300 800)');
      expect(mockShowDxfDpiSelector.mock.calls[0][0].excluded).toBe('ATTDEF × 2');
    });

    it('imports standalone TEXT and honours its second alignment point and rotation', async () => {
      const label = '0\nTEXT\n10\n0\n20\n0\n11\n20\n21\n50\n72\n2\n40\n2\n50\n90\n1\nOK\n';

      mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, includeText: true, omitCenterlines: false });
      expect(await importDxf(drawing(label))).toBe('imported');
      expect(mockShowDxfDpiSelector.mock.calls[0][0].bbox).toBeNull();
      expect(mockShowDxfDpiSelector.mock.calls[0][0].text.bbox.width).toBeCloseTo(2);
      expect(mockDefs.querySelector('text')!.textContent).toBe('OK');
      expect(mockDefs.querySelector('path')).toBeNull();
    });

    it('applies array offsets and enclosing transforms to attached labels on a named layer', async () => {
      const blocks =
        '0\nBLOCK\n2\nEmpty\n0\nENDBLK\n0\nBLOCK\n2\nNested\n' +
        '0\nINSERT\n2\nEmpty\n66\n1\n10\n4\n20\n6\n50\n90\n70\n2\n44\n5\n' +
        '0\nATTRIB\n8\nLabels\n2\nA\n10\n4\n20\n6\n40\n1\n1\nA\n0\nSEQEND\n0\nENDBLK\n';

      mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, includeText: true, omitCenterlines: false });
      expect(await importDxf(drawing(anchor + '0\nINSERT\n8\nPart\n2\nNested\n10\n10\n20\n20\n', blocks))).toBe(
        'imported',
      );
      expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Part', 'Labels']);
      expect(Array.from(mockDefs.querySelectorAll('text'), (label) => label.getAttribute('transform'))).toEqual([
        'matrix(1 0 0 1 140 740)',
        'matrix(1 0 0 1 140 690)',
      ]);
    });

    it('keeps hidden layers, invisible inserts and paper space out of model bounds and counts', async () => {
      const tables =
        '0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n0\nLAYER\n2\nOff\n62\n-3\n0\nLAYER\n2\nFrozen\n70\n1\n0\nENDTAB\n0\nENDSEC\n';
      const label = '10\n400\n20\n200\n40\n1\n1\nignore\n';
      const hidden =
        '0\nTEXT\n8\noff\n' +
        label +
        '0\nTEXT\n8\nFrozen\n' +
        label +
        '0\nMTEXT\n410\nSheet1\n' +
        label +
        '0\nINSERT\n2\nPart\n60\n1\n66\n1\n0\nATTRIB\n' +
        label +
        '0\nSEQEND\n';

      mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });
      expect(await importDxf(new Blob([tables, drawing(anchor + hidden)]))).toBe('imported');
      expect(mockShowDxfDpiSelector.mock.calls[0][0]).toMatchObject({
        bbox: { height: 100, width: 100 },
        excluded: 'ATTRIB × 1, INSERT × 1, MTEXT × 1, TEXT × 2',
        text: undefined,
      });
      expect(mockDefs.querySelectorAll('path')).toHaveLength(1);
      expect(mockDefs.querySelectorAll('text')).toHaveLength(0);
      expect(mockPopUp).not.toHaveBeenCalled();
    });

    it('reports omitted objects per referenced instance, excluding unused blocks and paper layouts', async () => {
      const blocks = '0\nBLOCK\n2\nUsed\n0\nHATCH\n0\nENDBLK\n0\nBLOCK\n2\nOther\n0\nSOLID\n0\nENDBLK\n';
      const objects = '0\nINSERT\n2\nUsed\n70\n3\n44\n4\n0\nVIEWPORT\n67\n1\n0\nPOINT\n';

      expect(await importDxf(drawing(objects, blocks))).toBe('failed');
      expect(mockPopUpError).toHaveBeenCalledWith({ message: expect.stringContaining('HATCH × 3, POINT × 1') });
      expect(mockPopUpError.mock.calls[0][0].message).toContain('VIEWPORT × 1');
      expect(mockPopUpError.mock.calls[0][0].message).not.toContain('SOLID');
      expect(mockShowDxfDpiSelector).not.toHaveBeenCalled();
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });

    it('keeps custom DXF type names literal in the unit dialog and both HTML alert paths', async () => {
      const names = '0\nA&B\n0\nC&D\n67\n1\n';

      expect(await importDxf(drawing(names))).toBe('failed');
      expect(mockPopUpError.mock.calls[0][0].message).toContain('A&amp;B × 1');
      expect(mockPopUpError.mock.calls[0][0].message).toContain('C&amp;D × 1');

      mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });
      expect(await importDxf(drawing(anchor + names))).toBe('imported');
      expect(mockShowDxfDpiSelector.mock.calls[0][0].excluded).toBe('C&D × 1');
      expect(mockPopUp).toHaveBeenCalledWith(
        expect.objectContaining({ message: expect.stringContaining('A&amp;B × 1') }),
      );
    });

    it('reports unsupported geometry while importing the other entities', async () => {
      mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });

      const mixed = LINE_2_BY_1.replace('0\nENDSEC', '0\nTEXT\n1\nHello\n0\nHATCH\n0\nHATCH\n0\nENDSEC');

      expect(await importDxf(new Blob([mixed]))).toBe('imported');
      expect(mockPopUp).toHaveBeenCalledWith(
        expect.objectContaining({ message: expect.stringContaining('HATCH × 2, TEXT × 1') }),
      );
      expect(mockDefs.querySelectorAll('path')).toHaveLength(1);
    });

    it.each([
      ['binary', new Blob(['AutoCAD Binary DXF\r\n\x1A\x00'])],
      ['text without placement', drawing('0\nTEXT\n1\nHello\n')],
      ['missing block', drawing('0\nINSERT\n2\nmissing\n')],
      ['circular insert', drawing('0\nINSERT\n2\nPart\n', '0\nBLOCK\n2\nPart\n0\nINSERT\n2\nPart\n0\nENDBLK\n')],
      ['oversized array', drawing('0\nINSERT\n2\nPart\n70\n99999\n71\n99999\n')],
      ['invalid point', new Blob([LINE_2_BY_1.replace('11\n2', '11\nxyz')])],
    ])('rejects %s before committing artwork', async (_, file) => {
      mockShowDxfDpiSelector.mockResolvedValue({ factor: 1, omitCenterlines: false });
      jest.spyOn(console, 'error').mockImplementation(() => {});
      expect(await importDxf(file)).toBe('failed');
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
      expect(mockPopUpError).toHaveBeenCalledTimes(1);
      expect(mockDefs.children).toHaveLength(0);
    });

    it.each([
      ['mm', 1],
      ['cm', 10],
      ['m', 1000],
      ['in', 25.4],
      ['ft', 304.8],
      ['custom 2.5', 2.5],
    ])('imports a 2 x 1 drawing in %s at 2 x 1 times the unit, in millimetres', async (_, factor) => {
      mockShowDxfDpiSelector.mockResolvedValue({ factor, omitCenterlines: false });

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
