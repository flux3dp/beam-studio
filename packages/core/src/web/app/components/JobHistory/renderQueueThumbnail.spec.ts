import { getSvgContentActualBBox } from '@core/helpers/file/export/utils/getBBox';
import { prepareArtworkPreview } from '@core/helpers/image/prepareArtworkPreview';

import { getShownCanvasGroups } from '../beambox/CanvasesPanel/getShownCanvasGroups';
import { renderThumbnailSource } from '../beambox/CanvasesPanel/thumbnails/renderCanvasThumbnail';

import { renderQueueThumbnail } from './renderQueueThumbnail';

const mockDocument = { 'enable-job-origin': false };
const mockPreferences = { 'task-thumbnail-scope': 'workarea' };

jest.mock('@core/app/constants/addOn', () => ({ getAddOnInfo: () => ({ jobOrigin: true }) }));
jest.mock('@core/app/stores/documentStore', () => ({ useDocumentStore: { getState: () => mockDocument } }));
jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: { getState: () => mockPreferences },
}));
jest.mock('@core/app/svgedit/workarea', () => ({ height: 2000, minY: -100, model: 'fbm2', width: 3000 }));
jest.mock('@core/helpers/file/export/utils/getBBox', () => ({ getSvgContentActualBBox: jest.fn() }));
jest.mock('@core/helpers/image/prepareArtworkPreview', () => ({ prepareArtworkPreview: jest.fn() }));
jest.mock('../beambox/CanvasesPanel/getShownCanvasGroups', () => ({ getShownCanvasGroups: jest.fn() }));
jest.mock('../beambox/CanvasesPanel/thumbnails/renderCanvasThumbnail', () => ({ renderThumbnailSource: jest.fn() }));

it.each([
  ['workarea', false, '0 -100 3000 2000', 213],
  ['workarea', true, '95 45 90 90', 320],
  ['content', false, '95 45 90 90', 320],
] as const)('renders a detached thumbnail with %s and current position %s', async (scope, origin, bounds, height) => {
  jest.clearAllMocks();
  mockDocument['enable-job-origin'] = origin;
  mockPreferences['task-thumbnail-scope'] = scope;
  document.body.innerHTML = '<svg><g><rect id="front"/></g><g data-repeat="0"><path id="reference"/></g></svg>';

  const before = document.body.innerHTML;

  jest.mocked(getShownCanvasGroups).mockReturnValue(Array.from(document.querySelectorAll('g')));
  jest.mocked(getSvgContentActualBBox).mockResolvedValue({ height: 80, width: 80, x: 100, y: 50 } as DOMRect);
  jest.mocked(prepareArtworkPreview).mockImplementation(async (svg) => {
    svg.querySelector('rect')!.setAttribute('id', 'prepared');
  });
  jest.mocked(renderThumbnailSource).mockResolvedValue('blob:thumb');
  await expect(renderQueueThumbnail('front-id')).resolves.toBe('blob:thumb');
  expect(getShownCanvasGroups).toHaveBeenCalledWith('front-id');

  if (origin || scope === 'content') {
    expect(getSvgContentActualBBox).toHaveBeenCalledWith(false, 'front-id', 'job');
  } else {
    expect(getSvgContentActualBBox).not.toHaveBeenCalled();
  }

  const source = jest.mocked(renderThumbnailSource).mock.calls[0][0];

  expect(source).toMatchObject({ height, width: 320 });
  expect(source.svg).toContain('viewBox="' + bounds + '"');
  expect(source.svg).toContain('prepared');
  expect(source.svg).not.toContain('reference');
  expect(document.body.innerHTML).toBe(before);
  document.body.innerHTML = '';
});
