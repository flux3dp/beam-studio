import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import SliderProperty from './SliderProperty';

test.each([
  ['columns', 3.7, 4],
  ['rows', 4.4, 4],
  ['border.width', 4.5, 4.5],
] as const)('commits %s with a usable precision', (key, input, expected) => {
  const setValue = jest.fn();

  render(
    <SliderProperty
      getValue={() => 5}
      property={{
        default: 5,
        key,
        labelKey: 'columns',
        max: 20,
        min: 2,
        step: key === 'border.width' ? 0.5 : 1,
        type: 'slider',
      }}
      setValue={setValue}
    />,
  );

  expect(screen.getByRole('slider', { name: 'Columns' })).toBeInTheDocument();
  fireEvent.change(screen.getByRole('textbox'), { target: { value: String(input) } });
  expect(setValue).toHaveBeenCalledWith(key, expected);
});
