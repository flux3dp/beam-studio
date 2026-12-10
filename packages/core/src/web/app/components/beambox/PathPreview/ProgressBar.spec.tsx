import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import ProgressBar from './ProgressBar';

test('should render correctly', () => {
  const handleSimTimeChange = jest.fn();
  const { container } = render(
    <ProgressBar
      elapsedLabel="1 m 0 s"
      handleSimTimeChange={handleSimTimeChange}
      simTime={0.5}
      simTimeMax={1}
      totalLabel="1 m 27 s"
    />,
  );

  expect(container).toMatchSnapshot();
  expect(screen.getByRole('slider', { name: 'Timeline' })).toHaveAttribute('aria-valuetext', '1 m 0 s of 1 m 27 s');

  fireEvent.change(container.querySelector('input.slider'), {
    target: { value: 0.7 },
  });
  expect(handleSimTimeChange).toHaveBeenCalledTimes(1);
  expect(handleSimTimeChange).toHaveBeenNthCalledWith(1, 0.000011666666666666666);
});
