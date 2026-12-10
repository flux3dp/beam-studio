import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import storage from '@core/implementations/storage';

import ConnectEthernet from './ConnectEthernet';
import { __setMockOS } from '@mocks/@core/helpers/getOS';
import i18n from '@mocks/@core/helpers/i18n';

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({
  open: (url) => mockOpen(url),
}));

jest.mock('@core/app/pages/InitializeMachine/utils/exitSetup', () => ({
  exitSetup: jest.fn(),
  isFirstRun: () => true,
}));

describe('test ConnectEthernet', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    storage.clearAll();
  });

  test('should render correctly in mac', () => {
    __setMockOS('MacOS');

    const { container, getByText } = render(<ConnectEthernet />);

    expect(container).toMatchSnapshot();

    expect(mockOpen).not.toHaveBeenCalled();
    fireEvent.click(getByText(i18n.lang.initialize.connect_ethernet.tutorial2_a_text));
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(mockOpen).toHaveBeenNthCalledWith(1, i18n.lang.initialize.connect_ethernet.tutorial2_a_href_mac);
  });

  test('should render correctly in win', () => {
    __setMockOS('Windows');

    const { container, getByText } = render(<ConnectEthernet />);

    expect(container).toMatchSnapshot();

    expect(mockOpen).not.toHaveBeenCalled();
    fireEvent.click(getByText(i18n.lang.initialize.connect_ethernet.tutorial2_a_text));
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(mockOpen).toHaveBeenNthCalledWith(1, i18n.lang.initialize.connect_ethernet.tutorial2_a_href_win);
  });

  describe('setup progress', () => {
    test('remembers this page on first run so setup can be continued', () => {
      window.location.hash = '#/initialize/connect/connect-ethernet?model=fbm2';
      render(<ConnectEthernet />);

      expect(storage.get('setup-last-route')).toEqual({
        connection: 'ether2ether',
        model: 'fbm2',
        route: '#/initialize/connect/connect-ethernet?model=fbm2',
      });
    });

    test('remembers nothing when setup was opened from the menu', () => {
      storage.set('printer-is-ready', true);
      window.location.hash = '#/initialize/connect/connect-ethernet?model=fbm2';
      render(<ConnectEthernet />);

      expect(storage.get('setup-last-route')).toBeUndefined();
    });
  });
});
