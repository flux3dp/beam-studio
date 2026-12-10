import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { useDocumentStore } from '@core/app/stores/documentStore';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

const mockCommit = jest.fn();

jest.mock(
  './commitEditorMachine',
  () =>
    (...args: unknown[]) =>
      mockCommit(...args),
);
jest.mock('@core/app/pages/InitializeMachine/utils/exitSetup', () => ({
  exitSetup: jest.fn(),
  isFirstRun: () => false,
}));

import type { EditorSetupFlow } from '../flow/SetupFlowContext';
import { SetupFlowContext } from '../flow/SetupFlowContext';

import ReviewMachine from './ReviewMachine';

const device = { ipaddr: '192.168.1.34', model: 'fbb2', name: 'Classroom B', uuid: 'uuid-b' } as IDeviceInfo;
const flow = {
  cancel: jest.fn(),
  continueInRoutedSetup: jest.fn(),
  navigate: jest.fn(),
  review: jest.fn(),
  search: '',
  setTypedIp: jest.fn(),
  typedIp: '',
} satisfies EditorSetupFlow;

const renderReview = (props: Partial<React.ComponentProps<typeof ReviewMachine>> = {}) => {
  const handlers = { onBack: jest.fn(), onCommitChange: jest.fn(), onDone: jest.fn(), ...props };

  return {
    ...render(
      <SetupFlowContext value={flow}>
        <ReviewMachine device={device} {...handlers} />
      </SetupFlowContext>,
    ),
    ...handlers,
  };
};

describe('ReviewMachine', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useDocumentStore.getState().set('workarea', 'fbm1');
  });

  test('names the machine that will be used, the detected model, and a drawing set up for another one', () => {
    const { getByRole, getByTestId, getByText } = renderReview();

    expect(getByRole('heading', { level: 1 })).toHaveTextContent('Use Classroom B?');
    expect(getByTestId('machine-identity')).toHaveTextContent('Beambox II · 192.168.1.34');
    expect(getByText('This document uses the beamo work area.')).toBeInTheDocument();
    expect(getByRole('button', { name: 'Use Classroom B' })).toBeInTheDocument();
    // the drawing is not changed by this step
    expect(useDocumentStore.getState().workarea).toBe('fbm1');
  });

  test('says nothing about the work area when the drawing is already for this machine', () => {
    useDocumentStore.getState().set('workarea', 'fbb2');

    const { queryByText } = renderReview();

    expect(queryByText(/work area/)).not.toBeInTheDocument();
  });

  test('Use switches once, holding the dialog open meanwhile, then closes it', async () => {
    let finish: (status: string) => void = () => {};

    mockCommit.mockImplementation(() => new Promise((resolve) => (finish = resolve)));

    const { getByRole, onCommitChange, onDone, queryByText } = renderReview();

    fireEvent.click(getByRole('button', { name: 'Use Classroom B' }));
    fireEvent.click(getByRole('button', { name: 'Use Classroom B' }));
    expect(mockCommit).toHaveBeenCalledTimes(1);
    expect(mockCommit).toHaveBeenCalledWith(device, { isDisposed: expect.any(Function) });
    expect(onCommitChange).toHaveBeenLastCalledWith(true);
    expect(queryByText('Back')).not.toBeInTheDocument();
    expect(queryByText('Cancel')).not.toBeInTheDocument();

    await act(async () => finish('done'));
    expect(onCommitChange).toHaveBeenLastCalledWith(false);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['busy', 'Finish the current machine operation, then retry.'],
    ['changed', 'The connection changed. Test it again.'],
  ])('%s: explains, keeps the machine to retry, and the way back and out', async (status, text) => {
    mockCommit.mockResolvedValue(status);

    const { getByRole, getByText, onDone } = renderReview();

    await act(async () => fireEvent.click(getByRole('button', { name: 'Use Classroom B' })));
    expect(getByRole('alert')).toHaveTextContent(text);
    expect(onDone).not.toHaveBeenCalled();
    expect(getByRole('button', { name: 'Use Classroom B' })).toBeEnabled();

    fireEvent.click(getByText('Cancel'));
    expect(flow.cancel).toHaveBeenCalledTimes(1);
  });

  test('stopping the wait is not an error', async () => {
    mockCommit.mockResolvedValue('cancelled');

    const { getByRole, getByText, onBack, queryByRole } = renderReview();

    await act(async () => fireEvent.click(getByRole('button', { name: 'Use Classroom B' })));
    expect(queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.click(getByText('Back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
