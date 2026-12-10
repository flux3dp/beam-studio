import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import storage from '@core/implementations/storage';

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
});
