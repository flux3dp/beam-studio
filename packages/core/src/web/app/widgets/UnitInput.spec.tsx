import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import UnitInput from './UnitInput';

const mockOnChange = jest.fn();

describe('test UnitInput', () => {
  beforeEach(() => {
    mockOnChange.mockClear();
  });

  it('should render correctly', () => {
    const { container } = render(<UnitInput id="test" underline unit="mm" value={0} />);

    expect(container).toMatchSnapshot();
  });

  test('passes aria-label to the input', () => {
    const { getByRole } = render(<UnitInput aria-label="Line spacing" id="test" value={1} />);

    expect(getByRole('spinbutton', { name: 'Line spacing' })).toHaveAttribute('id', 'test');
  });

  test('the unit can describe the input', () => {
    const { getByRole } = render(
      <UnitInput
        aria-describedby="speed-unit"
        aria-label="Speed"
        id="test"
        unit="mm/s"
        unitId="speed-unit"
        value={1}
      />,
    );

    expect(getByRole('spinbutton', { name: 'Speed' })).toHaveAccessibleDescription('mm/s');
  });

  test('onChange without fireOnChage', () => {
    const { container } = render(<UnitInput id="test" onChange={mockOnChange} value={0} />);
    const input = container.querySelector('input');

    fireEvent.change(input, { target: { value: '1' } });
    expect(mockOnChange).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(mockOnChange).toHaveBeenCalledTimes(1);
    expect(mockOnChange).toHaveBeenCalledWith(1);
  });

  test('onChange with fireOnChage', () => {
    const { container } = render(<UnitInput fireOnChange id="test" onChange={mockOnChange} value={0} />);
    const input = container.querySelector('input');

    fireEvent.change(input, { target: { value: '1' } });
    expect(mockOnChange).toHaveBeenCalledTimes(1);
    expect(mockOnChange).toHaveBeenCalledWith(1);
  });

  test('inch conversion', () => {
    const { container } = render(<UnitInput id="test" isInch onChange={mockOnChange} precision={0} value={25.4} />);
    const input = container.querySelector('input');

    expect(input).toHaveValue('1');
    fireEvent.change(input, { target: { value: '2' } });
    fireEvent.blur(input);
    expect(mockOnChange).toHaveBeenCalledTimes(1);
    expect(mockOnChange).toHaveBeenCalledWith(50.8);
  });

  test('clip min', () => {
    const { container } = render(<UnitInput clipValue id="test" min={10} onChange={mockOnChange} value={0} />);
    const input = container.querySelector('input');

    fireEvent.change(input, { target: { value: '1' } });
    fireEvent.blur(input);
    expect(mockOnChange).toHaveBeenCalledTimes(1);
    expect(mockOnChange).toHaveBeenCalledWith(10);
  });

  test('clip max', () => {
    const { container } = render(<UnitInput clipValue id="test" max={10} onChange={mockOnChange} value={0} />);
    const input = container.querySelector('input');

    fireEvent.change(input, { target: { value: '11' } });
    fireEvent.blur(input);
    expect(mockOnChange).toHaveBeenCalledTimes(1);
    expect(mockOnChange).toHaveBeenCalledWith(10);
  });

  describe('allowExpression', () => {
    test('evaluates arithmetic on Enter', () => {
      const { container } = render(<UnitInput allowExpression id="test" onChange={mockOnChange} value={0} />);
      const input = container.querySelector('input');

      fireEvent.change(input, { target: { value: '50+10' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(mockOnChange).toHaveBeenCalledTimes(1);
      expect(mockOnChange).toHaveBeenCalledWith(60);
    });

    test('evaluates in the displayed unit, then converts inches to mm', () => {
      const { container } = render(
        <UnitInput allowExpression id="test" isInch onChange={mockOnChange} precision={0} value={25.4} />,
      );
      const input = container.querySelector('input');

      fireEvent.change(input, { target: { value: '1+1' } });
      fireEvent.blur(input);
      expect(mockOnChange).toHaveBeenCalledTimes(1);
      expect(mockOnChange).toHaveBeenCalledWith(50.8);
    });

    test('clips the result to min and max', () => {
      const { container } = render(<UnitInput allowExpression id="test" max={100} onChange={mockOnChange} value={0} />);
      const input = container.querySelector('input');

      fireEvent.change(input, { target: { value: '60*2' } });
      fireEvent.blur(input);
      expect(mockOnChange).toHaveBeenCalledWith(100);
    });

    test('invalid input restores the previous value without onChange', () => {
      const { container } = render(<UnitInput allowExpression id="test" onChange={mockOnChange} value={10} />);
      const input = container.querySelector('input');

      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: '5/0' } });
      fireEvent.blur(input);
      expect(mockOnChange).not.toHaveBeenCalled();
      expect(input).toHaveValue('10');
    });

    test('is off by default: only the leading number is read', () => {
      const { container } = render(<UnitInput id="test" onChange={mockOnChange} value={0} />);
      const input = container.querySelector('input');

      fireEvent.change(input, { target: { value: '50+10' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(mockOnChange).toHaveBeenCalledTimes(1);
      expect(mockOnChange).toHaveBeenCalledWith(50);
    });
  });
});
