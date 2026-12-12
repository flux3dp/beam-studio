import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import tabController from '@core/app/actions/tabController';
import { getOpenDashboard, getOpenDashboardMachine } from '@core/app/components/JobHistory/open';
import { Mode } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';

import Monitor from './Monitor';

jest.mock('@core/app/actions/tabController', () => ({
  isFocused: true,
  offBlurred: jest.fn(),
  offFocused: jest.fn(),
  onBlurred: jest.fn(),
  onFocused: jest.fn(),
}));
jest.mock('@core/app/contexts/MonitorContext', () => ({
  MonitorContext: React.createContext(null),
}));
jest.mock('./MonitorCamera', () => ({ device }: any) => <div>Dummy MonitorCamera {device.name}</div>);
jest.mock('./MonitorFilelist', () => ({ path }: any) => <div>Dummy MonitorFilelist {path}</div>);
jest.mock('./MonitorTask', () => () => <div>Dummy MonitorTask</div>);

const mockDashboardJobActions = jest.fn((_props: any) => null);

jest.mock('@core/app/components/JobHistory/DashboardJobActions', () => (props: any) => mockDashboardJobActions(props));

const mockDashboardHistoryTab = jest.fn((_props: any) => <div>Dummy DashboardHistoryTab</div>);

jest.mock('@core/app/components/JobHistory/DashboardHistoryTab', () => (props: any) => mockDashboardHistoryTab(props));

jest.mock('@core/helpers/useI18n', () => () => ({
  beambox: {
    popup: {
      progress: {
        uploading: 'uploading',
      },
    },
  },
  job_history: { history_tab: 'history' },
  monitor: {
    camera: 'camera',
    connecting: 'connecting',
    taskTab: 'taskTab',
  },
  topmenu: { file: { label: 'label' } },
}));

const mockShortcutsOn = jest.fn();

jest.mock('@core/helpers/shortcuts', () => ({
  __esModule: true,
  default: { on: (...args) => mockShortcutsOn(...args) },
}));

const mockGetDisplayStatus = jest.fn();

jest.mock('@core/helpers/monitor-status', () => ({
  getDisplayStatus: (...args) => mockGetDisplayStatus(...args),
}));

const mockOnClose = jest.fn();
const mockSetMonitorMode = jest.fn();
const mockShowCurrentJob = jest.fn();
const mockContext = {
  currentPath: ['SD', 'test'],
  mode: Mode.FILE,
  onClose: mockOnClose,
  report: { st_label: 1 },
  setMonitorMode: mockSetMonitorMode,
  showCurrentJob: mockShowCurrentJob,
  taskImageURL: 'taskImageURL',
};

const mockIsNorthAmerica = jest.fn();

jest.mock('@core/helpers/locale-helper', () => ({
  get isNorthAmerica() {
    return mockIsNorthAmerica();
  },
}));

describe('test Monitor', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsNorthAmerica.mockReturnValue(false);
  });

  it('should render correctly', () => {
    const { baseElement } = render(
      <MonitorContext value={mockContext as any}>
        <Monitor device={{ name: 'device' } as any} />
      </MonitorContext>,
    );

    expect(baseElement).toMatchSnapshot();
    expect(mockGetDisplayStatus).toHaveBeenCalledTimes(1);
    expect(mockGetDisplayStatus).toHaveBeenLastCalledWith(mockContext.report.st_label);
    // Resend last job… for this machine, whatever the Job tab holds
    expect(mockDashboardJobActions).toHaveBeenCalledWith(expect.objectContaining({ device: { name: 'device' } }));
  });

  test('History comes after the live tabs and opens on a click', () => {
    render(
      <MonitorContext value={mockContext as any}>
        <Monitor device={{ name: 'device', serial: 'S1', uuid: 'uuid1' } as any} />
      </MonitorContext>,
    );

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['taskTab', 'label', 'camera', 'history']);
    fireEvent.click(screen.getByRole('tab', { name: 'history' }));
    expect(mockSetMonitorMode).toHaveBeenLastCalledWith(Mode.HISTORY);
    // the History pane is not built until the tab is opened
    expect(mockDashboardHistoryTab).not.toHaveBeenCalled();
  });

  test.each([
    ['a Promark', { model: 'fpm1' }, ['taskTab', 'history']],
    ['a North American', {}, ['taskTab', 'label', 'history']],
  ])('%s Dashboard still has History', (_, device, tabs) => {
    mockIsNorthAmerica.mockReturnValue(true);
    render(
      <MonitorContext value={mockContext as any}>
        <Monitor device={{ name: 'device', serial: 'S1', ...device } as any} />
      </MonitorContext>,
    );

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(tabs);
  });

  test('the History tab lists this machine’s jobs', () => {
    render(
      <MonitorContext value={{ ...mockContext, mode: Mode.HISTORY } as any}>
        <Monitor device={{ name: 'Bench B', serial: 'S1', uuid: 'uuid1' } as any} />
      </MonitorContext>,
    );

    expect(screen.getByRole('tab', { name: 'history' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Dummy DashboardHistoryTab')).toBeInTheDocument();
    expect(mockDashboardHistoryTab).toHaveBeenLastCalledWith({ machine: { key: 'S1', name: 'Bench B' } });
  });

  test('job history can bring the History tab or the started run forward', () => {
    render(
      <MonitorContext value={mockContext as any}>
        <Monitor device={{ name: 'device', serial: 'S1', uuid: 'uuid1' } as any} />
      </MonitorContext>,
    );

    act(() => getOpenDashboard()!.showHistory());
    expect(mockSetMonitorMode).toHaveBeenLastCalledWith(Mode.HISTORY);
    act(() => getOpenDashboard()!.showRun());
    expect(mockShowCurrentJob).toHaveBeenCalledTimes(1);
  });

  it('registers the current machine for resend across a device change and clears it on close', () => {
    const dashboard = (device: { serial?: string; uuid: string }) => (
      <MonitorContext value={mockContext as any}>
        <Monitor device={device as any} />
      </MonitorContext>
    );
    const { rerender, unmount } = render(dashboard({ serial: 'first', uuid: 'uuid1' }));

    expect(getOpenDashboardMachine()).toBe('first');
    rerender(dashboard({ uuid: 'second' }));
    expect(getOpenDashboardMachine()).toBe('second');
    unmount();
    expect(getOpenDashboardMachine()).toBeNull();
  });

  it('should render correctly when isNorthAmerica', () => {
    mockIsNorthAmerica.mockReturnValue(true);

    const { baseElement } = render(
      <MonitorContext value={mockContext as any}>
        <Monitor device={{ name: 'device' } as any} />
      </MonitorContext>,
    );

    expect(baseElement).toMatchSnapshot();
    expect(mockGetDisplayStatus).toHaveBeenCalledTimes(1);
    expect(mockGetDisplayStatus).toHaveBeenLastCalledWith(mockContext.report.st_label);
  });

  it('should display uploading when has upload progress', () => {
    const { baseElement } = render(
      <MonitorContext value={{ ...mockContext, uploadProgress: 50 } as any}>
        <Monitor device={{ name: 'device' } as any} />
      </MonitorContext>,
    );

    expect(baseElement).toMatchSnapshot();
    expect(mockGetDisplayStatus).not.toHaveBeenCalled();
  });

  test('should call onClose when click close button', () => {
    const { baseElement } = render(
      <MonitorContext value={mockContext as any}>
        <Monitor device={{ name: 'device' } as any} />
      </MonitorContext>,
    );

    fireEvent.click(baseElement.querySelector('.ant-modal-close'));
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  test('should call setMonitorMode when click tab', () => {
    const { getByText, rerender } = render(
      <MonitorContext value={mockContext as any}>
        <Monitor device={{ name: 'device' } as any} />
      </MonitorContext>,
    );

    fireEvent.click(getByText('camera'));
    expect(mockSetMonitorMode).toHaveBeenCalledTimes(1);
    expect(mockSetMonitorMode).toHaveBeenLastCalledWith(Mode.CAMERA);
    rerender(
      <MonitorContext value={{ ...mockContext, mode: Mode.CAMERA } as any}>
        <Monitor device={{ name: 'device' } as any} />
      </MonitorContext>,
    );
    fireEvent.click(getByText('label'));
    expect(mockSetMonitorMode).toHaveBeenCalledTimes(2);
    expect(mockSetMonitorMode).toHaveBeenLastCalledWith(Mode.FILE);
  });

  test('should mount the camera only while the camera tab is active', () => {
    const { queryByText, rerender } = render(
      <MonitorContext value={{ ...mockContext, mode: Mode.CAMERA } as any}>
        <Monitor device={{ name: 'device' } as any} />
      </MonitorContext>,
    );

    expect(queryByText('Dummy MonitorCamera device')).toBeInTheDocument();
    act(() => jest.mocked(tabController.onBlurred).mock.calls.at(-1)![0]());
    expect(queryByText('Dummy MonitorCamera device')).not.toBeInTheDocument();
    act(() => jest.mocked(tabController.onFocused).mock.calls.at(-1)![0]());
    expect(queryByText('Dummy MonitorCamera device')).toBeInTheDocument();

    rerender(
      <MonitorContext value={{ ...mockContext, mode: Mode.FILE } as any}>
        <Monitor device={{ name: 'device' } as any} />
      </MonitorContext>,
    );

    expect(queryByText('Dummy MonitorCamera device')).not.toBeInTheDocument();
    expect(queryByText('Dummy MonitorFilelist SD/test')).toBeInTheDocument();
  });

  test('takes over F1 while open, so framing cannot start behind the Dashboard', () => {
    const mockOff = jest.fn();

    mockShortcutsOn.mockReturnValue(mockOff);

    const { unmount } = render(
      <MonitorContext value={mockContext as any}>
        <Monitor device={{ name: 'device' } as any} />
      </MonitorContext>,
    );

    expect(mockShortcutsOn).toHaveBeenCalledTimes(1);
    expect(mockShortcutsOn).toHaveBeenCalledWith(['F1'], expect.any(Function), { isBlocking: true });
    // the handler does nothing
    expect(mockShortcutsOn.mock.calls[0][1]()).toBeUndefined();
    expect(mockOff).not.toHaveBeenCalled();
    unmount();
    expect(mockOff).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['the canvas job preview', null, Mode.PREVIEW],
    ['the opened machine file', { fileName: 'A.fc', path: 'SD', serial: 'S1' }, Mode.FILE_PREVIEW],
  ])('returning from Camera to the Job tab restores %s', (_, filePreviewTarget, expected) => {
    const { getByText } = render(
      <MonitorContext
        value={{ ...mockContext, filePreviewTarget, mode: Mode.CAMERA, report: { st_id: 0, st_label: 'IDLE' } } as any}
      >
        <Monitor device={{ name: 'device' } as any} />
      </MonitorContext>,
    );

    fireEvent.click(getByText('taskTab'));
    expect(mockSetMonitorMode).toHaveBeenLastCalledWith(expected);
  });
});
