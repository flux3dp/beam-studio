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

  test('fixed decimal places follow the displayed unit and external value without committing rounded text', () => {
    const { getByRole, rerender } = render(<UnitInput displayFractionDigits={2} onChange={mockOnChange} value={24} />);
    const input = getByRole('spinbutton');

    expect(input).toHaveValue('24.00');
    rerender(<UnitInput displayFractionDigits={4} isInch onChange={mockOnChange} value={24} />);
    expect(input).toHaveValue('0.9449');
    fireEvent.focus(input);
    fireEvent.blur(input);
    expect(mockOnChange).not.toHaveBeenCalled();

    rerender(<UnitInput displayFractionDigits={2} value={-180} />);
    expect(input).toHaveValue('-180.00');
    rerender(<UnitInput displayFractionDigits={2} value={null} />);
    expect(input).toHaveValue('');
  });

  test('a fixed-precision mixed field preserves the expression being edited and commits it once', () => {
    const { getByRole } = render(
      <UnitInput allowExpression displayFractionDigits={2} displayMultiValue onChange={mockOnChange} value={4} />,
    );
    const input = getByRole('spinbutton');

    expect(input).toHaveValue('-');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '-1.5+3' } });
    expect(input).toHaveValue('-1.5+3');
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.blur(input);
    expect(mockOnChange).toHaveBeenCalledTimes(1);
    expect(mockOnChange).toHaveBeenCalledWith(1.5);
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

    test('a number with a unit written after it reads as the number, as without expressions', () => {
      const { container } = render(<UnitInput allowExpression id="test" onChange={mockOnChange} value={0} />);
      const input = container.querySelector('input');

      fireEvent.change(input, { target: { value: '100mm' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(mockOnChange).toHaveBeenCalledTimes(1);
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
  describe('outOfRange / onOutOfRange (opt-in)', () => {
    const mockOnOutOfRange = jest.fn();

    beforeEach(() => mockOnOutOfRange.mockClear());

    test('without the props an untouched blur still commits the shown value, as before', () => {
      const { container } = render(<UnitInput id="test" max={100} onChange={mockOnChange} value={5} />);
      const input = container.querySelector('input');

      fireEvent.focus(input);
      fireEvent.blur(input);
      expect(mockOnChange).toHaveBeenCalledTimes(1);
      expect(mockOnChange).toHaveBeenCalledWith(5);
    });

    test('clamp: commits the bound and reports it once for Enter then blur', () => {
      const { container } = render(
        <UnitInput id="test" max={100} onChange={mockOnChange} onOutOfRange={mockOnOutOfRange} value={50} />,
      );
      const input = container.querySelector('input');

      fireEvent.change(input, { target: { value: '120' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      fireEvent.blur(input);
      expect(mockOnChange).toHaveBeenCalledTimes(1);
      expect(mockOnChange).toHaveBeenCalledWith(100);
      expect(mockOnOutOfRange).toHaveBeenCalledTimes(1);
      expect(mockOnOutOfRange).toHaveBeenCalledWith({ kind: 'max', limit: 100, raw: '120' });
    });

    test('clamp: reports the minimum even when the value already sits on it', () => {
      const { container } = render(
        <UnitInput id="test" min={1} onChange={mockOnChange} onOutOfRange={mockOnOutOfRange} value={1} />,
      );
      const input = container.querySelector('input');

      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: '0' } });
      fireEvent.blur(input);
      expect(mockOnOutOfRange).toHaveBeenCalledWith({ kind: 'min', limit: 1, raw: '0' });
    });

    test('reject: commits nothing, shows the previous value and reports once', () => {
      const { container } = render(
        <UnitInput
          id="test"
          max={100}
          onChange={mockOnChange}
          onOutOfRange={mockOnOutOfRange}
          outOfRange="reject"
          value={25}
        />,
      );
      const input = container.querySelector('input');

      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: '250' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      fireEvent.blur(input);
      expect(mockOnChange).not.toHaveBeenCalled();
      expect(mockOnOutOfRange).toHaveBeenCalledTimes(1);
      expect(mockOnOutOfRange).toHaveBeenCalledWith({ kind: 'max', limit: 100, raw: '250' });
      expect(input).toHaveValue('25');
    });

    test('reject: a value inside the range is committed silently', () => {
      const { container } = render(
        <UnitInput
          id="test"
          max={100}
          onChange={mockOnChange}
          onOutOfRange={mockOnOutOfRange}
          outOfRange="reject"
          value={25}
        />,
      );
      const input = container.querySelector('input');

      fireEvent.change(input, { target: { value: '60' } });
      fireEvent.blur(input);
      expect(mockOnChange).toHaveBeenCalledWith(60);
      expect(mockOnOutOfRange).not.toHaveBeenCalled();
    });

    test('text that is not a number keeps the previous value and reports invalid', () => {
      const { container } = render(
        <UnitInput id="test" max={100} onChange={mockOnChange} onOutOfRange={mockOnOutOfRange} value={10} />,
      );
      const input = container.querySelector('input');

      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: 'abc' } });
      fireEvent.blur(input);
      expect(mockOnChange).not.toHaveBeenCalled();
      expect(mockOnOutOfRange).toHaveBeenCalledWith({ kind: 'invalid', raw: 'abc' });
      expect(input).toHaveValue('10');
    });

    test('an untouched field commits and reports nothing', () => {
      const { container } = render(
        <UnitInput id="test" max={100} onChange={mockOnChange} onOutOfRange={mockOnOutOfRange} value={5} />,
      );
      const input = container.querySelector('input');

      fireEvent.focus(input);
      fireEvent.keyDown(input, { key: 'Enter' });
      fireEvent.blur(input);
      expect(mockOnChange).not.toHaveBeenCalled();
      expect(mockOnOutOfRange).not.toHaveBeenCalled();
    });

    test('compares as displayed: the shown inch bound is inside the range', () => {
      const { container } = render(
        <UnitInput
          id="test"
          isInch
          max={400}
          onChange={mockOnChange}
          onOutOfRange={mockOnOutOfRange}
          precision={2}
          value={254}
        />,
      );
      const input = container.querySelector('input');

      // 400 mm/s shows as 15.75 in/s, which is 400.05 mm/s
      fireEvent.change(input, { target: { value: '15.75' } });
      fireEvent.blur(input);
      expect(mockOnOutOfRange).not.toHaveBeenCalled();
      expect(mockOnChange).toHaveBeenCalledWith(400);
    });

    test('checks the result of an expression', () => {
      const { container } = render(
        <UnitInput
          allowExpression
          id="test"
          max={100}
          onChange={mockOnChange}
          onOutOfRange={mockOnOutOfRange}
          outOfRange="reject"
          value={10}
        />,
      );
      const input = container.querySelector('input');

      fireEvent.change(input, { target: { value: '60*2' } });
      fireEvent.blur(input);
      expect(mockOnChange).not.toHaveBeenCalled();
      expect(mockOnOutOfRange).toHaveBeenCalledWith({ kind: 'max', limit: 100, raw: '60*2' });
    });
  });
  describe('displayMultiValue with the range props (opt-in)', () => {
    test('a typed value equal to the hidden one is still applied, also after an earlier commit', () => {
      const { container, rerender } = render(
        <UnitInput displayMultiValue id="test" max={100} onChange={mockOnChange} onOutOfRange={jest.fn()} value={15} />,
      );
      const input = container.querySelector('input');

      expect(input).toHaveValue('-');
      fireEvent.change(input, { target: { value: '15' } });
      fireEvent.blur(input);
      expect(mockOnChange).toHaveBeenCalledTimes(1);
      expect(mockOnChange).toHaveBeenLastCalledWith(15);

      // the layers still disagree (e.g. after undo): the same value applies again
      rerender(
        <UnitInput displayMultiValue id="test" max={100} onChange={mockOnChange} onOutOfRange={jest.fn()} value={15} />,
      );
      fireEvent.change(input, { target: { value: '15' } });
      fireEvent.blur(input);
      expect(mockOnChange).toHaveBeenCalledTimes(2);
    });

    test('arrow keys do nothing on a mixed field', () => {
      const { container } = render(
        <UnitInput displayMultiValue id="test" max={100} onChange={mockOnChange} onOutOfRange={jest.fn()} value={15} />,
      );
      const input = container.querySelector('input');

      fireEvent.keyDown(input, { key: 'ArrowUp' });
      fireEvent.blur(input);
      expect(mockOnChange).not.toHaveBeenCalled();
      expect(input).toHaveValue('-');
    });

    test('without the range props, arrow keys on a mixed field step as before', () => {
      const { container } = render(<UnitInput displayMultiValue id="test" onChange={mockOnChange} value={15} />);
      const input = container.querySelector('input');

      fireEvent.keyDown(input, { key: 'ArrowUp' });
      expect(mockOnChange).toHaveBeenCalledWith(16);
    });
  });
});
