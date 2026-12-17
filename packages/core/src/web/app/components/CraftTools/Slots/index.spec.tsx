import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import type { ToolProps } from '../types';

import Slots from './index';

const piece = { d: 'M20 20H23V30H20Z', height: 10, id: 'slot', layer: 'cut', selected: true, width: 3, x: 20, y: 20 };

function setup() {
  const props: ToolProps = {
    bed: { height: 100, width: 100 },
    onApply: jest.fn(),
    onSample: jest.fn(),
    onTrial: jest.fn(),
    pieces: [piece, { ...piece, d: 'M40 20H43V30H40Z', id: 'other', selected: false, x: 40 }],
    zh: false,
  };

  render(<Slots {...props} />);

  return props;
}

it('previews the selection, lets users exclude and restore it, and applies a trial offset', () => {
  const { onApply, onTrial } = setup();
  const preview = screen.getByLabelText('Joint preview');

  expect(screen.getByLabelText('Old thickness')).toHaveDisplayValue('3');
  expect(screen.getByLabelText('Tolerance ±')).toHaveDisplayValue('0.1');
  expect(preview.querySelector('path')?.getAttribute('d')).toContain('M19.5 20');
  fireEvent.click(screen.getByText('Before'));
  expect(preview.querySelector('path')?.getAttribute('d')).toBe(piece.d);
  fireEvent.click(preview.querySelector('g')!);
  expect(screen.getByRole('button', { name: 'No changes' }).hasAttribute('disabled')).toBe(true);
  fireEvent.click(screen.getByText('Select all'));
  fireEvent.click(screen.getByText('Test slot fit'));

  const trial = (onTrial as jest.Mock).mock.calls[0][0];

  expect(trial).toMatchObject({ length: 10, slot: 4, thickness: 4 });
  act(() => trial.onPick(3.8));
  fireEvent.click(screen.getByText('Apply to new canvas (1)'));
  expect(onApply).toHaveBeenCalledWith({ slot: 'M19.6 20L23.4 20L23.4 30L19.6 30z' });
});

it('can include every path and disable changes independently of other dimensions', () => {
  setup();
  fireEvent.click(screen.getByText('All (2)'));
  expect(screen.getByText('Apply to new canvas (2)')).toBeTruthy();
  fireEvent.click(screen.getByText('Slot and mortise width (centered)'));
  expect(screen.getByText('No changes')).toBeTruthy();
});
