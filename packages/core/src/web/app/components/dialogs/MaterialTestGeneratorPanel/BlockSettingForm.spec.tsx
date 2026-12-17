import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

// the real input, so its aria-labelledby reaches the DOM
jest.mock('@core/app/widgets/UnitInput', () => jest.requireActual('@core/app/widgets/UnitInput'));

import { getBlockSetting } from './BlockSetting';
import BlockSettingForm from './BlockSettingForm';

describe('test BlockSettingForm', () => {
  it('commits the displayed whole column count before preview indexing', () => {
    const handleChange = jest.fn();

    render(
      <BlockSettingForm axisHeadings blockSetting={getBlockSetting()} handleChange={handleChange} isInch={false} />,
    );

    const count = screen.getByTestId('row-count');

    fireEvent.change(count, { target: { value: '2.7' } });
    fireEvent.blur(count);
    expect(handleChange.mock.calls.at(-1)[0].row.count.value).toBe(3);
  });

  it('heads the groups Columns and Rows by default (inner engraving)', () => {
    render(<BlockSettingForm blockSetting={getBlockSetting()} handleChange={jest.fn()} isInch={false} />);

    const groups = screen.getAllByRole('group');

    expect(groups[0]).toHaveAccessibleName('Columns');
    expect(groups[1]).toHaveAccessibleName('Rows');
  });

  it('heads the column scope Rows (Y) and the row scope Columns (X) with axis headings', () => {
    render(<BlockSettingForm axisHeadings blockSetting={getBlockSetting()} handleChange={jest.fn()} isInch={false} />);

    const groups = screen.getAllByRole('group');

    expect(groups).toHaveLength(2);
    expect(groups[0]).toHaveAccessibleName('Rows (Y)');
    expect(groups[1]).toHaveAccessibleName('Columns (X)');
    // the 'column' scope sets the blocks down the grid
    expect(screen.getByTestId('column-count')).toHaveAccessibleName('Rows (Y) Count');
    expect(screen.getByTestId('row-size')).toHaveAccessibleName('Columns (X) Size (HxW)');
  });
});

test('shows the fractional grid dimensions and spacing that determine the generated blocks', () => {
  const blockSetting = getBlockSetting();

  blockSetting.column.size.value = 12.49;
  blockSetting.row.size.value = 15.51;
  blockSetting.row.spacing.value = 4.3;
  render(<BlockSettingForm blockSetting={blockSetting} handleChange={jest.fn()} isInch={false} />);
  expect(screen.getByTestId('column-size')).toHaveValue('12.49');
  expect(screen.getByTestId('row-size')).toHaveValue('15.51');
  expect(screen.getByTestId('row-spacing')).toHaveValue('4.3');
});
