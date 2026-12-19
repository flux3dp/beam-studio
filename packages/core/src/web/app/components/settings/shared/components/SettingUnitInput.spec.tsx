import React from 'react';

import { fireEvent, render } from '@testing-library/react';

jest.unmock('@core/app/widgets/UnitInput');

const mockReportCorrection = jest.fn();

jest.mock('../hooks/useApplyGuardStore', () => ({
  useApplyGuardStore: { getState: () => ({ reportCorrection: mockReportCorrection }) },
}));

import SettingUnitInput from './SettingUnitInput';

describe('test SettingUnitInput', () => {
  const mockOnChange = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('shows the allowed range under the field and describes the field with it', () => {
    const { getByRole, getByText } = render(
      <SettingUnitInput
        aria-describedby="row-description"
        fieldLabel="Loop Compensation"
        max={20}
        min={0}
        onChange={mockOnChange}
        precision={2}
        unit="mm"
        value={1}
      />,
    );
    // the range itself is one unbreakable piece, so "mm" never ends up alone on a line
    const range = getByText('Allowed range:');
    const input = getByRole('spinbutton');

    expect(range).toContainElement(getByText('0–20 mm'));
    expect(range).toHaveTextContent('Allowed range: 0–20 mm');
    expect(input).toHaveAttribute('aria-describedby', `row-description ${range.id}`);
    expect(input).toHaveAttribute('aria-label', 'Loop Compensation');
  });

  test('shows the range in inches when the field does', () => {
    const { getByText } = render(
      <SettingUnitInput isInch max={20} min={0} onChange={mockOnChange} precision={4} unit="in" value={1} />,
    );

    expect(getByText('0–0.7874 in').parentElement).toHaveTextContent('Allowed range: 0–0.7874 in');
  });

  test('keeps room for the min / max corrections, hidden from assistive technology', () => {
    const { container } = render(
      <SettingUnitInput max={20} min={0} onChange={mockOnChange} precision={2} unit="mm" value={1} />,
    );
    const space = container.querySelector('[aria-hidden]');

    expect(space).toHaveTextContent('Set to the maximum, 20 mm.');
    expect(space).toHaveTextContent('Set to the minimum, 0 mm.');
    expect(container.firstChild).toHaveAttribute('data-field-lines');
  });

  test('shows no range without both bounds', () => {
    const { container } = render(<SettingUnitInput max={20} onChange={mockOnChange} value={1} />);

    expect(container).not.toHaveTextContent('Allowed range');
  });

  test('says what a typed value was corrected to, until the field is edited again', () => {
    const { getByRole } = render(
      <SettingUnitInput
        fieldLabel="Loop Compensation"
        max={20}
        min={0}
        onChange={mockOnChange}
        precision={2}
        unit="mm"
        value={1}
      />,
    );
    const input = getByRole('spinbutton');

    fireEvent.change(input, { target: { value: '999' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.blur(input);
    // still corrected, as before
    expect(mockOnChange).toHaveBeenCalledTimes(1);
    expect(mockOnChange).toHaveBeenCalledWith(20);
    // announced once, with the field it belongs to
    expect(getByRole('status')).toHaveTextContent('Loop Compensation: Set to the maximum, 20 mm.');
    expect(getByRole('status').querySelector('span:last-child span')).toHaveTextContent(/^20 mm$/);
    expect(mockReportCorrection).toHaveBeenCalledTimes(1);
    expect(input).toHaveAccessibleDescription(/Set to the maximum, 20 mm/);

    fireEvent.change(input, { target: { value: '-3' } });
    expect(getByRole('status')).toBeEmptyDOMElement();
    fireEvent.blur(input);
    expect(mockOnChange).toHaveBeenLastCalledWith(0);
    expect(getByRole('status')).toHaveTextContent('Set to the minimum, 0 mm.');

    fireEvent.change(input, { target: { value: '5' } });
    fireEvent.blur(input);
    expect(mockOnChange).toHaveBeenLastCalledWith(5);
    expect(getByRole('status')).toBeEmptyDOMElement();
  });

  test('drops stale corrections when the machine changes the supported range', () => {
    const field = (max: number) => <SettingUnitInput max={max} min={0} onChange={mockOnChange} value={1} />;
    const { getByRole, rerender } = render(field(400));
    const input = getByRole('spinbutton');

    fireEvent.change(input, { target: { value: '500' } });
    fireEvent.blur(input);
    expect(getByRole('status')).toHaveTextContent('400');
    rerender(field(300));
    expect(getByRole('status')).toBeEmptyDOMElement();
  });

  test('says a value that is not a number left the field unchanged', () => {
    const { getByRole } = render(
      <SettingUnitInput fieldLabel="Autosave Interval" max={60} min={1} onChange={mockOnChange} value={5} />,
    );
    const input = getByRole('spinbutton');

    fireEvent.change(input, { target: { value: 'abc' } });
    fireEvent.blur(input);
    expect(mockOnChange).not.toHaveBeenCalled();
    expect(getByRole('status')).toHaveTextContent('Autosave Interval unchanged. Enter a number.');
    expect(mockReportCorrection).toHaveBeenCalledTimes(1);
  });

  test('says nothing for a value within the range', () => {
    const { getByRole } = render(<SettingUnitInput max={60} min={1} onChange={mockOnChange} value={5} />);
    const input = getByRole('spinbutton');

    fireEvent.change(input, { target: { value: '30' } });
    fireEvent.blur(input);
    expect(mockOnChange).toHaveBeenCalledWith(30);
    expect(getByRole('status')).toBeEmptyDOMElement();
  });
});
