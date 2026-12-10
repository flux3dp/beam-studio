import React from 'react';

import { render } from '@testing-library/react';

const mockSetState = jest.fn();

jest.mock('./useImageEdit', () => ({
  useImageEdit: () => ({
    calculateImageData: jest.fn(),
    compareBase64: 'compare-base64',
    displayBase64: 'display-base64',
    setState: mockSetState,
    state: {
      displaySrc: 'mock-src',
      imageHeight: 100,
      imageWidth: 100,
      isShowingOriginal: false,
      origHeight: 100,
      origWidth: 100,
      previewSrc: 'mock-src',
    },
  }),
}));

const mockSharpen = jest.fn();

jest.mock('@core/helpers/api/open-cv', () => () => ({ sharpen: (...args) => mockSharpen(...args) }));

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: jest.fn(),
  popById: jest.fn(),
}));

jest.mock('@core/helpers/image-edit', () => ({
  addBatchCommand: jest.fn(),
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
