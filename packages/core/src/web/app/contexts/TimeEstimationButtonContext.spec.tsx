import React, { act, use } from 'react';

import { render } from '@testing-library/react';

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

import { TimeEstimationButtonContext, TimeEstimationButtonContextProvider } from './TimeEstimationButtonContext';

const Children = () => {
  const { estimatedTime } = use(TimeEstimationButtonContext);

  return <>{estimatedTime}</>;
};

test('should render correctly', () => {
  const timeEstimationButtonEventEmitter = eventEmitterFactory.createEventEmitter('time-estimation-button');
  const { container, unmount } = render(
    <TimeEstimationButtonContextProvider>
      <Children />
    </TimeEstimationButtonContextProvider>,
  );

  expect(container).toHaveTextContent('');
  expect(timeEstimationButtonEventEmitter.eventNames().length).toBe(1);

  act(() => timeEstimationButtonEventEmitter.emit('SET_ESTIMATED_TIME', 123));
  expect(container).toHaveTextContent('123');

  // Emitting the same value should not cause a state update (dedup optimization)
  act(() => timeEstimationButtonEventEmitter.emit('SET_ESTIMATED_TIME', 123));
  expect(container).toHaveTextContent('123');

  unmount();
  expect(timeEstimationButtonEventEmitter.eventNames().length).toBe(0);
});

test('counts invalidations so a stale result can be dropped', () => {
  const timeEstimationButtonEventEmitter = eventEmitterFactory.createEventEmitter('time-estimation-button');
  let getGeneration: () => number = () => -1;
  const Reader = () => {
    ({ getGeneration } = use(TimeEstimationButtonContext));

    return null;
  };

  render(
    <TimeEstimationButtonContextProvider>
      <Reader />
    </TimeEstimationButtonContextProvider>,
  );

  const start = getGeneration();

  act(() => timeEstimationButtonEventEmitter.emit('SET_ESTIMATED_TIME', 90));
  expect(getGeneration()).toBe(start);

  act(() => timeEstimationButtonEventEmitter.emit('SET_ESTIMATED_TIME', null));
  expect(getGeneration()).toBe(start + 1);

  // an edit with no result shown still invalidates a calculation in progress
  act(() => timeEstimationButtonEventEmitter.emit('SET_ESTIMATED_TIME', null));
  expect(getGeneration()).toBe(start + 2);
});

test('showing another canvas clears the estimate and drops a result still on its way', () => {
  const timeEstimationButtonEventEmitter = eventEmitterFactory.createEventEmitter('time-estimation-button');
  let getGeneration: () => number = () => -1;
  const Reader = () => {
    const context = use(TimeEstimationButtonContext);

    getGeneration = context.getGeneration;

    return <>{context.estimatedTime}</>;
  };
  const { container, unmount } = render(
    <TimeEstimationButtonContextProvider>
      <Reader />
    </TimeEstimationButtonContextProvider>,
  );

  act(() => timeEstimationButtonEventEmitter.emit('SET_ESTIMATED_TIME', 42));
  expect(container).toHaveTextContent('42');

  const generation = getGeneration();

  act(() => useCanvasesStore.setState({ activeCanvasId: 'c-back' }));
  expect(container).toHaveTextContent('');
  expect(getGeneration()).toBe(generation + 1);
  unmount();
});
