import React, { useEffect, useId, useRef } from 'react';

import { QuestionCircleOutlined } from '@ant-design/icons';
import { Button, Popover } from 'antd';
import { sprintf } from 'sprintf-js';

import AlertIcons from '@core/app/icons/alerts/AlertIcons';
import { useIsMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import styles from './SettingHelp.module.scss';
import { useSettingHelpStore } from './useSettingHelpStore';

// Grace period to move the pointer from the button into the popover across the gap between them
const HOVER_CLOSE_DELAY = 150;

interface SettingHelpProps {
  /** Opt-in accessible name of the button; defaults to "Help for <label>" */
  ariaLabel?: string;
  /** An optional visible label beside the help button, sharing its hover area. */
  children?: React.ReactNode;
  illustration?: React.ReactNode;
  /**
   * Opt-in: render the popover in document.body instead of inside the row, for rows inside a
   * scrolling panel narrower than the popover (which would clip it). Only for help without a url.
   */
  inBody?: boolean;
  label: string;
  tooltip?: string;
  url?: string;
}

const SettingHelp = ({
  ariaLabel,
  children,
  illustration,
  inBody = false,
  label,
  tooltip,
  url,
}: SettingHelpProps): null | React.JSX.Element => {
  const lang = useI18n();
  const isMobile = useIsMobile();
  const reactId = useId();
  const helpId = `setting-help-${reactId.replace(/:/g, '')}`;
  const popoverId = `${helpId}-popover`;
  const textId = `${helpId}-text`;
  const externalId = `${helpId}-external`;
  const isOpen = useSettingHelpStore((state) => state.openId === helpId);
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<null | ReturnType<typeof setTimeout>>(null);
  // after Escape, the same hover or focus does not open it again until the pointer leaves or focus moves
  const suppressed = useRef(false);

  const clearCloseTimer = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const close = () => {
    clearCloseTimer();

    if (useSettingHelpStore.getState().openId === helpId) {
      useSettingHelpStore.setState({ openId: null, pinned: false });
    }
  };

  const reveal = () => {
    clearCloseTimer();

    if (suppressed.current || useSettingHelpStore.getState().openId === helpId) return;

    useSettingHelpStore.setState({ openId: helpId, pinned: false });
  };

  const toggle = () => {
    clearCloseTimer();
    suppressed.current = false;

    const { openId, pinned } = useSettingHelpStore.getState();

    if (openId === helpId && pinned) {
      useSettingHelpStore.setState({ openId: null, pinned: false });
    } else {
      useSettingHelpStore.setState({ openId: helpId, pinned: true });
    }
  };

  // outside click or tap closes it
  useEffect(() => {
    if (!isOpen) return undefined;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;

      // with inBody the popover is outside the wrapper
      if (!wrapperRef.current?.contains(target) && !document.getElementById(popoverId)?.contains(target)) close();
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [isOpen]);

  // Escape closes only the help, wherever focus is: Preferences must not get it (it would close and
  // discard the draft), so it is taken on the way down, before the modal's own handler
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;

      e.stopPropagation();
      e.preventDefault();
      suppressed.current = true;

      const hadFocus = wrapperRef.current?.contains(document.activeElement);

      close();

      if (hadFocus) buttonRef.current?.focus();
    };

    document.addEventListener('keydown', handleKeyDown, true);

    return () => document.removeEventListener('keydown', handleKeyDown, true);
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [isOpen]);

  // a row that goes away takes its open help with it
  // eslint-disable-next-line hooks/exhaustive-deps
  useEffect(() => () => close(), []);

  if (!tooltip && !url) return null;

  const handleBlur = (e: React.FocusEvent) => {
    if (wrapperRef.current?.contains(e.relatedTarget as Node)) return;

    suppressed.current = false;
    close();
  };

  const handleMouseLeave = () => {
    suppressed.current = false;

    if (useSettingHelpStore.getState().pinned) return;

    clearCloseTimer();
    closeTimer.current = setTimeout(close, HOVER_CLOSE_DELAY);
  };

  const content = (
    <div className={styles.content} id={popoverId}>
      {illustration && (
        <>
          <strong className={styles.heading}>{label}</strong>
          <div className={styles.illustration}>{illustration}</div>
        </>
      )}
      {tooltip && <div className={styles.text}>{tooltip}</div>}
      {url && (
        <Button aria-describedby={externalId} className={styles.link} onClick={() => browser.open(url)} type="link">
          {lang.welcome_page.help_center.visit_help_center}
          <span aria-hidden className={styles['link-icon']}>
            <AlertIcons.ExtLink />
          </span>
        </Button>
      )}
    </div>
  );

  const button = (
    <Button
      aria-controls={isOpen ? popoverId : undefined}
      aria-describedby={tooltip ? textId : undefined}
      aria-expanded={isOpen}
      aria-label={ariaLabel ?? sprintf(lang.settings.help_for, { setting: label })}
      className={isMobile ? styles['button-mobile'] : styles.button}
      icon={<QuestionCircleOutlined className={styles.icon} />}
      onClick={toggle}
      onFocus={reveal}
      onMouseEnter={reveal}
      ref={buttonRef}
      type="text"
    />
  );

  return (
    <span
      className={children ? styles.guided : styles.wrapper}
      onBlur={handleBlur}
      onMouseEnter={children ? reveal : clearCloseTimer}
      onMouseLeave={handleMouseLeave}
      ref={wrapperRef}
    >
      <Popover
        arrow={false}
        autoAdjustOverflow
        content={content}
        // inside the row, so Tab goes help button -> link -> setting control
        getPopupContainer={inBody ? undefined : () => wrapperRef.current ?? document.body}
        open={isOpen}
        overlayStyle={{ maxWidth: 'min(320px, calc(100vw - 32px))' }}
        placement={illustration && !isMobile ? 'left' : 'bottom'}
        trigger={[]}
      >
        {children ? (
          // Anchor the popover to the entire title so it cannot cover the label on its left.
          <span className={styles.trigger}>
            {children}
            {button}
          </span>
        ) : (
          button
        )}
      </Popover>
      {tooltip && (
        <span className={styles['visually-hidden']} id={textId}>
          {tooltip}
        </span>
      )}
      {url && (
        <span className={styles['visually-hidden']} id={externalId}>
          {lang.settings.help_opens_externally}
        </span>
      )}
    </span>
  );
};

export default SettingHelp;
