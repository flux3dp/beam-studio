import { serializeFileScene, setFileNotes } from '@core/app/svgedit/fileNotes/storage';

const mockGetSvgString = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (global: unknown) => void) =>
    callback({
      Canvas: { getImageSource: async () => ({}), getSvgString: (...args: unknown[]) => mockGetSvgString(...args) },
    }),
}));
jest.mock('@core/app/svgedit/stl/sources', () => ({
  getDepthSources: () => ({}),
  getPointCloudSources: () => ({}),
  getStlSources: () => ({}),
}));
jest.mock('@core/helpers/beam-file-helper', () => ({
  generateBeamBuffer: (scene: string) => Buffer.from(scene),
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
