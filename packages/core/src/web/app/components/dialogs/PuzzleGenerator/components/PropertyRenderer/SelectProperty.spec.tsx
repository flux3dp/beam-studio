import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import { getOrientationSample } from '../../geometry/puzzleGenerator';
import { getPuzzleTypeById } from '../../puzzleTypes.config';
import type { SelectPropertyDef } from '../../types';

import SelectProperty from './SelectProperty';

it('uses four distinct deterministic examples and preserves the numeric orientation setting', () => {
  const options = getPuzzleTypeById('rectangle')!.properties;
  const property = options.find(
    (item): item is SelectPropertyDef => item.type === 'select' && item.key === 'orientation',
  )!;
  const setValue = jest.fn();
  const samples = ([1, 2, 3, 4] as const).map((id) => getOrientationSample(id));

  expect(new Set(samples).size).toBe(4);
  render(<SelectProperty getValue={() => 1} property={property} setValue={setValue} />);
  expect(screen.getByRole('button', { name: 'Type 1', pressed: true })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Type 3', pressed: false }));
  expect(setValue).toHaveBeenCalledWith('orientation', 3);
});
