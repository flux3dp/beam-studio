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

    // the first step's way back is leaving the guide, and it says so
    fireEvent.click(getByText('Close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('counts the steps at the top, focusing the counter on each step', () => {
    const { getByText, queryByText } = render(<ConnectionIssueGuide model="fbb2" onClose={onClose} />);

    expect(getByText('Step 1 / 2')).toHaveFocus();
    expect(queryByText('Back')).not.toBeInTheDocument();

    fireEvent.click(getByText('Next'));
    expect(getByText('Step 2 / 2')).toHaveFocus();
    expect(getByText('Back')).toBeInTheDocument();
    expect(queryByText('Close')).not.toBeInTheDocument();
  });

  test('the close button at the top closes it on any step and on the result pages', () => {
    const { getAllByRole, getByRole, getByText, queryByText } = render(
      <ConnectionIssueGuide model="fbb2" onClose={onClose} />,
    );

    // the first control in the dialog, before the first step's footer Close
    fireEvent.click(getAllByRole('button', { name: 'Close' })[0]);
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText('Next'));
    fireEvent.click(getByText('report failure'));
    // a result page has no counter
    expect(queryByText(/^Step \d/)).not.toBeInTheDocument();
    expect(getByText("We Couldn't Complete the Test")).toHaveFocus();

    fireEvent.click(getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(2);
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
