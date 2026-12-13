const mockPopUp = jest.fn();
const mockPopUpError = jest.fn();
const mockGetCameraCanvasUrl = jest.fn();
const mockOpenNonstopProgress = jest.fn();
const mockPopById = jest.fn();
const mockShowAutoFitPanel = jest.fn();
const mockFindSimilarContours = jest.fn();

let mockIsFullWorkareaDrawn = true;

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
  popUpError: (...args: any[]) => mockPopUpError(...args),
}));

jest.mock('@core/app/actions/beambox/preview-mode-background-drawer', () => ({
  getCameraCanvasUrl: (...args: any[]) => mockGetCameraCanvasUrl(...args),
  get isFullWorkareaDrawn() {
    return mockIsFullWorkareaDrawn;
  },
}));

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: (...args: any[]) => mockOpenNonstopProgress(...args),
  popById: (...args: any[]) => mockPopById(...args),
}));

jest.mock('@core/app/components/dialogs/autoFit', () => ({
  showAutoFitPanel: (...args: any[]) => mockShowAutoFitPanel(...args),
}));

jest.mock('./findSimilarContours', () => ({
  findSimilarContours: (...args: any[]) => mockFindSimilarContours(...args),
}));

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getActiveCanvasId: () => 'front',
  getCurrentLayerElement: () => document.getElementById('layer'),
}));
jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: () => mockSelected,
}));

import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';
import i18n from '@core/helpers/i18n';

import { dataCache, setDataCache } from './dataCache';

import autoFit from './autoFit';

const elem = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
const mockSelected = [elem];

beforeEach(() => {
  document.body.innerHTML = '<svg id="svgcontent"><g class="layer" id="layer"/></svg>';
  document.getElementById('layer')!.append(elem);
});
afterEach(() => {
  document.body.replaceChildren();
  jest.restoreAllMocks();
});

const url = 'blob:preview-url';

const makeContour = (): any => [{ angle: 0, bbox: [0, 0, 1, 1], center: [0, 0], contour: [[0, 0]] }];

describe('autoFit', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsFullWorkareaDrawn = true;
    setDataCache({ url: '' });
    mockGetCameraCanvasUrl.mockResolvedValue(url);
    jest
      .mocked(fetch)
      .mockResolvedValue(Object.assign(new Response(), { blob: jest.fn().mockResolvedValue('blob-data') }));
  });

  test('alerts to preview first when no camera background url', async () => {
    mockGetCameraCanvasUrl.mockResolvedValueOnce('');

    await autoFit(elem);

    expect(mockPopUp).toHaveBeenCalledWith({ message: i18n.lang.auto_fit.preview_first });
    expect(mockOpenNonstopProgress).not.toHaveBeenCalled();
    expect(mockShowAutoFitPanel).not.toHaveBeenCalled();
  });

  test('handles camera mask rejection before progress is shown', async () => {
    mockGetCameraCanvasUrl.mockRejectedValueOnce(new Error('bad mask'));
    await autoFit(elem);

    expect(mockPopUpError).toHaveBeenCalledTimes(1);
    expect(mockOpenNonstopProgress).not.toHaveBeenCalled();
    expect(mockPopById).not.toHaveBeenCalled();
    expect(mockShowAutoFitPanel).not.toHaveBeenCalled();
  });

  test('fetches contours and shows panel on success', async () => {
    const data = [makeContour(), makeContour()];

    mockFindSimilarContours.mockResolvedValueOnce(data);

    await autoFit(elem);

    expect(mockOpenNonstopProgress).toHaveBeenCalledWith({ id: 'auto-fit', message: expect.any(String) });
    expect(mockFindSimilarContours).toHaveBeenCalledWith('blob-data', { isSplicingImg: false });
    expect(mockShowAutoFitPanel).toHaveBeenCalledWith(elem, url, data, false);
    // progress is always closed in finally
    expect(mockPopById).toHaveBeenCalledWith('auto-fit');
  });

  test('passes isSplicingImg=true when workarea is not fully drawn', async () => {
    mockIsFullWorkareaDrawn = false;
    mockFindSimilarContours.mockResolvedValueOnce([makeContour()]);

    await autoFit(elem);

    expect(mockFindSimilarContours).toHaveBeenCalledWith('blob-data', { isSplicingImg: true });
    expect(mockShowAutoFitPanel).toHaveBeenCalledWith(elem, url, [makeContour()], true);
  });

  test('caches contour data and reuses it on subsequent calls with same url', async () => {
    const data = [makeContour()];

    mockFindSimilarContours.mockResolvedValueOnce(data);

    await autoFit(elem);

    expect(dataCache.url).toBe(url);
    expect(dataCache.data).toBe(data);
    expect(mockFindSimilarContours).toHaveBeenCalledTimes(1);

    // second call should hit cache, not re-fetch contours
    await autoFit(elem);

    expect(mockFindSimilarContours).toHaveBeenCalledTimes(1);
    expect(mockShowAutoFitPanel).toHaveBeenCalledTimes(2);
    expect(mockShowAutoFitPanel).toHaveBeenLastCalledWith(elem, url, data, false);
  });

  test('re-fetches when url changes', async () => {
    setDataCache({ data: [makeContour()], url: 'blob:stale-url' });
    mockFindSimilarContours.mockResolvedValueOnce([makeContour()]);

    await autoFit(elem);

    expect(mockFindSimilarContours).toHaveBeenCalledTimes(1);
    expect(dataCache.url).toBe(url);
  });

  test('alerts when no contours found and does not show panel', async () => {
    mockFindSimilarContours.mockResolvedValueOnce([]);

    await autoFit(elem);

    expect(mockPopUp).toHaveBeenCalledWith({ message: i18n.lang.auto_fit.failed_to_find_contour });
    expect(mockShowAutoFitPanel).not.toHaveBeenCalled();
    expect(mockPopById).toHaveBeenCalledWith('auto-fit');
  });

  test('never sends an error response for contour detection', async () => {
    jest.mocked(fetch).mockResolvedValueOnce(new Response('No image', { status: 404 }));
    await autoFit(elem);

    expect(mockPopUpError).toHaveBeenCalledTimes(1);
    expect(mockPopById).toHaveBeenCalledWith('auto-fit');
    expect(mockFindSimilarContours).not.toHaveBeenCalled();
    expect(mockShowAutoFitPanel).not.toHaveBeenCalled();
  });

  test('pops up error and still closes progress when fetch throws', async () => {
    const error = new Error('boom');

    jest.mocked(fetch).mockRejectedValueOnce(error);
    jest.spyOn(console, 'error').mockImplementation(() => {});

    await autoFit(elem);

    expect(mockPopUpError).toHaveBeenCalledWith({ message: expect.stringContaining('Failed to auto fit') });
    expect(mockShowAutoFitPanel).not.toHaveBeenCalled();
    expect(mockPopById).toHaveBeenCalledWith('auto-fit');
  });

  test('opens and closes progress as a pair on the happy path', async () => {
    mockFindSimilarContours.mockResolvedValueOnce([makeContour()]);

    await autoFit(elem);

    expect(mockOpenNonstopProgress).toHaveBeenCalledTimes(1);
    expect(mockPopById).toHaveBeenCalledTimes(1);
  });

  it('discards stale contour detection after the document changed and still releases progress', async () => {
    mockFindSimilarContours.mockImplementationOnce(async () => {
      notifyDocumentReplaced();

      return [makeContour()];
    });
    await autoFit(elem);
    expect(mockShowAutoFitPanel).not.toHaveBeenCalled();
    expect(dataCache.data).toBeUndefined();
    expect(mockPopById).toHaveBeenCalledWith('auto-fit');
  });
});
