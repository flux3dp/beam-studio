import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';

const mockUser = {
  email: 'test123@gmail.com',
  info: {
    credit: 29.5,
    subscription: { credit: 4.0, is_valid: true },
  },
};

const open = jest.fn();
const mockIsWeb = jest.fn();

jest.mock('@core/implementations/browser', () => ({
  open: (...args) => open(...args),
}));

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

jest.mock('./FluxPlusModal', () => 'mock-FluxPlusModal');

const getCurrentUser = jest.fn();
const signOut = jest.fn();

jest.mock('@core/helpers/api/flux-id', () => ({
  getCurrentUser: () => getCurrentUser(),
  signOut: (...args) => signOut(...args),
}));

jest.mock('@core/helpers/is-flux-plus-active', () => true);

const onClose = jest.fn();

import FluxCredit from './FluxCredit';

describe('test FluxCredit', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsWeb.mockReturnValue(false);
  });

  test('should render correctly', () => {
    getCurrentUser.mockReturnValue(mockUser);

    const { container, getByText } = render(<FluxCredit onClose={onClose} />);

    expect(container).toMatchSnapshot();

    fireEvent.click(getByText('Go to Member Center'));
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith('https://member.flux3dp.com/en-US/subscription');

    fireEvent.click(getByText('Sign Out'));
    expect(signOut).toHaveBeenCalledTimes(1);
    waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  test('should render correctly on mobile', () => {
    getCurrentUser.mockReturnValue(mockUser);
    useScreenStore.setState({ isMobile: true });

    const { container } = render(<FluxCredit onClose={onClose} reason="signed-in" />);

    expect(container.querySelector('.content img')).not.toBeInTheDocument();
    useScreenStore.setState({ isMobile: false });
  });

  test('should render correctly without user detail', () => {
    getCurrentUser.mockReturnValue({ email: 'test123@gmail.com' });

    const { container } = render(<FluxCredit onClose={onClose} />);

    expect(container).toMatchSnapshot();
  });

  test('shows My Account without the thank-you line or image by default, and focuses the heading', () => {
    getCurrentUser.mockReturnValue(mockUser);

    const { container, getByRole, queryByText } = render(<FluxCredit onClose={onClose} />);
    const heading = getByRole('heading', { name: 'My Account' });

    expect(heading).toHaveFocus();
    expect(queryByText('Signed In')).not.toBeInTheDocument();
    expect(queryByText('Thanks for being a valued member!')).not.toBeInTheDocument();
    expect(container.querySelector('img')).not.toBeInTheDocument();
  });

  test('shows Signed In with the thank-you line and a decorative image right after signing in', () => {
    getCurrentUser.mockReturnValue(mockUser);

    const { container, getByRole, getByText } = render(<FluxCredit onClose={onClose} reason="signed-in" />);

    expect(getByRole('heading', { name: 'Signed In' })).toBeInTheDocument();
    expect(getByText('Thanks for being a valued member!')).toBeInTheDocument();
    expect(container.querySelector('img')).toHaveAttribute('alt', '');
  });

  test('shows only the AI row without a valid subscription', () => {
    getCurrentUser.mockReturnValue({ email: 'a@b.c', info: { credit: 3 } });

    const { getAllByRole, getByRole, queryByText } = render(<FluxCredit onClose={onClose} />);

    expect(getByRole('link', { name: 'AI credits 3' })).toBeInTheDocument();
    expect(getAllByRole('link')).toHaveLength(1);
    expect(queryByText('FLUX credits')).not.toBeInTheDocument();
  });

  test('lists the FLUX row first with a valid subscription, with translated labels', () => {
    getCurrentUser.mockReturnValue(mockUser);

    const { getAllByRole } = render(<FluxCredit onClose={onClose} />);
    const links = getAllByRole('link');

    expect(links.map((link) => link.textContent)).toEqual(['FLUX credits4', 'AI credits29.5']);
    expect(links[0]).toHaveAccessibleDescription('Credit purchase page (opens in browser)');
  });

  test('the help button does not open the browser; the link opens it once', () => {
    getCurrentUser.mockReturnValue(mockUser);

    const { getByRole } = render(<FluxCredit onClose={onClose} />);

    fireEvent.click(getByRole('button', { name: 'About AI credits' }));
    expect(open).not.toHaveBeenCalled();

    fireEvent.click(getByRole('link', { name: 'AI credits 29.5' }));
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith('https://member.flux3dp.com/en-US/credit');
  });

  test('describes the purchase page as a new tab on web', () => {
    mockIsWeb.mockReturnValue(true);
    getCurrentUser.mockReturnValue(mockUser);

    const { getByRole } = render(<FluxCredit onClose={onClose} />);

    expect(getByRole('link', { name: 'AI credits 29.5' })).toHaveAccessibleDescription(
      'Credit purchase page (opens in a new tab)',
    );
  });
});
