import React from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';
import { queryRequired } from '@mocks/queryRequired';

const mockSetState = jest.fn();
const mockCalculateImageData = jest.fn();
const mockAddBatchCommand = jest.fn();
const mockOnClose = jest.fn();
const mockShortcut = jest.fn();
const mockPopById = jest.fn();

jest.mock('./useImageEdit', () => ({
  useImageEdit: () => ({
    calculateImageData: mockCalculateImageData,
    compareBase64: 'compare-base64',
    displayBase64: 'display-base64',
    setState: mockSetState,
    state: {
      displaySrc: 'preview-src',
      imageHeight: 100,
      imageWidth: 100,
      isShowingOriginal: false,
      origHeight: 100,
      origWidth: 100,
      previewSrc: 'preview-src',
    },
  }),
}));

jest.mock(
  './ImageEditComparePanel',
  () =>
    ({ content, onClose, onOk }: { content: React.ReactNode; onClose: () => void; onOk: () => void }) => (
      <div>
        {content}
        <button onClick={onOk}>commit</button>
        <button onClick={onClose}>cancel</button>
      </div>
    ),
);

const mockCurveOperate = jest.fn();

jest.mock('@core/helpers/jimp-helper', () => ({
  curveOperate: (...args) => mockCurveOperate(...args),
}));

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: jest.fn(),
  popById: mockPopById,
}));

jest.mock('@core/helpers/image-edit', () => ({
  addBatchCommand: mockAddBatchCommand,
}));

jest.mock('@core/helpers/shortcuts', () => ({
  off: jest.fn(),
  on: mockShortcut,
}));

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: jest.fn(),
}));

import Curve from './Curve';

const guide =
  'Dark tones are on the left, light tones on the right. Click the curve to add a point. Drag a point up to lighten those tones or down to darken them. Select a point and press Delete or Backspace to remove it.';
const identityMap = [...Array(256).keys()];

let image: SVGImageElement;

const renderCurve = () => render(<Curve element={image} onClose={mockOnClose} src="mock-src" />);

// click the curve at x = 100; the plot sits at (0, 0) in jsdom, so this adds the point (100, 100) on the diagonal
const addPointOnDiagonal = (container: HTMLElement) => {
  const invisiblePath = queryRequired(container, 'svg.curve-control-svg path[stroke="transparent"]');

  fireEvent.click(invisiblePath, { clientX: 100, clientY: 155 });
};

describe('test Curve', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useScreenStore.setState({ isMobile: false });
    image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
    image.setAttribute('origImage', 'mock-src');
    document.body.appendChild(image);
    global.URL.revokeObjectURL = jest.fn();
    mockCalculateImageData.mockReset().mockResolvedValue('png:corrected');
    mockCurveOperate.mockReset().mockResolvedValue('blob:preview');
  });

  afterEach(() => image.remove());

  const dragMidpoint = (container: HTMLElement) => {
    addPointOnDiagonal(container);

    const svg = queryRequired(container, 'svg.curve-control-svg');

    fireEvent.mouseDown(queryRequired(svg, 'rect[x="97"][y="152"]'), { clientX: 100, clientY: 155 });
    fireEvent.mouseMove(svg, { clientX: 100, clientY: 135 });
    fireEvent.mouseUp(svg);
  };

  it('deleting the selected point previews the updated curve immediately', async () => {
    const { container } = renderCurve();

    dragMidpoint(container);
    await waitFor(() => expect(mockSetState).toHaveBeenCalled());
    expect(mockCurveOperate.mock.lastCall[1][100]).toBe(120);
    await act(async () => mockShortcut.mock.lastCall[1]());
    expect(mockCurveOperate).toHaveBeenLastCalledWith('preview-src', identityMap);
  });

  it('confirming the identity lookup keeps the shared bitmap and history intact', async () => {
    const { container, getByText } = renderCurve();

    addPointOnDiagonal(container);
    await act(async () => fireEvent.click(getByText('commit')));
    expect(mockCurveOperate).not.toHaveBeenCalled();
    expect(mockAddBatchCommand).not.toHaveBeenCalled();
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('sends the adjusted original to history exactly once even on rapid OK', async () => {
    const { container, getByText } = renderCurve();

    dragMidpoint(container);
    await waitFor(() => expect(mockSetState).toHaveBeenCalled());
    mockCurveOperate.mockResolvedValue('blob:corrected');
    await act(async () => {
      fireEvent.click(getByText('commit'));
      fireEvent.click(getByText('commit'));
    });
    expect(mockCurveOperate).toHaveBeenCalledTimes(2);
    expect(mockCurveOperate).toHaveBeenLastCalledWith('mock-src', mockCurveOperate.mock.calls[0][1]);
    expect(mockAddBatchCommand).toHaveBeenCalledTimes(1);
    expect(mockAddBatchCommand).toHaveBeenCalledWith('Curve Image', image, {
      origImage: 'blob:corrected',
      'xlink:href': 'png:corrected',
    });
    expect(mockOnClose).toHaveBeenCalledTimes(1);
    expect(mockPopById).toHaveBeenCalledTimes(2);
  });

  it.each(['cancel', 'unmount', 'replace', 'remove'])('discards a delayed conversion after %s', async (action) => {
    const { container, getByText, unmount } = renderCurve();

    dragMidpoint(container);
    await waitFor(() => expect(mockSetState).toHaveBeenCalled());

    let finish!: (result: string) => void;

    mockCurveOperate.mockResolvedValue('blob:unused');
    mockCalculateImageData.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await act(async () => fireEvent.click(getByText('commit')));

    if (action === 'cancel') fireEvent.click(getByText('cancel'));

    if (action === 'unmount') unmount();

    if (action === 'replace') image.setAttribute('origImage', 'blob:replacement');

    if (action === 'remove') image.remove();

    await act(async () => finish('png:late'));
    expect(mockAddBatchCommand).not.toHaveBeenCalled();
    expect(mockOnClose).toHaveBeenCalledTimes(action === 'cancel' ? 1 : 0);
    expect(global.URL.revokeObjectURL).toHaveBeenCalledWith('blob:unused');
    expect(mockPopById).toHaveBeenCalledTimes(2);
  });

  it('should render the guide and describe the plot with it', () => {
    const { getByRole, getByText } = renderCurve();
    const guideElement = getByText(guide);

    expect(getByRole('group', { name: 'Curve' })).toHaveAttribute('aria-describedby', guideElement.id);
  });

  it('should enable Reset after a point is added and restore the identity curve', async () => {
    mockCurveOperate.mockResolvedValue('reset-url');

    const { container, getByRole } = renderCurve();
    const resetButton = getByRole('button', { name: 'Reset' });

    expect(resetButton).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(resetButton);
    expect(mockCurveOperate).not.toHaveBeenCalled();

    addPointOnDiagonal(container);
    expect(container.querySelectorAll('rect')).toHaveLength(3);
    expect(resetButton).toHaveAttribute('aria-disabled', 'false');

    await act(async () => {
      fireEvent.click(resetButton);
    });
    expect(mockCurveOperate).toHaveBeenCalledTimes(1);
    expect(mockCurveOperate).toHaveBeenLastCalledWith('preview-src', identityMap);
    expect(mockSetState).toHaveBeenLastCalledWith({ displaySrc: 'reset-url' });
    expect(container.querySelectorAll('rect')).toHaveLength(2);
    expect(resetButton).toHaveAttribute('aria-disabled', 'true');
  });

  it('should not let an earlier preview overwrite the reset preview', async () => {
    global.URL.revokeObjectURL = jest.fn();

    let resolveDragPreview: (url: string) => void;

    mockCurveOperate
      .mockImplementationOnce(() => new Promise((resolve) => (resolveDragPreview = resolve)))
      .mockResolvedValueOnce('reset-url');

    const { container, getByRole } = renderCurve();

    addPointOnDiagonal(container);

    // drag the new middle point up and release: starts a preview that is still pending
    const svg = queryRequired<SVGSVGElement>(container, 'svg.curve-control-svg');
    const middlePoint = queryRequired(svg, 'rect[x="97"][y="152"]');

    fireEvent.mouseDown(middlePoint, { clientX: 100, clientY: 155 });
    fireEvent.mouseMove(svg, { clientX: 100, clientY: 135 });
    fireEvent.mouseUp(svg);
    expect(mockCurveOperate).toHaveBeenCalledTimes(1);

    await act(async () => {
      fireEvent.click(getByRole('button', { name: 'Reset' }));
    });
    expect(mockCurveOperate).toHaveBeenCalledTimes(2);
    expect(mockCurveOperate).toHaveBeenLastCalledWith('preview-src', identityMap);
    await waitFor(() => expect(mockSetState).toHaveBeenLastCalledWith({ displaySrc: 'reset-url' }));

    await act(async () => {
      resolveDragPreview('drag-url');
    });
    expect(mockSetState).not.toHaveBeenCalledWith({ displaySrc: 'drag-url' });
    expect(global.URL.revokeObjectURL).toHaveBeenCalledWith('drag-url');
  });
});
