import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

// the real input, so its aria-labelledby reaches the DOM
jest.mock('@core/app/widgets/UnitInput', () => jest.requireActual('@core/app/widgets/UnitInput'));

jest.mock('@core/app/widgets/AntdSelect', () => (props: any) => (
  <select aria-labelledby={props['aria-labelledby']} onChange={() => {}} value={props.value}>
    {props.options.map(({ label, value }: { label: string; value: string }) => (
      <option key={value} value={value}>
        {label}
      </option>
    ))}
  </select>
));

import type { TableSetting } from './TableSetting';
import TableSettingForm from './TableSettingForm';

const tableSetting: TableSetting = {
  repeat: { default: 1, max: 100, maxValue: 1, min: 1, minValue: 1, selected: 2 },
  speed: { default: 20, max: 300, maxValue: 300, min: 1, minValue: 20, selected: 1 },
  strength: { default: 15, max: 100, maxValue: 100, min: 1, minValue: 15, selected: 0 },
};

describe('test TableSettingForm', () => {
  it.each([
    ['min-strength', '15.1', 'strength', 'minValue', 15],
    ['max-speed', '220.2', 'speed', 'maxValue', 220],
  ] as const)('uses the displayed integer for %s', (id, input, key, field, expected) => {
    const handleChange = jest.fn();

    render(<TableSettingForm handleChange={handleChange} isInch={false} tableSetting={tableSetting} />);

    const control = screen.getByTestId(id);

    fireEvent.change(control, { target: { value: input } });
    fireEvent.blur(control);
    expect(handleChange.mock.calls.at(-1)[0][key][field]).toBe(expected);
  });

  it('heads the groups Columns and Rows by default (inner engraving)', () => {
    render(<TableSettingForm handleChange={jest.fn()} isInch={false} tableSetting={tableSetting} />);

    const groups = screen.getAllByRole('group');

    expect(groups).toHaveLength(2);
    expect(groups[0]).toHaveAccessibleName('Columns');
    expect(groups[1]).toHaveAccessibleName('Rows');
  });

  it('heads the first group Rows (Y) and the second Columns (X) with axis headings', () => {
    render(<TableSettingForm axisHeadings handleChange={jest.fn()} isInch={false} tableSetting={tableSetting} />);

    const groups = screen.getAllByRole('group');

    expect(groups[0]).toHaveAccessibleName('Rows (Y)');
    expect(groups[1]).toHaveAccessibleName('Columns (X)');
    // the first group edits the param varied down the grid (selected 0)
    expect(screen.getByTestId('min-strength')).toHaveAccessibleName('Rows (Y) Min');
    expect(screen.getByTestId('max-speed')).toHaveAccessibleName('Columns (X) Max');
    expect(screen.getAllByRole('combobox')[0]).toHaveAccessibleName('Rows (Y) Parameter');
  });
});
