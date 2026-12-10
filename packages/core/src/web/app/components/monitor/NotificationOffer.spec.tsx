import React from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

import DeviceConstants from '@core/app/constants/device-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import { useScreenStore } from '@core/app/stores/screenStore';
import alertConfig from '@core/helpers/api/alert-config';
import storage from '@core/implementations/storage';

jest.mock('@core/app/contexts/MonitorContext', () => ({
  MonitorContext: React.createContext(null),
}));

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockOpenMessage(...args) },
  MessageLevel: { INFO: 'INFO', SUCCESS: 'SUCCESS', WARNING: 'WARNING' },
}));

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const mockIsIOS = jest.fn();

jest.mock('@core/helpers/system-helper', () => ({ isIOS: () => mockIsIOS() }));

import NotificationOffer from './NotificationOffer';

const { IDLE, RUNNING } = DeviceConstants.status;
const originalNotification = window.Notification;
const originalUserAgent = navigator.userAgent;
const mockRequestPermission = jest.fn();

/** A Monitor-like holder of the context state the offer reads and writes. */
const Harness = ({ lastRunEstimate = 300, stId = RUNNING }: { lastRunEstimate?: null | number; stId?: number }) => {
  const [isNotificationOfferShown, setNotificationOfferShown] = React.useState(false);

  return (
    <MonitorContext
      value={
        {
          isNotificationOfferShown,
          lastRunEstimate,
          report: { st_id: stId },
          setNotificationOfferShown,
        } as any
      }
    >
      <div className="ant-tabs">
        <div className="ant-tabs-tab-active">
          <button aria-selected="true" role="tab" type="button">
            Job
          </button>
        </div>
        <NotificationOffer />
      </div>
    </MonitorContext>
  );
};

const setUserAgent = (value: string) => Object.defineProperty(navigator, 'userAgent', { configurable: true, value });

describe('NotificationOffer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    storage.removeAt('alert-config');
    storage.set('notification', false);
    useScreenStore.setState({ isMobile: false });
    mockIsWeb.mockReturnValue(true);
    mockIsIOS.mockReturnValue(false);
    setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)');
    window.Notification = { permission: 'default', requestPermission: mockRequestPermission } as any;
  });

  afterEach(() => {
    storage.removeAt('notification');
    storage.removeAt('alert-config');
    window.Notification = originalNotification;
    setUserAgent(originalUserAgent);
  });

  test('stays hidden for a run estimated under 5 minutes', () => {
    const { queryByRole } = render(<Harness lastRunEstimate={299} />);

    expect(queryByRole('group')).not.toBeInTheDocument();
    expect(alertConfig.read('job-notification-offer-shown')).toBeUndefined();
  });

  test('shows once a 5 minute run is running and marks itself as offered', () => {
    const { getByRole } = render(<Harness lastRunEstimate={300} />);

    expect(getByRole('group', { name: 'Turn on job notifications?' })).toBeInTheDocument();
    expect(getByRole('status')).toHaveTextContent('Never leave the machine running unattended.');
    expect(alertConfig.read('job-notification-offer-shown')).toBe(true);
    expect(mockRequestPermission).not.toHaveBeenCalled();
  });

  test.each([
    ['no new run was started here', { lastRunEstimate: null }, () => {}],
    ['the machine is not running', { stId: IDLE }, () => {}],
    ['notifications are already on', {}, () => storage.set('notification', true)],
    ['permission is denied', {}, () => ((window.Notification as any).permission = 'denied')],
    ['it was offered before', {}, () => alertConfig.write('job-notification-offer-shown', true)],
    ['the screen is mobile', {}, () => useScreenStore.setState({ isMobile: true })],
    ['the device is an iPhone or iPad', {}, () => mockIsIOS.mockReturnValue(true)],
    ['the device is Android', {}, () => setUserAgent('Mozilla/5.0 (Linux; Android 14) Chrome/120')],
    ['the browser has no notifications', {}, () => delete (window as any).Notification],
  ])('stays hidden when %s', (_, props, arrange) => {
    arrange();

    const { queryByRole } = render(<Harness {...props} />);

    expect(queryByRole('group')).not.toBeInTheDocument();
  });

  test('stays up after the job stops running, until an action', () => {
    const { getByRole, rerender } = render(<Harness />);

    rerender(<Harness stId={IDLE} />);
    expect(getByRole('group')).toBeInTheDocument();
  });

  test('desktop app: turns notifications on without asking the browser', () => {
    mockIsWeb.mockReturnValue(false);

    const { getByRole, queryByRole } = render(<Harness />);

    fireEvent.click(getByRole('button', { name: 'Turn on notifications' }));

    expect(mockRequestPermission).not.toHaveBeenCalled();
    expect(storage.get('notification')).toBe(true);
    expect(mockOpenMessage).toHaveBeenCalledWith({ content: 'Job notifications are on.', level: 'SUCCESS' });
    expect(queryByRole('group')).not.toBeInTheDocument();
  });

  test.each([
    ['granted', 'Job notifications are on.', 'SUCCESS', true],
    [
      'denied',
      'Notifications are blocked for this site. Allow them in your browser settings, then turn this on again.',
      'WARNING',
      false,
    ],
    ['default', 'Job notifications are off. You can turn them on in Preferences.', 'INFO', false],
  ])('web, permission %s: says so and closes', async (permission, content, level, enabled) => {
    mockRequestPermission.mockResolvedValue(permission);

    const { getByRole, queryByRole } = render(<Harness />);

    fireEvent.click(getByRole('button', { name: 'Turn on notifications' }));

    await waitFor(() => expect(queryByRole('group')).not.toBeInTheDocument());
    expect(mockRequestPermission).toHaveBeenCalledTimes(1);
    expect(mockOpenMessage).toHaveBeenCalledWith({ content, level });
    expect(storage.get('notification')).toBe(enabled);
  });

  test('web: a throwing permission request leaves notifications off', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockRequestPermission.mockRejectedValue(new Error('not allowed'));

    const { getByRole, queryByRole } = render(<Harness />);

    fireEvent.click(getByRole('button', { name: 'Turn on notifications' }));

    await waitFor(() => expect(queryByRole('group')).not.toBeInTheDocument());
    expect(mockOpenMessage).toHaveBeenCalledWith({
      content: 'Job notifications are off. You can turn them on in Preferences.',
      level: 'INFO',
    });
    expect(storage.get('notification')).toBe(false);
  });

  test('disables both buttons while the browser asks', async () => {
    let answer: (value: string) => void = () => {};

    mockRequestPermission.mockReturnValue(new Promise((resolve) => (answer = resolve)));

    const { getByRole } = render(<Harness />);

    fireEvent.click(getByRole('button', { name: 'Turn on notifications' }));

    await waitFor(() => expect(getByRole('button', { name: 'No thanks' })).toBeDisabled());
    expect(getByRole('button', { name: /Turn on notifications/ })).toBeDisabled();

    await act(async () => answer('granted'));
  });

  test('No thanks closes it silently and moves focus to the Job tab', async () => {
    const { getByRole, queryByRole } = render(<Harness />);
    const decline = getByRole('button', { name: 'No thanks' });

    decline.focus();
    fireEvent.click(decline);

    expect(queryByRole('group')).not.toBeInTheDocument();
    expect(mockOpenMessage).not.toHaveBeenCalled();
    expect(mockRequestPermission).not.toHaveBeenCalled();
    expect(storage.get('notification')).toBe(false);
    await waitFor(() => expect(getByRole('tab')).toHaveFocus());
  });
});
