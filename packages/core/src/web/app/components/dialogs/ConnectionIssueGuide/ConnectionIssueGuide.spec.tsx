import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

jest.mock('@core/app/pages/InitializeMachine/utils/exitSetup', () => ({
  exitSetup: jest.fn(),
  isFirstRun: () => true,
}));

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({
  open: (...args: any[]) => mockOpen(...args),
}));

jest.mock('./steps', () => {
  const { use } = jest.requireActual('react');
  const { ConnectionIssueGuideContext } = jest.requireActual('./context');
  const LastStep = () => {
    const { setResult } = use(ConnectionIssueGuideContext);

    return (
      <button onClick={() => setResult('fail')} type="button">
        report failure
      </button>
    );
  };

  return {
    getConnectionIssueSteps: () => [{ content: <div>first step</div> }, { content: <LastStep /> }],
  };
});

import ConnectionIssueGuide from './ConnectionIssueGuide';

const onClose = jest.fn();

describe('test ConnectionIssueGuide', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('walks through the steps and closes from either end', () => {
    const { getByText } = render(<ConnectionIssueGuide model="fbb2" onClose={onClose} />);

    expect(getByText('first step')).toBeInTheDocument();
    fireEvent.click(getByText('Next'));
    expect(getByText('report failure')).toBeInTheDocument();

    fireEvent.click(getByText('Back'));
    expect(getByText('first step')).toBeInTheDocument();

    // Back on the first step leaves the guide
    fireEvent.click(getByText('Back'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('is a dialog that closes on Escape', () => {
    const { getByRole } = render(<ConnectionIssueGuide model="fbb2" onClose={onClose} />);

    fireEvent.keyDown(getByRole('dialog', { name: 'Connection Issue?' }), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('closes when the page beneath it changes', () => {
    const { unmount } = render(<ConnectionIssueGuide model="fbb2" onClose={onClose} />);

    act(() => {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    unmount();
    act(() => {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('offers a way to reach support when the test could not be completed', () => {
    const { getByText } = render(<ConnectionIssueGuide model="fbb2" onClose={onClose} />);

    fireEvent.click(getByText('Next'));
    fireEvent.click(getByText('report failure'));
    expect(getByText("We Couldn't Complete the Test")).toBeInTheDocument();

    fireEvent.click(getByText('Contact Us'));
    expect(mockOpen).toHaveBeenCalledWith('https://support.flux3dp.com/hc/en-us/requests/new');

    // Back returns to the step that reported the failure
    fireEvent.click(getByText('Back'));
    expect(getByText('report failure')).toBeInTheDocument();
  });
});
