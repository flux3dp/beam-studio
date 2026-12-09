import React from 'react';

import { fireEvent, render } from '@testing-library/react';

const mockExitSetup = jest.fn();
const mockIsFirstRun = jest.fn();

jest.mock('@core/app/pages/InitializeMachine/utils/exitSetup', () => ({
  exitSetup: (...args: any[]) => mockExitSetup(...args),
  isFirstRun: () => mockIsFirstRun(),
}));

import SetupPageLayout from './SetupPageLayout';

describe('test SetupPageLayout', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsFirstRun.mockReturnValue(true);
  });

  test('renders only the content and its buttons by default', () => {
    const onClick = jest.fn();
    const { container, getByText, queryByText } = render(
      <SetupPageLayout buttons={[{ label: 'Next', onClick, primary: true }]}>
        <h1>Title</h1>
      </SetupPageLayout>,
    );

    expect(container).toMatchSnapshot();
    expect(queryByText('Back')).not.toBeInTheDocument();
    expect(queryByText('Set Up Later')).not.toBeInTheDocument();
    expect(container.querySelector('ol')).not.toBeInTheDocument();

    fireEvent.click(getByText('Next'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test('renders the step indicator, Back and the way out when asked', () => {
    const onBack = jest.fn();
    const { container, getByText } = render(
      <SetupPageLayout
        buttons={[{ label: 'Next', onClick: jest.fn(), primary: true }]}
        onBack={onBack}
        showExit
        step="test"
      >
        <h1>Title</h1>
      </SetupPageLayout>,
    );

    expect(container).toMatchSnapshot();
    expect(container.querySelector('[aria-current="step"]')).toHaveTextContent('Test Connection');

    fireEvent.click(getByText('Back'));
    expect(onBack).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText('Set Up Later'));
    expect(mockExitSetup).toHaveBeenCalledTimes(1);
  });

  test('names the way out Cancel once first run is over', () => {
    mockIsFirstRun.mockReturnValue(false);

    const { getByText, queryByText } = render(
      <SetupPageLayout showExit>
        <h1>Title</h1>
      </SetupPageLayout>,
    );

    expect(queryByText('Set Up Later')).not.toBeInTheDocument();
    expect(getByText('Cancel')).toBeInTheDocument();
  });

  test('does not run a disabled button', () => {
    const onClick = jest.fn();
    const { getByText } = render(
      <SetupPageLayout buttons={[{ disabled: true, label: 'Next', onClick }]}>
        <h1>Title</h1>
      </SetupPageLayout>,
    );

    expect(getByText('Next')).toBeDisabled();
    fireEvent.click(getByText('Next'));
    expect(onClick).not.toHaveBeenCalled();
  });

  test('moves focus to the page heading', () => {
    const { getByText } = render(
      <SetupPageLayout>
        <h1>Title</h1>
      </SetupPageLayout>,
    );

    expect(getByText('Title')).toHaveFocus();
  });

  test('leaves focus alone when the page placed it itself', () => {
    const { getByRole } = render(
      <SetupPageLayout>
        <h1>Title</h1>
        <input autoFocus />
      </SetupPageLayout>,
    );

    expect(getByRole('textbox')).toHaveFocus();
  });
});
