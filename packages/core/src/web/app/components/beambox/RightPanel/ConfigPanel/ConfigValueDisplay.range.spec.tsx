import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import ConfigValueDisplay from './ConfigValueDisplay';

// the real input, to follow a typed value through to onChange
jest.unmock('@core/app/widgets/UnitInput');

describe('ConfigValueDisplay with outOfRange="reject"', () => {
  const mockOnChange = jest.fn();
  const mockOnOutOfRange = jest.fn();

  beforeEach(() => jest.clearAllMocks());

  test.each(['default', 'panel-item'] as const)('%s: a refused value keeps the mixed display', (type) => {
    const { getByRole } = render(
      <ConfigValueDisplay
        ariaLabel="Power"
        decimal={1}
        hasMultiValue
        max={100}
        min={0}
        onChange={mockOnChange}
        onOutOfRange={mockOnOutOfRange}
        outOfRange="reject"
        type={type}
        unit="%"
        value={87}
      />,
    );
    const input = getByRole('spinbutton', { name: 'Power' });

    if (type === 'default') expect(input).toHaveValue('-');

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '250' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.blur(input);
    expect(mockOnChange).not.toHaveBeenCalled();
    expect(mockOnOutOfRange).toHaveBeenCalledTimes(1);
    expect(mockOnOutOfRange).toHaveBeenCalledWith({ kind: 'max', limit: 100, raw: '250' });

    if (type === 'default') expect(input).toHaveValue('-');
  });

  test('a value inside the range is still committed', () => {
    const { getByRole } = render(
      <ConfigValueDisplay
        ariaLabel="Power"
        decimal={1}
        max={100}
        min={0}
        onChange={mockOnChange}
        onOutOfRange={mockOnOutOfRange}
        outOfRange="reject"
        unit="%"
        value={87}
      />,
    );
    const input = getByRole('spinbutton', { name: 'Power' });

    fireEvent.change(input, { target: { value: '25' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.blur(input);
    expect(mockOnChange).toHaveBeenCalledTimes(1);
    expect(mockOnChange).toHaveBeenCalledWith(25);
    expect(mockOnOutOfRange).not.toHaveBeenCalled();
  });
});

describe('ConfigValueDisplay with mixed values', () => {
  test('describes the number field as mixed', () => {
    const { getByRole } = render(
      <ConfigValueDisplay
        ariaLabel="Power"
        hasMultiValue
        inputId="mock-input-id"
        max={100}
        min={0}
        onChange={() => {}}
        value={15}
      />,
    );

    expect(getByRole('spinbutton', { name: 'Power' })).toHaveAccessibleDescription(
      'Mixed values. Changes apply to all selected layers.',
    );
  });
});
