import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import DeviceConstants from '@core/app/constants/device-constants';
import { Mode } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import { useScreenStore } from '@core/app/stores/screenStore';

jest.mock('@core/app/contexts/MonitorContext', () => ({
  MonitorContext: React.createContext(null),
}));

const onPlay = jest.fn();
const onPause = jest.fn();
const onStop = jest.fn();

import MonitorControl from './MonitorControl';

describe('test MonitorControl', () => {
  afterEach(() => {
    jest.resetAllMocks();
  });

  describe('should render correctly', () => {
    test('mode is preview', () => {
      const { container } = render(
        <MonitorContext
          value={
            {
              mode: Mode.PREVIEW,
              onPause,
              onPlay,
              onStop,
              report: { st_id: DeviceConstants.status.IDLE },
            } as any
          }
        >
          <MonitorControl
            handleFramingStop={jest.fn()}
            isFraming={false}
            isFramingTask={false}
            isOnPlaying={false}
            isPromark={false}
            setEstimateTaskTime={jest.fn()}
            setIsFramingTask={jest.fn()}
            setIsOnPlaying={jest.fn()}
            setUseEstTime={jest.fn()}
          />
        </MonitorContext>,
      );

      expect(container).toMatchSnapshot();
    });

    test('mode is working', () => {
      const { container, rerender } = render(
        <MonitorContext
          value={
            {
              mode: Mode.WORKING,
              onPause,
              onPlay,
              onStop,
              report: { st_id: DeviceConstants.status.INIT },
            } as any
          }
        >
          <MonitorControl
            handleFramingStop={jest.fn()}
            isFraming={false}
            isFramingTask={false}
            isOnPlaying={false}
            isPromark={false}
            setEstimateTaskTime={jest.fn()}
            setIsFramingTask={jest.fn()}
            setIsOnPlaying={jest.fn()}
            setUseEstTime={jest.fn()}
          />
        </MonitorContext>,
      );

      expect(container).toMatchSnapshot();

      rerender(
        <MonitorContext
          value={
            {
              mode: Mode.WORKING,
              onPause,
              onPlay,
              onStop,
              report: { st_id: DeviceConstants.status.RUNNING },
            } as any
          }
        >
          <MonitorControl
            handleFramingStop={jest.fn()}
            isFraming={false}
            isFramingTask={false}
            isOnPlaying={false}
            isPromark={false}
            setEstimateTaskTime={jest.fn()}
            setIsFramingTask={jest.fn()}
            setIsOnPlaying={jest.fn()}
            setUseEstTime={jest.fn()}
          />
        </MonitorContext>,
      );
      expect(container).toMatchSnapshot();

      rerender(
        <MonitorContext
          value={
            {
              mode: Mode.WORKING,
              onPause,
              onPlay,
              onStop,
              report: { st_id: DeviceConstants.status.PAUSED },
            } as any
          }
        >
          <MonitorControl
            handleFramingStop={jest.fn()}
            isFraming={false}
            isFramingTask={false}
            isOnPlaying={false}
            isPromark={false}
            setEstimateTaskTime={jest.fn()}
            setIsFramingTask={jest.fn()}
            setIsOnPlaying={jest.fn()}
            setUseEstTime={jest.fn()}
          />
        </MonitorContext>,
      );
      expect(container).toMatchSnapshot();
    });
  });

  describe('should render correctly in mobile', () => {
    beforeEach(() => useScreenStore.setState({ isMobile: true }));
    test('mode is preview', () => {
      const { container } = render(
        <MonitorContext
          value={
            {
              mode: Mode.PREVIEW,
              onPause,
              onPlay,
              onStop,
              report: { st_id: DeviceConstants.status.IDLE },
            } as any
          }
        >
          <MonitorControl
            handleFramingStop={jest.fn()}
            isFraming={false}
            isFramingTask={false}
            isOnPlaying={false}
            isPromark={false}
            setEstimateTaskTime={jest.fn()}
            setIsFramingTask={jest.fn()}
            setIsOnPlaying={jest.fn()}
            setUseEstTime={jest.fn()}
          />
        </MonitorContext>,
      );

      expect(container).toMatchSnapshot();
    });

    test('mode is working', () => {
      const { container, rerender } = render(
        <MonitorContext
          value={
            {
              mode: Mode.WORKING,
              onPause,
              onPlay,
              onStop,
              report: { st_id: DeviceConstants.status.INIT },
            } as any
          }
        >
          <MonitorControl
            handleFramingStop={jest.fn()}
            isFraming={false}
            isFramingTask={false}
            isOnPlaying={false}
            isPromark={false}
            setEstimateTaskTime={jest.fn()}
            setIsFramingTask={jest.fn()}
            setIsOnPlaying={jest.fn()}
            setUseEstTime={jest.fn()}
          />
        </MonitorContext>,
      );

      expect(container).toMatchSnapshot();

      rerender(
        <MonitorContext
          value={
            {
              mode: Mode.WORKING,
              onPause,
              onPlay,
              onStop,
              report: { st_id: DeviceConstants.status.RUNNING },
            } as any
          }
        >
          <MonitorControl
            handleFramingStop={jest.fn()}
            isFraming={false}
            isFramingTask={false}
            isOnPlaying={false}
            isPromark={false}
            setEstimateTaskTime={jest.fn()}
            setIsFramingTask={jest.fn()}
            setIsOnPlaying={jest.fn()}
            setUseEstTime={jest.fn()}
          />
        </MonitorContext>,
      );
      expect(container).toMatchSnapshot();

      rerender(
        <MonitorContext
          value={
            {
              mode: Mode.WORKING,
              onPause,
              onPlay,
              onStop,
              report: { st_id: DeviceConstants.status.PAUSED },
            } as any
          }
        >
          <MonitorControl
            handleFramingStop={jest.fn()}
            isFraming={false}
            isFramingTask={false}
            isOnPlaying={false}
            isPromark={false}
            setEstimateTaskTime={jest.fn()}
            setIsFramingTask={jest.fn()}
            setIsOnPlaying={jest.fn()}
            setUseEstTime={jest.fn()}
          />
        </MonitorContext>,
      );
      expect(container).toMatchSnapshot();
    });
  });

  test('play button in preview mode', () => {
    const { getByText } = render(
      <MonitorContext
        value={
          {
            mode: Mode.PREVIEW,
            onPause,
            onPlay,
            onStop,
            report: { st_id: DeviceConstants.status.IDLE },
          } as any
        }
      >
        <MonitorControl
          handleFramingStop={jest.fn()}
          isFraming={false}
          isFramingTask={false}
          isOnPlaying={false}
          isPromark={false}
          setEstimateTaskTime={jest.fn()}
          setIsFramingTask={jest.fn()}
          setIsOnPlaying={jest.fn()}
          setUseEstTime={jest.fn()}
        />
      </MonitorContext>,
    );

    expect(onPlay).not.toHaveBeenCalled();
    fireEvent.click(getByText('Start'));
    expect(onPlay).toHaveBeenCalledTimes(1);
  });

  describe('start while the red light is on', () => {
    const renderFraming = (handleFramingStop: () => Promise<void>) =>
      render(
        <MonitorContext
          value={{ mode: Mode.PREVIEW, onPause, onPlay, onStop, report: { st_id: DeviceConstants.status.IDLE } } as any}
        >
          <MonitorControl
            handleFramingStop={handleFramingStop}
            isFraming
            isFramingTask
            isOnPlaying={false}
            isPromark
            setIsFramingTask={jest.fn()}
            setIsOnPlaying={jest.fn()}
          />
        </MonitorContext>,
      );

    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    test('the job is sent once the red light has stopped', async () => {
      const handleFramingStop = jest.fn().mockResolvedValue(undefined);
      const { getByText } = renderFraming(handleFramingStop);

      fireEvent.click(getByText('Start'));
      await act(async () => {
        await jest.advanceTimersByTimeAsync(400);
      });
      expect(handleFramingStop).toHaveBeenCalledTimes(1);
      expect(onPlay).not.toHaveBeenCalled();

      await act(async () => {
        await jest.advanceTimersByTimeAsync(100);
      });
      expect(onPlay).toHaveBeenCalledTimes(1);
    });

    test('no job is sent when the Monitor is closed meanwhile', async () => {
      let stopped: () => void = () => {};
      // e.g. a rotary frame left to finish its round
      const handleFramingStop = jest.fn(
        () =>
          new Promise<void>((resolve) => {
            stopped = resolve;
          }),
      );
      const { getByText, unmount } = renderFraming(handleFramingStop);

      fireEvent.click(getByText('Start'));
      await act(async () => {
        await jest.advanceTimersByTimeAsync(600);
      });
      unmount();
      stopped();
      await jest.advanceTimersByTimeAsync(1000);
      expect(onPlay).not.toHaveBeenCalled();
    });
  });

  test('pause and stop in working mode', () => {
    const { getByText } = render(
      <MonitorContext
        value={
          {
            mode: Mode.WORKING,
            onPause,
            onPlay,
            onStop,
            report: { st_id: DeviceConstants.status.RUNNING },
          } as any
        }
      >
        <MonitorControl
          handleFramingStop={jest.fn()}
          isFraming={false}
          isFramingTask={false}
          isOnPlaying={false}
          isPromark={false}
          setEstimateTaskTime={jest.fn()}
          setIsFramingTask={jest.fn()}
          setIsOnPlaying={jest.fn()}
          setUseEstTime={jest.fn()}
        />
      </MonitorContext>,
    );

    expect(onPause).not.toHaveBeenCalled();
    fireEvent.click(getByText('Pause'));
    expect(onPause).toHaveBeenCalledTimes(1);

    expect(onStop).not.toHaveBeenCalled();
    fireEvent.click(getByText('Stop'));
    expect(onStop).toHaveBeenCalledTimes(1);
  });
});
