import React from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

import DeviceConstants from '@core/app/constants/device-constants';
import { Mode } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import { isMonitorChildModalOpen } from '@core/app/contexts/monitorChildModal';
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
    fireEvent.click(getByText('Start Job'));
    expect(onPlay).toHaveBeenCalledTimes(1);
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
    fireEvent.click(getByText('Stop job'));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  describe('stop sends at once while the job is not quietly paused', () => {
    const { status } = DeviceConstants;
    const renderWorking = (report: Record<string, unknown>) =>
      render(
        <MonitorContext value={{ mode: Mode.WORKING, onPause, onPlay, onStop, report } as any}>
          <MonitorControl
            handleFramingStop={jest.fn()}
            isFraming={false}
            isFramingTask={false}
            isOnPlaying={false}
            isPromark={false}
            setIsFramingTask={jest.fn()}
            setIsOnPlaying={jest.fn()}
          />
        </MonitorContext>,
      );

    test.each([
      ['RUNNING', { st_id: status.RUNNING }],
      ['PAUSING_FROM_STARTING', { st_id: status.PAUSING_FROM_STARTING }],
      ['PAUSING_FROM_RUNNING', { st_id: status.PAUSING_FROM_RUNNING }],
      ['INIT', { st_id: status.INIT }],
      ['ALARM', { error: ['X'], st_id: status.ALARM }],
      ['FATAL', { error: ['X'], st_id: status.FATAL }],
      ['TOOLHEAD_CHANGE', { st_id: status.TOOLHEAD_CHANGE }],
      ['RECONNECTING', { st_id: status.RECONNECTING }],
      ['PAUSED_FROM_RUNNING with an error', { error: ['X'], st_id: status.PAUSED_FROM_RUNNING }],
      ['PAUSED with an error string', { error: 'X', st_id: status.PAUSED }],
    ])('%s: one click stops once with no question', (_, report) => {
      const { getByRole, queryByRole } = renderWorking(report);

      fireEvent.click(getByRole('button', { name: /Stop/ }));
      expect(onStop).toHaveBeenCalledTimes(1);
      expect(queryByRole('dialog')).not.toBeInTheDocument();
    });

    test('pause and resume send their command at once', () => {
      const { getByRole, rerender } = renderWorking({ st_id: status.RUNNING });

      fireEvent.click(getByRole('button', { name: /Pause/ }));
      expect(onPause).toHaveBeenCalledTimes(1);

      rerender(
        <MonitorContext
          value={{ mode: Mode.WORKING, onPause, onPlay, onStop, report: { st_id: status.PAUSED_FROM_RUNNING } } as any}
        >
          <MonitorControl
            handleFramingStop={jest.fn()}
            isFraming={false}
            isFramingTask={false}
            isOnPlaying={false}
            isPromark={false}
            setIsFramingTask={jest.fn()}
            setIsOnPlaying={jest.fn()}
          />
        </MonitorContext>,
      );
      fireEvent.click(getByRole('button', { name: /Resume/ }));
      expect(onPlay).toHaveBeenCalledTimes(1);
      expect(onStop).not.toHaveBeenCalled();
    });
  });

  describe('stop asks first when the job is already paused', () => {
    const { status } = DeviceConstants;
    const renderControl = (report: Record<string, unknown>, extra: Record<string, unknown> = {}) => (
      <MonitorContext value={{ mode: Mode.WORKING, onPause, onPlay, onStop, report, ...extra } as any}>
        <MonitorControl
          handleFramingStop={jest.fn()}
          isFraming={false}
          isFramingTask={false}
          isOnPlaying={false}
          isPromark={false}
          setIsFramingTask={jest.fn()}
          setIsOnPlaying={jest.fn()}
        />
      </MonitorContext>
    );

    test('the button reads Stop job and is a danger button', () => {
      const { getByRole } = render(renderControl({ st_id: status.RUNNING }));

      expect(getByRole('button', { name: /Stop job/ })).toHaveClass('ant-btn-dangerous');
    });

    test.each([
      ['PAUSED', status.PAUSED],
      ['PAUSED_FROM_STARTING', status.PAUSED_FROM_STARTING],
      ['PAUSED_FROM_RUNNING', status.PAUSED_FROM_RUNNING],
    ])('%s with no error: asks, and Cancel keeps the job paused', async (_, stId) => {
      const { getByRole, queryByRole } = render(renderControl({ error: [], session: 1, st_id: stId }));

      fireEvent.click(getByRole('button', { name: /Stop job/ }));

      const dialog = getByRole('dialog');

      expect(dialog).toHaveTextContent('Stop this paused job?');
      expect(dialog).toHaveTextContent("If you stop now, you can't resume this job from where it paused.");
      expect(onStop).not.toHaveBeenCalled();
      expect(isMonitorChildModalOpen()).toBe(true);

      fireEvent.click(getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(queryByRole('dialog')).not.toBeInTheDocument());
      expect(onStop).not.toHaveBeenCalled();
      expect(isMonitorChildModalOpen()).toBe(false);
    });

    test('Esc dismisses without stopping', async () => {
      const { baseElement, getByRole } = render(renderControl({ st_id: status.PAUSED_FROM_RUNNING }));

      fireEvent.click(getByRole('button', { name: /Stop job/ }));
      fireEvent.keyDown(baseElement.querySelector('.ant-modal-wrap')!, { key: 'Escape', keyCode: 27 });
      await waitFor(() => expect(isMonitorChildModalOpen()).toBe(false));
      expect(onStop).not.toHaveBeenCalled();
    });

    test('confirming stops exactly once', async () => {
      const { getAllByRole, getByRole } = render(renderControl({ error: [], st_id: status.PAUSED_FROM_RUNNING }));

      fireEvent.click(getByRole('button', { name: /Stop job/ }));

      const confirm = getAllByRole('button', { name: 'Stop job' }).find((button) =>
        getByRole('dialog').contains(button),
      )!;

      fireEvent.click(confirm);
      fireEvent.click(confirm);
      expect(onStop).toHaveBeenCalledTimes(1);
    });

    test.each([
      ['the job resumes', { st_id: status.RUNNING }, {}],
      ['an error is reported', { error: ['X'], st_id: status.PAUSED_FROM_RUNNING }, {}],
      ['the session changes', { session: 2, st_id: status.PAUSED_FROM_RUNNING }, {}],
      ['the connection drops', { session: 1, st_id: status.PAUSED_FROM_RUNNING }, { isConnectionLost: true }],
    ])('closes without stopping when %s', async (_, nextReport, extra) => {
      const { getByRole, rerender } = render(renderControl({ session: 1, st_id: status.PAUSED_FROM_RUNNING }));

      fireEvent.click(getByRole('button', { name: /Stop job/ }));
      expect(isMonitorChildModalOpen()).toBe(true);

      rerender(renderControl(nextReport, extra));
      await waitFor(() => expect(isMonitorChildModalOpen()).toBe(false));
      expect(onStop).not.toHaveBeenCalled();
    });

    test('unmounting the Monitor clears the open question', () => {
      const { getByRole, unmount } = render(renderControl({ st_id: status.PAUSED }));

      fireEvent.click(getByRole('button', { name: /Stop job/ }));
      expect(isMonitorChildModalOpen()).toBe(true);
      act(() => unmount());
      expect(isMonitorChildModalOpen()).toBe(false);
      expect(onStop).not.toHaveBeenCalled();
    });
  });
});
