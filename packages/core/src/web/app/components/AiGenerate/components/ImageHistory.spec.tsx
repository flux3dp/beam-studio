import React from 'react';

import { fireEvent, render } from '@testing-library/react';

const mockShowLoginDialog = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showLoginDialog: (...args: any[]) => mockShowLoginDialog(...args),
}));
jest.mock('@core/helpers/api/ai-image', () => ({ getAiImageHistory: jest.fn() }));
jest.mock('@core/app/stores/screenStore', () => ({ isMobile: () => false }));
jest.mock('./HistoryCard', () => () => <div>history-card</div>);

import { useAiGenerateStore } from '../useAiGenerateStore';

import ImageHistory from './ImageHistory';

describe('ImageHistory', () => {
  it('asks to sign in instead of showing an error while signed out', () => {
    useAiGenerateStore.setState({ historyError: 'Request failed with status code 403', user: null });

    const { getByText, queryByText } = render(<ImageHistory />);

    expect(getByText('Sign in to see your last 10 generations.')).toBeInTheDocument();
    expect(queryByText('Request failed with status code 403')).not.toBeInTheDocument();
  });

  it('offers a Sign In button that opens the silent sign-in dialog while signed out', () => {
    useAiGenerateStore.setState({ historyError: null, user: null });

    const { getByRole } = render(<ImageHistory />);

    fireEvent.click(getByRole('button', { name: 'Sign In' }));

    expect(mockShowLoginDialog).toHaveBeenCalledWith(expect.any(Function), true);
  });

  it('shows the history when signed in', () => {
    useAiGenerateStore.setState({
      historyError: null,
      historyItems: [{ uuid: '1' } as any],
      historyLoading: false,
      user: { email: 'user@example.com' } as any,
    });

    const { getByText } = render(<ImageHistory />);

    expect(getByText('history-card')).toBeInTheDocument();
  });
});
