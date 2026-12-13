import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import i18n from '@core/helpers/i18n';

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

  const timeline = screen.getByRole('slider', { name: i18n.lang.beambox.path_preview.timeline });

  expect(container).toMatchSnapshot();
  expect(timeline).toHaveAttribute('aria-valuetext', '1 m 0 s of 1 m 27 s');

  fireEvent.change(timeline, {
    target: { value: 0.7 },
  });
  expect(handleSimTimeChange).toHaveBeenCalledTimes(1);
  expect(handleSimTimeChange).toHaveBeenNthCalledWith(1, 0.000011666666666666666);
});
