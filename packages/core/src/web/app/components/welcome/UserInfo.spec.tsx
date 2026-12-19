import React from 'react';
import { fireEvent, render } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';

const mockShowLoginDialog = jest.fn();
const mockShowFluxCreditDialog = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showFluxCreditDialog: mockShowFluxCreditDialog,
  showLoginDialog: mockShowLoginDialog,
}));

const mockSignOut = jest.fn();

jest.mock('@core/helpers/api/flux-id', () => ({
  signOut: mockSignOut,
}));

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({
  open: mockOpen,
}));

const mockUser = {
  email: 'mock-email',
  info: { avatar: 'mock-avatar', nickname: 'mock-nickname' },
};

import UserInfo from './UserInfo';

describe('test UserInfo', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useScreenStore.setState({ isMobile: false });
  });

  it('should render correctly', () => {
    const { container, getByText } = render(<UserInfo user={mockUser} />);

    expect(container).toMatchSnapshot();

    fireEvent.click(getByText('Member Center'));
    expect(mockOpen).toHaveBeenCalledWith('https://member.flux3dp.com/en-US/machine-register');

    fireEvent.click(getByText('mock-nickname'));
    expect(mockShowFluxCreditDialog).toHaveBeenCalled();
  });

  it('should render correctly in mobile', () => {
    useScreenStore.setState({ isMobile: true });

    const { container } = render(<UserInfo user={mockUser} />);

    expect(container).toMatchSnapshot();
  });

  it('keeps the full name and email available when desktop profile text is shortened', () => {
    const email = 'alexandria.longaccountname+designteam@example.org';
    const nickname = 'Alexandria Montgomery-Lindström';
    const { getByRole, getByText } = render(<UserInfo user={{ email, info: { nickname } }} />);

    expect(getByRole('button', { name: `My Account, ${nickname}, ${email}` })).toBeInTheDocument();
    expect(getByText(nickname)).toHaveAttribute('title', nickname);
    expect(getByText(email)).toHaveAttribute('title', email);
  });

  it('should render correctly when not login', () => {
    const { container, getByText } = render(<UserInfo user={null} />);

    expect(container).toMatchSnapshot();

    fireEvent.click(getByText('Sign In or Sign Up'));
    expect(mockShowLoginDialog).toHaveBeenCalled();
  });

  it.each([
    [12.5, '12.5 AI Credits'],
    [0, '0 AI Credits'],
  ])('should show an AI credit balance of %s', (credit, text) => {
    const { getByRole, getByText } = render(<UserInfo user={{ ...mockUser, info: { ...mockUser.info, credit } }} />);

    const tag = getByText(text);
    const button = getByRole('button', { name: `My Account, mock-nickname, mock-email, ${text}` });

    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    fireEvent.click(tag);
    expect(mockShowFluxCreditDialog).toHaveBeenCalledTimes(1);
  });

  it('should not show a balance without a credit field', () => {
    const { getByRole, queryByText } = render(<UserInfo user={mockUser} />);

    expect(queryByText(/AI Credits/)).toBeNull();
    expect(getByRole('button', { name: 'My Account, mock-nickname, mock-email' })).toBeInTheDocument();
  });
});
