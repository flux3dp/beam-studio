import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import type { JointTrial } from '../types';

import { layout } from './geometry';
import TrayTool, { type TrayProps } from './index';

function props(): TrayProps {
  const { panels } = layout({
    depth: 70,
    front: [0.28, 0.72],
    height: 42,
    length: 12,
    rimX: 5,
    rimY: 5,
    side: [0.28, 0.72],
    slot: 3,
    thickness: 3,
    width: 120,
  });

  return {
    bed: { height: 210, width: 300 },
    onApply: jest.fn(),
    onLayout: jest.fn(),
    onSample: jest.fn(),
    onTrial: jest.fn(),
    pieces: panels.map(({ d, h, w, x, y }, i) => ({
      d,
      height: h,
      id: 'p' + i,
      layer: 'cut',
      selected: false,
      width: w,
      x,
      y,
    })),
    zh: false,
  };
}

const choose = (label: string, value: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
  fireEvent.click(
    screen.getByText(value, {
      selector: '.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option-content',
    }),
  );
};
const click = (value: string) => fireEvent.click(screen.getByText(value));

it('requires valid roles, checks the stock and only creates the reviewed, in-bounds layout', () => {
  const source = props();
  const { rerender } = render(<TrayTool {...source} />);
  const confirm = screen.getByRole('button', { name: 'Confirm panels' });

  choose('Front', 'C · p2');
  expect(confirm).toBeDisabled();
  fireEvent.click(screen.getByLabelText(/I checked/));
  choose('Base', 'D · p3');
  expect(confirm).toBeDisabled();
  choose('Base', 'A · p0');
  fireEvent.click(confirm);
  click('Lock inner width');
  click('Test a tab and slot');

  const trial: JointTrial = (source.onTrial as jest.Mock).mock.calls[0][0];

  expect(trial).toMatchObject({ length: 12, slot: 3, thickness: 3 });
  act(() => trial.onPick(3.1));
  expect(screen.getByLabelText('Slot width × 8')).toHaveDisplayValue('3.100');
  fireEvent.change(screen.getByLabelText('Material thickness'), { target: { value: '4' } });
  expect(screen.getByText('122')).toBeInTheDocument();
  expect(screen.getByLabelText('Slot width × 8')).toHaveDisplayValue('4.000');
  click('Check layout');
  rerender(<TrayTool {...source} bed={{ height: 100, width: 200 }} />);
  expect(screen.getByRole('button', { name: 'Create copy' })).toBeDisabled();
  rerender(<TrayTool {...source} />);
  click('Create copy');
  expect(source.onLayout).toHaveBeenCalledTimes(1);
  expect((source.onLayout as jest.Mock).mock.calls[0][0]).toHaveLength(5);
  expect(source.onApply).not.toHaveBeenCalled();
});
