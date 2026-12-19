import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

jest.mock('@core/app/widgets/UnitInput', () => jest.requireActual('@core/app/widgets/UnitInput'));

import NumberControl from './NumberControl';

test('keeps the physical punch diameter independent of the coarser slider step', () => {
  const onChange = jest.fn();

  render(
    <NumberControl
      label="Diameter"
      max={5}
      min={1}
      onChange={onChange}
      step={0.1}
      unit="mm"
      value={2.74}
      withSlider={false}
    />,
  );

  const input = screen.getByRole('spinbutton', { name: 'Diameter' });

  expect(input).toHaveValue('2.74');
  fireEvent.change(input, { target: { value: '3.15678' } });
  fireEvent.blur(input);
  expect(onChange).toHaveBeenLastCalledWith(3.1568);
});
