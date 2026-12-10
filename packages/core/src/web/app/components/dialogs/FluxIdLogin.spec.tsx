import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

import i18n from '@core/helpers/i18n';
import { useScreenStore } from '@core/app/stores/screenStore';

const get = jest.fn();
const set = jest.fn();

jest.mock('@core/implementations/storage', () => ({
  get: (...args) => get(...args),
  set: (...args) => set(...args),
}));

const popUpError = jest.fn();
const popUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args) => popUp(...args),
  popUpError: (...args) => popUpError(...args),
}));

const showFluxCreditDialog = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showFluxCreditDialog: (...args) => showFluxCreditDialog(...args),
}));

const open = jest.fn();

jest.mock('@core/implementations/browser', () => ({
  open: (...args) => open(...args),
}));

const externalLinkFBSignIn = jest.fn();
const externalLinkGoogleSignIn = jest.fn();
const mockFluxIdEventsOn = jest.fn();
const mockFluxIdEventsOff = jest.fn();
const signIn = jest.fn();
const signOut = jest.fn();

jest.mock('@core/helpers/api/flux-id', () => ({
  externalLinkFBSignIn: (...args) => externalLinkFBSignIn(...args),
  externalLinkGoogleSignIn: (...args) => externalLinkGoogleSignIn(...args),
  fluxIDEvents: {
    off: (...args) => mockFluxIdEventsOff(...args),
    on: (...args) => mockFluxIdEventsOn(...args),
  },
  signIn: (...args) => signIn(...args),
  signOut: (...args) => signOut(...args),
}));

jest.mock('./FluxPlusModal', () => 'mock-FluxPlusModal');

jest.mock('@core/helpers/is-flux-plus-active', () => true);

import FluxIdLogin from './FluxIdLogin';

describe('should render correctly', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('desktop version', async () => {
    get.mockReturnValue(false);

    const onClose = jest.fn();
    const { baseElement, getByText } = render(<FluxIdLogin onClose={onClose} silent={false} />);

    expect(baseElement).toMatchSnapshot();
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenNthCalledWith(1, 'keep-flux-id-login');

    fireEvent.click(baseElement.querySelector('button.facebook'));
    expect(externalLinkFBSignIn).toHaveBeenCalledTimes(1);

    fireEvent.click(baseElement.querySelector('button.google'));
    expect(externalLinkGoogleSignIn).toHaveBeenCalledTimes(1);

    fireEvent.click(baseElement.querySelector('.remember-me input'));
    expect(baseElement).toMatchSnapshot();

    fireEvent.click(baseElement.querySelector('button.forget-password'));
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenNthCalledWith(1, i18n.lang.flux_id_login.lost_password_url);

    fireEvent.click(getByText('Create Your FLUX Account'));
    expect(open).toHaveBeenCalledTimes(2);
    expect(open).toHaveBeenNthCalledWith(2, i18n.lang.flux_id_login.signup_url);

    fireEvent.click(getByText(i18n.lang.flux_id_login.sign_in_later));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('web version', () => {
    window.FLUX.version = 'web';

    const onClose = jest.fn();
    const { baseElement } = render(<FluxIdLogin onClose={onClose} silent={false} />);

    expect(baseElement).toMatchSnapshot();
  });

  test('mobile version', () => {
    const onClose = jest.fn();

    useScreenStore.setState({ isMobile: true });

    const { baseElement, getByText } = render(<FluxIdLogin onClose={onClose} silent={false} />);

    expect(baseElement).toMatchSnapshot();

    fireEvent.click(getByText('Explore FLUX+ Plans'));
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenNthCalledWith(1, i18n.lang.flux_id_login.flux_plus.website_url);
  });

  test('opens the account dialog as signed in after an ordinary sign-in', async () => {
    signIn.mockResolvedValue({ status: 'ok' });

    const onClose = jest.fn();
    const { getByLabelText, getByRole } = render(<FluxIdLogin onClose={onClose} silent={false} />);

    fireEvent.change(getByLabelText('Email'), { target: { value: 'a@b.c' } });
    fireEvent.change(getByLabelText('Password'), { target: { value: 'pw' } });
    fireEvent.click(getByRole('button', { name: 'Sign In' }));

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(showFluxCreditDialog).toHaveBeenCalledWith('signed-in');
  });

  test('does not open the account dialog after a silent sign-in', async () => {
    signIn.mockResolvedValue({ status: 'ok' });

    const onClose = jest.fn();
    const { getByLabelText, getByRole } = render(<FluxIdLogin onClose={onClose} silent />);

    fireEvent.change(getByLabelText('Email'), { target: { value: 'a@b.c' } });
    fireEvent.change(getByLabelText('Password'), { target: { value: 'pw' } });
    fireEvent.click(getByRole('button', { name: 'Sign In' }));

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(showFluxCreditDialog).not.toHaveBeenCalled();
  });

  describe('context line', () => {
    test('is shown between the title and the benefits line and describes the dialog', () => {
      const { container, getByText } = render(
        <div role="dialog">
          <FluxIdLogin context="Sign in to use AI Upscale." onClose={jest.fn()} silent={false} />
        </div>,
      );
      const contextLine = getByText('Sign in to use AI Upscale.');
      const benefits = getByText(i18n.lang.flux_id_login.benefits);

      expect(contextLine.previousElementSibling?.tagName).toBe('H2');
      expect(contextLine.nextElementSibling).toBe(benefits);
      expect(container.querySelector('[role="dialog"]')).toHaveAttribute(
        'aria-describedby',
        `${contextLine.id} ${benefits.id}`,
      );
      expect(contextLine).not.toHaveAttribute('tabindex');
    });

    test('is absent without a context, and the dialog keeps no description', () => {
      const { container, getByText } = render(
        <div role="dialog">
          <FluxIdLogin onClose={jest.fn()} silent={false} />
        </div>,
      );
      const benefits = getByText(i18n.lang.flux_id_login.benefits);

      expect(benefits.previousElementSibling?.tagName).toBe('H2');
      expect(benefits).not.toHaveAttribute('id');
      expect(container.querySelector('[role="dialog"]')).not.toHaveAttribute('aria-describedby');
    });
  });
});
