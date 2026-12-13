import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';
import { setStorage } from '@core/app/stores/storageStore';

const mockCropper = jest.fn();

jest.mock(
  'cropperjs',
  () =>
    function Cropper(...args) {
      return mockCropper(...args);
    },
);

const mockCalculateBase64 = jest.fn();

jest.mock(
  'helpers/image-edit-panel/calculate-base64',
  () =>
    (...args) =>
      mockCalculateBase64(...args),
);

const mockHandleFinish = jest.fn();

jest.mock(
  'helpers/image-edit-panel/handle-finish',
  () =>
    (...args) =>
      mockHandleFinish(...args),
);

const mockCropImage = jest.fn();

jest.mock('helpers/jimp-helper', () => ({
  cropImage: (...args) => mockCropImage(...args),
}));

const mockOpenNonstopProgress = jest.fn();
const mockPopById = jest.fn();

jest.mock('app/actions/progress-caller', () => ({
  openNonstopProgress: (...args) => mockOpenNonstopProgress(...args),
  popById: (...args) => mockPopById(...args),
}));

const mockPreprocessByUrl = jest.fn();

jest.mock('helpers/image-edit-panel/preprocess', () => ({
  preprocessByUrl: (...args) => mockPreprocessByUrl(...args),
}));

const mockRevokeObjectURL = jest.fn();

const mockImage = {
  getAttribute: jest.fn(),
};
const mockOnClose = jest.fn();

import CropPanel from './CropPanel';

describe('test CropPanel', () => {
  const initialViewport = { height: window.innerHeight, width: window.innerWidth };
  let hostHeight = 320;
  let hostWidth = 480;

  beforeEach(() => {
    jest.resetAllMocks();
    hostWidth = 480;
    hostHeight = 320;
    jest.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
      return this.classList.contains('stage') ? hostWidth : 0;
    });
    jest.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) {
      return this.classList.contains('stage') ? hostHeight : 0;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    window.innerHeight = initialViewport.height;
    window.innerWidth = initialViewport.width;
  });

  beforeEach(() => {
    global.URL.revokeObjectURL = mockRevokeObjectURL;
    mockImage.getAttribute.mockImplementation((key) => {
      if (key === 'data-shading') {
        return 'true';
      }

      if (key === 'data-threshold') {
        return '125';
      }

      if (key === 'data-fullcolor') {
        return null;
      }

      if (key === 'width') {
        return '200';
      }

      if (key === 'height') {
        return '200';
      }

      if (key === 'x') {
        return '100';
      }

      if (key === 'y') {
        return '100';
      }

      return undefined;
    });
  });

  it('should render correctly', async () => {
    mockPreprocessByUrl.mockResolvedValue({
      blobUrl: 'mock-url-1',
      dimension: { height: 100, width: 100, x: 0, y: 0 },
      originalHeight: 200,
      originalWidth: 200,
    });
    mockCalculateBase64.mockResolvedValueOnce('mock-base64-1');

    const { baseElement } = render(
      <CropPanel image={mockImage as unknown as SVGImageElement} onClose={mockOnClose} src="mock-src" />,
    );

    await waitFor(() => {
      mockImage.getAttribute.mockReturnValueOnce('true');
      expect(mockOpenNonstopProgress).toHaveBeenCalledTimes(1);
      expect(mockOpenNonstopProgress).toHaveBeenLastCalledWith({
        id: 'photo-edit-processing',
        message: 'Processing',
      });
      expect(mockPreprocessByUrl).toHaveBeenCalledTimes(1);
      expect(mockPreprocessByUrl).toHaveBeenLastCalledWith('mock-src');
      expect(mockCalculateBase64).toHaveBeenCalledTimes(1);
      expect(mockCalculateBase64).toHaveBeenLastCalledWith('mock-url-1', true, 125, false);
      expect(mockPopById).toHaveBeenCalledTimes(1);
      expect(mockPopById).toHaveBeenLastCalledWith('photo-edit-processing');
    });
    await waitFor(() => expect(baseElement.querySelector('.ant-modal')).not.toHaveClass('ant-zoom-appear'));
    expect(baseElement).toMatchSnapshot();
  });

  it('should render correctly when image is full color', async () => {
    mockPreprocessByUrl.mockResolvedValue({
      blobUrl: 'mock-url-1',
      dimension: { height: 100, width: 100, x: 0, y: 0 },
      originalHeight: 200,
      originalWidth: 200,
    });
    mockImage.getAttribute.mockReset();
    mockImage.getAttribute.mockImplementation((key) => {
      if (key === 'data-shading') {
        return 'true';
      }

      if (key === 'data-threshold') {
        return '125';
      }

      if (key === 'data-fullcolor') {
        return '1';
      }

      if (key === 'width') {
        return '200';
      }

      if (key === 'height') {
        return '200';
      }

      if (key === 'x') {
        return '100';
      }

      if (key === 'y') {
        return '100';
      }

      return undefined;
    });

    mockCalculateBase64.mockResolvedValueOnce('mock-base64-1');

    const { baseElement } = render(
      <CropPanel image={mockImage as unknown as SVGImageElement} onClose={mockOnClose} src="mock-src" />,
    );

    await waitFor(() => {
      expect(mockOpenNonstopProgress).toHaveBeenCalledTimes(1);
      expect(mockOpenNonstopProgress).toHaveBeenLastCalledWith({
        id: 'photo-edit-processing',
        message: 'Processing',
      });
      expect(mockPreprocessByUrl).toHaveBeenCalledTimes(1);
      expect(mockPreprocessByUrl).toHaveBeenLastCalledWith('mock-src');
      expect(mockCalculateBase64).toHaveBeenCalledTimes(1);
      expect(mockCalculateBase64).toHaveBeenLastCalledWith('mock-url-1', true, 125, true);
      expect(mockPopById).toHaveBeenCalledTimes(1);
      expect(mockPopById).toHaveBeenLastCalledWith('photo-edit-processing');
    });
    await waitFor(() => expect(baseElement.querySelector('.ant-modal')).not.toHaveClass('ant-zoom-appear'));
    expect(baseElement).toMatchSnapshot();
  });

  it('should render correctly in mobile', async () => {
    window.innerWidth = 375;
    window.innerHeight = 812;
    hostWidth = 327;
    hostHeight = 508;
    useScreenStore.setState({ isMobile: true });
    mockPreprocessByUrl.mockResolvedValue({
      blobUrl: 'mock-url-1',
      dimension: { height: 100, width: 100, x: 0, y: 0 },
      originalHeight: 200,
      originalWidth: 200,
    });
    mockCalculateBase64.mockResolvedValueOnce('mock-base64-1');

    const { baseElement } = render(
      <CropPanel image={mockImage as unknown as SVGImageElement} onClose={mockOnClose} src="mock-src" />,
    );

    await waitFor(() => {
      expect(mockOpenNonstopProgress).toHaveBeenCalledTimes(1);
      expect(mockOpenNonstopProgress).toHaveBeenLastCalledWith({
        id: 'photo-edit-processing',
        message: 'Processing',
      });
      expect(mockPreprocessByUrl).toHaveBeenCalledTimes(1);
      expect(mockPreprocessByUrl).toHaveBeenLastCalledWith('mock-src');
      expect(mockCalculateBase64).toHaveBeenCalledTimes(1);
      expect(mockCalculateBase64).toHaveBeenLastCalledWith('mock-url-1', true, 125, false);
      expect(mockPopById).toHaveBeenCalledTimes(1);
      expect(mockPopById).toHaveBeenLastCalledWith('photo-edit-processing');
    });
    await waitFor(() => expect(baseElement.querySelector('.ant-modal')).not.toHaveClass('ant-zoom-appear'));
    expect(baseElement).toMatchSnapshot();
  });

  test('cropper apply and complete', async () => {
    mockPreprocessByUrl.mockResolvedValue({
      blobUrl: 'mock-url-1',
      dimension: { height: 100, width: 100, x: 0, y: 0 },
      originalHeight: 200,
      originalWidth: 200,
    });
    mockCalculateBase64.mockResolvedValueOnce('mock-base64-1').mockResolvedValueOnce('mock-base64-2');

    const { baseElement, getByText, unmount } = render(
      <CropPanel image={mockImage as unknown as SVGImageElement} onClose={mockOnClose} src="mock-src" />,
    );

    await waitFor(() => {
      expect(mockPopById).toHaveBeenCalledTimes(1);
      expect(mockPopById).toHaveBeenLastCalledWith('photo-edit-processing');
    });
    await new Promise((r) => setTimeout(r));

    const mockCropperInstance = {
      destroy: jest.fn(),
      getData: jest.fn(),
    };

    mockCropper.mockImplementation(() => mockCropperInstance);

    // apply
    const img = baseElement.querySelector('img');

    fireEvent.load(img);
    expect(mockCropper).toHaveBeenCalledTimes(1);
    expect(mockCropper).toHaveBeenLastCalledWith(
      img,
      expect.objectContaining({
        aspectRatio: Number.NaN,
        autoCropArea: 1,
        minCropBoxHeight: 1,
        minCropBoxWidth: 1,
        viewMode: 2,
        zoomable: false,
      }),
    );
    expect(mockCropperInstance.destroy).not.toHaveBeenCalled();

    const mockImageNatureWidth = jest.spyOn(img, 'naturalWidth', 'get');

    mockImageNatureWidth.mockReturnValue(100);

    const mockImageNatureHeight = jest.spyOn(img, 'naturalHeight', 'get');

    mockImageNatureHeight.mockReturnValue(100);
    mockCropperInstance.getData.mockReturnValue({ height: 80, width: 80, x: 10, y: 10 });
    act(() => mockCropper.mock.lastCall[1].cropend());
    mockCropImage.mockResolvedValueOnce('mock-url-2');
    await act(async () => {
      fireEvent.click(getByText('Crop and Continue'));
      await new Promise((r) => setTimeout(r));
    });
    expect(mockOpenNonstopProgress).toHaveBeenCalledTimes(2);
    expect(mockCropImage).toHaveBeenCalledTimes(1);
    expect(mockCropImage).toHaveBeenLastCalledWith('mock-url-1', 10, 10, 80, 80);
    expect(mockCalculateBase64).toHaveBeenCalledTimes(2);
    expect(mockCalculateBase64).toHaveBeenLastCalledWith('mock-url-2', true, 125, false);
    expect(mockPopById).toHaveBeenCalledTimes(2);

    // complete
    fireEvent.load(img);
    expect(mockCropperInstance.destroy).toHaveBeenCalledTimes(1);
    expect(mockCropper).toHaveBeenCalledTimes(2);
    expect(mockCropper).toHaveBeenLastCalledWith(
      img,
      expect.objectContaining({
        aspectRatio: Number.NaN,
        autoCropArea: 1,
        minCropBoxHeight: 1,
        minCropBoxWidth: 1,
        viewMode: 2,
        zoomable: false,
      }),
    );
    await waitFor(() => expect(baseElement.querySelector('.ant-modal')).not.toHaveClass('ant-zoom-appear'));
    expect(baseElement).toMatchSnapshot();

    mockImageNatureWidth.mockReturnValue(80);
    mockImageNatureHeight.mockReturnValue(80);
    mockCropperInstance.getData.mockReturnValue({ height: 60, width: 60, x: 10, y: 10 });
    mockCropImage.mockResolvedValueOnce('mock-url-3');
    mockCalculateBase64.mockResolvedValueOnce('mock-base64-3');
    await act(async () => {
      fireEvent.click(getByText('OK'));
      await new Promise((r) => setTimeout(r));
    });
    expect(mockOpenNonstopProgress).toHaveBeenCalledTimes(3);
    expect(mockCropImage).toHaveBeenCalledTimes(2);
    expect(mockCropImage).toHaveBeenLastCalledWith('mock-src', 40, 40, 120, 120);
    expect(mockCalculateBase64).toHaveBeenCalledTimes(3);
    expect(mockCalculateBase64).toHaveBeenLastCalledWith('mock-url-3', true, 125, false);
    expect(mockHandleFinish).toHaveBeenCalledTimes(1);
    expect(mockHandleFinish).toHaveBeenLastCalledWith(mockImage, 'mock-url-3', 'mock-base64-3', {
      height: 120,
      width: 120,
      x: 140,
      y: 140,
    });
    expect(mockPopById).toHaveBeenCalledTimes(3);
    expect(mockOnClose).toHaveBeenCalledTimes(1);
    await act(async () => unmount());
    expect(mockRevokeObjectURL).toHaveBeenCalledTimes(2);
    expect(mockRevokeObjectURL).toHaveBeenNthCalledWith(1, 'mock-url-1');
    expect(mockRevokeObjectURL).toHaveBeenNthCalledWith(2, 'mock-url-2');
  });

  test('apply and go back', async () => {
    mockPreprocessByUrl.mockResolvedValue({
      blobUrl: 'mock-url-1',
      dimension: { height: 100, width: 100, x: 0, y: 0 },
      originalHeight: 200,
      originalWidth: 200,
    });
    mockCalculateBase64.mockResolvedValueOnce('mock-base64-1').mockResolvedValueOnce('mock-base64-2');

    const { baseElement, getByText, unmount } = render(
      <CropPanel image={mockImage as unknown as SVGImageElement} onClose={mockOnClose} src="mock-src" />,
    );

    await waitFor(() => {
      expect(mockPopById).toHaveBeenCalledTimes(1);
      expect(mockPopById).toHaveBeenLastCalledWith('photo-edit-processing');
    });
    await new Promise((r) => setTimeout(r));

    const mockCropperInstance = {
      destroy: jest.fn(),
      getData: jest.fn(),
    };

    mockCropper.mockImplementation(() => mockCropperInstance);

    // apply
    const img = baseElement.querySelector('img');

    fireEvent.load(img);
    expect(mockCropper).toHaveBeenCalledTimes(1);
    expect(mockCropper).toHaveBeenLastCalledWith(
      img,
      expect.objectContaining({
        aspectRatio: Number.NaN,
        autoCropArea: 1,
        minCropBoxHeight: 1,
        minCropBoxWidth: 1,
        viewMode: 2,
        zoomable: false,
      }),
    );
    expect(mockCropperInstance.destroy).not.toHaveBeenCalled();

    const mockImageNatureWidth = jest.spyOn(img, 'naturalWidth', 'get');

    mockImageNatureWidth.mockReturnValue(100);

    const mockImageNatureHeight = jest.spyOn(img, 'naturalHeight', 'get');

    mockImageNatureHeight.mockReturnValue(100);
    mockCropperInstance.getData.mockReturnValue({ height: 80, width: 80, x: 10, y: 10 });
    act(() => mockCropper.mock.lastCall[1].cropend());
    mockCropImage.mockResolvedValueOnce('mock-url-2');
    await act(async () => {
      fireEvent.click(getByText('Crop and Continue'));
      await new Promise((r) => setTimeout(r));
    });
    expect(mockOpenNonstopProgress).toHaveBeenCalledTimes(2);
    expect(mockCropImage).toHaveBeenCalledTimes(1);
    expect(mockCropImage).toHaveBeenLastCalledWith('mock-url-1', 10, 10, 80, 80);
    expect(mockCalculateBase64).toHaveBeenCalledTimes(2);
    expect(mockCalculateBase64).toHaveBeenLastCalledWith('mock-url-2', true, 125, false);
    expect(mockPopById).toHaveBeenCalledTimes(2);

    mockCalculateBase64.mockResolvedValueOnce('mock-base64-1');
    expect(mockRevokeObjectURL).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(getByText('Undo Crop'));
      await new Promise((r) => setTimeout(r));
    });
    expect(mockOpenNonstopProgress).toHaveBeenCalledTimes(3);
    expect(mockRevokeObjectURL).toHaveBeenCalledTimes(1);
    expect(mockRevokeObjectURL).toHaveBeenLastCalledWith('mock-url-2');
    expect(mockPopById).toHaveBeenCalledTimes(3);

    expect(mockOnClose).not.toHaveBeenCalled();
    fireEvent.click(getByText('Cancel'));
    expect(mockOnClose).toHaveBeenCalledTimes(1);
    unmount();
    expect(mockRevokeObjectURL).toHaveBeenCalledTimes(2);
    expect(mockRevokeObjectURL).toHaveBeenLastCalledWith('mock-url-1');
  });

  test('change aspect ratio', async () => {
    useScreenStore.setState({ isMobile: true });
    mockPreprocessByUrl.mockResolvedValue({
      blobUrl: 'mock-url-1',
      dimension: { height: 150, width: 100, x: 0, y: 0 },
      originalHeight: 300,
      originalWidth: 200,
    });
    mockCalculateBase64.mockResolvedValueOnce('mock-base64-1').mockResolvedValueOnce('mock-base64-2');

    const { baseElement, getByText, unmount } = render(
      <CropPanel image={mockImage as unknown as SVGImageElement} onClose={mockOnClose} src="mock-src" />,
    );

    await waitFor(() => {
      expect(mockPopById).toHaveBeenCalledTimes(1);
      expect(mockPopById).toHaveBeenLastCalledWith('photo-edit-processing');
    });
    await new Promise((r) => setTimeout(r));

    const mockCropperInstance = {
      destroy: jest.fn(),
      getData: jest.fn(),
    };

    mockCropper.mockImplementation(() => mockCropperInstance);

    const img = baseElement.querySelector('img');

    fireEvent.load(img);
    expect(mockCropper).toHaveBeenCalledTimes(1);
    expect(mockCropper).toHaveBeenLastCalledWith(
      img,
      expect.objectContaining({
        aspectRatio: Number.NaN,
        autoCropArea: 1,
        minCropBoxHeight: 1,
        minCropBoxWidth: 1,
        viewMode: 2,
        zoomable: false,
      }),
    );
    expect(mockCropperInstance.destroy).not.toHaveBeenCalled();

    const ratioSelect = baseElement.querySelector('.ant-select-selector');

    expect(ratioSelect).toHaveTextContent('Free');
    fireEvent.mouseDown(ratioSelect);
    fireEvent.click(getByText('4:3'));
    expect(ratioSelect).toHaveTextContent('4:3');
    expect(mockCropperInstance.destroy).toHaveBeenCalledTimes(1);
    expect(mockCropper).toHaveBeenCalledTimes(2);
    expect(mockCropper).toHaveBeenLastCalledWith(
      img,
      expect.objectContaining({
        aspectRatio: 4 / 3,
        autoCropArea: 1,
        minCropBoxHeight: 1,
        minCropBoxWidth: 1,
        viewMode: 2,
        zoomable: false,
      }),
    );
    fireEvent.mouseDown(ratioSelect);
    fireEvent.click(getByText('Original'));
    expect(ratioSelect).toHaveTextContent('Original');
    expect(mockCropperInstance.destroy).toHaveBeenCalledTimes(2);
    expect(mockCropper).toHaveBeenCalledTimes(3);
    expect(mockCropper).toHaveBeenLastCalledWith(
      img,
      expect.objectContaining({
        aspectRatio: 2 / 3,
        autoCropArea: 1,
        minCropBoxHeight: 1,
        minCropBoxWidth: 1,
        viewMode: 2,
        zoomable: false,
      }),
    );
    unmount();
  });

  const setupLoadedPanel = async (elemWidth = '200', elemHeight = '200') => {
    mockImage.getAttribute.mockImplementation((key) => {
      if (key === 'data-shading') return 'true';

      if (key === 'data-threshold') return '125';

      if (key === 'width') return elemWidth;

      if (key === 'height') return elemHeight;

      if (key === 'x' || key === 'y') return '0';

      return null;
    });
    mockCalculateBase64.mockResolvedValueOnce('mock-base64-1').mockResolvedValueOnce('mock-base64-2');

    const rendered = render(
      <CropPanel image={mockImage as unknown as SVGImageElement} onClose={mockOnClose} src="mock-src" />,
    );

    await waitFor(() => expect(mockPopById).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r));

    const mockCropperInstance = { destroy: jest.fn(), getData: jest.fn() };

    mockCropper.mockImplementation(() => mockCropperInstance);

    const img = rendered.baseElement.querySelector('img');

    fireEvent.load(img);

    return { ...rendered, img, mockCropperInstance };
  };

  test('resizing a staged crop restores the unrounded box and ratio without adding history', async () => {
    mockPreprocessByUrl.mockResolvedValue({
      blobUrl: 'mock-url-1',
      dimension: { height: 100, width: 100, x: 0, y: 0 },
      originalHeight: 200,
      originalWidth: 200,
    });

    const { baseElement, getByRole, getByText, img, mockCropperInstance } = await setupLoadedPanel();
    const naturalWidth = jest.spyOn(img, 'naturalWidth', 'get').mockReturnValue(100);
    const naturalHeight = jest.spyOn(img, 'naturalHeight', 'get').mockReturnValue(100);

    mockCropperInstance.getData.mockReturnValue({ height: 80, width: 80, x: 10, y: 10 });
    act(() => mockCropper.mock.lastCall[1].cropend());
    mockCropImage.mockResolvedValueOnce('mock-url-2');
    fireEvent.click(getByRole('button', { name: 'Crop and Continue' }));
    await waitFor(() => expect(img).toHaveAttribute('src', 'mock-base64-2'));
    naturalWidth.mockReturnValue(80);
    naturalHeight.mockReturnValue(80);
    fireEvent.load(img);
    fireEvent.mouseDown(baseElement.querySelector('.ant-select-selector'));
    fireEvent.click(getByText('4:3'));

    const box = { height: 30.375, width: 40.5, x: 11.25, y: 8.5 };

    mockCropperInstance.getData.mockReturnValue(box);
    act(() => mockCropper.mock.lastCall[1].ready());

    const resized = { destroy: jest.fn(), getData: jest.fn(() => box), setData: jest.fn() };

    mockCropper.mockImplementation(() => resized);
    hostWidth = 320;
    hostHeight = 200;
    fireEvent(window, new Event('resize'));
    await waitFor(() => expect(mockCropper).toHaveBeenCalledTimes(4));
    expect(mockCropper.mock.lastCall[1].aspectRatio).toBe(4 / 3);
    act(() => mockCropper.mock.lastCall[1].ready());
    expect(resized.setData).toHaveBeenCalledWith(box);
    expect(getByRole('button', { name: 'Undo Crop' })).toBeEnabled();
    expect(mockCropImage).toHaveBeenCalledTimes(1);
    fireEvent.click(getByRole('button', { name: 'OK' }));
    await waitFor(() => expect(mockCropImage).toHaveBeenLastCalledWith('mock-src', 42, 38, 82, 60));
  });

  test('desktop layout has crop actions above the image and only Cancel and OK in the footer', async () => {
    useScreenStore.setState({ isMobile: false });
    mockPreprocessByUrl.mockResolvedValue({
      blobUrl: 'mock-url-1',
      dimension: { height: 100, width: 100, x: 0, y: 0 },
      originalHeight: 200,
      originalWidth: 200,
    });

    const { baseElement, getByRole, getByText } = await setupLoadedPanel();
    const topButtons = baseElement.querySelector('.top-buttons');
    const footer = baseElement.querySelector('.ant-modal-footer');

    expect(topButtons).toHaveTextContent('Undo CropCrop and Continue');
    expect(topButtons.nextElementSibling.querySelector('img')).toBeInTheDocument();
    expect(Array.from(footer.querySelectorAll('button')).map((btn) => btn.textContent)).toEqual(['Cancel', 'OK']);
    expect(getByRole('button', { name: 'Undo Crop' })).toBeDisabled();
    // the whole image is selected until the box changes
    expect(getByRole('button', { name: 'Crop and Continue' })).toBeDisabled();
    expect(getByRole('combobox')).toHaveAttribute('aria-labelledby', getByText('Aspect Ratio').id);
    expect(getByText('Crop size (W × H)')).toBeInTheDocument();
    expect(baseElement.querySelector('output')).toHaveTextContent('—');
  });

  test('stage resets the ratio to Free and enables Undo Crop', async () => {
    mockPreprocessByUrl.mockResolvedValue({
      blobUrl: 'mock-url-1',
      dimension: { height: 100, width: 100, x: 0, y: 0 },
      originalHeight: 200,
      originalWidth: 200,
    });

    const { baseElement, getByRole, getByText, img, mockCropperInstance } = await setupLoadedPanel();

    jest.spyOn(img, 'naturalWidth', 'get').mockReturnValue(100);
    jest.spyOn(img, 'naturalHeight', 'get').mockReturnValue(100);

    const ratioSelect = baseElement.querySelector('.ant-select-selector');

    fireEvent.mouseDown(ratioSelect);
    fireEvent.click(getByText('4:3'));
    expect(ratioSelect).toHaveTextContent('4:3');

    mockCropperInstance.getData.mockReturnValue({ height: 60, width: 80, x: 10, y: 20 });
    act(() => mockCropper.mock.lastCall[1].cropend());
    expect(getByRole('button', { name: 'Crop and Continue' })).toBeEnabled();

    mockCropImage.mockResolvedValueOnce('mock-url-2');
    await act(async () => {
      fireEvent.click(getByRole('button', { name: 'Crop and Continue' }));
      await new Promise((r) => setTimeout(r));
    });
    expect(mockCropImage).toHaveBeenLastCalledWith('mock-url-1', 10, 20, 80, 60);
    expect(ratioSelect).toHaveTextContent('Free');
    expect(getByRole('button', { name: 'Undo Crop' })).toBeEnabled();

    fireEvent.load(img);
    expect(mockCropper).toHaveBeenLastCalledWith(img, expect.objectContaining({ aspectRatio: Number.NaN }));
  });

  test('a failed stage keeps the last valid stage', async () => {
    mockPreprocessByUrl.mockResolvedValue({
      blobUrl: 'mock-url-1',
      dimension: { height: 100, width: 100, x: 0, y: 0 },
      originalHeight: 200,
      originalWidth: 200,
    });

    const { getByRole, img, mockCropperInstance } = await setupLoadedPanel();

    jest.spyOn(img, 'naturalWidth', 'get').mockReturnValue(100);
    jest.spyOn(img, 'naturalHeight', 'get').mockReturnValue(100);
    mockCropperInstance.getData.mockReturnValue({ height: 50, width: 50, x: 0, y: 0 });
    act(() => mockCropper.mock.lastCall[1].cropend());
    mockCropImage.mockRejectedValueOnce(new Error('failed'));
    jest.spyOn(console, 'error').mockImplementationOnce(() => {});
    await act(async () => {
      fireEvent.click(getByRole('button', { name: 'Crop and Continue' }));
      await new Promise((r) => setTimeout(r));
    });
    expect(mockPopById).toHaveBeenCalledTimes(2);
    expect(getByRole('button', { name: 'Undo Crop' })).toBeDisabled();
    expect(getByRole('button', { name: 'Crop and Continue' })).toBeEnabled();
  });

  test('crop size is shown in mm with 2 decimals and in inches with 4', async () => {
    mockPreprocessByUrl.mockResolvedValue({
      blobUrl: 'mock-url-1',
      dimension: { height: 50, width: 100, x: 0, y: 0 },
      originalHeight: 100,
      originalWidth: 200,
    });

    // 100 x 50 mm element
    const { baseElement, img, mockCropperInstance } = await setupLoadedPanel('1000', '500');

    jest.spyOn(img, 'naturalWidth', 'get').mockReturnValue(100);
    jest.spyOn(img, 'naturalHeight', 'get').mockReturnValue(50);
    // 1:1 box over the full height
    mockCropperInstance.getData.mockReturnValue({ height: 50, width: 50, x: 0, y: 0 });
    act(() => mockCropper.mock.lastCall[1].ready());

    const output = baseElement.querySelector('output');

    expect(output).toHaveTextContent('50.00 × 50.00 mm');
    expect(output).toHaveAttribute('aria-label', 'Width 50.00 mm, Height 50.00 mm');
    expect(baseElement.querySelector('[role="status"]')).toHaveTextContent('Width 50.00 mm, Height 50.00 mm');

    setStorage('default-units', 'inches');

    try {
      // re-render through a new crop measurement
      act(() => mockCropper.mock.lastCall[1].ready());
      expect(output).toHaveTextContent('1.9685 × 1.9685 in');
    } finally {
      setStorage('default-units', 'mm');
    }
  });
});
