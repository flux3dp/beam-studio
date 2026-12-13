import { serializeFileScene, setFileNotes } from '@core/app/svgedit/fileNotes/storage';

const mockGetSvgString = jest.fn();
const mockGetImageSource = jest.fn(async () => ({}));
const mockGetStlSources = jest.fn(() => ({}));
const mockGetPointCloudSources = jest.fn(() => ({}));
const mockGetDepthSources = jest.fn(() => ({}));
const mockCaptureExtras = jest.fn(() => ({}));
const mockEncode = jest.fn((scene: string, ..._args: unknown[]) => Buffer.from(scene));

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (global: unknown) => void) =>
    callback({
      Canvas: {
        getImageSource: () => mockGetImageSource(),
        getSvgString: (...args: unknown[]) => mockGetSvgString(...args),
      },
    }),
}));
jest.mock('@core/app/svgedit/stl/sources', () => ({
  getDepthSources: () => mockGetDepthSources(),
  getPointCloudSources: () => mockGetPointCloudSources(),
  getStlSources: () => mockGetStlSources(),
}));
jest.mock('@core/helpers/beam-file-helper', () => ({
  captureProjectExtras: () => mockCaptureExtras(),
  generateBeamBuffer: (scene: string, ...args: unknown[]) => mockEncode(scene, ...args),
}));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => true }));
jest.mock('@core/app/components/beambox/InnerEngraving/utils/thumbnail', () => ({
  renderInnerEngravingThumbnail: async () => null,
}));
jest.mock('@core/app/svgedit/utils/findDef', () => jest.fn());
jest.mock('@core/app/svgedit/workarea', () => ({}));
jest.mock('@core/helpers/image/svgStringToCanvas', () => jest.fn());
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({}));
jest.mock('./getBBox', () => ({}));

import { generateBeamBuffer } from './beam';

test.each([true, false])(
  'the shared project writer sends notes to the binary encoder with thumbnail=%s',
  async (thumbnail) => {
    const root = new DOMParser().parseFromString(
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
      'image/svg+xml',
    ).documentElement;

    setFileNotes(root, { images: {}, markdown: 'Reference material' });
    mockGetSvgString.mockImplementation((options) => serializeFileScene(root.outerHTML, root, options));

    const bytes = await generateBeamBuffer({ thumbnail });

    expect(bytes.toString()).toContain('Reference material');
    expect(root.outerHTML).not.toContain('beam-notes');
  },
);

test('only a background capture asks the scene to leave the pen and node editing as they are', async () => {
  mockGetSvgString.mockReset();
  mockGetSvgString.mockReturnValue('<svg xmlns="http://www.w3.org/2000/svg"/>');

  await generateBeamBuffer({ thumbnail: false });

  const capture = generateBeamBuffer({ keepEditing: true, thumbnail: false });

  // A new edit may begin as soon as the event loop yields for the first image source.
  expect(mockGetSvgString).toHaveBeenCalledTimes(2);
  await capture;

  expect(mockGetSvgString.mock.calls).toEqual([
    [{ includeFileNotes: true }],
    [{ includeFileNotes: true, keepEditing: true }],
  ]);
});

test.each([false, true])(
  'freezes all document blocks before image reads can yield (background=%s)',
  async (keepEditing) => {
    let version = 'front';
    const snapshot = () => ({ version });

    mockGetSvgString.mockImplementation(() => version);
    mockGetImageSource.mockImplementation(async () => snapshot());
    mockGetStlSources.mockImplementation(snapshot);
    mockGetDepthSources.mockImplementation(snapshot);
    mockGetPointCloudSources.mockImplementation(snapshot);
    mockCaptureExtras.mockImplementation(snapshot);

    const writing = generateBeamBuffer({ keepEditing, thumbnail: false });

    version = 'back';

    expect((await writing).toString()).toEqual('front');

    const front = { version: 'front' };

    expect(mockEncode).toHaveBeenLastCalledWith('front', front, undefined, front, front, front, front);
  },
);
