import calculateBase64 from './calculate-base64';

const mockImageData = jest.fn();

jest.mock(
  '@core/helpers/image-data',
  () =>
    (...args) =>
      mockImageData(...args),
);

describe('test calculateBase64', () => {
  beforeEach(() => {
    mockImageData.mockReset().mockResolvedValue(undefined);
  });

  it('should work', async () => {
    const promise = calculateBase64('blob-url', true, 128);

    expect(mockImageData).toHaveBeenCalledTimes(1);
    expect(mockImageData).toHaveBeenLastCalledWith('blob-url', {
      grayscale: {
        is_rgba: true,
        is_shading: true,
        is_svg: false,
        threshold: 128,
      },
      isFullResolution: true,
      onComplete: expect.anything(),
      onError: expect.any(Function),
    });

    const callback = mockImageData.mock.calls[0][1].onComplete;

    callback({ pngBase64: 'mock-base64' });
    expect(await promise).toEqual('mock-base64');
  });

  test('call with full color', async () => {
    const promise = calculateBase64('blob-url', true, 128, true);

    expect(mockImageData).toHaveBeenCalledTimes(1);
    expect(mockImageData).toHaveBeenLastCalledWith('blob-url', {
      isFullResolution: true,
      onComplete: expect.anything(),
      onError: expect.any(Function),
    });

    const callback = mockImageData.mock.calls[0][1].onComplete;

    callback({ pngBase64: 'mock-base64-2' });
    expect(await promise).toEqual('mock-base64-2');
  });

  it('rejects a failed grayscale image load', async () => {
    mockImageData.mockImplementation((_src, { onError }) => onError(new Error('decode')));

    await expect(calculateBase64('blob:unreadable', false, 128)).rejects.toThrow('decode');
  });

  it('propagates a rejected full-color decode', async () => {
    mockImageData.mockRejectedValueOnce(new Error('read'));

    await expect(calculateBase64('blob:unreadable', false, 128, true)).rejects.toThrow('read');
  });

  it('rejects an empty canvas result before callers commit', async () => {
    mockImageData.mockImplementation((_src, { onComplete }) => onComplete({ pngBase64: 'data:,' }));

    await expect(calculateBase64('blob:empty', true, 128)).rejects.toThrow();
  });
});
