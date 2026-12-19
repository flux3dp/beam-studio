import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

import { Library } from './Library';
import type { Part } from './types';

jest.mock('@core/app/stores/canvases/canvasesStore', () => ({ useCanvasesStore: () => [{ id: 'c', name: 'Canvas' }] }));

it('keeps part groups expandable for a whitespace-only query and searches individual members', () => {
  const group: Part = {
    canvasId: 'c',
    depth: 3,
    group: true,
    height: 10,
    id: 'g',
    name: 'Panel',
    sheets: [],
    width: 10,
  };
  const child = { ...group, group: false, id: 'a', name: 'Side', parentId: 'g' };
  const parts = [group, child];
  const names = new Map(parts.map((p) => [p.id, p.name]));
  const { container } = render(<Library colors={new Map()} names={names} onAdd={jest.fn()} parts={parts} />);
  const input = screen.getByRole('textbox');

  fireEvent.change(input, { target: { value: ' ' } });
  fireEvent.click(screen.getByRole('button', { name: /Group as a part/ }));
  expect(container.querySelectorAll('[data-assembly-part]')).toHaveLength(2);
  fireEvent.change(input, { target: { value: ' side ' } });
  expect(container.querySelectorAll('[data-assembly-part]')).toHaveLength(1);
  expect(container.querySelector('[data-assembly-part]')).toHaveTextContent('Side');
});
