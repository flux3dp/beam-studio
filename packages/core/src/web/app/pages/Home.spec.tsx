import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { useInitializeMachineStore } from '@core/app/pages/InitializeMachine/store';
import i18n from '@core/helpers/i18n';
import storage from '@core/implementations/storage';

const mockExitSetup = jest.fn();

jest.mock('@core/app/pages/InitializeMachine/utils/exitSetup', () => ({
  exitSetup: (...args: any[]) => mockExitSetup(...args),
  isFirstRun: () => true,
}));

import Home from './Home';

describe('test Home', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.location.hash = '';
    storage.clearAll();
    useInitializeMachineStore.getState().set('modelAnnotation', {});
  });

  test('should render correctly', () => {
    const { container } = render(<Home />);

    expect(container).toMatchSnapshot();
  });

  test('should start machine setup without asking to sign in first', () => {
    const { getByText } = render(<Home />);

    fireEvent.click(getByText('Get Started'));
    expect(window.location.hash).toBe('#/initialize/connect/select-machine-model');
  });

  test('should let the user in without a machine', () => {
    const { getByText } = render(<Home />);

    fireEvent.click(getByText('Explore Without a Machine'));
    expect(mockExitSetup).toHaveBeenCalledTimes(1);
  });

  describe('interrupted setup', () => {
    test('offers to continue where setup was left instead of starting it', () => {
      storage.set('setup-last-route', {
        connection: 'wifi',
        model: 'fbm2',
        route: '#/initialize/connect/connect-machine-ip?model=fbm2&via=wi-fi&wired=0',
      });

      const { getByRole, getByText, queryByText } = render(<Home />);

      expect(queryByText('Get Started')).not.toBeInTheDocument();
      expect(getByText('beamo II · Wi-Fi')).toBeInTheDocument();
      expect(getByRole('button', { description: 'beamo II · Wi-Fi', name: 'Continue Setup' })).toBeInTheDocument();
      expect(getByText('Explore Without a Machine')).toBeInTheDocument();

      fireEvent.click(getByText('Continue Setup'));
      expect(window.location.hash).toBe('#/initialize/connect/connect-machine-ip?model=fbm2&via=wi-fi&wired=0');
      expect(storage.get('setup-last-route')).toBeDefined();
    });

    test('shows the model alone before a connection was chosen', () => {
      storage.set('setup-last-route', {
        model: 'fbm2',
        route: '#/initialize/connect/select-connection-type?model=fbm2',
      });

      const { getByText } = render(<Home />);

      expect(getByText('beamo II')).toBeInTheDocument();
    });

    test('starts over from the model picker', () => {
      storage.set('setup-last-route', {
        connection: 'wifi',
        model: 'fbm2',
        route: '#/initialize/connect/connect-wi-fi?model=fbm2',
      });

      const { getByText } = render(<Home />);

      fireEvent.click(getByText('Start Over'));
      expect(storage.get('setup-last-route')).toBeUndefined();
      expect(window.location.hash).toBe('#/initialize/connect/select-machine-model');
    });

    test('puts back the Promark Safe+ variant before continuing', () => {
      storage.set('setup-last-route', {
        connection: 'usb',
        model: 'fpm1_safe',
        route: '#/initialize/connect/connect-usb?model=fpm1',
      });

      const { getByText } = render(<Home />);

      expect(getByText('Promark (Safe+) · USB Connection')).toBeInTheDocument();
      fireEvent.click(getByText('Continue Setup'));
      expect(useInitializeMachineStore.getState().modelAnnotation).toEqual({ fpm1: { safe: true } });
      expect(window.location.hash).toBe('#/initialize/connect/connect-usb?model=fpm1');
    });

    test('ignores and drops an entry that cannot be resumed', () => {
      storage.set('setup-last-route', { model: 'fbm2', route: '#/studio/beambox' });

      const { getByText } = render(<Home />);

      expect(getByText('Get Started')).toBeInTheDocument();
      expect(storage.get('setup-last-route')).toBeUndefined();
    });
  });

  test('should switch language', () => {
    const { getByLabelText, getByText } = render(<Home />);

    // The visible label names the field, and the whole list is rendered
    fireEvent.mouseDown(getByLabelText('Language'));
    fireEvent.click(getByText('繁體中文'));
    expect(i18n.setActiveLang).toHaveBeenCalledWith('zh-tw');
  });
});
