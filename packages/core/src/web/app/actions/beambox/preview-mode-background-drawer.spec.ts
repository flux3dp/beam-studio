const mockSetBackgroundImage = jest.fn();

jest.mock('@core/app/svgedit/canvasBackground', () => ({
  clearBackgroundImage: jest.fn(),
  getBackgroundUrl: jest.fn(),
  setBackgroundImage: (...args) => mockSetBackgroundImage(...args),
}));
jest.mock('@core/app/svgedit/workarea', () => ({ model: 'fbm2', modelHeight: 10, width: 10 }));
jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));

import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';

import previewModeBackgroundDrawer from './preview-mode-background-drawer';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const getPhotoTime = () => useCameraPreviewStore.getState().previewPhotoTime;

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
    await previewModeBackgroundDrawer.drawFullWorkarea('blob:photo');
    expect(mockSetBackgroundImage).toHaveBeenCalledTimes(1);
  });

  test('draws through the session stream while a preview session is open', async () => {
    previewModeBackgroundDrawer.start();
    await previewModeBackgroundDrawer.drawFullWorkarea('blob:photo');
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
    await previewModeBackgroundDrawer.drawFullWorkarea('blob:photo', () => {}, 1000);
    await flush();
    expect(getPhotoTime()).toEqual({ first: 1000, last: 1000 });
  });

  test('whole-area photo outside a session (auto preview) uses the given time', async () => {
    await previewModeBackgroundDrawer.drawFullWorkarea('blob:photo', () => {}, 1234);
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
    await previewModeBackgroundDrawer.drawFullWorkarea('blob:photo', () => {}, 3000);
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
