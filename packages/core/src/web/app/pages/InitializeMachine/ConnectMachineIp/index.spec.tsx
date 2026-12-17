import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';
import { sprintf } from 'sprintf-js';

import { TestState } from '@core/app/constants/connection-test';
import i18n from '@core/helpers/i18n';
import storage from '@core/implementations/storage';

const mockIsWeb = jest.fn(() => false);

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const mockHandleStartTest = jest.fn();
const mockHandleStopTest = jest.fn();
const mockOnFinish = jest.fn();
const mockState: Record<string, unknown> = {};
const mockUseConnectionTest = jest.fn();

jest.mock('./hooks/useConnectionTest', () => ({
  useConnectionTest: (...args: any[]) => mockUseConnectionTest(...args),
}));

const mockExitSetup = jest.fn();

jest.mock('@core/app/pages/InitializeMachine/utils/exitSetup', () => ({
  exitSetup: (...args: any[]) => mockExitSetup(...args),
  isFirstRun: () => true,
}));

const mockRegisterConnectionIssueGuide = jest.fn();

jest.mock('@core/app/components/dialogs/ConnectionIssueGuide', () => ({
  registerConnectionIssueGuide: (...args: any[]) => mockRegisterConnectionIssueGuide(...args),
}));

const mockShowConnectionIssueGuide = jest.fn();

jest.mock('@core/app/actions/dialog-controller', () => ({
  showConnectionIssueGuide: (...args: any[]) => mockShowConnectionIssueGuide(...args),
}));

const mockShowLoginDialog = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showLoginDialog: (...args: any[]) => mockShowLoginDialog(...args),
}));

const mockGetCurrentUser = jest.fn();

jest.mock('@core/helpers/api/flux-id', () => ({
  fluxIDEvents: { off: jest.fn(), on: jest.fn() },
  getCurrentUser: () => mockGetCurrentUser(),
}));

jest.mock('@core/implementations/os', () => ({ isMacOS15OrLater: false }));

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({
  open: (...args: any[]) => mockOpen(...args),
}));

let mockDiscoverCallback: (devices: unknown[]) => void = () => {};
const mockUnregister = jest.fn();

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: {
    register: (_id: string, callback: (devices: unknown[]) => void) => {
      mockDiscoverCallback = callback;

      return mockUnregister;
    },
  },
}));

import type { EditorSetupFlow } from '../flow/SetupFlowContext';
import { SetupFlowContext } from '../flow/SetupFlowContext';
import { useInitializeMachineStore } from '../store';

import ConnectMachineIp from './index';

const t = i18n.lang.initialize;
const tIp = t.connect_machine_ip;
const device = { ipaddr: '192.168.1.23', model: 'fbb2', name: 'My Beambox II', uuid: 'uuid', version: '6.0.14' };

const setState = (state: Record<string, unknown>) => {
  Object.keys(mockState).forEach((key) => delete mockState[key]);
  Object.assign(
    mockState,
    { countDownDisplay: 0, device: null, isCameraSlow: false, testState: TestState.NONE },
    state,
  );
};

const getInput = (container: HTMLElement) => container.querySelector('#ip-input') as HTMLInputElement;

describe('test ConnectMachineIp', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    storage.clearAll();
    mockIsWeb.mockReturnValue(false);
    setState({});
    mockGetCurrentUser.mockReturnValue(null);
    mockUseConnectionTest.mockImplementation(() => ({
      handleStartTest: mockHandleStartTest,
      handleStopTest: mockHandleStopTest,
      isPromark: false,
      onFinish: mockOnFinish,
      state: mockState,
    }));
    window.location.hash = '#/initialize/connect/connect-machine-ip?model=fbb2&via=wi-fi&wired=0';
  });

  test('asks for the IP and keeps the test button disabled until one is typed', () => {
    const { container, getByRole, getByText } = render(<ConnectMachineIp />);

    expect(getByText(tIp.enter_ip)).toBeInTheDocument();
    expect(getByText(tIp.ip_location_hint)).toBeInTheDocument();
    expect(getInput(container)).toHaveAttribute('placeholder', tIp.ip_placeholder);
    expect(getByRole('button', { name: tIp.test_connection })).toBeDisabled();
    expect(mockRegisterConnectionIssueGuide).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(getInput(container), { key: 'Enter' });
    expect(mockHandleStartTest).not.toHaveBeenCalled();
  });

  test('cleans up what is typed and starts the test from the button or Enter', () => {
    const { container, getByRole } = render(<ConnectMachineIp />);
    const input = getInput(container);

    fireEvent.change(input, { target: { value: ' １９２．１６８。１.23 ' } });
    expect(input).toHaveValue('192.168.1.23');
    expect(mockUseConnectionTest).toHaveBeenLastCalledWith('fbb2', false, '192.168.1.23', expect.any(Function), {
      expectedUuid: undefined,
    });

    fireEvent.click(getByRole('button', { name: tIp.test_connection }));
    expect(mockHandleStartTest).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(mockHandleStartTest).toHaveBeenCalledTimes(2);
  });

  test('shows a format error for the tested value only', () => {
    mockHandleStartTest.mockImplementation(() => setState({ testState: TestState.IP_FORMAT_ERROR }));

    const { container, getByRole, getByText, queryByText } = render(<ConnectMachineIp />);
    const input = getInput(container);

    fireEvent.change(input, { target: { value: '192.168.1' } });
    fireEvent.click(getByRole('button', { name: tIp.test_connection }));

    expect(getByText(tIp.invalid_ip_format)).toHaveAttribute('role', 'alert');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    // A malformed address is not a failed attempt
    expect(getByRole('button', { name: tIp.test_connection })).toBeInTheDocument();
    expect(queryByText(tIp.help.title)).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: '192.168.1.' } });
    expect(queryByText(tIp.invalid_ip_format)).not.toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'false');
  });

  test('explains a link-local address', () => {
    const { container, getByText, queryByText } = render(<ConnectMachineIp />);

    expect(queryByText(tIp.ip_169254_hint)).not.toBeInTheDocument();
    fireEvent.change(getInput(container), { target: { value: '169.254.3.4' } });
    expect(getByText(tIp.ip_169254_hint)).toBeInTheDocument();
  });

  test('does not warn about a link-local address on a direct cable, where it is normal', () => {
    window.location.hash = '#/initialize/connect/connect-machine-ip?model=fbb2&via=ethernet&wired=1';

    const { container, queryByText } = render(<ConnectMachineIp />);

    fireEvent.change(getInput(container), { target: { value: '169.254.3.4' } });
    expect(queryByText(tIp.ip_169254_hint)).not.toBeInTheDocument();
  });

  test('locks the address while a test is running, and lets the test be stopped', () => {
    setState({ countDownDisplay: 20, testState: TestState.CONNECTION_TESTING });

    const { container, getByText } = render(<ConnectMachineIp />);
    const input = getInput(container);

    fireEvent.change(input, { target: { value: '192.168.1.23' } });
    expect(input).toHaveAttribute('readonly');

    // Enter starts and finishes; it never stops a test that is running
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(mockHandleStopTest).not.toHaveBeenCalled();

    fireEvent.click(getByText(tIp.stop_test));
    expect(mockHandleStopTest).toHaveBeenCalledTimes(1);
  });

  test('offers the machines the app found by itself', () => {
    const { container, getByText, queryByText } = render(<ConnectMachineIp />);

    expect(queryByText(tIp.found_machines)).not.toBeInTheDocument();

    act(() =>
      mockDiscoverCallback([
        device,
        { ...device, ipaddr: '192.168.1.40', model: 'fpm1', name: 'A Promark', uuid: 'promark' },
        { ...device, ipaddr: '', name: 'No address yet', uuid: 'no-ip' },
      ]),
    );

    expect(getByText(tIp.found_machines)).toBeInTheDocument();
    expect(queryByText('A Promark')).not.toBeInTheDocument();
    expect(queryByText('No address yet')).not.toBeInTheDocument();

    // Picking one fills in its address and tests it
    fireEvent.click(getByText(device.name));
    expect(getInput(container)).toHaveValue(device.ipaddr);
    expect(mockHandleStartTest).toHaveBeenCalledTimes(1);
    expect(mockUseConnectionTest).toHaveBeenLastCalledWith('fbb2', false, device.ipaddr, expect.any(Function), {
      expectedUuid: undefined,
    });
  });

  test('offers help and a retry when the machine cannot be reached', () => {
    setState({ testState: TestState.IP_UNREACHABLE });

    const { container, getByText } = render(<ConnectMachineIp />);

    fireEvent.change(getInput(container), { target: { value: '192.168.1.23' } });
    expect(getByText(tIp.help.title)).toBeInTheDocument();
    expect(getByText(tIp.help.ip_matches)).toBeInTheDocument();
    expect(getInput(container)).not.toHaveAttribute('readonly');

    fireEvent.click(getByText(tIp.help.hotspot_test));
    expect(mockShowConnectionIssueGuide).toHaveBeenCalledWith('fbb2');

    fireEvent.click(getByText(tIp.help.more));
    expect(mockOpen).toHaveBeenCalledWith('https://support.flux3dp.com/hc/en-us/articles/360001683556');

    fireEvent.click(getByText(t.retry));
    expect(mockHandleStartTest).toHaveBeenCalledTimes(1);
  });

  test('names the machine and lets setup finish once it is connected', () => {
    setState({ device, isCameraSlow: true, testState: TestState.CAMERA_TESTING });

    const { container, getByText, queryByText } = render(<ConnectMachineIp />);

    expect(getByText(sprintf(tIp.connected_to, device.name))).toBeInTheDocument();
    expect(queryByText(tIp.ip_location_hint)).not.toBeInTheDocument();
    expect(getInput(container)).toHaveAttribute('readonly');
    // The machine is found: finishing is the only way forward
    expect(queryByText(t.set_up_later)).not.toBeInTheDocument();
    expect(container.querySelector('[aria-current="step"]')).toHaveTextContent(t.steps.done);

    fireEvent.click(getByText(tIp.finish_setting));
    expect(mockOnFinish).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText(i18n.lang.topbar.menu.login_or_register));
    expect(mockShowLoginDialog).toHaveBeenCalledWith(undefined, true);
  });

  test('sends a connected Promark on to its own settings instead of calling setup done', () => {
    mockUseConnectionTest.mockImplementation(() => ({
      handleStartTest: mockHandleStartTest,
      handleStopTest: mockHandleStopTest,
      isPromark: true,
      onFinish: mockOnFinish,
      state: mockState,
    }));
    window.location.hash = '#/initialize/connect/connect-machine-ip?model=fpm1&usb=1&via=usb';

    const { container, getByText, rerender } = render(<ConnectMachineIp />);
    const getCurrentStep = () => container.querySelector('[aria-current="step"]');

    // The stage is listed from the start, so the settings pages do not come as a surprise
    expect(getByText(t.promark.settings)).toBeInTheDocument();
    expect(getCurrentStep()).toHaveTextContent(t.steps.connect);

    setState({ device: { ...device, model: 'fpm1' }, testState: TestState.TEST_COMPLETED });
    rerender(<ConnectMachineIp />);
    expect(getCurrentStep()).toHaveTextContent(t.promark.settings);

    fireEvent.click(getByText(t.next));
    expect(mockOnFinish).toHaveBeenCalledTimes(1);
  });

  test('does not offer sign-in to a signed-in user', () => {
    mockGetCurrentUser.mockReturnValue({ email: 'user@example.com' });
    setState({ device, testState: TestState.TEST_COMPLETED });

    const { queryByText } = render(<ConnectMachineIp />);

    expect(queryByText(t.account.title)).not.toBeInTheDocument();
  });

  test('goes back to the guide the user came through', () => {
    const { getByText } = render(<ConnectMachineIp />);

    fireEvent.click(getByText(t.back));
    expect(window.location.hash).toBe('#/initialize/connect/connect-wi-fi?model=fbb2');
  });

  test('checks for a USB interface when the USB address is unreachable', () => {
    window.location.hash = '#/initialize/connect/connect-machine-ip?model=fbb2&usb=1&via=usb';
    setState({ testState: TestState.IP_UNREACHABLE });

    const { getByText, queryByText } = render(<ConnectMachineIp />);

    expect(getByText(i18n.lang.support.connection.usb_network)).toBeInTheDocument();
    expect(queryByText(i18n.lang.support.connection.usb_discovery)).not.toBeInTheDocument();
    expect(getByText(tIp.help.usb_cable)).toBeInTheDocument();
    expect(getByText(tIp.help.usb_other_port)).toBeInTheDocument();
    expect(queryByText(tIp.help.same_network)).not.toBeInTheDocument();
    expect(queryByText(tIp.help.ip_matches)).not.toBeInTheDocument();
    expect(queryByText(tIp.help.hotspot_test)).not.toBeInTheDocument();
  });

  test('explains USB discovery timeout only until the next attempt', () => {
    window.location.hash = '#/initialize/connect/connect-machine-ip?model=ado1&usb=1&via=usb';
    setState({ testState: TestState.CONNECTION_TEST_FAILED });

    const { getByText, queryByText, rerender } = render(<ConnectMachineIp />);
    const { usb_discovery, usb_network, usb_restart } = i18n.lang.support.connection;

    expect(getByText(usb_discovery)).toBeInTheDocument();
    expect(getByText(usb_restart)).toBeInTheDocument();
    expect(queryByText(usb_network)).not.toBeInTheDocument();
    expect(queryByText(tIp.help.usb_other_port)).not.toBeInTheDocument();
    fireEvent.click(getByText(t.retry));
    expect(mockHandleStartTest).toHaveBeenCalledTimes(1);

    setState({ testState: TestState.IP_TESTING });
    rerender(<ConnectMachineIp />);
    expect(queryByText(tIp.help.title)).not.toBeInTheDocument();

    setState({ device: { ...device, model: 'ado1' }, testState: TestState.TEST_COMPLETED });
    rerender(<ConnectMachineIp />);
    expect(queryByText(tIp.help.title)).not.toBeInTheDocument();
    expect(getByText(tIp.finish_setting)).toBeInTheDocument();
  });

  test.each([
    { model: 'fpm1', web: false },
    { model: 'unknown', web: false },
    { model: 'fbb2', web: true },
  ])('retains USB cable checks for %o', ({ model, web }) => {
    mockIsWeb.mockReturnValue(web);
    window.location.hash = `#/initialize/connect/connect-machine-ip?model=${model}&usb=1&via=usb`;
    setState({ testState: TestState.IP_UNREACHABLE });

    const { getByText, queryByText, rerender } = render(<ConnectMachineIp />);

    expect(queryByText(i18n.lang.support.connection.usb_network)).not.toBeInTheDocument();
    expect(getByText(tIp.help.usb_cable)).toBeInTheDocument();

    setState({ testState: TestState.CONNECTION_TEST_FAILED });
    rerender(<ConnectMachineIp />);
    expect(queryByText(i18n.lang.support.connection.usb_discovery)).not.toBeInTheDocument();
    expect(getByText(tIp.help.usb_other_port)).toBeInTheDocument();
  });

  test('checks the cable, not a shared network, on a direct connection', () => {
    window.location.hash = '#/initialize/connect/connect-machine-ip?model=fbb2&via=ethernet&wired=1';
    setState({ testState: TestState.CONNECTION_TEST_FAILED });

    const { getByText, queryByText } = render(<ConnectMachineIp />);

    expect(getByText(tIp.help.ip_matches)).toBeInTheDocument();
    expect(getByText(tIp.help.direct_cable)).toBeInTheDocument();
    expect(queryByText(tIp.help.same_network)).not.toBeInTheDocument();
  });

  test('has no address field over USB', () => {
    window.location.hash = '#/initialize/connect/connect-machine-ip?model=fbb2&usb=1&via=usb';

    const { container, getByText } = render(<ConnectMachineIp />);

    expect(getInput(container)).not.toBeInTheDocument();
    expect(getByText(tIp.check_usb)).toBeInTheDocument();
    expect(mockUseConnectionTest).toHaveBeenLastCalledWith('fbb2', true, '', expect.any(Function), {
      expectedUuid: undefined,
    });
  });

  describe('a machine picked from the found list on the machine picker', () => {
    const picked = { ipaddr: device.ipaddr, uuid: device.uuid };

    beforeEach(() => {
      window.location.hash = '#/initialize/connect/connect-machine-ip?model=fbb2&via=found';
      useInitializeMachineStore.setState({ pickedDevice: picked });
    });

    afterEach(() => {
      useInitializeMachineStore.setState({ pickedDevice: null });
    });

    test('goes back to the picker when there is no picked machine (reload, deep link)', () => {
      useInitializeMachineStore.setState({ pickedDevice: null });

      const replace = jest.fn();
      const originalLocation = window.location;

      Object.defineProperty(window, 'location', { configurable: true, value: { ...originalLocation, replace } });

      try {
        const { container } = render(<ConnectMachineIp />);

        expect(replace).toHaveBeenCalledWith('#/initialize/connect/select-machine-model');
        expect(container).toBeEmptyDOMElement();
        expect(mockHandleStartTest).not.toHaveBeenCalled();
      } finally {
        Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
      }
    });

    test('tests that machine once, at its address, without the panel guide', () => {
      const { container, getByRole, queryByText } = render(<ConnectMachineIp />);

      expect(getByRole('heading', { level: 1 })).toHaveTextContent(tIp.test_connection);
      expect(getInput(container)).toHaveValue(device.ipaddr);
      expect(queryByText(tIp.ip_location_hint)).not.toBeInTheDocument();
      expect(container.querySelector('img')).toBeNull();
      expect(mockHandleStartTest).toHaveBeenCalledTimes(1);
      expect(mockUseConnectionTest).toHaveBeenLastCalledWith('fbb2', false, device.ipaddr, expect.any(Function), {
        expectedUuid: device.uuid,
      });
      // not a step to resume
      expect(storage.get('setup-last-route')).toBeUndefined();
    });

    test('does not warn about a link-local address it did not choose', () => {
      useInitializeMachineStore.setState({ pickedDevice: { ...picked, ipaddr: '169.254.1.2' } });

      const { queryByText } = render(<ConnectMachineIp />);

      expect(queryByText(tIp.ip_169254_hint)).not.toBeInTheDocument();
    });

    test('becomes a manual test once the address is edited', () => {
      setState({ testState: TestState.CONNECTION_TEST_FAILED });

      const { container } = render(<ConnectMachineIp />);

      fireEvent.change(getInput(container), { target: { value: '192.168.1.24' } });
      expect(mockUseConnectionTest).toHaveBeenLastCalledWith('fbb2', false, '192.168.1.24', expect.any(Function), {
        expectedUuid: undefined,
      });
    });

    test('goes back to the picker and forgets the pick', () => {
      const { getByText, unmount } = render(<ConnectMachineIp />);

      fireEvent.click(getByText(t.back));
      expect(window.location.hash).toBe('#/initialize/connect/select-machine-model');

      unmount();
      expect(useInitializeMachineStore.getState().pickedDevice).toBeNull();
    });
  });

  describe('setup progress', () => {
    test('remembers this page without the typed IP on first run', () => {
      window.location.hash = '#/initialize/connect/connect-machine-ip?model=fbb2&via=wi-fi&wired=0&ip=192.168.1.23';
      render(<ConnectMachineIp />);

      expect(storage.get('setup-last-route')).toEqual({
        connection: 'wifi',
        model: 'fbb2',
        route: '#/initialize/connect/connect-machine-ip?model=fbb2&via=wi-fi&wired=0',
      });
    });

    test('remembers the USB guide over USB, so that continuing never starts a test', () => {
      window.location.hash = '#/initialize/connect/connect-machine-ip?model=ado1&usb=1&via=usb';
      render(<ConnectMachineIp />);

      expect(storage.get('setup-last-route')).toEqual({
        connection: 'usb',
        model: 'ado1',
        route: '#/initialize/connect/connect-usb?model=ado1',
      });
    });

    test('remembers nothing when setup was opened from the menu', () => {
      storage.set('printer-is-ready', true);
      render(<ConnectMachineIp />);

      expect(storage.get('setup-last-route')).toBeUndefined();
    });
  });
  describe('over the editor (Machines → Add Machine…)', () => {
    const editorOptions = { explicitHost: true, failOnOtherMachine: true, skipCameraTest: true };
    let flow: EditorSetupFlow;
    const renderInEditor = (search = 'model=fbb2&via=wi-fi&wired=0', typedIp = '') => {
      flow = {
        cancel: jest.fn(),
        continueInRoutedSetup: jest.fn(),
        navigate: jest.fn(),
        review: jest.fn(),
        search,
        setTypedIp: jest.fn(),
        typedIp,
      };

      return render(
        <SetupFlowContext value={flow}>
          <ConnectMachineIp />
        </SetupFlowContext>,
      );
    };

    beforeEach(() => {
      window.location.hash = '#/studio/beambox';
    });

    test('tests without making the address the backend or checking the camera, and keeps no resume point', () => {
      const { container } = renderInEditor();

      fireEvent.change(getInput(container), { target: { value: '192.168.1.34' } });
      expect(mockUseConnectionTest).toHaveBeenLastCalledWith('fbb2', false, '192.168.1.34', expect.any(Function), {
        expectedUuid: undefined,
        ...editorOptions,
      });
      expect(flow.setTypedIp).toHaveBeenLastCalledWith('192.168.1.34');
      expect(storage.get('setup-last-route')).toBeUndefined();
    });

    test('a verified machine goes on to the review, not to the end of setup', () => {
      setState({ device, testState: TestState.TEST_COMPLETED });

      const { getByRole, getByText } = renderInEditor();

      fireEvent.click(getByRole('button', { name: t.next }));
      expect(flow.review).toHaveBeenCalledWith(device);
      expect(mockOnFinish).not.toHaveBeenCalled();
      // nothing has changed yet, so leaving stays open
      fireEvent.click(getByText(t.cancel));
      expect(flow.cancel).toHaveBeenCalledTimes(1);
      expect(mockExitSetup).not.toHaveBeenCalled();
    });

    test('Back moves the dialog to the guide; the address typed before is still there', () => {
      const { container, getByText } = renderInEditor('model=fbb2&via=wi-fi&wired=0', '192.168.1.34');

      expect(getInput(container)).toHaveValue('192.168.1.34');
      fireEvent.click(getByText(t.back));
      expect(flow.navigate).toHaveBeenCalledWith('#/initialize/connect/connect-wi-fi?model=fbb2');
      expect(window.location.hash).toBe('#/studio/beambox');
    });

    test('says when another machine now answers at the address of the picked one, and asks for a new choice', () => {
      useInitializeMachineStore.setState({ pickedDevice: { ipaddr: device.ipaddr, uuid: device.uuid } });
      mockHandleStartTest.mockImplementation(() => {});
      setState({ identityChanged: true, testState: TestState.CONNECTION_TEST_FAILED });

      const { getByRole, unmount } = renderInEditor('model=fbb2&via=found');

      expect(getByRole('alert')).toHaveTextContent(i18n.lang.add_machine.identity_changed);
      expect(getByRole('button', { name: t.retry })).toBeDisabled();
      expect(mockUseConnectionTest).toHaveBeenLastCalledWith('fbb2', false, device.ipaddr, expect.any(Function), {
        expectedUuid: device.uuid,
        ...editorOptions,
      });

      // the dialog may come back to this step from its review: the pick stays until the dialog closes
      unmount();
      expect(useInitializeMachineStore.getState().pickedDevice).not.toBeNull();
      useInitializeMachineStore.setState({ pickedDevice: null });
    });

    test('Escape in the address field closes the dialog', () => {
      const { container } = renderInEditor();

      fireEvent.keyDown(getInput(container), { key: 'Escape' });
      expect(flow.cancel).toHaveBeenCalledTimes(1);
    });

    test('without a pick goes back to the chooser inside the dialog', () => {
      useInitializeMachineStore.setState({ pickedDevice: null });
      renderInEditor('model=fbb2&via=found');

      expect(flow.navigate).toHaveBeenCalledWith('#/initialize/connect/select-machine-model');
      expect(window.location.hash).toBe('#/studio/beambox');
    });
  });
});
