import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { DEFAULT_CONTROLLER_MM } from '@core/app/constants/boxgen-constants';

import Controller from './Controller';

const mockSetBoxData = jest.fn();

jest.mock('@core/app/stores/boxgenStore', () => ({
  useBoxgenStore: jest.fn(() => ({
    boxData: DEFAULT_CONTROLLER_MM,
    setBoxData: mockSetBoxData,
  })),
}));

jest.mock('./useBoxgenWorkarea', () => () => ({
  lengthUnit: { decimal: 2, unit: 'mm', unitRatio: 1 },
  workarea: { canvasHeight: 210, canvasWidth: 300, label: 'beamo', value: 'fbm1' },
}));

describe('test Controller', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('should render correctly', () => {
    const { container } = render(<Controller />);

    expect(container).toMatchSnapshot();
  });

  test('should call setBoxData when changing volume', () => {
    const { container } = render(<Controller />);

    fireEvent.click(container.querySelector('input[value="inner"]')!);
    expect(mockSetBoxData).toHaveBeenCalledTimes(1);
    expect(mockSetBoxData).toHaveBeenLastCalledWith({
      ...DEFAULT_CONTROLLER_MM,
      depth: 86,
      height: 86,
      volume: 'inner',
      width: 86,
    });
  });

  test('should call setBoxData when changing width', () => {
    const { container } = render(<Controller />);

    // First change to inner
    fireEvent.click(container.querySelector('input[value="inner"]')!);

    // Then change width
    fireEvent.change(container.querySelector('input#width')!, { target: { value: 90 } });
    expect(mockSetBoxData).toHaveBeenCalledTimes(2);
    expect(mockSetBoxData).toHaveBeenLastCalledWith({
      ...DEFAULT_CONTROLLER_MM,
      depth: 86,
      height: 86,
      volume: 'inner',
      width: 96,
    });
  });

  test('says so when a typed dimension is pulled back to the work area limit', () => {
    const { container, queryByText } = render(<Controller />);
    const width = container.querySelector('input#width')!;

    fireEvent.change(width, { target: { value: 500 } });
    expect(queryByText('Set to the maximum, 300 mm.')).not.toBeInTheDocument();
    fireEvent.blur(width);
    expect(queryByText('Set to the maximum, 300 mm.')).toBeInTheDocument();
    expect(mockSetBoxData).toHaveBeenLastCalledWith(expect.objectContaining({ width: 300 }));

    // the note goes with the next edit
    fireEvent.change(width, { target: { value: 120 } });
    expect(queryByText('Set to the maximum, 300 mm.')).not.toBeInTheDocument();
  });

  test('says nothing when the typed dimension is within range', () => {
    const { container, queryByText } = render(<Controller />);
    const depth = container.querySelector('input#depth')!;

    fireEvent.change(depth, { target: { value: 150 } });
    fireEvent.blur(depth);
    expect(queryByText(/Set to the m/)).not.toBeInTheDocument();
  });

  test('says so when a typed height is below the minimum', () => {
    const { container, getByText } = render(<Controller />);
    const height = container.querySelector('input#height')!;

    fireEvent.change(height, { target: { value: 0 } });
    fireEvent.keyDown(height, { key: 'Enter' });
    expect(getByText('Set to the minimum, 1 mm.')).toBeInTheDocument();
  });

  test('shows the work area as a length, not an area', () => {
    const { container } = render(<Controller />);

    expect(container.querySelector('sup')).toBeNull();
    expect(container.textContent).toContain('(300 × 210\u00A0mm)');
  });
});
