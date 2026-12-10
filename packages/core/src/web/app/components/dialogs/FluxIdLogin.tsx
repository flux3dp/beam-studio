import React, { useEffect, useRef, useState } from 'react';

import type { InputRef } from 'antd';
import { Button, Divider, Form, Input, Space } from 'antd';
import classNames from 'classnames';

import alert from '@core/app/actions/alert-caller';
import dialogCaller from '@core/app/actions/dialog-caller';
import { useIsMobile } from '@core/app/stores/screenStore';
import {
  externalLinkFBSignIn,
  externalLinkGoogleSignIn,
  fluxIDEvents,
  signIn,
  signOut,
} from '@core/helpers/api/flux-id';
import isFluxPlusActive from '@core/helpers/is-flux-plus-active';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';
import storage from '@core/implementations/storage';

import styles from './FluxIdLogin.module.scss';
import FluxPlusModal from './FluxPlusModal';

const contextId = 'flux-id-login-context';
const benefitsId = 'flux-id-login-benefits';

interface Props {
  /** What needs the account (e.g. an AI tool); shown under the title and read as the dialog's description */
  context?: string;
  onClose: () => void;
  silent: boolean;
}

const FluxIdLogin = ({ context, onClose, silent }: Props): React.JSX.Element => {
  const {
    flux_id_login: lang,
    topbar: { menu: tMenu },
  } = useI18n();

  const emailInput = useRef<InputRef>(null);
  const passwordInput = useRef<InputRef>(null);
  const [isRememberMeChecked, setIsRememberMeChecked] = useState(!!storage.get('keep-flux-id-login'));
  const isMobile = useIsMobile();

  useEffect(() => {
    fluxIDEvents.on('DISMISS_FLUX_LOGIN', onClose);

    return () => {
      fluxIDEvents.off('DISMISS_FLUX_LOGIN', onClose);
    };
  }, [onClose]);

  // antd's Modal has no prop for aria-describedby on its dialog element, so set it from here
  const describeDialog = (el: HTMLParagraphElement | null) =>
    el?.closest('[role="dialog"]')?.setAttribute('aria-describedby', `${contextId} ${benefitsId}`);

  const renderOAuthContent = () => (
    <div className={styles.oauth}>
      <button className={classNames(styles.button, styles.facebook)} onClick={externalLinkFBSignIn} type="button">
        {lang.continue_with_facebook}
      </button>
      <button className={classNames(styles.button, styles.google)} onClick={externalLinkGoogleSignIn} type="button">
        {lang.continue_with_google}
      </button>
    </div>
  );

  const handleLogin = async () => {
    const email = emailInput.current.input.value;
    const password = passwordInput.current.input.value;

    await signOut();

    const res = await signIn({
      email,
      expires_session: !isRememberMeChecked,
      password,
    });

    if (res.error) {
      return;
    }

    if (res.status === 'error') {
      if (res.info === 'USER_NOT_FOUND') {
        alert.popUpError({ message: lang.incorrect });
      } else if (res.info === 'NOT_VERIFIED') {
        alert.popUpError({ message: lang.not_verified });
      } else {
        alert.popUpError({ message: res.message });
      }

      return;
    }

    if (res.status === 'ok') {
      console.log('Log in succeeded', res);
      storage.set('keep-flux-id-login', isRememberMeChecked);
      onClose();

      if (!silent) {
        dialogCaller.showFluxCreditDialog('signed-in');
      }
    }
  };

  return (
    <FluxPlusModal className={styles['flux-login']} hideMobileBanner onClose={onClose}>
      <>
        <h2 className={styles.title}>{tMenu.login_or_register}</h2>
        {context && (
          <p className={classNames(styles.benefits, styles.context)} id={contextId} ref={describeDialog}>
            {context}
          </p>
        )}
        <p className={styles.benefits} id={context ? benefitsId : undefined}>
          {lang.benefits}
        </p>
        {renderOAuthContent()}
        <Divider>{lang.or}</Divider>
        <Form className={styles['login-inputs']}>
          <Form.Item name="email-input">
            <Input
              aria-label={lang.email}
              autoComplete="username"
              inputMode="email"
              onKeyDown={(e: React.KeyboardEvent) => e.stopPropagation()}
              placeholder={lang.email}
              ref={emailInput}
            />
          </Form.Item>
          <Form.Item name="password-input">
            <Input.Password
              aria-label={lang.password}
              autoComplete="current-password"
              onKeyDown={(e: React.KeyboardEvent) => e.stopPropagation()}
              onPressEnter={handleLogin}
              placeholder={lang.password}
              ref={passwordInput}
            />
          </Form.Item>
          <div className={styles.options}>
            <label className={styles['remember-me']}>
              <input
                checked={isRememberMeChecked}
                onChange={(e) => setIsRememberMeChecked(e.currentTarget.checked)}
                type="checkbox"
              />
              <span>{lang.remember_me}</span>
            </label>
            <button
              className={styles['forget-password']}
              onClick={() => browser.open(lang.lost_password_url)}
              type="button"
            >
              {lang.forget_password}
            </button>
          </div>
        </Form>
        <Space className={styles.footer} direction="vertical">
          {/* antd puts a space between two CJK characters ("登 入"); the buttons around it have more than two */}
          <Button autoInsertSpace={false} block onClick={handleLogin} type="primary">
            {lang.login}
          </Button>
          <Button block onClick={() => browser.open(lang.signup_url)} type="default">
            {lang.register}
          </Button>
          <Button block onClick={() => onClose()} type="text">
            {lang.sign_in_later}
          </Button>
          {isFluxPlusActive && isMobile && (
            <div className={styles.text}>
              <button onClick={() => browser.open(lang.flux_plus.website_url)} type="button">
                {lang.flux_plus.explore_plans}
              </button>
            </div>
          )}
        </Space>
      </>
    </FluxPlusModal>
  );
};

export default FluxIdLogin;
