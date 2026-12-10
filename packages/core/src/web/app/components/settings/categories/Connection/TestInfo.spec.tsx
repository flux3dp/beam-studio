import React from 'react';

import { render } from '@testing-library/react';

import { TestState } from '@core/app/constants/connection-test';

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

import TestInfo from './TestInfo';

const STATES_TO_TEST = [
  { state: TestState.NONE, text: 'none' },
  { state: TestState.IP_FORMAT_ERROR, text: 'ip format error' },
  { state: TestState.IP_TESTING, text: 'ip testing' },
  { state: TestState.IP_UNREACHABLE, text: 'ip unreachable' },
  { state: TestState.CONNECTION_TESTING, text: 'connection testing' },
  { state: TestState.CAMERA_TESTING, text: 'camera testing' },
  { state: TestState.CAMERA_TEST_FAILED, text: 'camera test failed' },
  { state: TestState.TEST_COMPLETED, text: 'test completed' },
];

describe('test TestInfo', () => {
  beforeEach(() => {
    mockIsWeb.mockReturnValue(false);
    window.location.hash = '#/initialize/connect/connect-machine-ip?model=fbb2';
  });

  it.each(STATES_TO_TEST)('should correctly when state is $text', ({ state }) => {
    const { container } = render(<TestInfo connectionCountDown={10} firmwareVersion="4.0.0" testState={state} />);

    expect(container).toMatchSnapshot();
  });

  it('should say that a slow camera check does not block finishing', () => {
    const { getByText } = render(
      <TestInfo connectionCountDown={0} firmwareVersion="4.0.0" isCameraSlow testState={TestState.CAMERA_TESTING} />,
    );

    expect(getByText('Still checking. You can start now and check the camera later.')).toBeInTheDocument();
  });

  it('should report a failed connection in words, not only with a symbol', () => {
    const { container } = render(<TestInfo connectionCountDown={0} testState={TestState.CONNECTION_TEST_FAILED} />);

    expect(container.querySelector('#machine-test-info')).toHaveTextContent('No response from the machine');
  });

  it('should say "passed" in words and keep the countdown out of what is announced', () => {
    const { container, getByText } = render(
      <TestInfo connectionCountDown={12} testState={TestState.CONNECTION_TESTING} />,
    );

    expect(container.querySelector('#ip-test-info')).toHaveTextContent('Checking IP availabilityPassed');
    expect(container.querySelector('[aria-live="polite"]')).toBeInTheDocument();
    expect(container.querySelector('#machine-test-info')).toHaveAttribute('aria-atomic', 'true');

    expect(getByText('12 s left')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('#machine-test-info')).toContainElement(getByText('12 s left'));
  });

  it('should talk about USB, not IP, over USB', () => {
    window.location.hash = '#/initialize/connect/connect-machine-ip?model=ado1&usb=1';

    const { container } = render(<TestInfo connectionCountDown={0} testState={TestState.IP_UNREACHABLE} />);
    const row = container.querySelector('#ip-test-info');

    expect(row).toHaveTextContent('Looking for the machine over USB');
    expect(row).toHaveTextContent('No machine found on USB');
    expect(row).not.toHaveTextContent('IP');
  });

  it('takes the model and USB from its props where the page has no setup URL (the dialog over the editor)', () => {
    window.location.hash = '#/studio/beambox';

    const { container } = render(
      <TestInfo connectionCountDown={0} isUsb model="ado1" testState={TestState.IP_UNREACHABLE} />,
    );

    expect(container.querySelector('#ip-test-info')).toHaveTextContent('No machine found on USB');
  });

  describe('on web, where an address cannot be verified', () => {
    beforeEach(() => {
      mockIsWeb.mockReturnValue(true);
    });

    it('should show one running row from the start, without an IP row', () => {
      const { container } = render(<TestInfo connectionCountDown={0} testState={TestState.IP_TESTING} />);

      expect(container.querySelector('#ip-test-info')).not.toBeInTheDocument();
      expect(container.querySelector('#machine-test-info')).toHaveTextContent('Checking machine connection');
    });

    it('should never show the address as passed', () => {
      const { container } = render(<TestInfo connectionCountDown={0} testState={TestState.CONNECTION_TEST_FAILED} />);

      expect(container.querySelector('#ip-test-info')).not.toBeInTheDocument();
      expect(container.querySelector('#machine-test-info')).toHaveTextContent('No response from the machine');
    });

    it('should still report an address that timed out', () => {
      const { container } = render(<TestInfo connectionCountDown={0} testState={TestState.IP_UNREACHABLE} />);

      expect(container.querySelector('#ip-test-info')).toHaveTextContent('IP unreachable');
      expect(container.querySelector('#machine-test-info')).not.toBeInTheDocument();
    });
  });
});
