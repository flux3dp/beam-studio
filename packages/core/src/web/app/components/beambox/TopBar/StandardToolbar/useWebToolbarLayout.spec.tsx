import React from 'react';
import { act, render } from '@testing-library/react';

import { useWebToolbarLayout } from './useWebToolbarLayout';

test('measures both ends, reserves 104 px, and restores each level with 16 px of headroom', () => {
  const original = window.ResizeObserver;
  let measure: () => void;
  const observe = jest.fn();
  const disconnect = jest.fn();

  window.ResizeObserver = jest.fn().mockImplementation((callback) => {
    measure = callback;

    return { disconnect, observe };
  });
  function Row() {
    const { bar, level, machines } = useWebToolbarLayout(true);

    return (
      <div data-level={level} data-testid="row" ref={bar}>
        <div data-testid="right" ref={machines} />
      </div>
    );
  }

  const { getByTestId, unmount } = render(<Row />);
  const row = getByTestId('row');
  const right = getByTestId('right');
  const resize = (width: number, machineWidth: number, level: number) => {
    jest.spyOn(row, 'getBoundingClientRect').mockReturnValue({ width } as DOMRect);
    jest.spyOn(right, 'getBoundingClientRect').mockReturnValue({ width: machineWidth } as DOMRect);
    act(measure);
    expect(row).toHaveAttribute('data-level', String(level));
  };

  try {
    expect(observe.mock.calls.map(([target]) => target)).toEqual([row, right]);
    resize(1280, 494, 0);
    resize(1024, 494, 1);
    resize(800, 432, 2);
    resize(908, 432, 2);
    resize(909, 432, 1);
    resize(1022, 432, 1);
    resize(1023, 432, 0);
    resize(1023, 575, 2);
  } finally {
    unmount();
    expect(disconnect).toHaveBeenCalled();
    window.ResizeObserver = original;
  }
});
