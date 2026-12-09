import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';

const mockExitSetup = jest.fn();

jest.mock('@core/app/pages/InitializeMachine/utils/exitSetup', () => ({
  exitSetup: (...args: any[]) => mockExitSetup(...args),
  isFirstRun: () => true,
}));

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

import SelectMachineModel from './SelectMachineModel';

describe('test SelectMachineModel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.location.hash = '';
    mockIsWeb.mockReturnValue(false);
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
  });

  test('should offer to leave setup', () => {
    const { getByText } = render(<SelectMachineModel />);

    fireEvent.click(getByText('Set Up Later'));
    expect(mockExitSetup).toHaveBeenCalledTimes(1);
  });
});
