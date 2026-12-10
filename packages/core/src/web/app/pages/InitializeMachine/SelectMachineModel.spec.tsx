import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';
import storage from '@core/implementations/storage';

const mockExitSetup = jest.fn();
const mockIsFirstRun = jest.fn();

jest.mock('@core/app/pages/InitializeMachine/utils/exitSetup', () => ({
  exitSetup: (...args: any[]) => mockExitSetup(...args),
  isFirstRun: () => mockIsFirstRun(),
}));

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({
  open: (...args: any[]) => mockOpen(...args),
}));

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

let mockDiscoverCallback: (devices: unknown[]) => void = () => {};
const mockRegister = jest.fn();

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: {
    register: (id: string, callback: (devices: unknown[]) => void) => {
      mockRegister(id);
      mockDiscoverCallback = callback;

      return jest.fn();
    },
  },
}));

import type { EditorSetupFlow } from './flow/SetupFlowContext';
import { SetupFlowContext } from './flow/SetupFlowContext';
import { useInitializeMachineStore } from './store';
import SelectMachineModel from './SelectMachineModel';

const found = { ipaddr: '192.168.1.23', model: 'fbb2', name: 'My Beambox II', uuid: 'uuid-1', version: '6.0.14' };

describe('test SelectMachineModel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.location.hash = '';
    mockIsWeb.mockReturnValue(false);
    mockIsFirstRun.mockReturnValue(true);
    useScreenStore.setState({ isMobile: false });
  });

  test('should list every machine on one level', () => {
    const { container, getByText } = render(<SelectMachineModel />);

    expect(container).toMatchSnapshot();
    [
      'Ador',
      'beamo',
      'beamo II',
      'Beambox (Pro)',
      'Beambox II',
      'HEXA',
      'HEXA RF',
      'Promark',
      'Promark (Safe+)',
    ].forEach((name) => expect(getByText(name)).toBeInTheDocument());
  });

  test('should drop the offer to continue an earlier setup', () => {
    storage.set('setup-last-route', { model: 'fbm2', route: '#/initialize/connect/connect-wi-fi?model=fbm2' });
    render(<SelectMachineModel />);

    expect(storage.get('setup-last-route')).toBeUndefined();
  });

  test('should go to the connection types of the picked machine', () => {
    const { getByText } = render(<SelectMachineModel />);

    fireEvent.click(getByText('Beambox II'));
    expect(window.location.hash).toBe('#/initialize/connect/select-connection-type?model=fbb2');
  });

  test('should send Promark straight to the USB guide', () => {
    const { getByText } = render(<SelectMachineModel />);

    fireEvent.click(getByText('Promark (Safe+)'));
    expect(window.location.hash).toBe('#/initialize/connect/connect-usb?model=fpm1');
  });

  test('should leave Promark out on mobile', () => {
    useScreenStore.setState({ isMobile: true });

    const { queryByText } = render(<SelectMachineModel />);

    expect(queryByText('Promark')).not.toBeInTheDocument();
  });

  test('should say on web where Promark is supported', () => {
    mockIsWeb.mockReturnValue(true);

    const { getByText } = render(<SelectMachineModel />);

    expect(getByText(/Looking for Promark\?/)).toBeInTheDocument();
    fireEvent.click(getByText('Download the desktop app'));
    expect(mockOpen).toHaveBeenCalledWith('https://flux3dp.com/downloads/');
  });

  test('should go back to the welcome screen on first run', () => {
    window.location.hash = '#/initialize/connect/select-machine-model';

    const { getByText } = render(<SelectMachineModel />);

    fireEvent.click(getByText('Back'));
    expect(window.location.hash).toBe('');
  });

  test('should have nothing to go back to when opened from the editor', () => {
    mockIsFirstRun.mockReturnValue(false);

    const { getByText, queryByText } = render(<SelectMachineModel />);

    expect(queryByText('Back')).not.toBeInTheDocument();
    expect(getByText('Cancel')).toBeInTheDocument();
  });

  describe('machines found on the network', () => {
    beforeEach(() => {
      mockDiscoverCallback = () => {};
      useInitializeMachineStore.setState({ modelAnnotation: { fpm1: { safe: true } }, pickedDevice: null });
    });

    test('are listed above the models on the desktop app on first run', () => {
      const { getByRole, getByText, queryByRole, queryByText } = render(<SelectMachineModel />);

      expect(getByRole('heading', { level: 1 })).toHaveTextContent('Select Machine');
      // nothing found: no section, no second heading, the model cards as the way in
      expect(queryByText('Found on your network')).not.toBeInTheDocument();
      expect(queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
      expect(getByText('Beambox II')).toBeInTheDocument();

      act(() =>
        mockDiscoverCallback([
          found,
          { ...found, ipaddr: '192.168.1.40', model: 'fpm1', name: 'A Promark', uuid: 'promark' },
        ]),
      );

      expect(getByText('Found on your network')).toBeInTheDocument();
      expect(getByRole('heading', { level: 2, name: 'Select Your Machine Type' })).toBeInTheDocument();
      expect(queryByText('A Promark')).not.toBeInTheDocument();
      // a sole result is never picked by itself
      expect(window.location.hash).toBe('');
      expect(useInitializeMachineStore.getState().pickedDevice).toBeNull();
    });

    test('picking one goes straight to its connection test', () => {
      const { getByRole } = render(<SelectMachineModel />);

      act(() => mockDiscoverCallback([found]));
      fireEvent.click(getByRole('button', { name: `${found.name} ${found.ipaddr}` }));

      expect(useInitializeMachineStore.getState().pickedDevice).toEqual({ ipaddr: found.ipaddr, uuid: found.uuid });
      expect(useInitializeMachineStore.getState().modelAnnotation).toEqual({});
      expect(window.location.hash).toBe('#/initialize/connect/connect-machine-ip?model=fbb2&via=found');
    });

    test('focus goes to the title when the focused machine is the last one to go', () => {
      const { getByRole } = render(<SelectMachineModel />);

      act(() => mockDiscoverCallback([found]));
      act(() => getByRole('button', { name: `${found.name} ${found.ipaddr}` }).focus());
      act(() => mockDiscoverCallback([]));

      expect(document.activeElement).toBe(getByRole('heading', { level: 1 }));
    });

    test.each([
      ['on web', true, true],
      ['when setup was opened later', false, false],
    ])('are not offered %s', (_, isWeb, isFirstRun) => {
      mockIsWeb.mockReturnValue(isWeb);
      mockIsFirstRun.mockReturnValue(isFirstRun);

      const { getByRole, queryByText } = render(<SelectMachineModel />);

      act(() => mockDiscoverCallback([found]));
      expect(mockRegister).not.toHaveBeenCalled();
      expect(queryByText('Found on your network')).not.toBeInTheDocument();
      expect(getByRole('heading', { level: 1 })).toHaveTextContent('Select Your Machine Type');
    });
  });

  test('should offer to leave setup', () => {
    const { getByText } = render(<SelectMachineModel />);

    fireEvent.click(getByText('Set Up Later'));
    expect(mockExitSetup).toHaveBeenCalledTimes(1);
  });
  describe('over the editor (Machines → Add Machine…)', () => {
    const flow = {
      cancel: jest.fn(),
      continueInRoutedSetup: jest.fn(),
      navigate: jest.fn(),
      review: jest.fn(),
      search: '',
      setTypedIp: jest.fn(),
      typedIp: '',
    } satisfies EditorSetupFlow;
    const renderInEditor = () =>
      render(
        <SetupFlowContext value={flow}>
          <SelectMachineModel />
        </SetupFlowContext>,
      );

    beforeEach(() => {
      mockIsFirstRun.mockReturnValue(false);
      mockDiscoverCallback = () => {};
    });

    test('offers the machines found on the desktop above the models, and picking one tests it in the dialog', () => {
      const { getByRole } = renderInEditor();

      act(() => mockDiscoverCallback([found]));
      fireEvent.click(getByRole('button', { name: `${found.name} ${found.ipaddr}` }));

      expect(useInitializeMachineStore.getState().pickedDevice).toEqual({ ipaddr: found.ipaddr, uuid: found.uuid });
      expect(flow.navigate).toHaveBeenCalledWith('#/initialize/connect/connect-machine-ip?model=fbb2&via=found');
      expect(window.location.hash).toBe('');
    });

    test('the web app starts with the models and the address', () => {
      mockIsWeb.mockReturnValue(true);
      renderInEditor();
      expect(mockRegister).not.toHaveBeenCalled();
    });

    test('a model card moves the dialog on, Cancel closes it, and there is nothing to go back to', () => {
      mockIsFirstRun.mockReturnValue(true);

      const { getByText, queryByText } = renderInEditor();

      fireEvent.click(getByText('Beambox II'));
      expect(flow.navigate).toHaveBeenCalledWith('#/initialize/connect/select-connection-type?model=fbb2');
      expect(queryByText('Back')).not.toBeInTheDocument();

      fireEvent.click(getByText('Cancel'));
      expect(flow.cancel).toHaveBeenCalledTimes(1);
      expect(mockExitSetup).not.toHaveBeenCalled();
      expect(window.location.hash).toBe('');
    });

    test('a Promark continues in the full-page setup, whose steps the dialog does not have yet', () => {
      const { getByText } = renderInEditor();

      fireEvent.click(getByText('Promark (Safe+)'));
      expect(flow.continueInRoutedSetup).toHaveBeenCalledWith('#/initialize/connect/connect-usb?model=fpm1');
      expect(flow.navigate).not.toHaveBeenCalled();
      expect(useInitializeMachineStore.getState().modelAnnotation).toEqual({ fpm1: { safe: true } });
    });

    test('leaves a first-run setup in progress alone', () => {
      storage.set('setup-last-route', { model: 'fbm2', route: '#/initialize/connect/connect-wi-fi?model=fbm2' });
      renderInEditor();
      expect(storage.get('setup-last-route')).toBeDefined();
    });
  });
});
