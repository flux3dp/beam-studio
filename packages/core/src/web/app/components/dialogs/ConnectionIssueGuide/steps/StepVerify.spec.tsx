import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { TestState } from '@core/app/constants/connection-test';

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const mockHandleStartTest = jest.fn();
const mockUseConnectionTest = jest.fn();

jest.mock('@core/app/pages/InitializeMachine/ConnectMachineIp/hooks/useConnectionTest', () => ({
  useConnectionTest: (...args: any[]) => mockUseConnectionTest(...args),
}));

import type { SetupPageButtonConfig } from '@core/app/pages/InitializeMachine/Components/SetupPageLayout';

import { ConnectionIssueGuideContext } from '../context';

import StepVerify from './StepVerify';

const setPrimaryButton = jest.fn();
const setResult = jest.fn();

const renderStep = (testState: TestState, model = 'fbb2') => {
  mockUseConnectionTest.mockReturnValue({
    handleStartTest: mockHandleStartTest,
    state: { device: null, testState },
  });

  return render(
    <ConnectionIssueGuideContext value={{ setPrimaryButton, setResult }}>
      <StepVerify model={model as any} />
    </ConnectionIssueGuideContext>,
  );
};

const getRow = (container: HTMLElement, label: string) =>
  Array.from(container.querySelectorAll('.check')).find((row) => row.textContent === label);

const lastButton = (): SetupPageButtonConfig => setPrimaryButton.mock.calls.at(-1)[0];

describe('test StepVerify', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsWeb.mockReturnValue(false);
  });

  test('ticks the address on desktop once it answered', () => {
    const { container } = renderStep(TestState.CONNECTION_TESTING);

    expect(getRow(container, 'IP reachable')?.querySelector('.success')).toBeInTheDocument();
    expect(getRow(container, 'Machine responds')?.querySelector('.testing')).toBeInTheDocument();
  });

  describe('on web, where an address cannot be verified', () => {
    beforeEach(() => {
      mockIsWeb.mockReturnValue(true);
    });

    test.each([TestState.IP_TESTING, TestState.CONNECTION_TESTING, TestState.CONNECTION_TEST_FAILED])(
      'never shows the address as reachable (state %s)',
      (state) => {
        const { container } = renderStep(state);

        expect(getRow(container, 'IP reachable')).toBeUndefined();
        expect(getRow(container, 'Machine responds')).toBeDefined();
      },
    );

    test('shows the machine check as running from the start', () => {
      const { container } = renderStep(TestState.IP_TESTING);

      expect(getRow(container, 'Machine responds')?.querySelector('.testing')).toBeInTheDocument();
    });

    test('still reports an address that timed out or is malformed', () => {
      const { container, unmount } = renderStep(TestState.IP_UNREACHABLE);

      expect(getRow(container, 'IP reachable')?.querySelector('.fail')).toBeInTheDocument();
      unmount();

      const { container: second } = renderStep(TestState.IP_FORMAT_ERROR);

      expect(getRow(second, 'IP reachable')?.querySelector('.fail')).toBeInTheDocument();
    });

    test('can verify the address for Promark, which is tested by the desktop backend', () => {
      const { container } = renderStep(TestState.CONNECTION_TESTING, 'fpm1');

      expect(getRow(container, 'IP reachable')?.querySelector('.success')).toBeInTheDocument();
    });
  });

  test('reads a comma-separated address and names the field', () => {
    const { getByLabelText } = renderStep(TestState.NONE);
    const input = getByLabelText("Enter Your Machine's IP Address");

    fireEvent.change(input, { target: { value: '192,168,1,5 ' } });
    expect(input).toHaveValue('192.168.1.5');
    expect(mockUseConnectionTest).toHaveBeenLastCalledWith(
      'fbb2',
      false,
      '192.168.1.5',
      expect.any(Function),
      expect.anything(),
    );
  });

  test('keeps typing to itself but lets Escape and Tab reach the dialog', () => {
    const onKeyDown = jest.fn();

    mockUseConnectionTest.mockReturnValue({
      handleStartTest: mockHandleStartTest,
      state: { device: null, testState: TestState.NONE },
    });

    const { getByLabelText } = render(
      <div onKeyDown={onKeyDown}>
        <StepVerify model="fbb2" />
      </div>,
    );
    const input = getByLabelText("Enter Your Machine's IP Address");

    fireEvent.keyDown(input, { key: 'Backspace' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onKeyDown).not.toHaveBeenCalled();
    expect(mockHandleStartTest).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(input, { key: 'Escape' });
    fireEvent.keyDown(input, { key: 'Tab' });
    expect(onKeyDown).toHaveBeenCalledTimes(2);
  });

  test('drives the guide button: verify, then on to the result', () => {
    const { unmount } = renderStep(TestState.NONE);

    expect(lastButton()).toMatchObject({ disabled: false, label: 'Verify' });
    lastButton().onClick();
    expect(mockHandleStartTest).toHaveBeenCalledTimes(1);
    unmount();

    renderStep(TestState.CONNECTION_TEST_FAILED);
    lastButton().onClick();
    expect(setResult).toHaveBeenLastCalledWith('fail');
  });
});
