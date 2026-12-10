import React from 'react';

import { fireEvent, render } from '@testing-library/react';

const mockBrowserOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({ open: (...args: any[]) => mockBrowserOpen(...args) }));

import StickyFooter from './StickyFooter';

const user = { email: 'user@example.com', info: { credit: 1.2 } } as any;

describe('StickyFooter', () => {
  beforeEach(() => jest.clearAllMocks());

  it('asks to sign in while signed out, without cost or balance', () => {
    const onGenerate = jest.fn();
    const onSignIn = jest.fn();
    const { getByRole, getByText, queryByText } = render(
      <StickyFooter
        buyLink="https://buy"
        isDisabled={false}
        maxImages={1}
        onGenerate={onGenerate}
        onSignIn={onSignIn}
        user={null}
      />,
    );

    expect(getByRole('button', { name: 'Sign in to generate' })).toBeInTheDocument();
    expect(getByText('Sign up for a FLUX account and get free AI credits.')).toBeInTheDocument();
    expect(queryByText(/Credit required/)).not.toBeInTheDocument();
    expect(queryByText('0.06', { exact: false })).not.toBeInTheDocument();

    fireEvent.click(getByRole('button', { name: 'Sign in to generate' }));

    expect(onSignIn).toHaveBeenCalledTimes(1);
    expect(onGenerate).not.toHaveBeenCalled();
  });

  it('shows Generate and the cost while signed in', () => {
    const onGenerate = jest.fn();
    const onSignIn = jest.fn();
    const { getByRole, getByText, queryByText } = render(
      <StickyFooter
        buyLink="https://buy"
        isDisabled={false}
        maxImages={1}
        onGenerate={onGenerate}
        onSignIn={onSignIn}
        user={user}
      />,
    );

    expect(getByText('0.06', { exact: false })).toBeInTheDocument();
    expect(queryByText('Sign up for a FLUX account and get free AI credits.')).not.toBeInTheDocument();

    fireEvent.click(getByRole('button', { name: 'Generate' }));

    expect(onGenerate).toHaveBeenCalledTimes(1);
    expect(onSignIn).not.toHaveBeenCalled();
  });
});
