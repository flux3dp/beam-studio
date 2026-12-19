import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

import Inspector from './Inspector';
import { emptyAssembly } from './project';
import type { Assembly } from './types';

jest.mock('@core/app/stores/canvases/canvasesStore', () => ({ useCanvasesStore: () => [] }));
jest.mock('../PreviewColor', () => () => null);

const controls = (assembly: Assembly, assemblies = [assembly]) => ({
  focus: { anchor: 'top', id: 'a' },
  library: new Map(),
  model: {
    assembly,
    canRedo: false,
    canUndo: false,
    project: { active: assembly.id, assemblies },
    redo: jest.fn(),
    save: jest.fn(),
    select: jest.fn(),
    tooLarge: false,
    undo: jest.fn(),
    update: jest.fn(),
  },
  names: new Map(),
  onPick: jest.fn(),
  onPreview: jest.fn(),
  onSelect: jest.fn(),
  pairs: [],
  selected: '',
});

it('disambiguates repeated assembly names without shadowing an existing suffix', () => {
  const drafts = ['Kit', 'Kit', 'Kit (2)', 'Kit'].map(emptyAssembly);

  render(<Inspector {...controls(drafts[0], drafts)} />);
  expect(screen.getAllByRole('option').map((el) => el.textContent)).toEqual(['Kit', 'Kit (3)', 'Kit (2)', 'Kit (4)']);
  expect(drafts[1].name).toBe('Kit');
});

it('ignores Tab and pointer release on a slider with no pending input', () => {
  const assembly = emptyAssembly('Demo');

  assembly.joints.push({
    angle: 45.5,
    child: 'b',
    childAnchor: 'bottom',
    parent: 'a',
    parentAnchor: 'top',
    revolute: true,
  });

  const props = controls(assembly);

  render(<Inspector {...props} />);

  const slider = screen.getByRole('slider');

  fireEvent.keyUp(slider, { key: 'Tab', target: { value: '46' } });
  fireEvent.pointerUp(slider);
  expect(props.onPreview).not.toHaveBeenCalled();
  expect(props.model.update).not.toHaveBeenCalled();
  expect(screen.getByRole('spinbutton')).toHaveValue(45.5);
});
