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
jest.mock('@core/app/actions/progress-caller', () => ({}));
jest.mock('@core/app/svgedit/history/history', () => ({}));
jest.mock('@core/app/svgedit/history/undoManager', () => ({}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));
jest.mock('@core/app/svgedit/operations/move', () => ({}));
jest.mock('@core/app/svgedit/selection', () => ({}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({}));
jest.mock('./utils/determineImportType', () => ({}));
jest.mock('./utils/determineTargetModule', () => ({}));
jest.mock('./utils/handleBitmapImport', () => ({}));
jest.mock('./utils/processOutputData', () => ({}));
jest.mock('./utils/uploadAndDivideSvg', () => ({}));

import i18n from '@core/helpers/i18n';

import { performSvgPreChecks } from '.';

// jsdom's Blob has no text(), so give the pre-check a minimal blob-like object
const svgBlob = (content: string) => ({ size: content.length, text: async () => content }) as unknown as Blob;
const malformedSvg = () => svgBlob('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0 L10 10"');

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

  it.each([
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
