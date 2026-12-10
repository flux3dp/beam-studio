import React from 'react';

import { act, render } from '@testing-library/react';

jest.mock('@core/app/contexts/AlertProgressContext', () => ({
  AlertProgressContext: React.createContext({ popFromStack: jest.fn() }),
}));

jest.mock('@core/helpers/help-center', () => ({ getHelpCenterURL: jest.fn() }));
jest.mock('@core/app/actions/dialog-controller', () => ({ showConnectionIssueGuide: jest.fn() }));
jest.mock('@core/implementations/browser', () => ({ open: jest.fn() }));

// jsdom runs no animation, so the real Modal reports "opened" during mount. This stand-in hands the
// callback to the test, which calls it when another dialog has already taken focus.
let mockAfterOpenChange: ((opened: boolean) => void) | undefined;

jest.mock('antd', () => ({
  ...jest.requireActual('antd'),
  Modal: ({ afterOpenChange, children, footer, title }: any) => {
    mockAfterOpenChange = afterOpenChange;

    return (
      <div role="dialog">
        {title}
        {children}
        {footer}
      </div>
    );
  },
}));

import Alert from './Alert';

describe('Alert focus after the opening animation', () => {
  const stopButton = { label: 'Stop job', type: 'default' as const };

  beforeEach(() => {
    mockAfterOpenChange = undefined;
  });

  it('gives focus back to the autoFocus button when the animation ends', () => {
    const buttons = [{ autoFocus: true, isDismiss: true, label: 'Cancel' }, stopButton];
    const { getByRole } = render(<Alert data={{ buttons, message: 'This machine has a job in progress.' }} />);
    const cancel = getByRole('button', { name: 'Cancel' });

    expect(cancel).toHaveFocus();

    // a dialog that opened just before this one takes focus when its own animation ends
    const other = document.createElement('button');

    document.body.appendChild(other);
    other.focus();
    expect(cancel).not.toHaveFocus();

    act(() => mockAfterOpenChange?.(true));
    expect(cancel).toHaveFocus();

    // closing does not pull focus back
    other.focus();
    act(() => mockAfterOpenChange?.(false));
    expect(other).toHaveFocus();
    other.remove();
  });

  it('leaves focus alone when no button asks for it', () => {
    const { getByRole } = render(
      <Alert data={{ buttons: [{ isDismiss: true, label: 'Cancel' }, stopButton], message: 'Review' }} />,
    );
    const other = document.createElement('button');

    document.body.appendChild(other);
    other.focus();
    act(() => mockAfterOpenChange?.(true));
    expect(other).toHaveFocus();
    expect(getByRole('button', { name: 'Cancel' })).not.toHaveFocus();
    other.remove();
  });
});
