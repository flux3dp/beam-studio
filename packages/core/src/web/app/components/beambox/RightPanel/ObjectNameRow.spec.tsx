import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';

import ObjectNameRow from './ObjectNameRow';

const mockAdd = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAdd(...args),
}));

const select = (element: Element) =>
  act(() => useSelectedElementStore.setState({ selectedElement: element, selectedElements: [element] }));

test('edits the shared name, observes history, and never renames a temporary group', () => {
  const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

  select(rect);
  render(<ObjectNameRow />);

  const input = screen.getByRole('textbox', { name: 'Object name' });

  act(() => input.focus());
  fireEvent.change(input, { target: { value: '  正面  ' } });
  fireEvent.keyDown(input, { isComposing: true, key: 'Enter' });
  expect(mockAdd).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(mockAdd).toHaveBeenCalledTimes(1);
  expect(rect).toHaveAttribute('data-object-name', '正面');
  rect.setAttribute('data-object-name', 'Back');
  act(() => useHistoryStore.setState({ version: 2 }));
  expect(input).toHaveValue('Back');
  fireEvent.change(input, { target: { value: 'lost' } });
  fireEvent.keyDown(input, { key: 'Escape' });
  fireEvent.blur(input);
  expect(input).toHaveValue('Back');
  fireEvent.change(input, { target: { value: '' } });
  fireEvent.blur(input);
  expect(rect).not.toHaveAttribute('data-object-name');

  const temp = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  temp.setAttribute('data-tempgroup', 'true');
  select(temp);
  expect(screen.queryByRole('textbox')).toBeNull();
});
