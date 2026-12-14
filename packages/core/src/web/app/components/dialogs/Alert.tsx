/**
 * new Alert Modal using antd Modal
 */
import type { ReactNode } from 'react';
import React, { use, useEffect, useId, useMemo, useRef, useState } from 'react';

import { CheckCircleFilled, CloseCircleFilled, ExclamationCircleFilled, InfoCircleFilled } from '@ant-design/icons';
import type { GlobalToken } from 'antd';
import { Button, Checkbox, Modal, theme, Typography } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import { promarkModels } from '@core/app/actions/beambox/constant';
import { showConnectionIssueGuide } from '@core/app/actions/dialog-controller';
import AlertConstants, { CONNECTION_ISSUE_ERROR_CODES } from '@core/app/constants/alert-constants';
import { AlertProgressContext } from '@core/app/contexts/AlertProgressContext';
import AlertIcons from '@core/app/icons/alerts/AlertIcons';
import { getHelpCenterURL } from '@core/helpers/help-center';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';
import type { AlertButton, IAlert, MessageIcon } from '@core/interfaces/IAlert';

import styles from './Alert.module.scss';

const renderIcon = (url?: string): ReactNode => {
  if (!url) {
    return null;
  }

  return <img className={styles.illustration} src={url} />;
};

// The glyph is decoration: the caption (or the hidden severity word) says what it means
const messageIconMap = {
  error: [CloseCircleFilled, 'colorError'],
  info: [InfoCircleFilled, 'colorInfo'],
  notice: [ExclamationCircleFilled, 'colorWarning'],
  success: [CheckCircleFilled, 'colorSuccess'],
  warning: [ExclamationCircleFilled, 'colorWarning'],
} as const;

type SeverityIcon = 'error' | 'info' | 'warning';

/** The severity icon an Error, Warning or Notice alert gets when the caller chose none. */
const getAutoIcon = (type?: string): null | SeverityIcon =>
  match(type)
    .with(AlertConstants.SHOW_POPUP_ERROR, () => 'error' as const)
    .with(AlertConstants.SHOW_POPUP_WARNING, () => 'warning' as const)
    .with(AlertConstants.SHOW_POPUP_INFO, () => 'info' as const)
    .otherwise(() => null);

/**
 * A message that starts with one error code ("#805 Connection timed out") is shown without it; the
 * code goes to the row under the message. Code-only messages, messages listing several codes and
 * ReactNode messages are shown unchanged.
 */
const extractErrorCode = (message: ReactNode): null | { body: string; code: string } => {
  if (typeof message !== 'string') return null;

  const matched = message.match(/^#(\d{3})\s+(\S[\s\S]*)$/);

  if (!matched || (message.match(/#\d{3}/g) ?? []).length > 1) return null;

  return { body: matched[2], code: matched[1] };
};

const renderMessage = (
  message: ReactNode | string,
  token: GlobalToken,
  messageIcon?: MessageIcon,
  describedById?: string,
  severityLabel?: string,
): ReactNode => {
  if (!message) {
    return null;
  }

  // antd's Modal has no prop for aria-describedby on its dialog element, so set it from here
  const describeDialog = describedById
    ? (el: HTMLDivElement | null) => el?.closest('[role="dialog"]')?.setAttribute('aria-describedby', describedById)
    : undefined;

  let content = null;
  let glyph: ReactNode = null;

  if (messageIcon) {
    const [Icon, color] = messageIconMap[messageIcon];

    glyph = <Icon aria-hidden className={styles.icon} style={{ color: token[color] }} />;
  }

  if (typeof message === 'string') {
    content = (
      <div
        className={classNames(styles.message, { [styles['with-icon']]: !!messageIcon })}
        dangerouslySetInnerHTML={{ __html: message }}
      />
    );
  } else {
    content = <div className={classNames(styles.message, { [styles['with-icon']]: !!messageIcon })}>{message}</div>;
  }

  return (
    <div className={styles['message-container']} id={describedById} ref={describeDialog}>
      {severityLabel && <span className={styles['visually-hidden']}>{severityLabel}</span>}
      {glyph}
      {content}
    </div>
  );
};

interface Props {
  data: IAlert;
}

const Alert = ({
  data: {
    alwaysTriggerCheckboxCallbacks = true,
    animationSrcs,
    buttons,
    caption,
    checkbox,
    children,
    device,
    footerLayout,
    iconUrl,
    key,
    keyboard = true,
    links,
    message,
    messageIcon,
    onClose,
    reverse = false,
    type,
    width = undefined,
  },
}: Props): React.JSX.Element => {
  const i18n = useI18n();
  const lang = i18n.alert;
  const { token } = theme.useToken();
  const { popByKey, popFromStack } = use(AlertProgressContext);
  // Close this alert, not whatever is last in the stack: a hidden progress opened later stays there
  const closeSelf = (): void => (key !== undefined && popByKey ? popByKey(key) : popFromStack());
  const [checkboxChecked, setCheckboxChecked] = useState(false);
  const messageId = useId();
  const isStackBelow600 = footerLayout === 'stack-below-600';
  const autoFocusButtonRef = useRef<HTMLButtonElement>(null);
  // An explicit icon wins; a picture or animation of the caller's own replaces the automatic one
  const autoIcon = messageIcon || iconUrl || animationSrcs?.length ? null : getAutoIcon(type);
  const effectiveIcon = messageIcon ?? autoIcon ?? undefined;
  // Announce the severity once: a default caption ("Error") already says it
  const severityLabel = autoIcon && caption !== lang[autoIcon] ? lang[autoIcon] : undefined;
  const describedById = isStackBelow600 || severityLabel ? messageId : undefined;

  // After the Modal has opened (and moved focus into itself), put focus on the autoFocus button;
  // the plain autoFocus attribute fires before the portal is attached
  useEffect(() => {
    autoFocusButtonRef.current?.focus();
  }, []);

  // Again once the opening animation has ended. A dialog that opened just before this one (the
  // "Preparing job…" progress under a prompt from Go) takes focus when its own animation ends, and
  // this Modal then answers by focusing its frame, which left Enter doing nothing on the prompt
  const handleAfterOpenChange = (opened: boolean) => {
    if (opened) autoFocusButtonRef.current?.focus();
  };

  const renderCheckbox = (): ReactNode => {
    if (!checkbox) {
      return null;
    }

    const { text } = checkbox;

    return (
      <div className={classNames(styles.checkbox, !checkbox.afterChildren && bodyRowClass)}>
        <Checkbox onClick={() => setCheckboxChecked(!checkboxChecked)}>{text}</Checkbox>
      </div>
    );
  };

  const extracted = extractErrorCode(message);
  // Indent the body rows so they line up with the message text, not with its icon
  const bodyRowClass = classNames({ [styles['with-icon-indent']]: !!message && !!effectiveIcon });

  const renderCustomLinks = (): ReactNode => {
    if (!links) {
      return null;
    }

    return (
      <div className={classNames(styles.links, bodyRowClass)}>
        {links.map((link) => (
          <Button className={styles.link} key={link.url} onClick={() => browser.open(link.url)} type="link">
            {link.text}
            <AlertIcons.ExtLink className={styles.icon} />
          </Button>
        ))}
      </div>
    );
  };

  // Article and guide lookup still read the original message, code prefix included
  const getHelp = (): { link?: string; showConnectionGuide: boolean } => {
    if (links || typeof message !== 'string') {
      return { showConnectionGuide: false };
    }

    const errorCode = message.match('^#[0-9]*');

    if (!errorCode) {
      return { showConnectionGuide: false };
    }

    const code = Number(errorCode[0].replace('#', ''));
    const link = getHelpCenterURL(code, { keyRef: ['current_device'] });
    // Promark (fpm1) connects over USB, so the Wi-Fi/IP connection guide is irrelevant.
    const isPromark = !!device && promarkModels.has(device.model);

    return { link, showConnectionGuide: CONNECTION_ISSUE_ERROR_CODES.has(code) && !isPromark };
  };

  const { link: helpLink, showConnectionGuide } = getHelp();

  const renderConnectionGuide = (): ReactNode => {
    if (!showConnectionGuide) {
      return null;
    }

    return (
      <div className={classNames(styles['guide-row'], bodyRowClass)}>
        <Button
          className={styles['guide-button']}
          onClick={() => {
            showConnectionIssueGuide();
            closeSelf();
          }}
        >
          {i18n.connection_issue_guide.alert_link}
        </Button>
      </div>
    );
  };

  const renderCodeRow = (): ReactNode => {
    if (!extracted && !helpLink) {
      return null;
    }

    return (
      <div className={classNames(styles['code-row'], bodyRowClass)}>
        {extracted && (
          <Typography.Text className={styles['error-code']} type="secondary">
            {sprintf(lang.error_code, extracted.code)}
          </Typography.Text>
        )}
        {helpLink && (
          <Button className={styles.link} onClick={() => browser.open(helpLink)} type="link">
            {lang.learn_more}
          </Button>
        )}
      </div>
    );
  };

  const animation = useMemo<ReactNode>(() => {
    if (!animationSrcs) return null;

    return (
      <video autoPlay className={styles.video} loop muted>
        {animationSrcs.map(({ src, type }) => (
          <source key={src} src={src} type={type} />
        ))}
      </video>
    );
  }, [animationSrcs]);

  if (reverse) {
    buttons = buttons?.toReversed();
  }

  const leftButtons: ReactNode[] = [];
  const rightButtons: ReactNode[] = [];

  const getButtonType = ({ className, type }: AlertButton): 'default' | 'primary' =>
    type ?? (className?.includes('primary') ? 'primary' : 'default');

  const handleButtonClick = (button: AlertButton, idx: number): void => {
    const { onClick } = button;

    closeSelf();

    if (checkbox && checkboxChecked) {
      const { callbacks } = checkbox;

      if (typeof callbacks === 'function') {
        if (getButtonType(button) === 'primary' || alwaysTriggerCheckboxCallbacks) {
          callbacks(); // Only run for primary button
        }

        // Execute the button's onClick callback after checkbox's callback if provided
        onClick?.();
      } else if (callbacks.length > idx) {
        callbacks[idx]?.();
      } else {
        onClick?.();
      }
    } else {
      onClick?.();
    }
  };

  buttons?.forEach((button, idx) => {
    const { autoFocus, icon, isLeft, label } = button;

    (isLeft ? leftButtons : rightButtons).push(
      <Button
        icon={icon}
        key={label}
        onClick={() => handleButtonClick(button, idx)}
        ref={autoFocus ? autoFocusButtonRef : undefined}
        type={getButtonType(button)}
      >
        {label}
      </Button>,
    );
  });

  // Esc is the only way to reach this (no close icon, mask not closable). A caller's own onClose
  // decides what it means; otherwise it is a click on the dismiss button, checkbox included, so a
  // flow awaiting the answer still settles. Alerts with neither just close, as they always have.
  const handleEscape = (): void => {
    const dismissIndex = onClose ? -1 : (buttons?.findIndex(({ isDismiss }) => isDismiss) ?? -1);

    if (dismissIndex >= 0) {
      handleButtonClick(buttons![dismissIndex], dismissIndex);

      return;
    }

    closeSelf();
    onClose?.();
  };

  return (
    <Modal
      afterOpenChange={handleAfterOpenChange}
      centered
      className={classNames(styles.container, { [styles['stack-below-600']]: isStackBelow600 })}
      closable={false}
      footer={
        <div className={classNames(styles.footer, { [styles['footer-stack-below-600']]: isStackBelow600 })}>
          <div className={styles.left}>{leftButtons}</div>
          <div className={styles.right}>{rightButtons}</div>
        </div>
      }
      keyboard={keyboard}
      maskClosable={false}
      onCancel={handleEscape}
      open
      title={caption}
      width={width}
    >
      {renderIcon(iconUrl)}
      {renderMessage(extracted ? extracted.body : message, token, effectiveIcon, describedById, severityLabel)}
      {animation}
      {renderConnectionGuide()}
      {renderCodeRow()}
      {renderCustomLinks()}
      {!checkbox?.afterChildren && renderCheckbox()}
      {children}
      {checkbox?.afterChildren && renderCheckbox()}
    </Modal>
  );
};

export default Alert;
