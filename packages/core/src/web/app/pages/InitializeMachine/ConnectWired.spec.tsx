import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import storage from '@core/implementations/storage';

import i18n from '@core/helpers/i18n';

import type { EditorSetupFlow } from './flow/SetupFlowContext';
import { SetupFlowContext } from './flow/SetupFlowContext';
import ConnectWired from './ConnectWired';

const mockSearchParams = new URLSearchParams('model=ado1');
const mockSetSearchParams = jest.fn();
const mockUseSearchParams = jest.fn(() => [mockSearchParams, mockSetSearchParams]);

jest.mock('react-router', () => ({
  ...jest.requireActual('react-router'),
  useSearchParams: () => mockUseSearchParams(),
}));

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({
  open: (url: string) => mockOpen(url),
}));

const mockExitSetup = jest.fn();

jest.mock('@core/app/pages/InitializeMachine/utils/exitSetup', () => ({
  exitSetup: (...args: any[]) => mockExitSetup(...args),
  isFirstRun: () => true,
}));

describe('test ConnectWired', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    storage.clearAll();
    window.location.hash = '';
  });

  it('should render correctly', () => {
    const { container } = render(<ConnectWired />);

    expect(container).toMatchSnapshot();
  });

  test('should navigate to connect-machine-ip on Next click', () => {
    const { getByText } = render(<ConnectWired />);

    fireEvent.click(getByText('Next'));
    expect(window.location.hash).toBe('#/initialize/connect/connect-machine-ip?model=ado1&via=wired&wired=1');
  });

  test('should go back to the connection types on Back click', () => {
    const { getByText } = render(<ConnectWired />);

    fireEvent.click(getByText('Back'));
    expect(window.location.hash).toBe('#/initialize/connect/select-connection-type?model=ado1');
  });

  test('should offer to leave setup', () => {
    const { getByText } = render(<ConnectWired />);

    fireEvent.click(getByText('Set Up Later'));
    expect(mockExitSetup).toHaveBeenCalledTimes(1);
  });

  test('offers a way to reach FLUX Support only in the answer that sends the user there', () => {
    const { getByText, queryByText } = render(<ConnectWired />);
    const { connect_wired } = i18n.lang.initialize;

    fireEvent.click(getByText(connect_wired.what_if_2));
    expect(queryByText('Contact Us')).not.toBeInTheDocument();
    fireEvent.click(getByText(connect_wired.what_if_1));

    const link = getByText('Contact Us');

    expect(link.tagName).toBe('A');
    fireEvent.click(link);
    expect(mockOpen).toHaveBeenCalledWith('https://support.flux3dp.com/hc/en-us/requests/new');
  });

  describe('model-specific rendering', () => {
    test('should render ador-specific content', () => {
      const { container } = render(<ConnectWired />);

      expect(container.querySelector('.tutorial li:nth-child(2)')).toHaveTextContent(
        i18n.lang.initialize.connect_wired.tutorial2_ador,
      );
    });

    test('should render nx-specific image', () => {
      mockUseSearchParams.mockReturnValueOnce([new URLSearchParams('model=fbb2'), mockSetSearchParams]);

      const { container } = render(<ConnectWired />);
      const img = container.querySelector('img');

      expect(img?.src).toContain('beambox-2-panel.png');
      expect(container.querySelector('.tutorial')?.previousElementSibling).toHaveTextContent(
        i18n.lang.support.connection.wired_adapter,
      );
    });

    test('should render standard image for other models', () => {
      mockUseSearchParams.mockReturnValueOnce([new URLSearchParams('model=fbm1'), mockSetSearchParams]);

      const { container } = render(<ConnectWired />);
      const img = container.querySelector('img');

      expect(img?.src).toContain('touch-panel-en.jpg');
      expect(container).not.toHaveTextContent(i18n.lang.support.connection.wired_adapter);
    });
  });

  describe('edge cases', () => {
    test('should handle missing model parameter', () => {
      mockUseSearchParams.mockReturnValueOnce([new URLSearchParams(''), mockSetSearchParams]);

      const { container } = render(<ConnectWired />);

      expect(container).toBeTruthy();
      // Component should still render without crashing
    });

    test('should handle invalid model parameter', () => {
      mockUseSearchParams.mockReturnValueOnce([new URLSearchParams('model=invalid'), mockSetSearchParams]);

      const { container } = render(<ConnectWired />);

      expect(container).toBeTruthy();
      // Component should still render with fallback
    });
  });

  describe('setup progress', () => {
    test('remembers this page on first run so setup can be continued', () => {
      render(<ConnectWired />);

      expect(storage.get('setup-last-route')).toEqual({
        connection: 'wired',
        model: 'ado1',
        route: '#/initialize/connect/connect-wired?model=ado1',
      });
    });

    test('remembers nothing when setup was opened from the menu', () => {
      storage.set('printer-is-ready', true);
      render(<ConnectWired />);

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
          <ConnectWired />
        </SetupFlowContext>,
      );

      fireEvent.click(getByText('Next'));
      expect(flow.navigate).toHaveBeenLastCalledWith(
        '#/initialize/connect/connect-machine-ip?model=ado1&via=wired&wired=1',
      );
      expect(window.location.hash).toBe('#/studio/beambox');
    });
  });
});
