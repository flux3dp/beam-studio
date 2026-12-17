import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

const mockSetState = jest.fn();
const mockAddBatchCommand = jest.fn();
const mockConvert = jest.fn();

jest.mock('./useImageEdit', () => ({
  useImageEdit: () => ({
    calculateImageData: mockConvert,
    compareBase64: 'compare-base64',
    displayBase64: 'display-base64',
    displayOptions: { shading: false, threshold: 183 },
    setState: mockSetState,
    state: {
      displaySrc: 'mock-src',
      imageHeight: 100,
      imageWidth: 100,
      isShowingOriginal: false,
      origHeight: 100,
      origWidth: 100,
      previewSrc: 'blob:preview',
    },
  }),
}));

const mockSharpen = jest.fn();
const mockLocalSharpen = jest.fn();

jest.mock('@core/helpers/swiftray-editor/client', () => ({
  trySharpen: (...args) => mockLocalSharpen(...args),
}));

jest.mock('@core/helpers/api/open-cv', () => () => ({ sharpen: (...args) => mockSharpen(...args) }));

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: jest.fn(),
  popById: jest.fn(),
}));

jest.mock('@core/helpers/image-edit', () => ({
  addBatchCommand: mockAddBatchCommand,
}));

const mockComparePanel = jest.fn();

jest.mock('./ImageEditComparePanel', () => (props: { content: React.ReactNode }) => {
  mockComparePanel(props);

  return <div>{props.content}</div>;
});

import Sharpen from './Sharpen';

const hintText =
  'Increase Sharpness first. Radius controls how far sharpening extends around an edge, in pixels of the original image.';

describe('test Sharpen', () => {
  const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');

  beforeEach(() => {
    jest.clearAllMocks();
    image.setAttribute('origImage', 'blob:source');
    document.body.appendChild(image);
    global.URL.createObjectURL = jest.fn(() => 'blob:sharp');
    global.URL.revokeObjectURL = jest.fn();
    mockConvert.mockResolvedValue('png:sharp');
    mockSharpen.mockResolvedValue(new Blob());
    mockLocalSharpen.mockReset().mockResolvedValue(new Blob());
  });
  afterEach(() => image.remove());

  it.each(['data-lock', 'data-threshold'] as const)(
    'discards a pending filter after a change to %s',
    async (attribute) => {
      const onClose = jest.fn();
      const { getByRole } = render(<Sharpen element={image} onClose={onClose} src="blob:source" />);

      fireEvent.change(getByRole('spinbutton', { name: 'Sharpness' }), { target: { value: '2' } });
      mockConvert.mockImplementationOnce(async () => {
        image.setAttribute(attribute, attribute === 'data-lock' ? 'true' : '220');

        return 'png:old';
      });

      try {
        await act(async () => mockComparePanel.mock.lastCall[0].onOk());
        expect(mockAddBatchCommand).not.toHaveBeenCalled();
        expect(global.URL.revokeObjectURL).toHaveBeenCalledWith('blob:sharp');
      } finally {
        image.removeAttribute(attribute);
      }
    },
  );

  it('does not split an unmodified image', async () => {
    const onClose = jest.fn();

    render(<Sharpen element={image} onClose={onClose} src="blob:source" />);
    await act(async () => mockComparePanel.mock.lastCall[0].onOk());
    expect(mockAddBatchCommand).not.toHaveBeenCalled();
    expect(mockConvert).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])('one original-resolution sharpening job, cancelled = %s', async (cancel) => {
    const onClose = jest.fn();
    const { getByRole } = render(<Sharpen element={image} onClose={onClose} src="blob:source" />);

    fireEvent.change(getByRole('spinbutton', { name: 'Sharpness' }), { target: { value: '3' } });

    const panel = mockComparePanel.mock.lastCall[0];

    await act(async () => {
      panel.onOk();
      panel.onOk();

      if (cancel) panel.onClose();
    });
    expect(mockLocalSharpen).toHaveBeenCalledTimes(1);
    expect(mockLocalSharpen).toHaveBeenCalledWith('blob:source', 3, 1, expect.any(AbortSignal), {
      shading: false,
      threshold: 183,
    });
    expect(mockSharpen).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);

    if (cancel) {
      expect(mockAddBatchCommand).not.toHaveBeenCalled();
      expect(mockLocalSharpen.mock.lastCall[3].aborted).toBe(true);
      expect(global.URL.createObjectURL).not.toHaveBeenCalled();
    } else {
      expect(mockAddBatchCommand).toHaveBeenCalledWith('Sharpen Image', image, {
        origImage: 'blob:sharp',
        'xlink:href': 'png:sharp',
      });
      expect(global.URL.revokeObjectURL).not.toHaveBeenCalled();
    }
  });

  it('commits the worker display and editable original together without reopening the full-size PNG', async () => {
    const original = new Blob(['original'], { type: 'image/png' });
    const display = new Blob(['g'], { type: 'image/png' });
    const { getByRole } = render(<Sharpen element={image} onClose={jest.fn()} src="blob:source" />);

    mockLocalSharpen.mockResolvedValueOnce({ display, original });
    fireEvent.change(getByRole('spinbutton', { name: 'Sharpness' }), { target: { value: '2' } });
    await act(async () => mockComparePanel.mock.lastCall[0].onOk());
    expect(mockSharpen).not.toHaveBeenCalled();
    expect(mockConvert).not.toHaveBeenCalled();
    expect(global.URL.createObjectURL).toHaveBeenCalledWith(original);
    expect(mockAddBatchCommand).toHaveBeenCalledTimes(1);
    expect(mockAddBatchCommand).toHaveBeenCalledWith('Sharpen Image', image, {
      origImage: 'blob:sharp',
      'xlink:href': 'data:image/png;base64,Zw==',
    });
  });

  it('only uses the compatibility service if a live local render cannot finish', async () => {
    mockLocalSharpen.mockResolvedValueOnce(null);

    const { getByRole } = render(<Sharpen element={image} onClose={jest.fn()} src="blob:source" />);
    const input = getByRole('spinbutton', { name: 'Sharpness' });

    fireEvent.change(input, { target: { value: '3' } });
    await act(async () => fireEvent.blur(input));
    expect(mockLocalSharpen).toHaveBeenCalledWith('blob:preview', 3, 1, expect.any(AbortSignal), undefined);
    expect(mockSharpen).toHaveBeenCalledWith('blob:preview', 3, 1);
    expect(mockSetState).toHaveBeenCalledWith({ displaySrc: 'blob:sharp' });
    expect(mockAddBatchCommand).not.toHaveBeenCalled();
  });

  it('should render end marks, the radius unit and the hint', () => {
    const { getByText } = render(
      <Sharpen
        element={document.createElementNS('http://www.w3.org/2000/svg', 'image')}
        onClose={jest.fn()}
        src="mock-src"
      />,
    );

    const marks = Array.from(document.querySelectorAll('.ant-slider-mark-text')).map((el) => el.textContent);

    expect(marks).toEqual(['0', '20', '0', '100']);
    expect(getByText('Radius (px)')).toBeInTheDocument();
    expect(getByText(hintText)).toBeInTheDocument();
  });

  it('should describe the inputs and sliders with the hint', () => {
    const { getByText } = render(
      <Sharpen
        element={document.createElementNS('http://www.w3.org/2000/svg', 'image')}
        onClose={jest.fn()}
        src="mock-src"
      />,
    );
    const hintId = getByText(hintText).id;

    expect(hintId).toBeTruthy();

    const inputs = document.querySelectorAll('input');

    expect(inputs).toHaveLength(2);
    expect(inputs[0]).toHaveAttribute('aria-label', 'Sharpness');
    expect(inputs[1]).toHaveAttribute('aria-label', 'Radius (px)');
    inputs.forEach((input) => expect(input).toHaveAttribute('aria-describedby', hintId));

    const handles = document.querySelectorAll('[role="slider"]');

    expect(handles).toHaveLength(2);
    expect(handles[0]).toHaveAttribute('aria-label', 'Sharpness');
    expect(handles[1]).toHaveAttribute('aria-label', 'Radius (px)');
    handles.forEach((handle) => expect(handle).toHaveAttribute('aria-describedby', hintId));
  });
});
