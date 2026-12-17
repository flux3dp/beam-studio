jest.mock('@core/app/components/beambox/InnerEngraving/utils/thumbnail', () => ({
  renderInnerEngravingThumbnail: jest.fn(),
}));

const mockPreferences = { 'task-thumbnail-scope': 'workarea' };
const mockDocument = { 'enable-job-origin': false };

jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: { getState: () => mockPreferences },
}));
jest.mock('@core/app/stores/documentStore', () => ({ useDocumentStore: { getState: () => mockDocument } }));
jest.mock('@core/app/constants/addOn', () => ({ getAddOnInfo: () => ({ jobOrigin: true }) }));
jest.mock('@core/app/svgedit/utils/findDef', () => () => document.getElementById('svg_defs'));
jest.mock('@core/app/svgedit/workarea', () => ({}));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: jest.fn() }));
jest.mock('@core/helpers/file/export/utils/getBBox', () => ({ getSvgContentActualBBox: jest.fn() }));

import { renderInnerEngravingThumbnail } from '@core/app/components/beambox/InnerEngraving/utils/thumbnail';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';

import { getSvgContentActualBBox } from '@core/helpers/file/export/utils/getBBox';

import generateThumbnail from './generate-thumbnail';

describe('export thumbnails', () => {
  const { createObjectURL, revokeObjectURL } = URL;

  beforeEach(() => {
    URL.createObjectURL = jest.fn().mockReturnValueOnce('blob:snapshot').mockReturnValue('blob:png');
    URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockPreferences['task-thumbnail-scope'] = 'workarea';
    mockDocument['enable-job-origin'] = false;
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
    expect(rejected).toHaveBeenCalledWith(new Error('Failed to render the task thumbnail'));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:snapshot');
  });

  test.each(['monitor', 'preview', 'unavailable'] as const)(
    'uses one detached snapshot and one PNG for %s',
    async (mode) => {
      jest.useRealTimers();
      document.body.innerHTML = `
      <svg id="svg_defs"><defs /></svg>
      <svg id="svgroot" width="800" height="600">
        <svg id="canvasBackground" width="400" height="300"><rect id="canvasBackgroundRect" y="0"/></svg>
        <svg id="svgcontent"><text>Label</text></svg>
      </svg>`;

      const original = document.body.innerHTML;
      const clone = jest.spyOn(document.getElementById('svgroot')!, 'cloneNode');
      const drawImage = jest.fn();
      const image = document.createElement('img');
      const png = new Blob(['abc'], { type: 'image/png' });

      image.width = 800;
      jest.spyOn(window, 'Image').mockImplementation(() => image);

      const canvas = document.createElement('canvas');
      const originalOffscreen = Object.getOwnPropertyDescriptor(window, 'OffscreenCanvas');
      const encodeOffscreen = jest.fn(async () => png);
      const getOffscreen = jest.fn();

      class PreviewCanvas {
        convertToBlob() {
          return encodeOffscreen();
        }

        getContext(...args: unknown[]) {
          getOffscreen(...args);

          return mode === 'unavailable' ? null : { canvas: this, drawImage };
        }
      }

      jest
        .spyOn(HTMLCanvasElement.prototype, 'getContext')
        .mockReturnValue({ canvas, drawImage } as unknown as CanvasRenderingContext2D);

      const encode = jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(png));
      const syncEncode = jest.spyOn(HTMLCanvasElement.prototype, 'toDataURL');

      Object.defineProperty(window, 'OffscreenCanvas', { configurable: true, value: PreviewCanvas });

      try {
        const result = generateThumbnail(mode === 'monitor' ? 'monitor' : 'preview');

        expect(image.src).toBe('blob:snapshot');
        image.dispatchEvent(new Event('load'));
        await expect(result).resolves.toEqual({
          thumbnail: 'data:image/png;base64,YWJj',
          thumbnailBlobURL: 'blob:png',
        });
        expect(clone).toHaveBeenCalledTimes(1);
        expect(drawImage).toHaveBeenCalledWith(image, 200, 150, 400, 300, 0, 0, 400, 300);
        expect(URL.createObjectURL).toHaveBeenLastCalledWith(png);
        expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
        expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:snapshot');
        expect(encode).toHaveBeenCalledTimes(mode === 'preview' ? 0 : 1);
        expect(encodeOffscreen).toHaveBeenCalledTimes(mode === 'preview' ? 1 : 0);
        expect(getOffscreen).toHaveBeenCalledTimes(mode === 'monitor' ? 0 : 1);

        if (mode !== 'monitor') expect(getOffscreen).toHaveBeenCalledWith('2d', { willReadFrequently: true });

        expect(syncEncode).not.toHaveBeenCalled();
        expect(document.body.innerHTML).toBe(original);
      } finally {
        if (originalOffscreen) Object.defineProperty(window, 'OffscreenCanvas', originalOffscreen);
        else Reflect.deleteProperty(window, 'OffscreenCanvas');
      }
    },
  );

  test.each([
    ['content', false, 'monitor'],
    ['workarea', true, 'monitor'],
    ['workarea', true, 'preview'],
  ] as const)(
    'fits %s with current position %s in %s without changing preferences',
    async (scope, currentPosition, target) => {
      jest.useRealTimers();
      mockPreferences['task-thumbnail-scope'] = scope;
      mockDocument['enable-job-origin'] = currentPosition;
      document.body.innerHTML = `
      <svg id="svgroot" width="800" height="600"><defs id="svg_defs"/>
        <svg id="canvasBackground"/>
        <svg id="svgcontent" x="200" y="150" width="400" height="300">
          <g class="layer" data-repeat="0"><path id="skip"/></g>
          <g class="layer"><path id="keep"/></g>
        </svg>
      </svg>`;

      const original = document.body.innerHTML;
      const image = document.createElement('img');
      const canvas = document.createElement('canvas');
      const drawImage = jest.fn();

      jest.spyOn(window, 'Image').mockImplementation(() => image);
      jest
        .spyOn(HTMLCanvasElement.prototype, 'getContext')
        .mockReturnValue({ canvas, drawImage, fillRect: jest.fn() } as unknown as CanvasRenderingContext2D);
      jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(new Blob(['png'])));
      jest.mocked(getSvgContentActualBBox).mockResolvedValueOnce({ height: 80, width: 160, x: 240, y: 50 } as DOMRect);

      const result = generateThumbnail(target);

      await Promise.resolve();
      expect(image.src).toBe('blob:snapshot');
      image.dispatchEvent(new Event('load'));
      await result;
      expect(getSvgContentActualBBox).toHaveBeenCalledWith(false, undefined, 'job');
      expect(canvas.width).toBe(500);
      expect(canvas.height).toBe(278);
      expect(drawImage).toHaveBeenCalledWith(image, 0, 0);

      const source = jest.mocked(URL.createObjectURL).mock.calls[0][0] as Blob;
      const svg = await new Promise<string>((resolve) => {
        const reader = new FileReader();

        reader.onload = () => resolve(reader.result as string);
        reader.readAsText(source);
      });

      expect(svg).toContain('viewBox="230 40 180 100"');
      expect(svg).toContain('id="keep"');
      expect(svg).not.toContain('id="skip"');
      expect(svg).not.toContain('canvasBackground');
      expect(document.body.innerHTML).toBe(original);
      expect(mockPreferences['task-thumbnail-scope']).toBe(scope);
    },
  );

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
