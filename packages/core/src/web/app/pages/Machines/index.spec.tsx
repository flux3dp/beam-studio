import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import menuDeviceActions from '@core/app/actions/beambox/menuDeviceActions';
import { showConnectionIssueGuide } from '@core/app/actions/dialog-controller';
import { showMaintenanceChecklist } from '@core/app/components/dialogs/MaintenanceChecklist/showMaintenanceChecklist';
import { MiscEvents } from '@core/app/constants/ipcEvents';
import { setStorage } from '@core/app/stores/storageStore';
import { useDeviceList } from '@core/helpers/hooks/useDeviceList';
import communicator from '@core/implementations/communicator';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { openMachineSetup, openRoutedSetup } from '../InitializeMachine/EditorSetup/openMachineSetup';

import Machines from './index';

jest.mock('@core/app/actions/beambox/beambox-global-interaction', () => ({ attach: jest.fn() }));
jest.mock('@core/app/actions/beambox/menuDeviceActions', () => ({ DASHBOARD: jest.fn() }));
jest.mock('@core/app/actions/dialog-controller', () => ({ showConnectionIssueGuide: jest.fn() }));
jest.mock('@core/app/actions/tabController', () => ({
  getAllTabs: () => [{ id: 3, machines: { selected: { uuid: 'live' } } }],
  getCurrentId: () => 3,
  offTabsUpdated: jest.fn(),
  onTabsUpdated: jest.fn(),
}));
jest.mock('@core/app/components/beambox/TopBar/tabs/Tabs', () => () => null);
jest.mock('@core/app/components/dialogs/ConnectionIssueGuide/resolveConnectionIssueModel', () => ({
  isConnectionIssueGuideAvailable: (model: string) => model !== 'fpm1',
}));
jest.mock('@core/app/components/dialogs/MaintenanceChecklist/showMaintenanceChecklist', () => ({
  showMaintenanceChecklist: jest.fn(),
}));
jest.mock('@core/helpers/hooks/useDeviceList', () => ({ useDeviceList: jest.fn() }));
jest.mock('../InitializeMachine/EditorSetup/openMachineSetup', () => ({
  openMachineSetup: jest.fn(),
  openRoutedSetup: jest.fn(),
}));

const live = {
  ipaddr: '192.0.2.1',
  model: 'fbm2',
  name: 'Studio',
  serial: 'SERIAL1',
  st_id: 16,
  st_prog: 0.64,
  uuid: 'live',
} as IDeviceInfo;

beforeEach(() => {
  jest.clearAllMocks();
  setStorage('maintenance-records', {});
  jest.mocked(useDeviceList).mockReturnValue([]);
});

test('signals readiness, shows progress for the selected machine and opens its dashboard', async () => {
  jest.mocked(useDeviceList).mockReturnValue([live]);
  render(<Machines />);
  expect(communicator.send).toHaveBeenCalledWith(MiscEvents.FrontendReady);
  expect(window.homePage).toBe('#/studio/machines');
  expect(screen.getByText('Selected machine')).toBeVisible();
  expect(screen.getByText('64%')).toBeVisible();
  expect(screen.getByText(/192\.0\.2\.1/)).toBeVisible();

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Dashboard' }));
  });
  expect(menuDeviceActions.DASHBOARD).toHaveBeenCalledWith(live);
});

test('changing the view keeps the current selection, progress and offline actions', () => {
  setStorage('maintenance-records', {
    SERIAL2: { machineKey: 'SERIAL2', model: 'ado1', nickname: 'Workshop', tasks: {} },
  });
  jest.mocked(useDeviceList).mockReturnValue([live]);
  render(<Machines />);

  const cards = screen.getByRole('button', { name: 'Card view' });
  const list = screen.getByRole('button', { name: 'List view' });

  expect(cards).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(list);
  expect(cards).toHaveAttribute('aria-pressed', 'false');
  expect(list).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('Selected machine')).toBeVisible();
  expect(screen.getByText('64%')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Reconnect' })).toBeEnabled();
  fireEvent.click(cards);
  expect(cards).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('Workshop')).toBeVisible();
});

test('offline records lead to setup for their own model and keep their maintenance key', () => {
  setStorage('maintenance-records', {
    SERIAL1: { machineKey: 'SERIAL1', model: 'fbm2', nickname: 'Studio', tasks: {} },
  });
  render(<Machines />);
  expect(screen.getByText('Offline')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Dashboard' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Reconnect' }));
  expect(openRoutedSetup).toHaveBeenCalledWith('#/initialize/connect/select-connection-type?model=fbm2');
  fireEvent.click(screen.getAllByRole('button', { name: 'Maintenance Checklist' })[0]);
  expect(showMaintenanceChecklist).toHaveBeenCalledWith('SERIAL1');
});

test('empty discovery offers setup and help while it keeps listening', () => {
  jest.useFakeTimers();

  try {
    render(<Machines />);
    expect(screen.getByText('Searching for machines…')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Add Machine/ }));
    expect(openMachineSetup).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(6000));
    fireEvent.click(screen.getByRole('button', { name: /find your machine/ }));
    expect(showConnectionIssueGuide).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});
