import React from 'react';
import { fireEvent, render } from '@testing-library/react';

const mockUseImageEditPanelStore = jest.fn();
const mockSetCornerRadius = jest.fn();
const mockState = {
  cornerRadius: 50,
  setCornerRadius: mockSetCornerRadius,
};

jest.mock('../../store', () => ({
  useImageEditPanelStore: mockUseImageEditPanelStore,
}));
jest.mock('./ShapeSelect', () => () => null);

import CornerRadius from './CornerRadius';

describe('test CornerRadius', () => {
  beforeEach(() => {
    mockUseImageEditPanelStore.mockImplementation((pick?) => {
      if (pick) {
        return pick(mockState);
      }

      return mockState;
    });
  });

  it('should render correctly', () => {
    const { container } = render(<CornerRadius />);

    expect(container).toMatchSnapshot();
  });

  test('setValue', () => {
    const { container } = render(<CornerRadius />);
    const input = container.querySelector('input');

    fireEvent.change(input, { target: { value: '75' } });

    expect(mockSetCornerRadius).toHaveBeenCalledWith(75, false);

    fireEvent.blur(input);
    expect(mockSetCornerRadius).toHaveBeenCalledWith(75, true);
  });

  test('commits the clamped value on blur even before the preview rerenders', () => {
    const { container } = render(<CornerRadius />);
    const input = container.querySelector('input')!;

    fireEvent.change(input, { target: { value: '135' } });
    fireEvent.blur(input);
    expect(mockSetCornerRadius).toHaveBeenCalledWith(100, true);
  });
});
