import React from 'react';

import { fireEvent, render } from '@testing-library/react';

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

import SelectMachineModel from './SelectMachineModel';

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

  test('should offer to leave setup', () => {
    const { getByText } = render(<SelectMachineModel />);

    fireEvent.click(getByText('Set Up Later'));
    expect(mockExitSetup).toHaveBeenCalledTimes(1);
  });
});
