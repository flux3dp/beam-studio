import React from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

const mockBrowserOpen = jest.fn();
const mockGetInfo = jest.fn();
const mockIsWeb = jest.fn();

jest.mock('@core/implementations/browser', () => ({ open: (...args: any[]) => mockBrowserOpen(...args) }));
jest.mock('@core/helpers/api/flux-id', () => ({ getInfo: (...args: any[]) => mockGetInfo(...args) }));
jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

import StickyFooter from './StickyFooter';

const user = { email: 'user@example.com', info: { credit: 1.2 } } as any;

const renderFooter = (props: Partial<React.ComponentProps<typeof StickyFooter>> = {}) => {
  const onGenerate = jest.fn();
  const onSignIn = jest.fn();
  const result = render(
    <StickyFooter
      buyLink="https://buy"
      isDisabled={false}
      maxImages={1}
      onGenerate={onGenerate}
      onSignIn={onSignIn}
      user={user}
      {...props}
    />,
  );

  return { ...result, onGenerate, onSignIn };
};

describe('StickyFooter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsWeb.mockReturnValue(false);
    mockGetInfo.mockResolvedValue({ status: 'ok' });
  });

  it('asks to sign in while signed out, without cost or balance', () => {
    const { getByRole, getByText, onGenerate, onSignIn, queryByText } = renderFooter({ user: null });

    expect(getByText('Sign up for a FLUX account and get free AI credits.')).toBeInTheDocument();
    expect(queryByText('AI credits required', { exact: false })).not.toBeInTheDocument();
    expect(queryByText('AI Credit Balance')).not.toBeInTheDocument();

    fireEvent.click(getByRole('button', { name: 'Sign in to generate' }));

    expect(onSignIn).toHaveBeenCalledTimes(1);
    expect(onGenerate).not.toHaveBeenCalled();
    expect(mockGetInfo).not.toHaveBeenCalled();
  });

  it('shows Generate, the labelled cost and the labelled balance while signed in', () => {
    const { getByRole, getByText, onGenerate, onSignIn, queryByText } = renderFooter();

    expect(getByText('AI credits required', { exact: false })).toBeInTheDocument();
    expect(getByText('0.06')).toBeInTheDocument();
    expect(getByRole('link', { name: 'AI Credit Balance 1.2' })).toBeInTheDocument();
    expect(queryByText('Sign up for a FLUX account and get free AI credits.')).not.toBeInTheDocument();
    expect(mockGetInfo).not.toHaveBeenCalled();

    fireEvent.click(getByRole('button', { name: 'Generate' }));

    expect(onGenerate).toHaveBeenCalledTimes(1);
    expect(onSignIn).not.toHaveBeenCalled();
  });

  it('updates the cost with the image count', () => {
    const { getByText, rerender } = renderFooter();

    expect(getByText('0.06')).toBeInTheDocument();

    rerender(
      <StickyFooter
        buyLink="https://buy"
        isDisabled={false}
        maxImages={4}
        onGenerate={jest.fn()}
        onSignIn={jest.fn()}
        user={user}
      />,
    );

    expect(getByText('0.24')).toBeInTheDocument();
  });

  it('shows a genuine zero balance', () => {
    const { getByRole } = renderFooter({ user: { email: 'a@b.c', info: { credit: 0 } } as any });

    expect(getByRole('link', { name: 'AI Credit Balance 0' })).toBeInTheDocument();
    expect(getByRole('button', { name: 'Generate' })).not.toBeDisabled();
  });

  it('shows a dash, disables Generate and loads the balance once while it is pending', async () => {
    const { getByRole } = renderFooter({ user: { email: 'a@b.c', info: {} } as any });

    const link = getByRole('link', { name: 'AI Credit Balance –' });

    expect(link).toHaveAttribute('aria-busy', 'true');
    expect(getByRole('button', { name: 'Generate' })).toBeDisabled();
    await waitFor(() => expect(mockGetInfo).toHaveBeenCalledTimes(1));
    expect(mockGetInfo).toHaveBeenCalledWith({ silent: true });
  });

  it('offers Retry when the balance cannot load, which refreshes only the account info', async () => {
    mockGetInfo.mockResolvedValue(null);

    const { findByRole, getByRole, getByText, onGenerate } = renderFooter({ user: { email: 'a@b.c' } as any });

    expect(await findByRole('status')).toHaveTextContent("Couldn't load your AI credit balance.");
    expect(getByRole('button', { name: 'Generate' })).toBeDisabled();

    await act(async () => {
      fireEvent.click(getByText('Retry'));
    });

    expect(mockGetInfo).toHaveBeenCalledTimes(2);
    expect(onGenerate).not.toHaveBeenCalled();
  });

  it('treats an error status as unavailable', async () => {
    mockGetInfo.mockResolvedValue({ info: 'ERR', message: null, status: 'error' });

    const { findByRole } = renderFooter({ user: { email: 'a@b.c', info: {} } as any });

    expect(await findByRole('status')).toHaveTextContent("Couldn't load your AI credit balance.");
  });

  it('describes the balance link as opening the browser on desktop and opens it once on click', () => {
    const { getByRole } = renderFooter();
    const link = getByRole('link', { name: 'AI Credit Balance 1.2' });

    expect(link).toHaveAccessibleDescription('Credit purchase page (opens in browser)');

    fireEvent.click(link);

    expect(mockBrowserOpen).toHaveBeenCalledTimes(1);
    expect(mockBrowserOpen).toHaveBeenCalledWith('https://buy');
  });

  it('describes the balance link as opening a new tab on web', () => {
    mockIsWeb.mockReturnValue(true);

    const { getByRole } = renderFooter();

    expect(getByRole('link', { name: 'AI Credit Balance 1.2' })).toHaveAccessibleDescription(
      'Credit purchase page (opens in a new tab)',
    );
  });
});
