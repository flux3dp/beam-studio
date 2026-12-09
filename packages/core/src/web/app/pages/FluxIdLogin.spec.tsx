import React from 'react';

import { render } from '@testing-library/react';

const mockClearAllDialogComponents = jest.fn();
const mockShowLoginDialog = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  clearAllDialogComponents: (...args) => mockClearAllDialogComponents(...args),
  showLoginDialog: (...args) => mockShowLoginDialog(...args),
}));

const mockGet = jest.fn();

jest.mock('@core/implementations/storage', () => ({
  get: (...args) => mockGet(...args),
}));

import FluxIdLogin from './FluxIdLogin';

describe('test FluxIdLogin page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('should show the login dialog once the page has mounted', () => {
    const { container } = render(<FluxIdLogin />);

    expect(container).toMatchSnapshot();
    // Not during the mount: on a cold load the dialog provider is not listening yet
    expect(mockShowLoginDialog).not.toHaveBeenCalled();

    jest.runAllTimers();
    expect(mockClearAllDialogComponents).toHaveBeenCalledTimes(1);
    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(mockGet).toHaveBeenNthCalledWith(1, 'printer-is-ready');
    expect(mockShowLoginDialog).toHaveBeenCalledTimes(1);
    expect(mockShowLoginDialog).toHaveBeenNthCalledWith(1, expect.any(Function), true);
  });

  test('should not show the dialog after leaving the page', () => {
    const { unmount } = render(<FluxIdLogin />);

    unmount();
    jest.runAllTimers();
    expect(mockShowLoginDialog).not.toHaveBeenCalled();
  });
});
