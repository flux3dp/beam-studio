import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import storage from '@core/implementations/storage';

import type { EditorSetupFlow } from './flow/SetupFlowContext';
import { SetupFlowContext } from './flow/SetupFlowContext';
import ConnectUsb from './ConnectUsb';

const mockSearchParams = new URLSearchParams('model=ado1');
const mockSetSearchParams = jest.fn();
const mockUseSearchParams = jest.fn(() => [mockSearchParams, mockSetSearchParams]);

jest.mock('react-router', () => ({
  ...jest.requireActual('react-router'),
  useSearchParams: () => mockUseSearchParams(),
}));

const mockExitSetup = jest.fn();

jest.mock('@core/app/pages/InitializeMachine/utils/exitSetup', () => ({
  exitSetup: (...args: any[]) => mockExitSetup(...args),
  isFirstRun: () => true,
}));

describe('test ConnectUsb', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    storage.clearAll();
    window.location.hash = '';
  });

  test('should render correctly', () => {
    const { container } = render(<ConnectUsb />);

    expect(container).toMatchSnapshot();
  });

  test('should navigate to connect-machine-ip on Next click', () => {
    const { getByText } = render(<ConnectUsb />);

    fireEvent.click(getByText('Next'));
    expect(window.location.hash).toBe('#/initialize/connect/connect-machine-ip?model=ado1&usb=1&via=usb');
  });

  test('should go back to the connection types on Back click', () => {
    const { getByText } = render(<ConnectUsb />);

    fireEvent.click(getByText('Back'));
    expect(window.location.hash).toBe('#/initialize/connect/select-connection-type?model=ado1');
  });

  test('should offer to leave setup', () => {
    const { getByText } = render(<ConnectUsb />);

    fireEvent.click(getByText('Set Up Later'));
    expect(mockExitSetup).toHaveBeenCalledTimes(1);
  });

  describe('model-specific rendering', () => {
    test('should render ador-specific content', () => {
      const { getByText } = render(<ConnectUsb />);

      expect(getByText('Ador')).toBeInTheDocument();
      expect(getByText(/1\./)).toBeInTheDocument(); // Has steps
    });

    test('should render fhexa1-specific content', () => {
      mockUseSearchParams.mockReturnValueOnce([new URLSearchParams('model=fhexa1'), mockSetSearchParams]);

      const { getByText } = render(<ConnectUsb />);

      expect(getByText('HEXA')).toBeInTheDocument();
    });

    test('should render fpm1-specific content', () => {
      mockUseSearchParams.mockReturnValueOnce([new URLSearchParams('model=fpm1'), mockSetSearchParams]);

      const { getByText } = render(<ConnectUsb />);

      expect(getByText('Promark Series')).toBeInTheDocument();
    });

    test('should list the Promark settings stage only for Promark', () => {
      const { queryByText, unmount } = render(<ConnectUsb />);

      expect(queryByText('Promark Settings')).not.toBeInTheDocument();
      unmount();

      mockUseSearchParams.mockReturnValueOnce([new URLSearchParams('model=fpm1'), mockSetSearchParams]);

      const { container, getByText } = render(<ConnectUsb />);

      expect(getByText('Promark Settings')).toBeInTheDocument();
      expect(container.querySelector('[aria-current="step"]')).toHaveTextContent('Connect');
    });

    test('should render fallback content for other usb models', () => {
      mockUseSearchParams.mockReturnValueOnce([new URLSearchParams('model=fbb2'), mockSetSearchParams]);

      const { getByText } = render(<ConnectUsb />);

      // Should use ador steps with label from workarea
      expect(getByText('Beambox II')).toBeInTheDocument();
    });
  });

  describe('edge cases', () => {
    test('should handle missing model parameter', () => {
      mockUseSearchParams.mockReturnValueOnce([new URLSearchParams(''), mockSetSearchParams]);

      const { container } = render(<ConnectUsb />);

      expect(container).toBeTruthy();
      // Component should still render without crashing
    });

    test('should handle invalid model parameter', () => {
      mockUseSearchParams.mockReturnValueOnce([new URLSearchParams('model=invalid'), mockSetSearchParams]);

      const { container } = render(<ConnectUsb />);

      expect(container).toBeTruthy();
      // Component should still render with fallback
    });
  });

  describe('setup progress', () => {
    test('remembers this page on first run so setup can be continued', () => {
      render(<ConnectUsb />);

      expect(storage.get('setup-last-route')).toEqual({
        connection: 'usb',
        model: 'ado1',
        route: '#/initialize/connect/connect-usb?model=ado1',
      });
    });

    test('remembers nothing when setup was opened from the menu', () => {
      storage.set('printer-is-ready', true);
      render(<ConnectUsb />);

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

    test('moves the dialog to the test', () => {
      window.location.hash = '#/studio/beambox';

      const { getByText } = render(
        <SetupFlowContext value={flow}>
          <ConnectUsb />
        </SetupFlowContext>,
      );

      fireEvent.click(getByText('Next'));
      expect(flow.navigate).toHaveBeenLastCalledWith(
        '#/initialize/connect/connect-machine-ip?model=ado1&usb=1&via=usb',
      );
      expect(window.location.hash).toBe('#/studio/beambox');
    });
  });
});
