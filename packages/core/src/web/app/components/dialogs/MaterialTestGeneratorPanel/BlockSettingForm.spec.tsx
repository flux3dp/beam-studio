import React from 'react';

import { render, screen } from '@testing-library/react';

// the real input, so its aria-labelledby reaches the DOM
jest.mock('@core/app/widgets/UnitInput', () => jest.requireActual('@core/app/widgets/UnitInput'));

import { getBlockSetting } from './BlockSetting';
import BlockSettingForm from './BlockSettingForm';

describe('test BlockSettingForm', () => {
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
