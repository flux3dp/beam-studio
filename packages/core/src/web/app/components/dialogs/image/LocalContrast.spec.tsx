import React from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

const mockOpenNonstopProgress = jest.fn();
const mockPopById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: (...args: any[]) => mockOpenNonstopProgress(...args),
  popById: (...args: any[]) => mockPopById(...args),
}));

const mockAddBatchCommand = jest.fn();

jest.mock('@core/helpers/image-edit', () => ({
  addBatchCommand: (...args: any[]) => mockAddBatchCommand(...args),
}));

const mockApplyLocalContrast = jest.fn();
const mockGetLocalContrastTileGrid = jest.fn();

jest.mock('@core/helpers/image-edit-panel/local-contrast', () => ({
  applyLocalContrast: (...args: any[]) => mockApplyLocalContrast(...args),
  getLocalContrastTileGrid: (...args: any[]) => mockGetLocalContrastTileGrid(...args),
}));

const mockCalculateImageData = jest.fn();
const mockSetState = jest.fn();
const mockState = {
  displaySrc: 'blob:preview',
  imageHeight: 300,
  imageWidth: 600,
  isShowingOriginal: false,
  origHeight: 3000,
  origWidth: 6000,
  previewSrc: 'blob:preview',
};
let mockImageWidth = 600;

jest.mock('./useImageEdit', () => ({
  useImageEdit: () => ({
    calculateImageData: (...args: any[]) => mockCalculateImageData(...args),
    compareBase64: 'compare-base64',
    displayBase64: 'display-base64',
    setState: (...args: any[]) => mockSetState(...args),
    state: { ...mockState, imageWidth: mockImageWidth },
  }),
}));

jest.mock('./ImageEditComparePanel', () => ({ content, onClose, onOk, title }: any) => (
  <div>
    <div data-testid="title">{title}</div>
    {content}
    <button data-testid="cancel" onClick={onClose} type="button" />
    <button data-testid="ok" onClick={onOk} type="button" />
  </div>
));

jest.mock('antd', () => ({
  InputNumber: ({ max, min, onBlur, onChange, step, value }: any) => (
    <input
      data-testid="strength-input"
      max={max}
      min={min}
      onBlur={onBlur}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
      step={step}
      type="number"
      value={value}
    />
  ),
  Slider: ({ max, min, onChange, onChangeComplete, step, value }: any) => (
    <input
      data-max={max}
      data-min={min}
      data-step={step}
      data-testid="strength-slider"
      onChange={(e) => onChange(Number(e.target.value))}
      onMouseUp={(e) => onChangeComplete(Number((e.target as HTMLInputElement).value))}
      type="range"
      value={value}
    />
  ),
}));

import LocalContrast from './LocalContrast';

const grid = { tilesX: 12, tilesY: 6 };
const mockOnClose = jest.fn();
const element = document.createElementNS('http://www.w3.org/2000/svg', 'image') as SVGImageElement;

const renderPanel = async () => {
  const result = render(<LocalContrast element={element} onClose={mockOnClose} src="blob:full" />);

  // the preview of the default strength, run once the preview image is ready
  await waitFor(() => expect(mockPopById).toHaveBeenCalled());
  jest.clearAllMocks();
  mockApplyLocalContrast.mockResolvedValue('blob:enhanced');
  mockCalculateImageData.mockResolvedValue('result-base64');

  return result;
};

describe('LocalContrast', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockImageWidth = 600;
    mockGetLocalContrastTileGrid.mockReturnValue(grid);
    mockApplyLocalContrast.mockResolvedValue('blob:enhanced');
    mockCalculateImageData.mockResolvedValue('result-base64');
  });

  test('renders the title and a strength slider and input (0-4, step 0.1, default 2)', async () => {
    const { getByTestId, getByText } = await renderPanel();

    expect(getByTestId('title')).toHaveTextContent('Local Contrast');
    expect(getByText('Strength')).toBeInTheDocument();

    const input = getByTestId('strength-input');

    expect(input).toHaveValue(2);
    expect(input).toHaveAttribute('min', '0');
    expect(input).toHaveAttribute('max', '4');
    expect(input).toHaveAttribute('step', '0.1');

    const slider = getByTestId('strength-slider');

    expect(slider).toHaveValue('2');
    expect(slider).toHaveAttribute('data-min', '0');
    expect(slider).toHaveAttribute('data-max', '4');
    expect(slider).toHaveAttribute('data-step', '0.1');
    expect(mockGetLocalContrastTileGrid).not.toHaveBeenCalled(); // memoised across renders
  });

  test('previews the default strength once the preview image is ready', async () => {
    mockImageWidth = 0;

    const { rerender } = render(<LocalContrast element={element} onClose={mockOnClose} src="blob:full" />);

    expect(mockGetLocalContrastTileGrid).toHaveBeenCalledWith(element);
    expect(mockApplyLocalContrast).not.toHaveBeenCalled();

    mockImageWidth = 600;
    rerender(<LocalContrast element={element} onClose={mockOnClose} src="blob:full" />);

    await waitFor(() => expect(mockSetState).toHaveBeenCalledWith({ displaySrc: 'blob:enhanced' }));
    expect(mockApplyLocalContrast).toHaveBeenCalledTimes(1);
    expect(mockApplyLocalContrast).toHaveBeenCalledWith('blob:preview', 2, grid);
    expect(mockOpenNonstopProgress).toHaveBeenCalledWith({ id: 'photo-edit-processing', message: 'Processing' });
    expect(mockPopById).toHaveBeenCalledWith('photo-edit-processing');
    expect(mockAddBatchCommand).not.toHaveBeenCalled();
  });

  test('releasing the slider processes the preview with the new strength and the element grid', async () => {
    const { getByTestId } = await renderPanel();
    const slider = getByTestId('strength-slider');

    fireEvent.change(slider, { target: { value: '3.5' } });
    expect(mockApplyLocalContrast).not.toHaveBeenCalled();
    expect(getByTestId('strength-input')).toHaveValue(3.5);

    fireEvent.mouseUp(slider);
    await waitFor(() => expect(mockSetState).toHaveBeenCalledWith({ displaySrc: 'blob:enhanced' }));
    expect(mockApplyLocalContrast).toHaveBeenCalledTimes(1);
    expect(mockApplyLocalContrast).toHaveBeenCalledWith('blob:preview', 3.5, grid);
    expect(mockOpenNonstopProgress).toHaveBeenCalledTimes(1);
    expect(mockPopById).toHaveBeenCalledWith('photo-edit-processing');
    expect(mockAddBatchCommand).not.toHaveBeenCalled();
    expect(mockOnClose).not.toHaveBeenCalled();
  });

  test('blurring the input processes the preview', async () => {
    const { getByTestId } = await renderPanel();
    const input = getByTestId('strength-input');

    fireEvent.change(input, { target: { value: '1.2' } });
    expect(mockApplyLocalContrast).not.toHaveBeenCalled();

    fireEvent.blur(input);
    await waitFor(() => expect(mockSetState).toHaveBeenCalledWith({ displaySrc: 'blob:enhanced' }));
    expect(mockApplyLocalContrast).toHaveBeenCalledWith('blob:preview', 1.2, grid);
  });

  test('an older preview that finishes late does not replace a newer one', async () => {
    const { getByTestId } = await renderPanel();
    const slider = getByTestId('strength-slider');
    const revokeObjectURL = jest.fn();
    let resolveFirst: (url: string) => void = () => {};

    URL.revokeObjectURL = revokeObjectURL;
    mockApplyLocalContrast.mockReturnValueOnce(
      new Promise<string>((resolve) => {
        resolveFirst = resolve;
      }),
    );
    fireEvent.change(slider, { target: { value: '1' } });
    fireEvent.mouseUp(slider);

    mockApplyLocalContrast.mockResolvedValueOnce('blob:second');
    fireEvent.change(slider, { target: { value: '3' } });
    fireEvent.mouseUp(slider);
    await waitFor(() => expect(mockSetState).toHaveBeenCalledWith({ displaySrc: 'blob:second' }));

    await act(async () => resolveFirst('blob:first'));
    expect(mockSetState).not.toHaveBeenCalledWith({ displaySrc: 'blob:first' });
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:first');
  });

  test('strength 0 skips processing and shows the unprocessed preview', async () => {
    const { getByTestId } = await renderPanel();
    const slider = getByTestId('strength-slider');

    fireEvent.change(slider, { target: { value: '0' } });
    fireEvent.mouseUp(slider);

    expect(mockSetState).toHaveBeenCalledWith({ displaySrc: 'blob:preview' });
    expect(mockApplyLocalContrast).not.toHaveBeenCalled();
    expect(mockOpenNonstopProgress).not.toHaveBeenCalled();
  });

  test('OK processes the full image and adds one undoable command', async () => {
    const { getByTestId } = await renderPanel();

    fireEvent.click(getByTestId('ok'));
    await waitFor(() => expect(mockOnClose).toHaveBeenCalledTimes(1));

    expect(mockApplyLocalContrast).toHaveBeenCalledTimes(1);
    expect(mockApplyLocalContrast).toHaveBeenCalledWith('blob:full', 2, grid);
    expect(mockCalculateImageData).toHaveBeenCalledWith('blob:enhanced');
    expect(mockAddBatchCommand).toHaveBeenCalledTimes(1);
    expect(mockAddBatchCommand).toHaveBeenCalledWith('Local Contrast', element, {
      origImage: 'blob:enhanced',
      'xlink:href': 'result-base64',
    });
    expect(mockSetState).not.toHaveBeenCalled();
    expect(mockPopById).toHaveBeenCalledWith('photo-edit-processing');
  });

  test('OK with strength 0 closes without touching the image', async () => {
    const { getByTestId } = await renderPanel();

    fireEvent.change(getByTestId('strength-slider'), { target: { value: '0' } });
    fireEvent.click(getByTestId('ok'));

    expect(mockOnClose).toHaveBeenCalledTimes(1);
    expect(mockApplyLocalContrast).not.toHaveBeenCalled();
    expect(mockCalculateImageData).not.toHaveBeenCalled();
    expect(mockAddBatchCommand).not.toHaveBeenCalled();
  });

  test('Cancel closes without touching the image', async () => {
    const { getByTestId } = await renderPanel();

    fireEvent.click(getByTestId('cancel'));

    expect(mockOnClose).toHaveBeenCalledTimes(1);
    expect(mockApplyLocalContrast).not.toHaveBeenCalled();
    expect(mockAddBatchCommand).not.toHaveBeenCalled();
  });

  test('a processing failure keeps the dialog open and the image untouched', async () => {
    const { getByTestId } = await renderPanel();
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

    mockApplyLocalContrast.mockRejectedValueOnce(new Error('decode failed'));
    fireEvent.click(getByTestId('ok'));
    await waitFor(() => expect(mockPopById).toHaveBeenCalledWith('photo-edit-processing'));

    expect(consoleError).toHaveBeenCalled();
    expect(mockAddBatchCommand).not.toHaveBeenCalled();
    expect(mockOnClose).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
