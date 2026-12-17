import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import DeviceConstants from '@core/app/constants/device-constants';
import { Mode } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import i18n from '@core/helpers/i18n';
import FramingTaskManager from '@core/helpers/device/framing';

import JobProgress from './JobProgress';
import MonitorTask from './MonitorTask';

jest.mock('@core/app/contexts/MonitorContext', () => ({
  MonitorContext: React.createContext(null),
}));

const formatDuration = jest.fn();

jest.mock('@core/helpers/duration-formatter', () => (sec: number) => formatDuration(sec));

jest.mock('./MonitorControl', () => () => <div>Dummy MonitorControl</div>);
jest.mock('./MaintenanceReminder', () => () => <div>Dummy MaintenanceReminder</div>);

jest.mock('@core/helpers/device/framing', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    destroy: jest.fn(),
    on: jest.fn(),
    startFraming: jest.fn(),
    stopFraming: jest.fn(),
  })),
  framingOptions: {
    Framing: {
      description: 'framing_desc',
      title: 'framing',
    },
  },
  FramingType: {
    Framing: 'Framing',
  },
  getFramingOptions: () => ['Framing'],
}));

describe('should render correctly', () => {
  const originalTimeLeft = i18n.lang.monitor.time_left;

  afterEach(() => {
    i18n.lang.monitor.time_left = originalTimeLeft;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('BeamGo passes the chosen framing power and locks it while framing', () => {
    const { getByLabelText, getByRole } = render(
      <MonitorContext
        value={
          {
            mode: Mode.PREVIEW,
            report: { prog: 0, st_id: 0 },
            taskImageURL: 'preview.png',
            totalTaskTime: 0,
            uploadProgress: null,
          } as React.ContextType<typeof MonitorContext>
        }
      >
        <MonitorTask device={{ model: 'fbg1', name: 'BeamGo' } as React.ComponentProps<typeof MonitorTask>['device']} />
      </MonitorContext>,
    );
    const input = getByLabelText(i18n.lang.beamgo.framing_power) as HTMLInputElement;

    fireEvent.change(input, { target: { value: '30' } });
    fireEvent.blur(input);
    fireEvent.click(getByRole('button', { name: i18n.lang.framing.framing }));

    const manager = jest.mocked(FramingTaskManager).mock.results.at(-1)!.value;

    expect(manager.startFraming).toHaveBeenCalledWith('Framing', { lowPower: 30 });
    expect(input.disabled).toBe(true);
  });

  it.each([
    [Mode.WORKING, 0, 90, 'remaining 1m 30s'],
    [Mode.WORKING, 0.5, 45, 'remaining 1m 30s'],
    [Mode.WORKING, 1, 1, 'remaining 1m 30s'],
    [Mode.PREVIEW, 0.5, 90, '1m 30s'],
  ])('formats time in mode %s with progress %s', (mode, prog, expectedSeconds, expectedText) => {
    i18n.lang.monitor.time_left = 'remaining %s';
    formatDuration.mockReturnValue('1m 30s');

    const { container } = render(
      <MonitorContext
        value={
          {
            mode,
            report: { prog, st_id: 1 },
            totalTaskTime: 90,
            uploadProgress: null,
          } as React.ContextType<typeof MonitorContext>
        }
      >
        <MonitorTask device={{ name: 'device' } as React.ComponentProps<typeof MonitorTask>['device']} />
      </MonitorContext>,
    );

    expect(container.querySelector('.right-text')?.textContent?.trim()).toBe(expectedText);
    expect(formatDuration).toHaveBeenCalledWith(expectedSeconds);
  });

  it('should render correctly', () => {
    formatDuration.mockReturnValue('1m 30s');

    const { container } = render(
      <MonitorContext
        value={
          {
            fileInfo: ['filename'],
            mode: Mode.PREVIEW,
            report: {
              prog: 123,
              st_id: 1,
            },
            taskImageURL: 'img/flux.svg',
            totalTaskTime: 90,
            uploadProgress: null,
          } as any
        }
      >
        <MonitorTask device={{ name: 'device' } as any} />
      </MonitorContext>,
    );

    expect(container).toMatchSnapshot();
    expect(formatDuration).toHaveBeenCalledTimes(1);
    expect(formatDuration).toHaveBeenNthCalledWith(1, 90);
  });

  it('should render correctly when completed', () => {
    formatDuration.mockReturnValue('1m 30s');

    const { container } = render(
      <MonitorContext
        value={
          {
            fileInfo: ['filename'],
            mode: Mode.WORKING,
            report: {
              prog: 0,
              st_id: 64,
            },
            taskImageURL: 'img/flux.svg',
            totalTaskTime: 90,
            uploadProgress: null,
          } as any
        }
      >
        <MonitorTask device={{ name: 'device' } as any} />
      </MonitorContext>,
    );

    expect(container).toMatchSnapshot();
    expect(formatDuration).toHaveBeenCalledTimes(1);
    expect(formatDuration).toHaveBeenNthCalledWith(1, 90);
  });

  it('should render correctly for Promark', () => {
    formatDuration.mockReturnValue('1m 30s');

    const { container } = render(
      <MonitorContext
        value={
          {
            fileInfo: ['filename'],
            mode: Mode.WORKING,
            report: {
              prog: 0,
              st_id: 64,
            },
            taskImageURL: 'img/flux.svg',
            totalTaskTime: 90,
            uploadProgress: null,
          } as any
        }
      >
        <MonitorTask device={{ model: 'fpm1', name: 'device' } as any} />
      </MonitorContext>,
    );

    expect(container).toMatchSnapshot();
    expect(formatDuration).toHaveBeenCalledTimes(1);
    expect(formatDuration).toHaveBeenNthCalledWith(1, 90);
  });

  it('should render correctly for Promark without task data', () => {
    const { container } = render(
      <MonitorContext
        value={
          {
            mode: Mode.WORKING,
            report: {
              prog: 0,
              st_id: 64,
            },
            totalTaskTime: 0,
            uploadProgress: null,
          } as any
        }
      >
        <MonitorTask device={{ model: 'fpm1', name: 'device' } as any} />
      </MonitorContext>,
    );

    expect(container).toMatchSnapshot();
  });
});

const { ABORTED, ALARM, COMPLETED, IDLE, PAUSED, RUNNING, STARTING } = DeviceConstants.status;

describe('job time by machine state', () => {
  const originalTimeLeft = i18n.lang.monitor.time_left;

  beforeEach(() => {
    jest.clearAllMocks();
    i18n.lang.monitor.time_left = 'remaining %s';
    formatDuration.mockImplementation((sec: number) => `${sec}s`);
  });

  afterEach(() => {
    i18n.lang.monitor.time_left = originalTimeLeft;
    formatDuration.mockReset();
  });

  const renderJobTime = (mode: Mode, stId: number, prog?: number) => {
    const { container } = render(
      <MonitorContext
        value={
          {
            mode,
            report: { prog, st_id: stId },
            totalTaskTime: 90,
            uploadProgress: null,
          } as React.ContextType<typeof MonitorContext>
        }
      >
        <MonitorTask device={{ name: 'device' } as React.ComponentProps<typeof MonitorTask>['device']} />
      </MonitorContext>,
    );

    return container.querySelector('.right-text')?.textContent?.trim();
  };

  it.each([
    ['running with progress 0', RUNNING, 0, 'remaining 90s'],
    ['running without a progress value', RUNNING, undefined, 'remaining 90s'],
    ['running mid-way', RUNNING, 0.5, 'remaining 45s'],
    ['paused mid-way', PAUSED, 0.5, 'remaining 45s'],
  ])('a job that is %s shows the time left', (_, stId, prog, expectedText) => {
    expect(renderJobTime(Mode.WORKING, stId, prog)).toBe(expectedText);
  });

  it.each([
    ['aborted, no progress value', ABORTED, undefined],
    ['aborted, progress 0', ABORTED, 0],
    ['aborted mid-way', ABORTED, 0.42],
    ['completed, no progress value', COMPLETED, undefined],
    ['completed, progress 1', COMPLETED, 1],
  ])('a job that is %s shows its whole time, never "left"', (_, stId, prog) => {
    expect(renderJobTime(Mode.WORKING, stId, prog)).toBe('90s');
    expect(formatDuration).toHaveBeenCalledTimes(1);
    expect(formatDuration).toHaveBeenCalledWith(90);
  });

  it('outside working mode the whole time is shown as before, whatever the state', () => {
    expect(renderJobTime(Mode.PREVIEW, RUNNING, 0.5)).toBe('90s');
    expect(renderJobTime(Mode.PREVIEW, ABORTED, 0.5)).toBe('90s');
  });
});

describe('job progress by machine state', () => {
  it.each([
    [IDLE, undefined, null, undefined, false, null],
    [STARTING, undefined, null, undefined, false, null],
    [IDLE, undefined, 0, 0, true, null],
    [IDLE, undefined, 100, 100, false, null],
    [RUNNING, 0.42, null, 42, true, null],
    [RUNNING, 1, null, 99, false, null],
    [PAUSED, 0.42, null, 42, false, null],
    [ALARM, 0.42, null, 42, false, null],
    [COMPLETED, undefined, null, 100, false, 'check-circle'],
    [ABORTED, 0.42, null, 42, false, 'exclamation-circle'],
    [ABORTED, undefined, null, undefined, false, 'exclamation-circle'],
  ] as const)('status %s, report %s, upload %s', (stId, prog, uploadProgress, expected, animated, icon) => {
    const { getByRole } = render(
      <MonitorContext
        value={{ report: { prog, st_id: stId }, uploadProgress } as React.ContextType<typeof MonitorContext>}
      >
        <JobProgress hideReport={uploadProgress !== null} />
      </MonitorContext>,
    );
    const progress = getByRole('progressbar');

    expect(progress.getAttribute('aria-valuenow')).toBe(expected === undefined ? null : String(expected));
    expect(progress.classList.contains('live')).toBe(animated);

    if (icon) expect(progress.querySelector(`[data-icon="${icon}"]`)).toBeInTheDocument();
  });
});
