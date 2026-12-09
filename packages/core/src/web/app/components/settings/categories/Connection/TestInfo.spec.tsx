import React from 'react';

import { render } from '@testing-library/react';

import { TestState } from '@core/app/constants/connection-test';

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
});
