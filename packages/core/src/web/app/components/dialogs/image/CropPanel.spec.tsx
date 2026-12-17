import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';
import { setStorage } from '@core/app/stores/storageStore';
import { queryRequired } from '@mocks/queryRequired';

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

let image: SVGImageElement;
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
    image.remove();
    jest.restoreAllMocks();
    window.innerHeight = initialViewport.height;
    window.innerWidth = initialViewport.width;
  });

  beforeEach(() => {
    global.URL.revokeObjectURL = mockRevokeObjectURL;
    image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
    image.setAttribute('origImage', 'mock-src');
    // Keep the canvas connected outside the modal snapshots.
    document.implementation.createHTMLDocument().body.appendChild(image);
    image.setAttribute('data-shading', 'true');
    image.setAttribute('data-threshold', '125');
    image.setAttribute('width', '200');
    image.setAttribute('height', '200');
    image.setAttribute('x', '100');
    image.setAttribute('y', '100');
  });

  const getLoadedPreview = async (baseElement: HTMLElement) => {
    const img = queryRequired(baseElement, 'img');

    await waitFor(() => expect(img).toHaveAttribute('src', 'mock-base64-1'));

    return img;
  };

  it('should render correctly', async () => {
    mockPreprocessByUrl.mockResolvedValue({
      blobUrl: 'mock-url-1',
      dimension: { height: 100, width: 100, x: 0, y: 0 },
      originalHeight: 200,
      originalWidth: 200,
    });
    mockCalculateBase64.mockResolvedValueOnce('mock-base64-1');

    const { baseElement } = render(<CropPanel image={image} onClose={mockOnClose} src="mock-src" />);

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

  it('should render correctly when image is full color', async () => {
    mockPreprocessByUrl.mockResolvedValue({
      blobUrl: 'mock-url-1',
      dimension: { height: 100, width: 100, x: 0, y: 0 },
      originalHeight: 200,
      originalWidth: 200,
    });
    image.setAttribute('data-fullcolor', '1');
    mockCalculateBase64.mockResolvedValueOnce('mock-base64-1');

    const { baseElement } = render(<CropPanel image={image} onClose={mockOnClose} src="mock-src" />);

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

    const { baseElement } = render(<CropPanel image={image} onClose={mockOnClose} src="mock-src" />);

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
      <CropPanel image={image} onClose={mockOnClose} src="mock-src" />,
    );

    await waitFor(() => {
      expect(mockPopById).toHaveBeenCalledTimes(1);
      expect(mockPopById).toHaveBeenLastCalledWith('photo-edit-processing');
    });

    const mockCropperInstance = {
      destroy: jest.fn(),
      getData: jest.fn(),
    };

    mockCropper.mockImplementation(() => mockCropperInstance);

    // apply
    const img = await getLoadedPreview(baseElement);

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
    fireEvent.click(getByText('Crop and Continue'));
    await waitFor(() => expect(img).toHaveAttribute('src', 'mock-base64-2'));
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
    fireEvent.click(getByText('OK'));
    await waitFor(() => expect(mockOnClose).toHaveBeenCalledTimes(1));
    expect(mockOpenNonstopProgress).toHaveBeenCalledTimes(3);
    expect(mockCropImage).toHaveBeenCalledTimes(2);
    expect(mockCropImage).toHaveBeenLastCalledWith('mock-src', 40, 40, 120, 120);
    expect(mockCalculateBase64).toHaveBeenCalledTimes(3);
    expect(mockCalculateBase64).toHaveBeenLastCalledWith('mock-url-3', true, 125, false);
    expect(mockHandleFinish).toHaveBeenCalledTimes(1);
    expect(mockHandleFinish).toHaveBeenLastCalledWith(image, 'mock-url-3', 'mock-base64-3', {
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
      <CropPanel image={image} onClose={mockOnClose} src="mock-src" />,
    );

    await waitFor(() => {
      expect(mockPopById).toHaveBeenCalledTimes(1);
      expect(mockPopById).toHaveBeenLastCalledWith('photo-edit-processing');
    });

    const mockCropperInstance = {
      destroy: jest.fn(),
      getData: jest.fn(),
    };

    mockCropper.mockImplementation(() => mockCropperInstance);

    // apply
    const img = await getLoadedPreview(baseElement);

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
    fireEvent.click(getByText('Crop and Continue'));
    await waitFor(() => expect(img).toHaveAttribute('src', 'mock-base64-2'));
    expect(mockOpenNonstopProgress).toHaveBeenCalledTimes(2);
    expect(mockCropImage).toHaveBeenCalledTimes(1);
    expect(mockCropImage).toHaveBeenLastCalledWith('mock-url-1', 10, 10, 80, 80);
    expect(mockCalculateBase64).toHaveBeenCalledTimes(2);
    expect(mockCalculateBase64).toHaveBeenLastCalledWith('mock-url-2', true, 125, false);
    expect(mockPopById).toHaveBeenCalledTimes(2);

    mockCalculateBase64.mockResolvedValueOnce('mock-base64-1');
    expect(mockRevokeObjectURL).not.toHaveBeenCalled();
    fireEvent.click(getByText('Undo Crop'));
    await waitFor(() => expect(img).toHaveAttribute('src', 'mock-base64-1'));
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
      <CropPanel image={image} onClose={mockOnClose} src="mock-src" />,
    );

    await waitFor(() => {
      expect(mockPopById).toHaveBeenCalledTimes(1);
      expect(mockPopById).toHaveBeenLastCalledWith('photo-edit-processing');
    });

    const mockCropperInstance = {
      destroy: jest.fn(),
      getData: jest.fn(),
    };

    mockCropper.mockImplementation(() => mockCropperInstance);

    const img = await getLoadedPreview(baseElement);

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

    const ratioSelect = queryRequired(baseElement, '.ant-select-selector');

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
    image.setAttribute('width', elemWidth);
    image.setAttribute('height', elemHeight);
    image.setAttribute('x', '0');
    image.setAttribute('y', '0');
    mockCalculateBase64.mockResolvedValueOnce('mock-base64-1').mockResolvedValueOnce('mock-base64-2');

    const rendered = render(<CropPanel image={image} onClose={mockOnClose} src="mock-src" />);

    await waitFor(() => expect(mockPopById).toHaveBeenCalledTimes(1));

    const mockCropperInstance = { destroy: jest.fn(), getData: jest.fn() };

    mockCropper.mockImplementation(() => mockCropperInstance);

    const img = await getLoadedPreview(rendered.baseElement);

    fireEvent.load(img);

    return { ...rendered, img, mockCropperInstance };
  };

  const setupRoundedPreview = async () => {
    // Jimp rounds the short preview axis. A scale of 1000 / 600 is incorrect for the other axis.
    mockPreprocessByUrl.mockResolvedValue({
      blobUrl: 'blob:preview',
      dimension: { height: 400, width: 600, x: 0, y: 0 },
      originalHeight: 667,
      originalWidth: 1000,
    });

    const panel = await setupLoadedPanel('1000', '667');

    jest.spyOn(panel.img, 'naturalWidth', 'get').mockReturnValue(600);
    jest.spyOn(panel.img, 'naturalHeight', 'get').mockReturnValue(400);
    panel.mockCropperInstance.getData.mockReturnValue({ height: 100, width: 300, x: 300, y: 300 });
    act(() => mockCropper.mock.lastCall[1].ready());

    return panel;
  };

  test('an untouched rounded preview keeps every original pixel and does not split a placement', async () => {
    const { getByText, mockCropperInstance } = await setupRoundedPreview();

    mockCropperInstance.getData.mockReturnValue({ height: 400, width: 600, x: 0, y: 0 });
    await act(async () => fireEvent.click(getByText('OK')));
    expect(mockCropImage).not.toHaveBeenCalled();
    expect(mockHandleFinish).not.toHaveBeenCalled();
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  test('OK maps both edges to the original pixels, defaults absent positions to zero and commits once', async () => {
    const { getByText } = await setupRoundedPreview();

    image.removeAttribute('x');
    image.removeAttribute('y');
    mockCropImage.mockResolvedValue('blob:crop');
    await act(async () => {
      fireEvent.click(getByText('OK'));
      fireEvent.click(getByText('OK'));
    });
    expect(mockCropImage).toHaveBeenCalledTimes(1);
    expect(mockCropImage).toHaveBeenCalledWith('mock-src', 500, 500, 500, 167);
    expect(mockHandleFinish).toHaveBeenCalledTimes(1);
    expect(mockHandleFinish).toHaveBeenCalledWith(image, 'blob:crop', 'mock-base64-2', {
      height: 167,
      width: 500,
      x: 500,
      y: 500,
    });
    expect(mockRevokeObjectURL).not.toHaveBeenCalledWith('blob:crop');
  });

  test('does not leave an unusable crop dialog open after the initial photo decode fails', async () => {
    mockPreprocessByUrl.mockRejectedValueOnce(new Error('broken source'));
    render(<CropPanel image={image} onClose={mockOnClose} src="mock-src" />);
    await waitFor(() => expect(mockPopById).toHaveBeenCalledTimes(1));
    expect(mockOnClose).toHaveBeenCalledTimes(1);
    expect(mockHandleFinish).not.toHaveBeenCalled();
  });

  test('a selection smaller than one preview pixel hides the previous size and disables crop actions', async () => {
    const { baseElement, getByRole, mockCropperInstance } = await setupRoundedPreview();

    mockCropperInstance.getData.mockReturnValue({ height: 30, width: 0.3, x: 15, y: 20 });
    act(() => mockCropper.mock.lastCall[1].cropend());

    expect(baseElement.querySelector('output')).toHaveTextContent('—');
    expect(getByRole('button', { name: 'OK' })).toBeDisabled();
    expect(getByRole('button', { name: 'Crop and Continue' })).toBeDisabled();
    mockCropperInstance.getData.mockReturnValue({ height: 30, width: 3, x: 15, y: 20 });
    act(() => mockCropper.mock.lastCall[1].cropend());
    expect(getByRole('button', { name: 'OK' })).toBeEnabled();
  });

  test('a letterboxed crop keeps the source pixel size and aligned left margin', async () => {
    image.setAttribute('preserveAspectRatio', 'xMaxYMid meet');
    mockPreprocessByUrl.mockResolvedValue({
      blobUrl: 'mock-url-1',
      dimension: { height: 100, width: 100, x: 0, y: 0 },
      originalHeight: 200,
      originalWidth: 200,
    });

    const { baseElement, getByText, img, mockCropperInstance } = await setupLoadedPanel('600', '400');

    jest.spyOn(img, 'naturalWidth', 'get').mockReturnValue(100);
    jest.spyOn(img, 'naturalHeight', 'get').mockReturnValue(100);
    mockCropperInstance.getData.mockReturnValue({ height: 50, width: 50, x: 25, y: 25 });
    act(() => mockCropper.mock.lastCall[1].ready());
    mockCropImage.mockResolvedValueOnce('blob:crop');
    await act(async () => fireEvent.click(getByText('OK')));
    expect(mockHandleFinish).toHaveBeenCalledWith(image, 'blob:crop', 'mock-base64-2', {
      height: 200,
      width: 200,
      x: 300,
      y: 100,
    });
    expect(baseElement.querySelector('output')).toHaveTextContent('20.00 × 20.00 mm');
  });

  test('an invalid box or failed crop never reaches the write boundary and can be retried', async () => {
    const { getByText, mockCropperInstance } = await setupRoundedPreview();

    mockCropperInstance.getData.mockReturnValueOnce({ height: 0, width: 0, x: 0, y: 0 });
    await act(async () => fireEvent.click(getByText('OK')));
    expect(mockCropImage).not.toHaveBeenCalled();
    mockCropImage.mockResolvedValueOnce(null).mockResolvedValueOnce('blob:retry');
    await act(async () => fireEvent.click(getByText('OK')));
    expect(mockCalculateBase64).toHaveBeenCalledTimes(1);
    expect(mockHandleFinish).not.toHaveBeenCalled();
    expect(mockOnClose).not.toHaveBeenCalled();
    expect(mockPopById).toHaveBeenCalledTimes(2);
    await act(async () => fireEvent.click(getByText('OK')));
    expect(mockHandleFinish).toHaveBeenCalledTimes(1);
  });

  test.each(['cancel', 'unmount', 'replace', 'remove'])(
    'late display conversion after %s drops only the unused crop',
    async (action) => {
      const { getByText, unmount } = await setupRoundedPreview();
      let finish!: (result: string) => void;

      mockCropImage.mockResolvedValueOnce('blob:late');
      mockCalculateBase64.mockReset().mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            finish = resolve;
          }),
      );
      await act(async () => fireEvent.click(getByText('OK')));

      if (action === 'cancel') fireEvent.click(getByText('Cancel'));

      if (action === 'unmount') unmount();

      if (action === 'replace') image.setAttribute('origImage', 'blob:new');

      if (action === 'remove') image.remove();

      await act(async () => finish('png:late'));
      expect(mockHandleFinish).not.toHaveBeenCalled();
      expect(mockOnClose).toHaveBeenCalledTimes(action === 'cancel' ? 1 : 0);
      expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:late');
      expect(mockRevokeObjectURL).not.toHaveBeenCalledWith('mock-src');
      expect(mockPopById).toHaveBeenCalledTimes(2);
    },
  );

  test('a failed undo preserves the working preview and its offset for the final crop', async () => {
    const { getByText, img, mockCropperInstance } = await setupRoundedPreview();

    mockCropImage.mockResolvedValueOnce('blob:step').mockResolvedValueOnce('blob:crop');
    await act(async () => fireEvent.click(getByText('Crop and Continue')));
    jest.spyOn(img, 'naturalWidth', 'get').mockReturnValue(300);
    jest.spyOn(img, 'naturalHeight', 'get').mockReturnValue(100);
    fireEvent.load(img);
    mockCropperInstance.getData.mockReturnValue({ height: 100, width: 300, x: 0, y: 0 });
    act(() => mockCropper.mock.lastCall[1].ready());
    mockCalculateBase64.mockRejectedValueOnce(new Error('failed')).mockResolvedValueOnce('png:crop');
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await act(async () => fireEvent.click(getByText('Undo Crop')));
    expect(mockRevokeObjectURL).not.toHaveBeenCalledWith('blob:step');
    expect(getByText('Undo Crop').closest('button')).toBeEnabled();
    await act(async () => fireEvent.click(getByText('OK')));
    expect(mockCropImage).toHaveBeenLastCalledWith('mock-src', 500, 500, 500, 167);
  });

  test('resizing a staged crop restores the unrounded box and ratio without adding history', async () => {
    mockPreprocessByUrl.mockResolvedValue({
      blobUrl: 'mock-url-1',
      dimension: { height: 100, width: 100, x: 0, y: 0 },
      originalHeight: 200,
      originalWidth: 200,
    });

    const { getByLabelText, getByText, img, mockCropperInstance } = await setupLoadedPanel();
    const naturalWidth = jest.spyOn(img, 'naturalWidth', 'get').mockReturnValue(100);
    const naturalHeight = jest.spyOn(img, 'naturalHeight', 'get').mockReturnValue(100);

    mockCropperInstance.getData.mockReturnValue({ height: 80, width: 80, x: 10, y: 10 });
    act(() => mockCropper.mock.lastCall[1].cropend());
    mockCropImage.mockResolvedValueOnce('mock-url-2');
    await act(async () => fireEvent.click(getByText('Crop and Continue')));
    expect(img).toHaveAttribute('src', 'mock-base64-2');
    naturalWidth.mockReturnValue(80);
    naturalHeight.mockReturnValue(80);
    fireEvent.load(img);
    fireEvent.mouseDown(getByLabelText('Aspect Ratio', { selector: '[role="combobox"]' }));
    fireEvent.click(getByText('4:3'));

    const box = { height: 30.375, width: 40.5, x: 11.25, y: 8.5 };

    mockCropperInstance.getData.mockReturnValue(box);
    act(() => mockCropper.mock.lastCall[1].ready());

    const resized = { destroy: jest.fn(), getData: jest.fn(() => box), setData: jest.fn() };

    mockCropper.mockImplementation(() => resized);
    hostWidth = 320;
    hostHeight = 200;

    // useImageDialogSize measures the new stage on the next animation frame.
    await act(async () => {
      fireEvent(window, new Event('resize'));
      await new Promise((resolve) => requestAnimationFrame(resolve));
    });

    expect(mockCropper).toHaveBeenCalledTimes(4);
    expect(mockCropper.mock.lastCall[1].aspectRatio).toBe(4 / 3);
    act(() => mockCropper.mock.lastCall[1].ready());
    expect(resized.setData).toHaveBeenCalledWith(box);
    expect(getByText('Undo Crop').closest('button')).toBeEnabled();
    expect(mockCropImage).toHaveBeenCalledTimes(1);
    await act(async () => fireEvent.click(getByText('OK')));
    expect(mockCropImage).toHaveBeenLastCalledWith('mock-src', 42, 38, 82, 60);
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
    const footer = queryRequired(baseElement, '.ant-modal-footer');

    expect(topButtons).toHaveTextContent('Undo CropCrop and Continue');
    expect(baseElement.querySelector('.top-buttons + .stage img')).toBeInTheDocument();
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

    const ratioSelect = queryRequired(baseElement, '.ant-select-selector');

    fireEvent.mouseDown(ratioSelect);
    fireEvent.click(getByText('4:3'));
    expect(ratioSelect).toHaveTextContent('4:3');

    mockCropperInstance.getData.mockReturnValue({ height: 60, width: 80, x: 10, y: 20 });
    act(() => mockCropper.mock.lastCall[1].cropend());
    expect(getByRole('button', { name: 'Crop and Continue' })).toBeEnabled();

    mockCropImage.mockResolvedValueOnce('mock-url-2');
    fireEvent.click(getByRole('button', { name: 'Crop and Continue' }));
    await waitFor(() => expect(img).toHaveAttribute('src', 'mock-base64-2'));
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
    fireEvent.click(getByRole('button', { name: 'Crop and Continue' }));
    await waitFor(() => expect(mockPopById).toHaveBeenCalledTimes(2));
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

  const openCustom = async (box = { height: 415, width: 600, x: 0, y: 0 }) => {
    mockPreprocessByUrl.mockResolvedValueOnce({
      blobUrl: 'blob:thumb',
      dimension: { height: 415, width: 600, x: 0, y: 0 },
      originalHeight: 540,
      originalWidth: 780,
    });

    const panel = await setupLoadedPanel('2080', '1440');

    image.setAttribute('x', '460');
    image.setAttribute('y', '280');
    jest.spyOn(panel.img, 'naturalWidth', 'get').mockReturnValue(600);
    jest.spyOn(panel.img, 'naturalHeight', 'get').mockReturnValue(415);
    panel.mockCropperInstance.getData.mockReturnValue(box);
    act(() => mockCropper.mock.lastCall[1].ready());

    const ratio = queryRequired(panel.baseElement, '.ant-select-selector');

    fireEvent.mouseDown(ratio);
    fireEvent.click(panel.getByText('Custom size'));

    const width = panel.getByLabelText('Width (mm)');
    const height = panel.getByLabelText('Height (mm)');
    const edit = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
    const output = queryRequired(panel.baseElement, 'output');

    return { ...panel, edit, height, output, ratio, width };
  };

  test('a rotary-warped bitmap keeps the existing ratios without offering custom dimensions', async () => {
    image.setAttribute('data-trapezoid', '{"a":10,"b":20,"origImage":"blob:unwarped"}');

    const { baseElement, getByText, queryByText } = await setupRoundedPreview();

    fireEvent.mouseDown(queryRequired(baseElement, '.ant-select-selector'));
    expect(queryByText('Custom size')).not.toBeInTheDocument();
    fireEvent.click(getByText('4:3'));
    expect(mockCropper.mock.lastCall[1].aspectRatio).toBe(4 / 3);
  });

  test('the displayed maximum is a usable input when one pixel is a repeating fraction of a millimeter', async () => {
    const { edit, getByText, queryByText, width } = await openCustom({ height: 415, width: 301, x: 0, y: 0 });

    // 391 source pixels at the current center allow 104.2666… mm.
    edit(width, '');
    edit(width, '104.27');
    expect(getByText(/Maximum size/)).toHaveTextContent('104.26 × 144.00 mm');
    edit(width, '104.26');
    expect(queryByText(/Maximum size/)).not.toBeInTheDocument();
    expect(width).toHaveAttribute('aria-invalid', 'false');
  });

  test('a locked square reports the shorter side as its maximum and marks both linked fields', async () => {
    const { baseElement, edit, getByText, height, width } = await openCustom();

    edit(width, '120');
    edit(height, '120');
    fireEvent.click(getByText('Lock Aspect'));
    edit(width, '180');
    expect(getByText(/Maximum size/)).toHaveTextContent('144.00 × 144.00 mm');
    expect(width).toHaveAttribute('aria-invalid', 'true');
    expect(height).toHaveAttribute('aria-invalid', 'true');
    expect(getByText('OK').closest('button')).toBeDisabled();
    edit(width, '144');
    expect(baseElement.querySelector('output')).toHaveTextContent('144.00 × 144.00 mm · 540 × 540 px');
    expect(getByText('OK').closest('button')).toBeEnabled();
  });

  test('a width-limited ratio floors the linked height and restores independent limits on unlock', async () => {
    const { edit, getByText, height, width } = await openCustom();

    edit(width, '120');
    edit(height, '80');
    fireEvent.click(getByText('Lock Aspect'));
    edit(height, '140');
    expect(getByText(/Maximum size/)).toHaveTextContent('208.00 × 138.66 mm');
    expect(height).toHaveAttribute('aria-invalid', 'true');
    fireEvent.click(getByText(/Lock Aspect/));
    expect(getByText(/Maximum size/)).toHaveTextContent('208.00 × 144.00 mm');
    expect(width).toHaveAttribute('aria-invalid', 'true');
    expect(height).toHaveAttribute('aria-invalid', 'false');
  });

  test('custom size on a downsampled preview crops 120 × 80 mm from the original center', async () => {
    const { edit, getByText, height, output, width } = await openCustom();

    expect(width).toHaveValue(208);
    expect(height).toHaveValue(144);
    edit(width, '120');
    edit(height, '80');
    expect(output).toHaveTextContent('120.00 × 80.00 mm · 450 × 300 px');
    expect(mockCropImage).not.toHaveBeenCalled();
    mockCropImage.mockResolvedValue('blob:card');
    await act(async () => fireEvent.click(getByText('OK')));
    expect(mockCropImage).toHaveBeenCalledWith('mock-src', 165, 120, 450, 300);
    expect(mockHandleFinish).toHaveBeenCalledTimes(1);
    expect(mockHandleFinish).toHaveBeenCalledWith(image, 'blob:card', 'mock-base64-2', {
      height: 800,
      width: 1200,
      x: 900,
      y: 600,
    });
  });

  test('a locked 3:2 crop holds its center and ratio across repeated edits, resize and unit changes', async () => {
    const { edit, getByLabelText, getByText, height, output, width } = await openCustom();

    edit(width, '120');
    edit(height, '80');
    fireEvent.click(getByText('Lock Aspect'));

    for (let i = 0; i < 10; i++) {
      edit(width, '144');
      expect(height).toHaveValue(96);
      edit(height, '80');
      expect(width).toHaveValue(120);
    }

    edit(width, '144');
    expect(output).toHaveTextContent('144.00 × 96.00 mm · 540 × 360 px');
    setStorage('default-units', 'inches');

    try {
      // The storage test double only supplies the new unit on the next render.
      hostHeight = 210;
      await act(async () => {
        fireEvent(window, new Event('resize'));
        await new Promise((resolve) => requestAnimationFrame(resolve));
      });
      expect(mockCropper).toHaveBeenCalledTimes(1);
      expect(getByLabelText('Width (in)')).toHaveValue(5.6693);
      expect(getByText(/Lock Aspect/)).toHaveTextContent('3 : 2');
      mockCropImage.mockResolvedValue('blob:card');
      await act(async () => fireEvent.click(getByText('OK')));
      expect(mockCropImage).toHaveBeenCalledWith('mock-src', 120, 90, 540, 360);
      expect(mockHandleFinish).toHaveBeenCalledWith(image, 'blob:card', 'mock-base64-2', {
        height: 960,
        width: 1440,
        x: 780,
        y: 520,
      });
    } finally {
      act(() => setStorage('default-units', 'mm'));
    }
  });

  test('invalid input keeps the previous box until an explicit recenter, and Cancel never writes', async () => {
    const { baseElement, edit, getByText, output, width } = await openCustom({ height: 415, width: 300, x: 0, y: 0 });
    const frame = queryRequired(baseElement, '.frame');

    expect(output).toHaveTextContent('104.00 × 144.00 mm');

    for (const value of ['', '-1', '0', '0.1', '120']) {
      edit(width, value);
      expect(getByText(/Maximum size/)).toHaveTextContent('104.00 × 144.00 mm');
      expect(width).toHaveAttribute('aria-invalid', 'true');
      expect(baseElement.querySelector('input[aria-label="Height (mm)"]')).toHaveAttribute('aria-invalid', 'false');
      expect(frame).toHaveStyle({ left: '0%', width: '50%' });
      expect(getByText('OK').closest('button')).toBeDisabled();
      expect(getByText('Crop and Continue').closest('button')).toBeDisabled();
    }

    expect(width).toHaveValue(120);
    fireEvent.click(getByText('Center crop'));
    expect(getByText('OK').closest('button')).toBeEnabled();
    expect(baseElement.querySelector('output')).toHaveTextContent('120.00 × 144.00 mm');
    fireEvent.click(getByText('Cancel'));
    expect(mockOnClose).toHaveBeenCalledTimes(1);
    expect(mockCropImage).not.toHaveBeenCalled();
    expect(mockHandleFinish).not.toHaveBeenCalled();
  });

  test('rounded dimensions require consent and arrow keys move the actual crop one source pixel', async () => {
    const { baseElement, edit, getByText, height, output, width } = await openCustom();

    edit(width, '120.2');
    edit(height, '80');
    expect(width).toHaveValue(120.2);
    expect(output).toHaveTextContent('120.27 × 80.00 mm · 451 × 300 px');
    expect(getByText('OK').closest('button')).toBeDisabled();
    expect(getByText('Crop and Continue').closest('button')).toBeDisabled();
    fireEvent.click(getByText('Use the rounded size shown above'));
    expect(getByText('OK').closest('button')).toBeEnabled();
    edit(width, '120.3');
    expect(getByText('OK').closest('button')).toBeDisabled();
    fireEvent.keyDown(queryRequired(baseElement, '.frame'), { key: 'ArrowRight' });
    fireEvent.click(getByText('Use the rounded size shown above'));
    mockCropImage.mockResolvedValue('blob:card');
    await act(async () => fireEvent.click(getByText('OK')));
    expect(mockCropImage).toHaveBeenCalledWith('mock-src', 166, 120, 451, 300);
  });

  test('a custom working crop anchors the next preset to its exact source pixels', async () => {
    const { edit, getByText, height, img, mockCropperInstance, ratio, width } = await openCustom();

    edit(width, '120');
    edit(height, '80');
    mockCropImage.mockResolvedValueOnce('blob:step').mockResolvedValueOnce('blob:card');
    mockPreprocessByUrl.mockResolvedValueOnce({
      blobUrl: 'blob:step',
      dimension: { height: 300, width: 450, x: 0, y: 0 },
      originalHeight: 300,
      originalWidth: 450,
    });
    await act(async () => fireEvent.click(getByText('Crop and Continue')));
    expect(mockCropImage).toHaveBeenCalledWith('mock-src', 165, 120, 450, 300);
    expect(mockHandleFinish).not.toHaveBeenCalled();
    expect(ratio).toHaveTextContent('Free');
    jest.spyOn(img, 'naturalWidth', 'get').mockReturnValue(450);
    jest.spyOn(img, 'naturalHeight', 'get').mockReturnValue(300);
    fireEvent.load(img);
    fireEvent.mouseDown(ratio);
    fireEvent.click(getByText('1:1'));
    mockCropperInstance.getData.mockReturnValue({ height: 300, width: 300, x: 75, y: 0 });
    act(() => mockCropper.mock.lastCall[1].ready());
    mockCalculateBase64.mockResolvedValueOnce('png:card');
    await act(async () => fireEvent.click(getByText('OK')));
    expect(mockCropImage).toHaveBeenLastCalledWith('mock-src', 240, 120, 300, 300);
    expect(mockHandleFinish).toHaveBeenCalledTimes(1);
  });

  test.each(['commit', 'undo'])(
    'a solid-color preview shared by two source crops stays editable through %s',
    async (action) => {
      const dimension = { height: 600, width: 600, x: 0, y: 0 };

      mockPreprocessByUrl
        .mockResolvedValueOnce({ blobUrl: 'blob:first', dimension, originalHeight: 1200, originalWidth: 1200 })
        .mockResolvedValueOnce({ blobUrl: 'blob:second', dimension, originalHeight: 900, originalWidth: 900 });

      const { baseElement, getByLabelText, getByText, img, mockCropperInstance } = await setupLoadedPanel(
        '1200',
        '1200',
      );

      jest.spyOn(img, 'naturalWidth', 'get').mockReturnValue(600);
      jest.spyOn(img, 'naturalHeight', 'get').mockReturnValue(600);
      mockCropperInstance.getData.mockReturnValue(dimension);
      act(() => mockCropper.mock.lastCall[1].ready());
      mockCalculateBase64.mockReset().mockResolvedValue('mock-base64-1');
      mockCropImage.mockResolvedValueOnce('blob:step').mockResolvedValueOnce('blob:final');
      fireEvent.mouseDown(queryRequired(baseElement, '.ant-select-selector'));
      fireEvent.click(getByText('Custom size'));
      fireEvent.change(getByLabelText('Width (mm)'), { target: { value: '90' } });
      fireEvent.change(getByLabelText('Height (mm)'), { target: { value: '90' } });
      await act(async () => fireEvent.click(getByText('Crop and Continue')));
      expect(mockCropImage).toHaveBeenCalledWith('mock-src', 150, 150, 900, 900);

      // Same 600×600 pixels, so the browser does not dispatch a second load event.
      expect(mockCropper).toHaveBeenCalledTimes(2);
      act(() => mockCropper.mock.lastCall[1].ready());
      expect(baseElement.querySelector('output')).toHaveTextContent('90.00 × 90.00 mm');

      if (action === 'undo') {
        await act(async () => fireEvent.click(getByText('Undo Crop')));
        expect(mockCropper).toHaveBeenCalledTimes(3);
        act(() => mockCropper.mock.lastCall[1].ready());
        expect(baseElement.querySelector('output')).toHaveTextContent('120.00 × 120.00 mm');
        mockCropperInstance.getData.mockReturnValue({ height: 300, width: 300, x: 150, y: 150 });
      }

      await act(async () => fireEvent.click(getByText('OK')));

      if (action === 'undo') expect(mockCropImage).toHaveBeenLastCalledWith('mock-src', 300, 300, 600, 600);
      else expect(mockCropImage).toHaveBeenLastCalledWith('mock-src', 150, 150, 900, 900);

      expect(mockHandleFinish).toHaveBeenCalledTimes(1);
    },
  );

  test('canceling a custom working step discards the cropped image and its late preview', async () => {
    const { edit, getByText, width } = await openCustom();
    let resolvePreview!: (value: unknown) => void;

    edit(width, '192');
    mockCropImage.mockResolvedValueOnce('blob:step');
    mockPreprocessByUrl.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePreview = resolve;
        }),
    );
    await act(async () => fireEvent.click(getByText('Crop and Continue')));
    expect(mockCropImage).toHaveBeenCalledWith('mock-src', 30, 0, 720, 540);
    fireEvent.click(getByText('Cancel'));
    await act(async () =>
      resolvePreview({
        blobUrl: 'blob:late',
        dimension: { height: 450, width: 600, x: 0, y: 0 },
      }),
    );
    expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:step');
    expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:late');
    expect(mockRevokeObjectURL).not.toHaveBeenCalledWith('mock-src');
    expect(mockHandleFinish).not.toHaveBeenCalled();
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  test('leaving custom mode discards an invalid draft and restores preset behavior', async () => {
    const { edit, getByText, mockCropperInstance, queryByLabelText, ratio, width } = await openCustom();

    edit(width, '999');
    fireEvent.mouseDown(ratio);
    fireEvent.click(getByText('4:3'));
    expect(queryByLabelText('Width (mm)')).toBeNull();
    expect(mockCropper.mock.lastCall[1].aspectRatio).toBe(4 / 3);
    mockCropperInstance.getData.mockReturnValue({ height: 300, width: 400, x: 100, y: 0 });
    act(() => mockCropper.mock.lastCall[1].ready());
    mockCropImage.mockResolvedValue('blob:preset');
    await act(async () => fireEvent.click(getByText('OK')));
    expect(mockCropImage).toHaveBeenCalledWith('mock-src', 130, 0, 520, 390);
  });
});
