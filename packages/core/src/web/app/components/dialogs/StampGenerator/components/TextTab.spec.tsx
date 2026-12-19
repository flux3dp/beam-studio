import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

const mockUpdate = jest.fn();
const mockStore = {
  state: { texts: { bottom: { enabled: false } } },
  template: { texts: [{ id: 'bottom', labelKey: 'bottom_text' }] },
  updateText: mockUpdate,
};

jest.mock('../useStampStore', () => (select: (store: typeof mockStore) => unknown) => select(mockStore));
jest.mock('./FontSelect', () => () => null);

import TextTab from './TextTab';

it('keeps a disabled text slot switch available to turn the text back on', () => {
  render(<TextTab />);

  const toggle = screen.getByRole('switch', { name: 'Bottom text' });

  expect(toggle).toHaveAttribute('aria-checked', 'false');
  expect(toggle.closest('[aria-disabled="true"]')).toBeNull();
  fireEvent.click(toggle);
  expect(mockUpdate).toHaveBeenCalledWith('bottom', { enabled: true });
});
