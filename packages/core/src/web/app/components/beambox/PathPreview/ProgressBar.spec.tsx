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

test('the last native range tick always selects the whole job, even between 100 ms ticks', () => {
  const handleSimTimeChange = jest.fn();
  const duration = 8.391 / 60;

  const { rerender } = render(
    <ProgressBar
      elapsedLabel="8 s"
      handleSimTimeChange={handleSimTimeChange}
      simTime={duration}
      simTimeMax={duration}
      totalLabel="8 s"
    />,
  );
  const timeline = screen.getByRole('slider') as HTMLInputElement;

  expect(timeline.value).toBe(timeline.max);
  expect(Number(timeline.max) % Number(timeline.step)).toBe(0);
  rerender(
    <ProgressBar
      elapsedLabel="4 s"
      handleSimTimeChange={handleSimTimeChange}
      simTime={4 / 60}
      simTimeMax={duration}
      totalLabel="8 s"
    />,
  );
  fireEvent.change(timeline, { target: { value: timeline.max } });
  expect(handleSimTimeChange).toHaveBeenLastCalledWith(duration);
});
