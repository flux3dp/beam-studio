import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import i18n from '@core/helpers/i18n';
import storage from '@core/implementations/storage';

import type { EditorSetupFlow } from './flow/SetupFlowContext';
import { SetupFlowContext } from './flow/SetupFlowContext';
import SelectConnectionType from './SelectConnectionType';

const mockUseSearchParams = jest.fn(() => [new URLSearchParams('model=ado1'), jest.fn()]);

jest.mock('react-router', () => ({
  ...jest.requireActual('react-router'),
  useSearchParams: () => mockUseSearchParams(),
}));

const mockExitSetup = jest.fn();

jest.mock('@core/app/pages/InitializeMachine/utils/exitSetup', () => ({
  exitSetup: (...args: any[]) => mockExitSetup(...args),
  isFirstRun: () => true,
}));

describe('test SelectConnectionType', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    storage.clearAll();
    window.location.hash = '?model=ado1';
  });

  test('should render correctly', () => {
    const { container, getByText } = render(<SelectConnectionType />);

    expect(container).toMatchSnapshot();

    fireEvent.click(getByText('Wi-Fi'));
    expect(window.location.hash).toBe('#/initialize/connect/connect-wi-fi?model=ado1');

    fireEvent.click(getByText('Wired Network'));
    expect(window.location.hash).toBe('#/initialize/connect/connect-wired?model=ado1');

    fireEvent.click(getByText('Direct Connection'));
    expect(window.location.hash).toBe('#/initialize/connect/connect-ethernet?model=ado1');

    fireEvent.click(getByText('USB Connection'));
    expect(window.location.hash).toBe('#/initialize/connect/connect-usb?model=ado1');

    fireEvent.click(getByText('Back'));
    expect(window.location.hash).toBe('#/initialize/connect/select-machine-model');
  });

  test.each(['ado1', 'fbb2', 'fbm2', 'fhx2rf'])(
    'shows the machine-side adapter only on Ethernet choices for %s',
    (model) => {
      mockUseSearchParams.mockReturnValueOnce([new URLSearchParams(`model=${model}`), jest.fn()]);

      const { container } = render(<SelectConnectionType />);
      const hint = i18n.lang.support.connection.wired_adapter;

      expect(container.querySelector('#connect-wired')).toHaveTextContent(hint);
      expect(container.querySelector('#connect-ether2ether')).toHaveTextContent(hint);
      expect(container.querySelector('#connect-usb')).not.toHaveTextContent(hint);
      expect(container.querySelector('#connect-wifi')).not.toHaveTextContent(hint);
    },
  );

  test.each(['fhexa1', 'fbm1', 'fbb1b', 'fpm1'])('does not infer an adapter from the model family for %s', (model) => {
    mockUseSearchParams.mockReturnValueOnce([new URLSearchParams(`model=${model}`), jest.fn()]);

    const { queryByText } = render(<SelectConnectionType />);

    expect(queryByText(i18n.lang.support.connection.wired_adapter)).not.toBeInTheDocument();
  });

  test('should list USB first and mark it as the easiest when the machine supports it', () => {
    const { container } = render(<SelectConnectionType />);
    const ids = Array.from(container.querySelectorAll('button[id^="connect-"]')).map((button) => button.id);

    expect(ids).toEqual(['connect-usb', 'connect-wifi', 'connect-wired', 'connect-ether2ether']);
    expect(container.querySelector('#connect-usb')).toHaveTextContent('Easiest');
    expect(container.querySelector('#connect-ether2ether')).toHaveTextContent('Advanced');
  });

  test('should not offer USB for a machine without it', () => {
    mockUseSearchParams.mockReturnValue([new URLSearchParams('model=fbm1'), jest.fn()]);

    const { container } = render(<SelectConnectionType />);

    expect(container.querySelector('#connect-usb')).not.toBeInTheDocument();
    expect(container.querySelector('#connect-wifi')).toBeInTheDocument();
    mockUseSearchParams.mockReturnValue([new URLSearchParams('model=ado1'), jest.fn()]);
  });

  test('should offer to leave setup', () => {
    const { getByText } = render(<SelectConnectionType />);

    fireEvent.click(getByText('Set Up Later'));
    expect(mockExitSetup).toHaveBeenCalledTimes(1);
  });

  describe('setup progress', () => {
    test('remembers this page on first run so setup can be continued', () => {
      render(<SelectConnectionType />);

      expect(storage.get('setup-last-route')).toEqual({
        model: 'ado1',
        route: '#/initialize/connect/select-connection-type?model=ado1',
      });
    });

    test('remembers nothing when setup was opened from the menu', () => {
      storage.set('printer-is-ready', true);
      render(<SelectConnectionType />);

      expect(storage.get('setup-last-route')).toBeUndefined();
    });
  });
  describe('over the editor', () => {
    const flow = {
      cancel: jest.fn(),
      continueInRoutedSetup: jest.fn(),
      navigate: jest.fn(),
      review: jest.fn(),
      search: 'model=ado1',
      setTypedIp: jest.fn(),
      typedIp: '',
    } satisfies EditorSetupFlow;

    test('moves the dialog to the guide and back, leaving the page where it is', () => {
      window.location.hash = '#/studio/beambox';

      const { getByText } = render(
        <SetupFlowContext value={flow}>
          <SelectConnectionType />
        </SetupFlowContext>,
      );

      fireEvent.click(getByText('Wi-Fi'));
      expect(flow.navigate).toHaveBeenLastCalledWith('#/initialize/connect/connect-wi-fi?model=ado1');
      fireEvent.click(getByText('Back'));
      expect(flow.navigate).toHaveBeenLastCalledWith('#/initialize/connect/select-machine-model');
      fireEvent.click(getByText('Cancel'));
      expect(flow.cancel).toHaveBeenCalledTimes(1);
      expect(mockExitSetup).not.toHaveBeenCalled();
      expect(window.location.hash).toBe('#/studio/beambox');
    });

    test('without a known model goes back to the chooser inside the dialog', () => {
      mockUseSearchParams.mockReturnValueOnce([new URLSearchParams('model=nope'), jest.fn()]);
      window.location.hash = '#/studio/beambox';
      render(
        <SetupFlowContext value={flow}>
          <SelectConnectionType />
        </SetupFlowContext>,
      );

      expect(flow.navigate).toHaveBeenCalledWith('#/initialize/connect/select-machine-model');
      expect(window.location.hash).toBe('#/studio/beambox');
    });
  });
});
