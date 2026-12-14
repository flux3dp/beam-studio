/**
 * new Alert Modal using antd Modal
 */
import type { ReactNode } from 'react';
import React, { use, useEffect, useId, useMemo, useRef, useState } from 'react';

import { CheckCircleFilled, CloseCircleFilled, ExclamationCircleFilled, InfoCircleFilled } from '@ant-design/icons';
import type { GlobalToken } from 'antd';
import { Button, Checkbox, Modal, theme } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import { promarkModels } from '@core/app/actions/beambox/constant';
import { showConnectionIssueGuide } from '@core/app/actions/dialog-controller';
import SupportCode from '@core/app/components/SupportCode';
import AlertConstants, { CONNECTION_ISSUE_ERROR_CODES } from '@core/app/constants/alert-constants';
import { AlertProgressContext } from '@core/app/contexts/AlertProgressContext';
import AlertIcons from '@core/app/icons/alerts/AlertIcons';
import { extractSupportCode } from '@core/helpers/error/formatSupportMessage';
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

const renderSeverityIcon = (kind: MessageIcon | undefined, token: GlobalToken): ReactNode => {
  if (!kind) return null;

  const [Icon, color] = messageIconMap[kind];

  return <Icon aria-hidden className={styles.icon} style={{ color: token[color] }} />;
};

const renderMessage = (
  message: ReactNode,
  glyph: ReactNode,
  describedById?: string,
  severityLabel?: string,
  help?: ReactNode,
): ReactNode => {
  if (!message && !help) return null;

  // antd's Modal has no prop for aria-describedby on its dialog element, so set it from here
  const describeDialog = describedById
    ? (el: HTMLDivElement | null) => el?.closest('[role="dialog"]')?.setAttribute('aria-describedby', describedById)
    : undefined;

  const messageClass = classNames(styles.message, { [styles['with-icon']]: !!glyph });

  return (
    <div
      className={classNames(styles['message-container'], { [styles['with-help']]: !!help })}
      id={describedById}
      ref={describeDialog}
    >
      {severityLabel && <span className={styles['visually-hidden']}>{severityLabel}</span>}
      {glyph}
      {message &&
        (typeof message === 'string' ? (
          <div className={messageClass} dangerouslySetInnerHTML={{ __html: message }} />
        ) : (
          <div className={messageClass}>{message}</div>
        ))}
      {help}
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
    compact = false,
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
    technicalDetail,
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
  const fromMessage = extractSupportCode(message);
  const fromCaption = extractSupportCode(caption);
  const code = fromMessage?.code ?? fromCaption?.code;
  const heading = fromCaption && fromCaption.code === code ? fromCaption.body : caption;
  const body = fromMessage?.body ?? message;
  const glyph = renderSeverityIcon(effectiveIcon, token);
  const hasHeading = !!code || (compact && !!heading);
  const describedById = isStackBelow600 || severityLabel || hasHeading ? messageId : undefined;
  const title = hasHeading ? (
    <h2 className={styles.heading}>
      <span className={styles.number}>
        {glyph}
        {code && <SupportCode code={code} title={sprintf(lang.error_code, code)} />}
      </span>
      {heading && <span className={styles.caption}>{heading}</span>}
    </h2>
  ) : (
    caption
  );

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

  // Indent the body rows so they line up with the message text, not with its icon
  const bodyRowClass = classNames({ [styles['with-icon-indent']]: !!message && !!effectiveIcon && !hasHeading });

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

  const getHelp = (): { link?: string; showConnectionGuide: boolean } => {
    if (links || !code) return { showConnectionGuide: false };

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

  const help = helpLink && (
    <Button className={styles.help} onClick={() => browser.open(helpLink)} size="small" type="link">
      {lang.learn_more}
      <AlertIcons.ExtLink className={styles.external} />
    </Button>
  );

  const support = technicalDetail ? (
    <div className={styles.support}>
      <code className={styles.detail} style={{ background: token.colorFillTertiary, color: token.colorTextSecondary }}>
        {technicalDetail}
      </code>
      {help}
    </div>
  ) : (
    help
  );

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
      className={classNames(styles.container, {
        [styles.compact]: compact,
        [styles['stack-below-600']]: isStackBelow600,
      })}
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
      title={title}
      width={width}
    >
      {renderIcon(iconUrl)}
      {renderMessage(body, hasHeading ? null : glyph, describedById, severityLabel, support)}
      {animation}
      {renderConnectionGuide()}
      {renderCustomLinks()}
      {!checkbox?.afterChildren && renderCheckbox()}
      {children}
      {checkbox?.afterChildren && renderCheckbox()}
    </Modal>
  );
};

export default Alert;
