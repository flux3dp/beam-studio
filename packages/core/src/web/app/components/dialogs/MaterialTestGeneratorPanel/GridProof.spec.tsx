import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import { getBlockSetting } from './BlockSetting';
import generateSvgInfo from './generateSvgInfo';
import GridProof from './GridProof';
import { getTableSetting } from './TableSetting';

describe('GridProof', () => {
  test('moves between the actual generated cells without changing the range or column order', () => {
    const blocks = getBlockSetting();

    blocks.column.count.value = 3;
    blocks.row.count.value = 2;

    const settings = getTableSetting('fbb2');
    const cells = generateSvgInfo({ blockSetting: blocks, tableSetting: settings });

    render(
      <GridProof
        cells={cells}
        columns={2}
        dimensions="75 × 90 mm"
        engrave={false}
        onClose={jest.fn()}
        settings={settings}
      />,
    );

    const buttons = screen.getAllByRole('button', { pressed: false });

    expect(buttons).toHaveLength(5);

    const selected = () => screen.getByRole('button', { pressed: true });

    expect(screen.getByText(cells[0].name)).toBeInTheDocument();
    fireEvent.keyDown(selected(), { key: 'ArrowDown' });
    expect(screen.getByText(cells[2].name)).toBeInTheDocument();
    fireEvent.keyDown(selected(), { key: 'End' });
    expect(screen.getByText(cells[3].name)).toBeInTheDocument();
    fireEvent.keyDown(selected(), { key: 'Home' });
    expect(selected()).toHaveAccessibleName(`Speed ${cells[2].speed} mm/s · Power ${cells[2].strength} %`);
  });
});
