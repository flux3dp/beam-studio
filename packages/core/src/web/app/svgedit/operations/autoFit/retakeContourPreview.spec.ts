import alertCaller from '@core/app/actions/alert-caller';
import drawer from '@core/app/actions/beambox/preview-mode-background-drawer';
import controller from '@core/app/actions/beambox/preview-mode-controller';
import progressCaller from '@core/app/actions/progress-caller';
import { PreviewMode } from '@core/app/constants/cameraConstants';
import { setCameraPreviewState } from '@core/app/stores/cameraPreview';
import type { AutoFitContour } from '@core/interfaces/IAutoFit';

import { setDataCache } from './dataCache';
import { findSimilarContours } from './findSimilarContours';
import retakeContourPreview from './retakeContourPreview';

jest.mock('@core/helpers/api/alert-config', () => ({ read: () => true }));
jest.mock('@core/app/actions/alert-caller', () => ({ popUpError: jest.fn() }));
jest.mock('@core/app/actions/progress-caller', () => ({ openNonstopProgress: jest.fn(), popById: jest.fn() }));
jest.mock('@core/app/actions/beambox/preview-mode-background-drawer', () => ({
  getCameraCanvasUrl: jest.fn(),
  setCanvasUrl: jest.fn(),
}));
jest.mock('@core/app/actions/beambox/preview-mode-controller', () => ({
  getPhotoAfterMoveTo: jest.fn(),
  getPreviewPosition: jest.fn(),
  isPreviewMode: true,
  preprocessImage: jest.fn(),
  previewManager: { previewMode: 1 },
}));
jest.mock('@core/helpers/device/camera/previewMode', () => ({ setupPreviewMode: jest.fn() }));
jest.mock('./findSimilarContours', () => ({ findSimilarContours: jest.fn() }));

describe('retakeContourPreview', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setCameraPreviewState({ supportedPreviewModes: [PreviewMode.REGION] });
    setDataCache({ removedBgImageUrl: 'blob:removed', url: 'blob:base' });
  });

  test('a rejected retake decode releases the captured image and closes progress', async () => {
    URL.revokeObjectURL = jest.fn();
    jest.mocked(controller.getPreviewPosition).mockReturnValueOnce({ x: 5, y: 10 });
    jest.mocked(controller.getPhotoAfterMoveTo).mockResolvedValueOnce('blob:retake');
    jest.mocked(controller.preprocessImage).mockRejectedValueOnce(new Error('bad image'));

    const contour: AutoFitContour = { angle: 0, bbox: [1, 2, 3, 4], center: [5, 10], contour: [[1, 2]] };

    await expect(retakeContourPreview([contour])).resolves.toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:retake');
    expect(progressCaller.popById).toHaveBeenCalledWith('auto-fit-retake');
  });

  test('a retake without a tile never revokes the background-removal source it still displays', async () => {
    URL.revokeObjectURL = jest.fn();
    jest.mocked(drawer.getCameraCanvasUrl).mockResolvedValueOnce('blob:removed');
    jest.mocked(fetch).mockResolvedValueOnce(new Response('image'));
    jest.mocked(findSimilarContours).mockResolvedValueOnce([]);

    await expect(retakeContourPreview([], true)).resolves.toBeNull();
    expect(URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:removed');
    expect(findSimilarContours).not.toHaveBeenCalled();
  });

  test.each(['restore', 'read'])('closes progress after a failed photo %s', async (stage) => {
    const load = stage === 'restore' ? drawer.setCanvasUrl : drawer.getCameraCanvasUrl;

    jest.mocked(load).mockRejectedValueOnce(new Error('bad image'));
    await expect(retakeContourPreview([], stage === 'restore')).resolves.toBeNull();
    expect(alertCaller.popUpError).toHaveBeenCalledTimes(1);
    expect(progressCaller.popById).toHaveBeenCalledWith('auto-fit-retake');
    expect(findSimilarContours).not.toHaveBeenCalled();
  });
});
