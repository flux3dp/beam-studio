import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import { DesignModes } from './PreviewModes';

it('exposes the selected view and keeps keyboard focus when switching', () => {
  const onChange = jest.fn();
  const { rerender } = render(<DesignModes onChange={onChange} value="design" />);

  expect(screen.getByRole('button', { name: 'Design Preview', pressed: true })).toBeVisible();

  const exploded = screen.getByRole('button', { name: 'Exploded View', pressed: false });

  exploded.focus();
  fireEvent.click(exploded);
  expect(onChange).toHaveBeenCalledWith('exploded');
  rerender(<DesignModes onChange={onChange} value="exploded" />);
  expect(screen.getByRole('button', { name: 'Exploded View', pressed: true })).toHaveFocus();
});
