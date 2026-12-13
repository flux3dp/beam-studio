import { act, renderHook } from '@testing-library/react';

const mockPop = jest.fn();
const mockRead = jest.fn();
const mockConvert = jest.fn();
const mockImageToUrl = jest.fn();
const mockError = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({ openNonstopProgress: jest.fn(), popById: mockPop }));
jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: mockError },
  MessageLevel: { ERROR: 2 },
}));
jest.mock('@core/app/components/beambox/RightPanel/contexts/ObjectPanelController', () => ({
  updateActiveKey: jest.fn(),
}));
jest.mock('@core/helpers/image-edit-panel/calculate-base64', () => mockConvert);
jest.mock('@core/helpers/jimp-helper', () => ({ imageToUrl: mockImageToUrl, urlToImage: mockRead }));
jest.mock('@core/implementations/imageProcessor', () => ({ AUTO: -1 }));

import { useImageEdit } from './useImageEdit';

describe('image filter preview', () => {
  const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    document.body.appendChild(image);
    image.setAttribute('origImage', 'blob:first');
    global.URL.revokeObjectURL = jest.fn();
    mockConvert.mockImplementation(async (url: string) => 'png:' + url);
    mockRead.mockResolvedValue({ bitmap: { height: 1000, width: 2000 }, resize: jest.fn() });
    mockImageToUrl.mockResolvedValue('blob:preview');
  });

  afterEach(() => {
    image.remove();
    jest.useRealTimers();
  });

  it('discards an old preview and does not release the document URL when the source changes', async () => {
    let finish!: (url: string) => void;

    mockImageToUrl.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    );

    const { rerender, result, unmount } = renderHook((src) => useImageEdit(image, src), { initialProps: 'blob:first' });

    await act(async () => jest.advanceTimersByTimeAsync(100));
    image.setAttribute('origImage', 'blob:second');
    rerender('blob:second');
    await act(async () => jest.advanceTimersByTimeAsync(100));
    await act(async () => finish('blob:stale'));
    expect(mockRead).toHaveBeenLastCalledWith('blob:second');
    expect(result.current.state.previewSrc).toBe('blob:preview');
    expect(result.current.compareBase64).toBe('png:blob:preview');
    expect(result.current.displayBase64).toBe('png:blob:preview');
    expect(global.URL.revokeObjectURL).toHaveBeenCalledWith('blob:stale');
    expect(mockPop).toHaveBeenCalledTimes(2);
    unmount();
    expect(global.URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
    expect(global.URL.revokeObjectURL).toHaveBeenCalledTimes(2);
  });

  it('an older display conversion finishing last cannot overwrite the current preview', async () => {
    const { result } = renderHook(() => useImageEdit(image, 'blob:first'));

    await act(async () => jest.advanceTimersByTimeAsync(100));

    let finish!: (url: string) => void;

    mockConvert.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    );
    act(() => result.current.setState({ displaySrc: 'blob:old' }));
    await act(async () => result.current.setState({ displaySrc: 'blob:new' }));
    await act(async () => finish('png:blob:old'));
    expect(result.current.displayBase64).toBe('png:blob:new');
    expect(global.URL.revokeObjectURL).toHaveBeenCalledWith('blob:old');
  });

  it('unmount cancels the delayed initialization and closes progress once', async () => {
    const { unmount } = renderHook(() => useImageEdit(image, 'blob:first'));

    unmount();
    await act(async () => jest.advanceTimersByTimeAsync(100));
    expect(mockRead).not.toHaveBeenCalled();
    expect(mockConvert).not.toHaveBeenCalled();
    expect(mockPop).toHaveBeenCalledTimes(1);
  });

  it('a failed initial load reports the error and leaves the preview unavailable', async () => {
    mockRead.mockRejectedValueOnce(new Error('read'));

    const { result } = renderHook(() => useImageEdit(image, 'blob:first'));

    await act(async () => jest.advanceTimersByTimeAsync(100));
    expect(mockError).toHaveBeenCalledTimes(1);
    expect(result.current.state.imageWidth).toBe(0);
    expect(mockPop).toHaveBeenCalledTimes(1);
  });
});
