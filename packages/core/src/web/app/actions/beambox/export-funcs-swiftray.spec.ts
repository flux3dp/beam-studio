const mockRevertText = jest.fn();
const mockRevertVariables = jest.fn();
const mockLoadSVG = jest.fn();
const mockGetSvgString = jest.fn();
const mockSwitchSymbols = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn(), popUpError: jest.fn() }));
jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: jest.fn(),
  openSteppingProgress: jest.fn(),
  popById: jest.fn(),
  update: jest.fn(),
}));
jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({ getSelectedDevice: jest.fn() }));
jest.mock('@core/app/components/beambox/InnerEngraving/utils/coordinates', () => ({ MM_TO_SCENE: 10 }));
jest.mock('@core/app/components/beambox/InnerEngraving/utils/engravable', () => ({}));
jest.mock('@core/app/components/beambox/InnerEngraving/utils/material', () => ({}));
jest.mock('@core/app/components/beambox/InnerEngraving/utils/projection', () => ({}));
jest.mock('@core/app/components/beambox/InnerEngraving/utils/transform', () => ({}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));
jest.mock('@core/app/svgedit/stl/photoTo3d', () => ({ alertPhotoTo3dError: jest.fn() }));
jest.mock('@core/app/svgedit/stl/photoTo3d/runPhotoTo3d', () => ({ PhotoTo3dCancelledError: class extends Error {} }));
jest.mock('@core/app/svgedit/workarea', () => ({ model: 'fpm1' }));
jest.mock('@core/helpers/api/svg-laser-parser', () => ({}));
jest.mock('@core/helpers/api/swiftray-client', () => ({
  swiftrayClient: { checkVersion: () => true, loadSVG: (...args: unknown[]) => mockLoadSVG(...args) },
}));
jest.mock('@core/helpers/error-report/consent', () => ({ withErrorReportConsent: (args: unknown) => args }));
jest.mock('@core/helpers/image/updateImagesResolution', () => jest.fn(() => jest.fn()));
jest.mock('@core/helpers/layer/annotatePrintingColor', () => jest.fn(() => jest.fn()));
jest.mock('@core/helpers/layer/convertClipPath', () => jest.fn(() => jest.fn()));
jest.mock('@core/helpers/layer/convertShapeToBitmap', () => jest.fn(() => jest.fn()));
jest.mock('@core/helpers/layer/full-color/splitFullColorLayer', () => ({
  tempSplitFullColorLayers: jest.fn(() => jest.fn()),
}));
jest.mock('@core/helpers/path/convertToPath', () => ({
  convertAllTextToPath: jest.fn(() => ({ revert: mockRevertText, success: true })),
}));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: (global: unknown) => void) =>
    cb({ Canvas: { getSvgString: () => mockGetSvgString(), removeUnusedDefs: jest.fn() } }),
}));
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({
  switchImageSymbolForAll: (enabled: boolean) => mockSwitchSymbols(enabled),
}));
jest.mock('@core/helpers/variableText', () => ({ convertVariableText: () => mockRevertVariables }));
jest.mock('@core/helpers/version-checker', () => jest.fn());
jest.mock('./export/ador-utils', () => ({}));
jest.mock('./export/annotateCurveEngravingZSpeed', () => ({
  annotateCurveEngravingZSpeed: jest.fn(),
  removeCurveEngravingZSpeedAnnotation: jest.fn(),
}));
jest.mock('./export/annotateLayerBBox', () => ({ annotateLayerBBox: jest.fn(() => jest.fn()) }));
jest.mock('./export/annotateLayerDpmm', () => ({ annotateLayerDpmm: jest.fn() }));
jest.mock('./export/generate-thumbnail', () => jest.fn(() => ({ thumbnail: 'thumb', thumbnailBlobURL: 'blob:thumb' })));
jest.mock('./export/getPointCloudObjects', () => jest.fn());
jest.mock('./export/getStlObjects', () => jest.fn());

import Alert from '@core/app/actions/alert-caller';
import Progress from '@core/app/actions/progress-caller';
import { KerfError } from '@core/app/svgedit/kerf/error';
import { alertPhotoTo3dError } from '@core/app/svgedit/stl/photoTo3d';
import { PhotoTo3dCancelledError } from '@core/app/svgedit/stl/photoTo3d/runPhotoTo3d';
import convertClipPath from '@core/helpers/layer/convertClipPath';
import { convertAllTextToPath } from '@core/helpers/path/convertToPath';

import { annotateLayerDpmm } from './export/annotateLayerDpmm';
import generateThumbnail from './export/generate-thumbnail';
import getPointCloudObjects from './export/getPointCloudObjects';
import { fetchFramingTaskCode, fetchTaskCodeSwiftray } from './export-funcs-swiftray';

describe('Swiftray canvas preparation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRevertText.mockReset();
    mockRevertVariables.mockReset();
    mockSwitchSymbols.mockReset();
    document.body.innerHTML = `<svg id="svgcontent"><g class="layer">
      <image id="flat" data-stl-photo="1" width="12"/>
      <image id="cloud" data-stl-photo="1" data-stl-point-cloud="1"/>
      <image id="bitmap" width="10"/>
    </g></svg>`;
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('keeps clip references until common-line eligibility has been checked', async () => {
    document.body.innerHTML =
      '<svg id="svgcontent"><g class="layer" data-common-line="1"><line x2="100" clip-path="url(#clip)"/></g></svg>';

    const error = new Error('job serialization');

    mockGetSvgString.mockImplementationOnce(() => {
      throw error;
    });
    await expect(fetchTaskCodeSwiftray()).resolves.toEqual({});
    expect(mockGetSvgString).toHaveBeenCalledTimes(1);
    expect(convertClipPath).not.toHaveBeenCalled();
    expect(mockLoadSVG).not.toHaveBeenCalled();
  });

  test.each(['task', 'frame'])('restores cancelled text before symbols and variables for a %s', async (kind) => {
    const order: string[] = [];

    mockRevertText.mockImplementationOnce(() => order.push('text'));
    mockSwitchSymbols.mockImplementation((enabled) => enabled && order.push('symbols'));
    mockRevertVariables.mockImplementationOnce(() => order.push('variables'));
    jest.mocked(convertAllTextToPath).mockResolvedValueOnce({ revert: mockRevertText, success: false });

    if (kind === 'task') {
      await expect(fetchTaskCodeSwiftray()).resolves.toEqual({});
      expect(order).toEqual(['text', 'symbols']);
    } else {
      await expect(fetchFramingTaskCode(true)).resolves.toBeNull();
      expect(order).toEqual(['text', 'symbols', 'variables']);
    }

    expect(convertAllTextToPath).toHaveBeenCalledWith(expect.objectContaining({ weldingTexts: kind === 'task' }));
    expect(Progress.popById).toHaveBeenCalledWith('fetch-task-code');
    expect(mockLoadSVG).not.toHaveBeenCalled();
    expect(Alert.popUp).not.toHaveBeenCalled();
  });

  test('restores text and symbols even if the thumbnail rejects', async () => {
    const error = new Error('thumbnail failed');

    jest.mocked(generateThumbnail).mockRejectedValueOnce(error);
    await expect(fetchTaskCodeSwiftray()).rejects.toBe(error);
    expect(mockRevertText).toHaveBeenCalledTimes(1);
    expect(mockSwitchSymbols).toHaveBeenLastCalledWith(true);
    expect(Progress.popById).toHaveBeenCalledWith('fetch-task-code');
    expect(mockLoadSVG).not.toHaveBeenCalled();
  });

  test('cancelling point cloud preparation restores the scene without an error alert', async () => {
    jest.mocked(getPointCloudObjects).mockRejectedValueOnce(new PhotoTo3dCancelledError());
    await expect(fetchTaskCodeSwiftray()).resolves.toEqual({});
    expect(mockRevertText).toHaveBeenCalledTimes(1);
    expect(mockSwitchSymbols).toHaveBeenLastCalledWith(true);
    expect(mockLoadSVG).not.toHaveBeenCalled();
    expect(alertPhotoTo3dError).not.toHaveBeenCalled();
    expect(Alert.popUp).not.toHaveBeenCalled();
  });

  test('a real point cloud failure retains its dedicated alert and skips upload', async () => {
    const error = new Error('missing point cloud');

    jest.mocked(getPointCloudObjects).mockRejectedValueOnce(error);
    await expect(fetchTaskCodeSwiftray()).resolves.toEqual({});
    expect(mockRevertText).toHaveBeenCalledTimes(1);
    expect(mockSwitchSymbols).toHaveBeenLastCalledWith(true);
    expect(alertPhotoTo3dError).toHaveBeenCalledWith(error);
    expect(Alert.popUp).not.toHaveBeenCalled();
    expect(mockLoadSVG).not.toHaveBeenCalled();
  });

  test('successful scene preparation restores photos before the upload boundary', async () => {
    const original = document.body.innerHTML;

    mockGetSvgString.mockImplementationOnce(() => document.body.innerHTML);
    mockLoadSVG.mockImplementationOnce((file, { onError }) => {
      expect(file.data).toContain('data-stl-kind="point-cloud"');
      expect(document.body.innerHTML).toBe(original);
      expect(mockRevertText).toHaveBeenCalledTimes(1);
      expect(mockSwitchSymbols).toHaveBeenLastCalledWith(true);
      onError('cancel');
    });
    await expect(fetchTaskCodeSwiftray()).resolves.toEqual({});
    expect(mockLoadSVG).toHaveBeenCalledTimes(1);
  });

  test('a cleanup failure stops a successfully serialized scene before upload', async () => {
    const error = new Error('clip revert');

    jest.mocked(convertClipPath).mockResolvedValueOnce(() => {
      throw error;
    });
    mockGetSvgString.mockReturnValueOnce('<svg/>');
    await expect(fetchTaskCodeSwiftray()).rejects.toBe(error);
    expect(mockRevertText).toHaveBeenCalledTimes(1);
    expect(mockSwitchSymbols).toHaveBeenLastCalledWith(true);
    expect(mockLoadSVG).not.toHaveBeenCalled();
  });

  test('restores the original photo planes when a layer annotation fails', async () => {
    const original = document.body.innerHTML;
    const cloud = document.getElementById('cloud');

    jest.mocked(annotateLayerDpmm).mockImplementationOnce(() => {
      expect(document.getElementById('cloud')?.tagName).toBe('rect');
      throw new Error('layer annotation');
    });

    await expect(fetchTaskCodeSwiftray()).rejects.toThrow('layer annotation');
    expect(document.getElementById('cloud')).toBe(cloud);
    expect(document.body.innerHTML).toBe(original);
    expect(mockRevertText).toHaveBeenCalledTimes(1);
    expect(mockLoadSVG).not.toHaveBeenCalled();
  });

  test('a framing clip failure restores the original photos and bitmaps before text', async () => {
    const original = document.body.innerHTML;
    const bitmap = document.getElementById('bitmap');
    const cloud = document.getElementById('cloud');
    const atRevert = jest.fn();

    mockRevertText.mockImplementationOnce(() => atRevert(document.body.innerHTML));
    jest.mocked(convertClipPath).mockImplementationOnce(async () => {
      expect(document.querySelectorAll('#svgcontent rect')).toHaveLength(3);
      throw new Error('clip failed');
    });

    await expect(fetchFramingTaskCode(false)).rejects.toThrow('clip failed');
    expect(atRevert).toHaveBeenCalledWith(original);
    expect(document.getElementById('bitmap')).toBe(bitmap);
    expect(document.getElementById('cloud')).toBe(cloud);
    expect(mockRevertVariables).toHaveBeenCalledTimes(1);
    expect(mockSwitchSymbols).toHaveBeenLastCalledWith(true);
    expect(mockLoadSVG).not.toHaveBeenCalled();
    expect(Progress.popById).toHaveBeenCalledWith('fetch-task-code');
  });

  test('preserves a kerf failure even if reverting the clip itself fails', async () => {
    const error = new KerfError();

    jest.mocked(convertClipPath).mockResolvedValueOnce(() => {
      throw new Error('clip revert');
    });
    mockGetSvgString.mockImplementationOnce(() => {
      throw error;
    });
    await expect(fetchTaskCodeSwiftray()).rejects.toBe(error);
    expect(mockRevertText).toHaveBeenCalledTimes(1);
    expect(mockSwitchSymbols).toHaveBeenLastCalledWith(true);
    expect(mockLoadSVG).not.toHaveBeenCalled();
    expect(Alert.popUpError).toHaveBeenCalledTimes(1);
  });
});
