jest.mock('@core/app/components/beambox/InnerEngraving/utils/thumbnail', () => ({
  renderInnerEngravingThumbnail: jest.fn(),
}));
jest.mock('@core/app/svgedit/utils/findDef', () => () => document.getElementById('svg_defs'));
jest.mock('@core/app/svgedit/workarea', () => ({}));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: jest.fn() }));
jest.mock('@core/helpers/file/export/utils/getBBox', () => ({}));

import { renderInnerEngravingThumbnail } from '@core/app/components/beambox/InnerEngraving/utils/thumbnail';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';

import generateThumbnail from './generate-thumbnail';

describe('export thumbnail failures', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    document.body.innerHTML = '';
  });

  test('rejects instead of leaving the editor waiting after an SVG decode error', async () => {
    document.body.innerHTML = '<svg id="svgroot"><defs id="svg_defs"/><svg id="svgcontent"/></svg>';

    const image = document.createElement('img');

    jest.spyOn(window, 'Image').mockImplementation(() => image);

    const rejected = jest.fn();

    void generateThumbnail().catch(rejected);
    image.dispatchEvent(new Event('error'));
    await jest.advanceTimersByTimeAsync(0);
    expect(rejected).toHaveBeenCalledWith(expect.any(Error));
  });

  test('rejects when the canvas encoder asynchronously returns no blob', async () => {
    const canvas = document.createElement('canvas');

    jest.mocked(isInnerEngravingActive).mockReturnValueOnce(true);
    jest.mocked(renderInnerEngravingThumbnail).mockResolvedValueOnce(canvas);

    const rejected = jest.fn();

    jest.spyOn(canvas, 'toBlob').mockImplementation((done) => {
      setTimeout(() => done(null), 0);
    });
    void generateThumbnail().catch(rejected);
    await jest.advanceTimersByTimeAsync(1);
    expect(rejected).toHaveBeenCalledWith(expect.any(Error));
  });
});
