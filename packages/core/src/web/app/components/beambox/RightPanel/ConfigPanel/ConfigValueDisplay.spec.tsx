import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import ConfigValueDisplay from './ConfigValueDisplay';

describe('test ConfigValueDisplay when type is not panel-item', () => {
  it('should render correctly', () => {
    const { container } = render(
      <ConfigValueDisplay
        decimal={2}
        hasMultiValue={false}
        inputId="mock-input-id"
        max={100}
        min={0}
        onChange={() => {}}
        type="default"
        unit="mm"
        value={5}
      />,
    );

    expect(container).toMatchSnapshot();
  });

  test('onChange should work', () => {
    const mockOnChange = jest.fn();
    const { container } = render(
      <ConfigValueDisplay
        decimal={2}
        hasMultiValue={false}
        inputId="mock-input-id"
        max={100}
        min={0}
        onChange={mockOnChange}
        type="default"
        unit="mm"
        value={5}
      />,
    );
    const input = container.querySelector('input');

    fireEvent.change(input, { target: { value: '7' } });
    expect(mockOnChange).toHaveBeenCalledTimes(1);
    expect(mockOnChange).toHaveBeenNthCalledWith(1, 7);
  });
});

describe('test ConfigValueDisplay when type is panel-item', () => {
  it('should render correctly', () => {
    const { container } = render(
      <ConfigValueDisplay
        decimal={2}
        hasMultiValue={false}
        inputId="mock-input-id"
        max={100}
        min={0}
        onChange={() => {}}
        type="panel-item"
        unit="mm"
        value={5}
      />,
    );

    expect(container).toMatchSnapshot();
  });

  test('onChange should work', () => {
    const mockOnChange = jest.fn();
    const { container } = render(
      <ConfigValueDisplay
        decimal={2}
        hasMultiValue={false}
        inputId="mock-input-id"
        max={100}
        min={0}
        onChange={mockOnChange}
        type="panel-item"
        unit="mm"
        value={5}
      />,
    );
    const input = container.querySelector('input');

    fireEvent.change(input, { target: { value: '7' } });
    expect(mockOnChange).toHaveBeenCalledTimes(1);
    expect(mockOnChange).toHaveBeenNthCalledWith(1, 7);
  });
});

describe('test ConfigValueDisplay aria-label', () => {
  it.each(['default', 'panel-item'] as const)('should name the input when type is %s', (type) => {
    const { getByLabelText } = render(
      <ConfigValueDisplay ariaLabel="Power" max={100} min={0} onChange={() => {}} type={type} unit="%" value={5} />,
    );

    expect(getByLabelText('Power').tagName).toBe('INPUT');
  });
});

describe('test ConfigValueDisplay with mixed values', () => {
  test('options: renders a select with no value instead of a dash', () => {
    const mockOnChange = jest.fn();
    const { container, getByRole } = render(
      <ConfigValueDisplay
        ariaLabel="Speed"
        hasMultiValue
        onChange={mockOnChange}
        options={[
          { label: 'Slow', value: 10 },
          { label: 'Fast', value: 60 },
        ]}
        value={10}
      />,
    );
    const select = getByRole('combobox', { name: 'Speed' });

    expect(select).toHaveAccessibleDescription('Mixed values. Changes apply to all selected layers.');
    expect(container.querySelector('.ant-select-selection-placeholder')).toHaveTextContent('-');
    expect(container.querySelector('.ant-select-selection-item')).toBeNull();
    fireEvent.mouseDown(select);
    fireEvent.click(document.querySelector('.ant-select-item-option[title="Fast"]'));
    expect(mockOnChange).toHaveBeenCalledWith(60);
  });
});
