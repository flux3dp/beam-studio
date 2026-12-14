const mockPopUp = jest.fn();
const mockPopUpError = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: unknown[]) => mockPopUp(...args),
  popUpError: (...args: unknown[]) => mockPopUpError(...args),
}));

const mockAlertConfigRead = jest.fn();
const mockAlertConfigWrite = jest.fn();

jest.mock('@core/helpers/api/alert-config', () => ({
  read: (...args: unknown[]) => mockAlertConfigRead(...args),
  write: (...args: unknown[]) => mockAlertConfigWrite(...args),
}));
jest.mock('@core/app/actions/canvas/prespray-area', () => ({}));
jest.mock('@core/app/actions/progress-caller', () => ({ popById: jest.fn() }));
jest.mock('@core/app/svgedit/history/undoManager', () => ({}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getCurrentLayerName: () => 'Existing',
  getSelectedLayers: () => ['Existing'],
  resync: jest.fn(),
  setSelectedLayers: jest.fn(),
}));
jest.mock('@core/app/svgedit/operations/move', () => ({}));
jest.mock('@core/app/svgedit/selection', () => ({}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({}));
jest.mock('@core/helpers/layer/deleteLayer', () => ({ removeDefaultLayerIfEmpty: jest.fn() }));
jest.mock('./utils/determineImportType', () => ({ determineImportType: jest.fn(async () => 'layer') }));
jest.mock('./utils/determineTargetModule', () => ({ determineTargetModule: jest.fn(async () => 15) }));
jest.mock('./utils/handleBitmapImport', () => ({ handleBitmapImport: jest.fn() }));
jest.mock('./utils/processOutputData', () => ({ processOutputData: jest.fn(async () => []) }));
jest.mock('./utils/uploadAndDivideSvg', () => ({ uploadAndDivideSvg: jest.fn() }));

import { BatchCommand, InsertElementCommand } from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';
import i18n from '@core/helpers/i18n';

import { determineImportType } from './utils/determineImportType';
import { handleBitmapImport } from './utils/handleBitmapImport';
import { processOutputData } from './utils/processOutputData';
import { uploadAndDivideSvg } from './utils/uploadAndDivideSvg';

import importSvg, { performSvgPreChecks } from '.';

// jsdom's Blob has no text(), so give the pre-check a minimal blob-like object
const svgBlob = (content: string) => ({ size: content.length, text: async () => content }) as unknown as Blob;
const malformedSvg = () => svgBlob('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0 L10 10"');

describe('pending SVG import', () => {
  const art = svgBlob('<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>');

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('does not upload when the document changes during the layering dialog', async () => {
    jest.mocked(determineImportType).mockImplementationOnce(async () => {
      notifyDocumentReplaced();

      return 'layer';
    });
    await importSvg(art);
    expect(determineImportType).toHaveBeenCalled();
    expect(uploadAndDivideSvg).not.toHaveBeenCalled();
    expect(mockPopUpError).not.toHaveBeenCalled();
  });

  it('does not insert vectors or bitmaps after the document changes during division', async () => {
    jest.mocked(uploadAndDivideSvg).mockImplementationOnce(async () => {
      notifyDocumentReplaced();

      return { bitmap: new Blob(['pixels']), Cut: art };
    });
    await importSvg(art);
    expect(uploadAndDivideSvg).toHaveBeenCalled();
    expect(processOutputData).not.toHaveBeenCalled();
    expect(handleBitmapImport).not.toHaveBeenCalled();
    expect(mockPopUpError).not.toHaveBeenCalled();
  });

  it('cleans up a staged part on the detached drawing so undoing Open cannot bring it back', async () => {
    document.body.innerHTML = '<svg id="svgcontent"><g id="original"/></svg>';

    const previous = document.getElementById('svgcontent')!;

    jest.mocked(uploadAndDivideSvg).mockResolvedValueOnce({ bitmap: new Blob(['image']), Cut: art });
    jest.mocked(processOutputData).mockImplementationOnce(async (_output, _file, options) => {
      const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

      previous.appendChild(layer);
      options.parentCmd.addSubCommand(new InsertElementCommand(layer));
      document.body.innerHTML = '<svg id="svgcontent"><g id="replacement"/></svg>';

      return [];
    });

    expect(await importSvg(art)).toBeUndefined();
    expect(previous.childElementCount).toBe(1);
    expect(previous.firstElementChild?.id).toBe('original');
    expect(document.querySelector('#svgcontent > #replacement')).not.toBeNull();
    expect(handleBitmapImport).not.toHaveBeenCalled();
    expect(layerManager.resync).not.toHaveBeenCalled();
  });

  it('rolls back only this import if a divided bitmap fails after a successful vector part', async () => {
    document.body.innerHTML = '<svg id="svgcontent"><g class="layer"><title>Existing</title></g></svg>';

    const parentCmd = new BatchCommand('Other operation');
    const content = document.getElementById('svgcontent')!;
    const existing = content.firstElementChild!;
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});

    parentCmd.addSubCommand(new InsertElementCommand(existing));
    jest.mocked(uploadAndDivideSvg).mockResolvedValueOnce({ bitmap: new Blob(['bad']), Cut: art });
    jest.mocked(processOutputData).mockImplementationOnce(async (_output, _file, options) => {
      const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

      content.appendChild(layer);
      options.parentCmd.addSubCommand(new InsertElementCommand(layer));

      return [];
    });
    jest.mocked(handleBitmapImport).mockRejectedValueOnce(new Error('decode failed'));

    try {
      expect(await importSvg(art, { parentCmd })).toBeUndefined();
      expect(mockPopUpError).toHaveBeenCalledTimes(1);
      expect(content.childElementCount).toBe(1);
      expect(content.firstElementChild).toBe(existing);
      expect(parentCmd.elements()).toEqual([existing]);
      expect(layerManager.resync).toHaveBeenCalledTimes(1);
      expect(layerManager.setSelectedLayers).toHaveBeenCalledWith(['Existing'], 'Existing');
    } finally {
      error.mockRestore();
    }
  });
});

describe('performSvgPreChecks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each([true, false])(
    'shows the parse error even when skip-svg-import-warning is %s, and stops the import',
    async (skipWarning) => {
      mockAlertConfigRead.mockReturnValue(skipWarning);

      const result = await performSvgPreChecks(malformedSvg(), i18n.lang);

      expect(result).toEqual({ proceed: false });
      expect(mockPopUpError).toHaveBeenCalledTimes(1);
      expect(mockPopUpError).toHaveBeenCalledWith({
        id: 'svg-parse-error',
        message: i18n.lang.beambox.popup.import_svg.parse_error,
      });
      expect(mockPopUp).not.toHaveBeenCalled();
      expect(mockAlertConfigWrite).not.toHaveBeenCalled();
    },
  );

  it('lets a small valid SVG through without any alert', async () => {
    mockAlertConfigRead.mockReturnValue(false);

    const result = await performSvgPreChecks(
      svgBlob('<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>'),
      i18n.lang,
    );

    expect(result.proceed).toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockPopUpError).not.toHaveBeenCalled();
  });
});

describe('By source layer placement', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const preflight = async (body: string) => {
    const text = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="36" viewBox="0 0 72 36">
      ${body}
      <g id="Ref"><path d="M40 5h10v5z" fill="blue"/></g>
    </svg>`;

    return performSvgPreChecks(svgBlob(text), i18n.lang);
  };

  it('carries the translated layer into the divider and leaves its external anchor in place', async () => {
    const result = await preflight('<g transform="translate(5 0)"><g id="A"><path d="M1 2h12v5z" fill="red"/></g></g>');
    const doc = new DOMParser().parseFromString(result.byLayer!, 'image/svg+xml');

    expect(result.normalized).toBeUndefined();
    expect(doc.getElementById('A')?.getAttribute('transform')).toBe('translate(5 0)');
    expect(doc.getElementById('A')?.parentElement?.hasAttribute('transform')).toBe(false);
    expect(doc.getElementById('Ref')?.hasAttribute('transform')).toBe(false);
    expect(doc.getElementById('Ref')?.querySelector('path')?.getAttribute('d')).toBe('M40 5h10v5z');
  });

  it('preserves transform order through nested wrappers and for each sibling', async () => {
    const result = await preflight(`<g transform="translate(5 0)"><g transform="scale(2)">
      <g id="A" transform="rotate(30)"><path d="M1 2h12v5z"/></g>
      <g id="B"><path d="M0 0h2v2z"/></g></g></g>`);
    const doc = new DOMParser().parseFromString(result.byLayer!, 'image/svg+xml');

    expect(doc.getElementById('A')?.getAttribute('transform')).toBe('translate(5 0) scale(2) rotate(30)');
    expect(doc.getElementById('B')?.getAttribute('transform')).toBe('translate(5 0) scale(2)');
  });

  it('keeps named and anonymous sibling groups in the same coordinate system', async () => {
    const result = await preflight(`<g transform="translate(-100 0)">
      <g transform="scale(2)"><circle cx="60" cy="4" r="1"/></g>
      <g id="A" transform="translate(120 0)"><path d="M0 0h2v2z"/></g></g>`);
    const doc = new DOMParser().parseFromString(result.byLayer!, 'image/svg+xml');

    expect(result.normalized).toBeUndefined();
    expect(doc.getElementById('A')?.getAttribute('transform')).toBe('translate(-100 0) translate(120 0)');
    expect(doc.querySelector('circle')?.parentElement?.getAttribute('transform')).toBe('translate(-100 0) scale(2)');
    expect(doc.getElementById('A')?.parentElement?.hasAttribute('transform')).toBe(false);
  });

  it.each([
    '<g transform="translate(5 0)"><g/><g/></g>',
    '<g transform="translate(5 0)"><g id="A"/><g><g id="B"/></g></g>',
    '<g id="parent" transform="translate(5 0)"><g id="A"/></g>',
    '<g clip-path="url(#clip)" transform="translate(5 0)"><g id="A"/></g>',
    '<g transform="translate(5 0)"><path d="M0 0h2"/><g id="A"/></g>',
    '<g transform="translate(5 0)"><g id="A"/></g><use href="#A"/>',
    '<g transform="translate(5 0)"><g id="A" style="transform:scale(2)"/></g>',
    '<style>g {transform:scale(2)}</style><g transform="translate(5 0)"><g id="A"/></g>',
  ])('keeps an ambiguous grouping intact, %s', async (body) => {
    const result = await preflight(body);

    expect(result.proceed).toBe(true);
    expect(result.byLayer).toBeUndefined();
  });
});
