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
