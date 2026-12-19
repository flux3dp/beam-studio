import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import PresetSelector from './PresetSelector';

jest.mock('@core/helpers/generator/loadShape', () => ({
  svgCache: new Map([
    ['basic/icon-circle', '<svg data-testid="circle" />'],
    ['np/42', '<svg data-testid="custom" />'],
  ]),
}));

test('presets appear once and custom artwork remains visible until cleared', () => {
  const props = { onClear: jest.fn(), onMore: jest.fn(), onSelect: jest.fn(), options: ['basic/icon-circle'] };
  const { rerender } = render(<PresetSelector {...props} selectedKey="basic/icon-circle" />);

  expect(screen.getAllByTestId('circle')).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Circle', pressed: true })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
  expect(props.onClear).toHaveBeenCalledTimes(1);

  rerender(<PresetSelector {...props} selectedKey="" />);
  expect(screen.getByRole('button', { name: 'Clear', pressed: true })).toHaveAttribute('aria-disabled', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Circle' }));
  expect(props.onSelect).toHaveBeenCalledWith('basic/icon-circle');
  fireEvent.click(screen.getByRole('button', { name: 'Elements' }));
  expect(props.onMore).toHaveBeenCalledTimes(1);

  rerender(<PresetSelector {...props} selectedKey="np/42" />);
  expect(screen.getByTestId('custom')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
  expect(props.onClear).toHaveBeenCalledTimes(2);
});
