import { getCurrentUser } from '@core/helpers/api/flux-id';

const mockAdd = jest.fn();
const mockError = jest.fn();
const mockSelection = jest.fn();
const mockMatrix = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({}));
jest.mock('@core/app/actions/dialog-caller', () => ({}));
jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: (...args: unknown[]) => mockAdd(...args),
  isIdExist: () => false,
}));
jest.mock('@core/app/svgedit/selection', () => ({ getSelectedElements: () => mockSelection() }));
jest.mock('@core/app/svgedit/text/curve/model', () => ({ matrixToCanvas: () => mockMatrix() }));
jest.mock('@core/helpers/image-edit', () => ({ MAX_UPSCALE_INPUT_SIZE: 1440 }));
jest.mock('@core/helpers/image-edit-panel/useImageEditTask', () => ({
  reportImageEditError: (...args: unknown[]) => mockError(...args),
}));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  ...jest.requireActual('@mocks/@core/helpers/layer/layer-config-helper'),
  getLayerDpmm: () => 10,
}));
jest.mock('@core/helpers/layer/layer-helper', () => ({ getObjectLayer: () => ({ elem: null }) }));
jest.mock('./Curve', () => () => null);
jest.mock('./Sharpen', () => () => null);
jest.mock('./RotaryWarped', () => () => null);
jest.mock('./UpscaleModal', () => () => null);

import { showUpscaleModal } from './index';

describe('Upscale dialog initialization', () => {
  const source = document.createElementNS('http://www.w3.org/2000/svg', 'image');
  const decoded = new Image(100, 100);

  beforeEach(() => {
    jest.clearAllMocks();
    (getCurrentUser as jest.Mock).mockReturnValue({ info: { credit: 1 } });
    source.setAttribute('width', '100');
    source.setAttribute('height', '100');
    source.setAttribute('origImage', 'blob:original');
    document.body.append(source);
    mockSelection.mockReturnValue([source]);
    mockMatrix.mockReturnValue({ a: 1, b: 0, c: 0, d: 1 });
    jest.spyOn(window, 'Image').mockImplementation(() => decoded);
    jest.spyOn(decoded, 'naturalWidth', 'get').mockReturnValue(100);
    jest.spyOn(decoded, 'naturalHeight', 'get').mockReturnValue(100);
  });

  afterEach(() => {
    source.remove();
    jest.restoreAllMocks();
  });

  it('uses both transformed image axes for the layer DPI recommendation', async () => {
    mockMatrix.mockReturnValue({ a: 0, b: 3, c: -2, d: 0 });

    const opening = showUpscaleModal(source);

    decoded.dispatchEvent(new Event('load'));
    await opening;
    expect(mockAdd.mock.lastCall[1].props.requiredScale).toBe(3);
  });

  it('ignores dimensions from the old bitmap if the source changes while decoding', async () => {
    const opening = showUpscaleModal(source);

    source.setAttribute('origImage', 'blob:changed');
    decoded.dispatchEvent(new Event('load'));
    await opening;
    expect(mockAdd).not.toHaveBeenCalled();
  });

  it('reports an unreadable original instead of leaving an unhandled rejection', async () => {
    const opening = showUpscaleModal(source);

    decoded.dispatchEvent(new Event('error'));
    await expect(opening).resolves.toBeUndefined();
    expect(mockError).toHaveBeenCalledTimes(1);
    expect(mockAdd).not.toHaveBeenCalled();
  });
});
