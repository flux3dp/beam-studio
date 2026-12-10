import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';

const mockCreateEventEmitter = jest.fn();
const mockOn = jest.fn();
const mockRemoveListener = jest.fn();

jest.mock('@core/helpers/eventEmitterFactory', () => ({
  createEventEmitter: (...args: any) => mockCreateEventEmitter(...args),
}));

const mockGet = jest.fn();

jest.mock('@core/implementations/storage', () => ({
  get: (...args) => mockGet(...args),
}));

jest.mock('../ObjectPanelItem', () => ({
  Number: ({ id, label, updateValue, value }: any) => (
    <div id={id}>
      {label}
      <div>{value}</div>
      <button onClick={() => updateValue(value + 1)} type="button" />
    </div>
  ),
}));

const mockGetValue = jest.fn();

jest.mock('./utils', () => ({
  getValue: (...args: any) => mockGetValue(...args),
}));

const mockOnChange = jest.fn();

import PositionInput from './PositionInput';

describe('test PositionInput', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockCreateEventEmitter.mockReturnValue({
      on: mockOn,
      removeListener: mockRemoveListener,
    });
  });

  it('should render correctly on desktop', () => {
    useScreenStore.setState({ isMobile: false });

    const { container, rerender } = render(<PositionInput onChange={mockOnChange} type="x" value={0} />);

    expect(container).toMatchSnapshot();
    rerender(<PositionInput onChange={mockOnChange} type="y" value={0} />);
    expect(container).toMatchSnapshot();
    rerender(<PositionInput onChange={mockOnChange} type="x1" value={0} />);
    expect(container).toMatchSnapshot();
    rerender(<PositionInput onChange={mockOnChange} type="y1" value={0} />);
    expect(container).toMatchSnapshot();
    rerender(<PositionInput onChange={mockOnChange} type="x2" value={0} />);
    expect(container).toMatchSnapshot();
    rerender(<PositionInput onChange={mockOnChange} type="y2" value={0} />);
    expect(container).toMatchSnapshot();
    rerender(<PositionInput onChange={mockOnChange} type="cx" value={0} />);
    expect(container).toMatchSnapshot();
    rerender(<PositionInput onChange={mockOnChange} type="cy" value={0} />);
    expect(container).toMatchSnapshot();
  });

  it('should render correctly on mobile', () => {
    useScreenStore.setState({ isMobile: true });

    const { container } = render(<PositionInput onChange={mockOnChange} type="x" value={0} />);

    expect(container).toMatchSnapshot();
  });

  test('onChange on desktop', () => {
    useScreenStore.setState({ isMobile: false });

    const { container } = render(<PositionInput onChange={mockOnChange} type="x" value={0} />);
    const input = container.querySelector('input');

    fireEvent.change(input, { target: { value: 1 } });
    expect(mockOnChange).toHaveBeenCalledTimes(1);
    expect(mockOnChange).toHaveBeenLastCalledWith('x', 1);
  });

  test('UPDATE_DIMENSION_VALUES event on desktop', () => {
    useScreenStore.setState({ isMobile: false });

    const { container, unmount } = render(<PositionInput onChange={mockOnChange} type="x" value={0} />);

    expect(mockCreateEventEmitter).toHaveBeenCalledTimes(1);
    expect(mockOn).toHaveBeenCalledTimes(1);
    expect(mockOn).toHaveBeenNthCalledWith(1, 'UPDATE_DIMENSION_VALUES', expect.any(Function));
    expect(mockRemoveListener).toHaveBeenCalledTimes(0);
    mockGetValue.mockReturnValue(1);

    const handler = mockOn.mock.calls[0][1];

    handler({ x: 10 });
    expect(mockGetValue).toHaveBeenCalledTimes(1);
    expect(mockGetValue).toHaveBeenNthCalledWith(1, { x: 10 }, 'x', {
      allowUndefined: true,
      unit: 'mm',
    });
    expect(container.querySelector('input').value).toBe('1.00');
    unmount();
    expect(mockRemoveListener).toHaveBeenCalledTimes(1);
    expect(mockRemoveListener).toHaveBeenNthCalledWith(1, 'UPDATE_DIMENSION_VALUES', handler);
  });

  test('onChange on mobile', () => {
    useScreenStore.setState({ isMobile: true });

    const { container } = render(<PositionInput onChange={mockOnChange} type="x" value={0} />);
    const button = container.querySelector('button');

    fireEvent.click(button);
    expect(mockOnChange).toHaveBeenCalledTimes(1);
    expect(mockOnChange).toHaveBeenLastCalledWith('x', 1);
  });

  test.each([
    ['x', 'X position'],
    ['y', 'Y position'],
    ['x1', 'Start point X'],
    ['y1', 'Start point Y'],
    ['x2', 'End point X'],
    ['y2', 'End point Y'],
    ['cx', 'Center X'],
    ['cy', 'Center Y'],
  ] as const)('desktop input %s is named "%s"', (type, name) => {
    useScreenStore.setState({ isMobile: false });

    const { getByRole } = render(<PositionInput onChange={mockOnChange} type={type} value={0} />);

    expect(getByRole('textbox', { name })).toHaveAttribute('id', `${type}_position`);
  });

  test('the visible letter labels its input on desktop', () => {
    useScreenStore.setState({ isMobile: false });

    const { getByLabelText, getByText } = render(<PositionInput onChange={mockOnChange} type="x" value={0} />);

    expect(getByText('X').tagName).toBe('LABEL');
    expect(getByLabelText('X')).toHaveAttribute('id', 'x_position');
  });
});
