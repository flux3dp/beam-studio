import React from 'react';

import { render, screen, within } from '@testing-library/react';

import DeviceConstants from '@core/app/constants/device-constants';
import { Mode } from '@core/app/constants/monitor-constants';
import type { MonitorContext } from '@core/app/contexts/MonitorContext';
import { setStorage } from '@core/app/stores/storageStore';
import { newUsage, operatingDayOf } from '@core/helpers/maintenance/usageRecord';
import { useMaintenanceUsageStore } from '@core/helpers/maintenance/usageStore';
import type { IDeviceInfo } from '@core/interfaces/IDevice';
import { queryRequired } from '@mocks/queryRequired';

type MonitorState = React.ContextType<typeof MonitorContext>;
type DashboardState = Pick<
  MonitorState,
  | 'currentPath'
  | 'fileInfo'
  | 'isConnectionLost'
  | 'isNotificationOfferShown'
  | 'mode'
  | 'taskImageURL'
  | 'uploadProgress'
> & { report: Pick<MonitorState['report'], 'prog' | 'st_id'> };

const MockMonitorContext = React.createContext<DashboardState | null>(null);

jest.mock('@core/app/actions/tabController', () => ({
  isFocused: true,
  offBlurred: jest.fn(),
  offFocused: jest.fn(),
  onBlurred: jest.fn(),
  onFocused: jest.fn(),
}));
jest.mock('@core/app/contexts/MonitorContext', () => ({ MonitorContext: MockMonitorContext }));
jest.mock('@core/app/components/dialogs/MaintenanceChecklist/showMaintenanceChecklist', () => ({}));
jest.mock('@core/helpers/locale-helper', () => ({ isNorthAmerica: false }));
jest.mock('@core/helpers/shortcuts', () => ({ on: () => () => {} }));
jest.mock('@core/helpers/device/framing', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({ destroy: jest.fn(), on: jest.fn() })),
  getFramingOptions: () => [],
}));
jest.mock('./MonitorFilelist', () => () => null);
jest.mock('./MonitorCamera', () => () => null);

import Monitor from './Monitor';

const { COMPLETED, RECONNECTING, RUNNING } = DeviceConstants.status;
const device = { model: 'fbb2', name: 'Lab B', serial: 'LAB0001', uuid: 'lab' } as IDeviceInfo;
const dashboard = (stId: number, disconnected = false) => (
  <MockMonitorContext
    value={{
      currentPath: [],
      fileInfo: ['sample.fc'],
      isConnectionLost: disconnected,
      isNotificationOfferShown: true,
      mode: Mode.WORKING,
      report: { prog: 0.42, st_id: stId },
      taskImageURL: 'preview.png',
      uploadProgress: null,
    }}
  >
    <Monitor device={device} />
  </MockMonitorContext>
);

describe('Dashboard frame', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('keeps the header, tab bar and completed-job footer outside the scrolling cards', () => {
    const now = new Date();
    const timeZone = 'Asia/Taipei';

    setStorage('maintenance-records', {
      [device.serial]: {
        machineKey: device.serial,
        model: device.model,
        tasks: {},
        usage: newUsage(now.toISOString()),
      },
    });
    useMaintenanceUsageStore.getState().setSaveError(device.serial, true);
    useMaintenanceUsageStore.getState().setCompletion({
      crossedTaskIds: ['chassis'],
      day: operatingDayOf(now, timeZone),
      eligibleTaskIds: ['chassis'],
      machineKey: device.serial,
      remind: true,
      runId: 'run-1',
      timeZone,
    });
    render(dashboard(COMPLETED));

    const dialog = screen.getByRole('dialog');
    const header = queryRequired<HTMLElement>(dialog, '.ant-modal-header');
    const tab = screen.getByRole('tabpanel');
    const middle = queryRequired<HTMLElement>(tab, '.content');
    const footer = queryRequired(tab, 'footer');
    const cards = within(middle).getAllByRole('group');

    expect(dialog).toHaveClass('frame');
    expect(header).toContainElement(screen.getByRole('button', { name: 'Resend last job…' }));
    // the job history is a tab, not a second header button
    expect(within(header).queryByRole('button', { name: 'Job history' })).not.toBeInTheDocument();
    expect(screen.getByRole('tablist')).toContainElement(screen.getByRole('tab', { name: 'History' }));
    expect(middle).not.toContainElement(header);
    expect(middle).not.toContainElement(screen.getByRole('button', { name: 'Close' }));
    expect(middle).not.toContainElement(screen.getByRole('tablist'));
    expect(middle.firstElementChild).toHaveTextContent("Couldn't save usage for this job.");
    expect(cards[0]).toHaveTextContent('Maintenance due on Lab B');
    expect(cards[1]).toContainElement(within(middle).getByRole('button', { name: 'Turn on notifications' }));
    expect(middle.nextElementSibling).toBe(footer);
    expect(within(footer).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    expect(within(footer).getByRole('button', { name: /Start/ })).toBeEnabled();
  });

  it('freezes the last running value and keeps the hardware-reported buttons through connection loss', () => {
    const { rerender } = render(dashboard(RUNNING));

    expect(screen.getByRole('progressbar')).toHaveClass('live');
    rerender(dashboard(RUNNING, true));

    const meter = screen.getByRole('progressbar');

    expect(meter).toHaveClass('disconnected');
    expect(meter).not.toHaveClass('live');
    expect(meter).toHaveAttribute('aria-valuenow', '42');
    expect(screen.getByRole('button', { name: /Stop Job/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /Pause/ })).toBeEnabled();
    rerender(dashboard(RECONNECTING));
    expect(screen.getByRole('button', { name: /Pause/ })).toBeDisabled();
    rerender(dashboard(RUNNING));
    expect(meter).toHaveClass('live');
  });
});
