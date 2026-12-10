import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import i18n from '@core/helpers/i18n';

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

  test('should switch language', () => {
    const { getByLabelText, getByText } = render(<Home />);

    // The visible label names the field, and the whole list is rendered
    fireEvent.mouseDown(getByLabelText('Language'));
    fireEvent.click(getByText('繁體中文'));
    expect(i18n.setActiveLang).toHaveBeenCalledWith('zh-tw');
  });
});
