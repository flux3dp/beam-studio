const mockSetBackgroundImage = jest.fn();

jest.mock('@core/app/svgedit/canvasBackground', () => ({
  clearBackgroundImage: jest.fn(),
  getBackgroundUrl: jest.fn(),
  setBackgroundImage: (...args) => mockSetBackgroundImage(...args),
  setMaskImage: jest.fn(),
}));
jest.mock('@core/app/svgedit/workarea', () => ({ model: 'fbm2', modelHeight: 10, width: 10 }));
jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));

import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { getBackgroundUrl, setMaskImage } from '@core/app/svgedit/canvasBackground';

import previewModeBackgroundDrawer from './preview-mode-background-drawer';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const drawPhoto = async (capturedAt?: number) => {
  jest.useFakeTimers();
  try {
    const draw = previewModeBackgroundDrawer.drawFullWorkarea('blob:photo', { capturedAt });

    await jest.advanceTimersByTimeAsync(1000);
    await draw;
  } finally {
    jest.useRealTimers();
  }
};
const getPhotoTime = () => useCameraPreviewStore.getState().previewPhotoTime;

describe('camera image lifecycle', () => {
  beforeEach(() => {
    URL.createObjectURL = jest.fn(() => 'blob:background');
    URL.revokeObjectURL = jest.fn();
    previewModeBackgroundDrawer.clear();
    jest.clearAllMocks();
  });

  afterEach(() => {
    previewModeBackgroundDrawer.end();
    jest.restoreAllMocks();
  });

  test('restoring the current plain photo never revokes its own source', async () => {
    await previewModeBackgroundDrawer.setCanvasUrl('blob:plain');
    await previewModeBackgroundDrawer.setCanvasUrl('blob:plain');
    expect(URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:plain');
    expect(useCameraPreviewStore.getState().backgroundUrl).toBe('blob:plain');
  });

  test('discards a merge started by a previous session, even when the photo was retained', async () => {
    useGlobalPreferenceStore.setState({ 'keep-preview-result': true });
    previewModeBackgroundDrawer.start();
    await previewModeBackgroundDrawer.setCanvasUrl('blob:original');
    jest.mocked(getBackgroundUrl).mockResolvedValueOnce('blob:merge');

    const merge = previewModeBackgroundDrawer.getCameraCanvasUrl({ useCache: false });

    previewModeBackgroundDrawer.end();
    previewModeBackgroundDrawer.start();
    await expect(merge).rejects.toThrow();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:merge');
    expect(URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:original');
    expect(useCameraPreviewStore.getState().backgroundUrl).toBe('blob:original');
  });

  test('a failed replacement leaves the previous photo available', async () => {
    await previewModeBackgroundDrawer.setCanvasUrl('blob:original');

    const image = document.createElement('img');

    jest.spyOn(window, 'Image').mockImplementation(() => image);

    const replace = previewModeBackgroundDrawer.setCanvasUrl('blob:bad', { loadToCanvas: true });

    image.dispatchEvent(new Event('error'));
    await expect(replace).rejects.toThrow();
    expect(URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:original');
    expect(useCameraPreviewStore.getState().backgroundUrl).toBe('blob:original');
  }, 1200);

  test('a failed full-area decode releases its source and leaves no full-area flag', async () => {
    const image = document.createElement('img');

    jest.spyOn(window, 'Image').mockImplementation(() => image);
    jest.spyOn(image, 'src', 'set').mockImplementation(() => image.dispatchEvent(new Event('error')));
    await expect(previewModeBackgroundDrawer.drawFullWorkarea('blob:bad')).rejects.toThrow();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:bad');
    expect(previewModeBackgroundDrawer.isFullWorkareaDrawn).toBe(false);
    expect(mockSetBackgroundImage).not.toHaveBeenCalled();
  }, 1200);

  test('clearing during the first tile discards its late blob, time and coordinates', async () => {
    previewModeBackgroundDrawer.start();
    jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementationOnce((callback) => {
      previewModeBackgroundDrawer.clear();
      callback(new Blob(['late']));
    });
    await previewModeBackgroundDrawer.drawImageToCanvas(document.createElement('canvas'), 5, 5, { capturedAt: 100 });
    await flush();

    expect(mockSetBackgroundImage).not.toHaveBeenCalled();
    expect(previewModeBackgroundDrawer.isClean()).toBe(true);
    expect(getPhotoTime()).toBeUndefined();
    expect(previewModeBackgroundDrawer.getCoordinates()).toMatchObject({ maxX: 0, maxY: 0 });
  });

  test('a late decode error after reentry cannot fail a newer session', async () => {
    previewModeBackgroundDrawer.start();

    const image = document.createElement('img');

    jest.spyOn(window, 'Image').mockImplementation(() => image);
    jest.spyOn(image, 'src', 'set').mockImplementation(() => {
      previewModeBackgroundDrawer.end();
      previewModeBackgroundDrawer.start();
      image.dispatchEvent(new Event('error'));
    });

    await expect(previewModeBackgroundDrawer.drawFullWorkarea('blob:old', { maskUrl: 'blob:mask' })).resolves.toBe(
      false,
    );
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mask');
    expect(setMaskImage).not.toHaveBeenCalled();
  });

  test('recovers after a null encode and publishes both exposures with their capture time', async () => {
    previewModeBackgroundDrawer.start();

    const image = document.createElement('img');

    Object.defineProperties(image, { naturalHeight: { value: 3 }, naturalWidth: { value: 4 } });
    jest.spyOn(window, 'Image').mockImplementation(() => image);
    jest.spyOn(image, 'src', 'set').mockImplementation(() => image.dispatchEvent(new Event('load')));
    jest
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementationOnce((callback) => callback(null))
      .mockImplementationOnce((callback) => callback(new Blob(['merged'])));

    await expect(previewModeBackgroundDrawer.drawFullWorkarea('blob:bad')).rejects.toThrow();
    expect(mockSetBackgroundImage).not.toHaveBeenCalled();
    expect(getPhotoTime()).toBeUndefined();

    jest.useFakeTimers();
    try {
      const drawn = previewModeBackgroundDrawer.drawFullWorkarea('blob:light', {
        capturedAt: 777,
        maskUrl: 'blob:dark',
      });

      await jest.advanceTimersByTimeAsync(1000);
      await expect(drawn).resolves.toBe(true);
    } finally {
      jest.useRealTimers();
    }

    expect(setMaskImage).toHaveBeenCalledWith('blob:dark', 'fbm2Camera');
    expect(URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:dark');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:light');
    expect(previewModeBackgroundDrawer.getCoordinates()).toEqual({ maxX: 8, maxY: 6, minX: 0, minY: 0 });
    expect(getPhotoTime()).toEqual({ first: 777, last: 777 });
  });

  test('a decode from the previous session cannot overwrite the new session', async () => {
    useGlobalPreferenceStore.setState({ 'keep-preview-result': true });
    previewModeBackgroundDrawer.start();

    const image = document.createElement('img');

    jest.spyOn(window, 'Image').mockImplementation(() => image);
    jest.spyOn(image, 'src', 'set').mockImplementation(() => {
      previewModeBackgroundDrawer.end();
      previewModeBackgroundDrawer.start();
      image.dispatchEvent(new Event('load'));
    });

    await previewModeBackgroundDrawer.drawFullWorkarea('blob:old');
    await flush();

    expect(mockSetBackgroundImage).not.toHaveBeenCalled();
    expect(getPhotoTime()).toBeUndefined();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:old');
  });
});

describe('drawFullWorkarea', () => {
  beforeAll(() => {
    URL.createObjectURL = jest.fn(() => 'blob:background');
    URL.revokeObjectURL = jest.fn();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(previewModeBackgroundDrawer, 'preprocessFullWorkareaImg').mockResolvedValue(new Blob(['x']));
    jest.spyOn(previewModeBackgroundDrawer, 'resetBoundary').mockImplementation(() => {});
  });

  test.each([
    ['before any preview session', () => {}],
    [
      'after a preview session ended',
      () => {
        previewModeBackgroundDrawer.start();
        previewModeBackgroundDrawer.end();
      },
    ],
  ])('draws %s (auto full-area preview)', async (_, arrange) => {
    arrange();
    await drawPhoto();
    expect(mockSetBackgroundImage).toHaveBeenCalledTimes(1);
  });

  test('draws while a preview session is open', async () => {
    previewModeBackgroundDrawer.start();
    await drawPhoto();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockSetBackgroundImage).toHaveBeenCalledTimes(1);
    previewModeBackgroundDrawer.end();
  });
});

describe('previewPhotoTime', () => {
  beforeAll(() => {
    URL.createObjectURL = jest.fn(() => 'blob:background');
    URL.revokeObjectURL = jest.fn();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    jest
      .spyOn(previewModeBackgroundDrawer, 'preprocessFullWorkareaImg')
      .mockImplementation(async () => new Blob(['x']));
    jest.spyOn(previewModeBackgroundDrawer, 'resetBoundary').mockImplementation(() => {});
    previewModeBackgroundDrawer.clear();
    useCameraPreviewStore.setState({ previewPhotoTime: undefined });
  });

  afterEach(() => {
    previewModeBackgroundDrawer.end();
  });

  const drawTile = async (capturedAt?: number) => {
    await previewModeBackgroundDrawer.drawImageToCanvas(document.createElement('canvas'), 5, 5, { capturedAt });
    await flush();
  };

  test('a whole-area photo sets first = last, replacing an earlier range', async () => {
    previewModeBackgroundDrawer.start();
    await drawTile(500);
    await drawTile(800);
    await drawPhoto(1000);
    await flush();
    expect(getPhotoTime()).toEqual({ first: 1000, last: 1000 });
  });

  test('whole-area photo outside a session (auto preview) uses the given time', async () => {
    await drawPhoto(1234);
    expect(getPhotoTime()).toEqual({ first: 1234, last: 1234 });
  });

  test('region tiles extend the range; draws without capturedAt leave it', async () => {
    previewModeBackgroundDrawer.start();
    await drawTile(1000);
    expect(getPhotoTime()).toEqual({ first: 1000, last: 1000 });
    await drawTile(2000);
    expect(getPhotoTime()).toEqual({ first: 1000, last: 2000 });
    await drawTile();
    expect(getPhotoTime()).toEqual({ first: 1000, last: 2000 });
  });

  test('a draw without capturedAt on an empty background sets nothing', async () => {
    previewModeBackgroundDrawer.start();
    await drawTile();
    expect(getPhotoTime()).toBeUndefined();
  });

  test('clear() resets it', async () => {
    previewModeBackgroundDrawer.start();
    await drawTile(1000);
    previewModeBackgroundDrawer.clear();
    expect(getPhotoTime()).toBeUndefined();
  });

  test('imagery of unknown time is marked unknown and tiles keep it unknown', async () => {
    previewModeBackgroundDrawer.start();
    await previewModeBackgroundDrawer.setCanvasUrl('blob:restored');
    expect(getPhotoTime()).toBe('unknown');
    await drawTile(1000);
    expect(getPhotoTime()).toBe('unknown');
    await drawPhoto(3000);
    await flush();
    expect(getPhotoTime()).toEqual({ first: 3000, last: 3000 });
  });

  test('a recomposite of known photos keeps their time', async () => {
    previewModeBackgroundDrawer.start();
    await drawTile(1000);
    await previewModeBackgroundDrawer.setCanvasUrl('blob:recomposite');
    expect(getPhotoTime()).toEqual({ first: 1000, last: 1000 });
  });
});
