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
import DeviceConstants from '@core/app/constants/device-constants';
import { AlertProgressContext } from '@core/app/contexts/AlertProgressContext';
import AlertIcons from '@core/app/icons/alerts/AlertIcons';
import { extractSupportCode } from '@core/helpers/error/formatSupportMessage';
import { saveEvent, updateChecks } from '@core/helpers/error/recentErrors';
import { captureEvent, receiptRows, supportText } from '@core/helpers/error/supportEvent';
import { describeIssue } from '@core/helpers/error/supportMessages';
import { resolveKey } from '@core/helpers/help-center';
import { hasGuide } from '@core/helpers/troubleshooting/guides';
import type { GuideProgress } from '@core/helpers/troubleshooting/progress';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';
import type { AlertButton, IAlert, MessageIcon } from '@core/interfaces/IAlert';

import styles from './Alert.module.scss';
import { renderErrorArt } from './ErrorArt';
import { Copy, EmailPreview } from './RecentErrors/Copy';
import { Help } from './RecentErrors/Help';
import { IncidentHeader } from './RecentErrors/IncidentHeader';

const { PAUSED, PAUSED_FROM_RUNNING, PAUSED_FROM_STARTING } = DeviceConstants.status;
const pausedStates = new Set([PAUSED, PAUSED_FROM_RUNNING, PAUSED_FROM_STARTING]);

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

// Only highlight exact phrases from the localized advice. Keep the message used for
// issue identification, history and support copy unchanged.
function emphasize(text: string, phrases?: string[]): ReactNode {
  if (!phrases?.length) return text;

  const matches = phrases.map((phrase) => ({ index: text.indexOf(phrase), phrase })).sort((a, b) => a.index - b.index);
  const parts: ReactNode[] = [];
  let offset = 0;

  for (const { index, phrase } of matches) {
    if (index < offset || !phrase) continue;

    parts.push(text.slice(offset, index), <strong key={index}>{phrase}</strong>);
    offset = index + phrase.length;
  }

  return offset ? [...parts, text.slice(offset)] : text;
}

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
    cameraProgress,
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
    machineStatus,
    message,
    messageIcon,
    onClose,
    receiptKind,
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
  const [event, setEvent] = useState(() =>
    captureEvent({ cameraProgress, caption, device, machineStatus, message, receiptKind, technicalDetail }, i18n, () =>
      resolveKey(undefined, ['current_device']),
    ),
  );
  const saved = useRef<string | undefined>(undefined);
  const [fireChecked, setFireChecked] = useState(false);
  const t = i18n.recent_errors;
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    if (!event || saved.current) return;

    saved.current = saveEvent(event);
  }, [event]);

  const record = (number: number, progress?: GuideProgress) => {
    if (!event) return;

    const next = saved.current && updateChecks(saved.current, number, progress);

    if (next) {
      setEvent(next);
    } else {
      // Keep copy available inside the alert even when persistent storage fails.
      const checks = { ...event.checks };

      if (progress) checks[number] = progress;
      else delete checks[number];

      setEvent({ ...event, checks });
      setUnavailable(true);
    }
  };

  const fromMessage = extractSupportCode(message);
  const fromCaption = extractSupportCode(caption);
  const issue = event?.issues[0];
  const code = issue?.code;
  const art = issue && !iconUrl && !animationSrcs?.length ? renderErrorArt(issue, event?.model) : null;
  const headingId = `${messageId}-heading`;
  const description = issue && describeIssue(issue, i18n, event?.model);
  const known = !!description?.title && !!fromMessage;
  const timeout = issue?.key === 'connectionTimeout';
  const context = fromCaption && fromCaption.code === code ? fromCaption.body : caption;
  // Some languages have no sentence boundary between the timeout and Wi-Fi instructions.
  const heading = known ? (timeout && !description.body ? i18n.caption.connectionTimeout : description.title) : context;
  const showContext =
    known && context && ![heading, lang.error, lang.info, lang.instruction, lang.warning].includes(context);
  const severityLabel = autoIcon && heading !== lang[autoIcon] ? lang[autoIcon] : undefined;
  const receipt = event ? receiptRows(event, i18n) : [];
  const fire = event?.issues.some((item) => item.code === 912);
  const hardware = !!event && !!code && hasGuide(event.model, code) && !links;
  const needsFireCheck = !!fire && !fireChecked && hasGuide(event?.model, 912) && !links;
  const hasResume =
    event &&
    machineStatus !== undefined &&
    pausedStates.has(machineStatus) &&
    buttons?.some(({ isDismiss, label, onClick }) => !isDismiss && label === i18n.monitor.resume && !!onClick);
  const showResumeHint = hasResume && (!fire || fireChecked);
  const danger = machineStatus !== undefined && machineStatus >= 256;
  const state =
    machineStatus === undefined
      ? undefined
      : (i18n.machine_status[machineStatus as keyof typeof i18n.machine_status] ?? i18n.machine_status.UNKNOWN);
  const phrases = code ? t.emphasis?.[code] : undefined;
  let body: ReactNode = fromMessage?.body ?? message;

  if (known && description) {
    const suffix =
      description.template && typeof message === 'string' && message.startsWith(description.template)
        ? message.slice(description.template.length).trim()
        : '';

    if (timeout) {
      const steps = i18n.initialize.connect_machine_ip.help;
      const checks = event?.usb
        ? [steps.machine_on, steps.usb_cable, steps.usb_other_port]
        : [steps.machine_on, steps.same_network, steps.ip_matches];

      body = (
        <>
          <ol className={styles.steps}>
            {checks.map((step) => (
              <li key={step}>{emphasize(step, phrases)}</li>
            ))}
          </ol>
          {!event?.usb && t.advice && <p>{t.advice.network_update}</p>}
          {suffix && <div dangerouslySetInnerHTML={{ __html: suffix }} />}
        </>
      );
    } else if (!description.template) {
      body = (
        <>
          {emphasize(description.body, phrases)}
          <details>
            <summary>{i18n.message.camera.technical_details}</summary>
            {body}
          </details>
        </>
      );
    } else if (code === 803 && event?.model === 'fpm1' && t.advice && !suffix) {
      body = emphasize(description.body, phrases);
    } else if (description.template.includes('<') || suffix) {
      // Keep caller-supplied markup, extra causes and escaped diagnostic text intact.
      const translated = extractSupportCode(description.template)?.body ?? '';

      if (translated.startsWith(description.title) && typeof body === 'string') {
        const stripTitle = (value: string) =>
          value.slice(description.title.length).replace(/^[.。]?(?:\s|<br\s*\/?>)*/i, '');
        const content = stripTitle(body);
        // Keep links and any appended diagnostic text outside the highlighted part.
        const [plain] = stripTitle(translated).split('<', 1);
        const marked = emphasize(plain, phrases);

        body =
          typeof marked === 'string' || !content.startsWith(plain) ? (
            content
          ) : (
            <>
              {marked}
              <span dangerouslySetInnerHTML={{ __html: content.slice(plain.length) }} />
            </>
          );
      }
    } else {
      body = emphasize(description.body, phrases);
    }
  }

  if (issue?.key === 'text' && t.advice) {
    body = (
      <>
        {body}
        <p>{emphasize(t.advice.text_conversion, phrases)}</p>
      </>
    );
  }

  if (hardware && event && event.issues.length > 1) {
    body = event.issues.map((other, index) => {
      const { body: advice, title: name } = describeIssue(other, i18n, event.model);

      return (
        <div className={styles.cause} key={other.code + '-' + index}>
          {index > 0 && (
            <strong>
              #{other.code} {name}
            </strong>
          )}
          {(!needsFireCheck || other.code === 912) && <div>{emphasize(advice, t.emphasis?.[other.code])}</div>}
        </div>
      );
    });
  }

  const glyph = renderSeverityIcon(effectiveIcon, token);
  const hasHeading = !!code || (compact && !!heading);
  const describedById = isStackBelow600 || severityLabel || hasHeading ? messageId : undefined;
  const headingProps = {
    id: art ? headingId : undefined,
    style: fire && danger ? { color: token.colorErrorText } : undefined,
  };
  const title =
    hardware && event?.model && code ? (
      <>
        <IncidentHeader code={code} model={event.model} title={sprintf(lang.error_code, code)}>
          {state && (
            <span
              className={styles.jobStatus}
              style={{
                background: danger ? token.colorErrorBg : token.colorWarningBg,
                color: danger
                  ? token.colorErrorTextActive
                  : token.colorBgBase === '#fff'
                    ? '#80440c'
                    : token.colorWarningTextActive,
              }}
            >
              {state}
            </span>
          )}
        </IncidentHeader>
        <h2 className={styles.heading} {...headingProps}>
          <span className={styles['visually-hidden']}>#{code} </span>
          <span className={styles.caption}>
            {showContext && <span className={styles.context}>{context}</span>}
            {heading || lang.error}
          </span>
        </h2>
      </>
    ) : hasHeading ? (
      <>
        <h2 className={classNames(styles.heading, code && styles.coded)} {...headingProps}>
          <span className={styles.number}>
            {glyph}
            {code && <SupportCode code={code} title={sprintf(lang.error_code, code)} />}
          </span>
          {heading && (
            <span className={styles.caption}>
              {showContext && <span className={styles.context}>{context}</span>}
              {heading}
            </span>
          )}
        </h2>
        {event && (
          <div className={styles.copy}>
            <Copy text={supportText(event, i18n).body} />
          </div>
        )}
      </>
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

  const showConnectionGuide =
    !links &&
    code &&
    CONNECTION_ISSUE_ERROR_CODES.has(code) &&
    !event?.usb &&
    !(device && promarkModels.has(device.model));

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

  const help = event && !links && (
    <>
      {event.issues.map(({ code }, i) => (
        <Help
          blocked={needsFireCheck && code !== 912}
          code={code}
          event={event}
          key={i}
          live
          onCheck={setFireChecked}
          onProgress={(progress) => record(code, progress)}
        />
      ))}
    </>
  );

  const support = technicalDetail ? (
    <div className={styles.support}>
      <code className={styles.detail} style={{ background: token.colorFillTertiary, color: token.colorTextSecondary }}>
        {technicalDetail}
      </code>
    </div>
  ) : null;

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

    const resume = hardware && label === i18n.monitor.resume;
    const dismiss = hardware && hasResume && button.isDismiss && label === lang.cancel;

    if (resume && needsFireCheck) return;

    (isLeft ? leftButtons : rightButtons).push(
      <Button
        icon={icon}
        key={label}
        onClick={() => handleButtonClick(button, idx)}
        ref={autoFocus ? autoFocusButtonRef : undefined}
        type={resume ? 'default' : dismiss ? 'text' : getButtonType(button)}
      >
        {dismiss ? (t.close_paused ?? lang.close) : label}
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

  const explanation = renderMessage(body, hasHeading ? null : glyph, describedById, severityLabel, support);

  return (
    <Modal
      afterOpenChange={handleAfterOpenChange}
      centered
      className={classNames(styles.container, {
        [styles.compact]: compact || !!code,
        [styles.hardware]: hardware,
        [styles.numbered]: !!code,
        [styles['stack-below-600']]: isStackBelow600,
      })}
      closable={false}
      footer={
        <div className={classNames(styles.footer, { [styles['footer-stack-below-600']]: isStackBelow600 })}>
          {hardware && showResumeHint && (
            <div className={styles.condition}>
              {code === 920 && event?.issues.length === 1 ? (t.cover_hint ?? t.resume_hint) : t.resume_hint}
            </div>
          )}
          {hardware && needsFireCheck && t.fire_wait && <div className={styles.condition}>{t.fire_wait}</div>}
          <div className={styles.left}>{leftButtons}</div>
          <div className={styles.right}>{rightButtons}</div>
        </div>
      }
      keyboard={keyboard}
      maskClosable={false}
      onCancel={handleEscape}
      open
      title={art ? undefined : title}
      width={width ?? (art ? 580 : undefined)}
    >
      {renderIcon(iconUrl)}
      {art && (
        // Keep the heading, artwork and advice in one scrolling grid. Ant only labels dialogs with a title prop.
        <div
          className={styles.report}
          ref={(el) => el?.closest('[role="dialog"]')?.setAttribute('aria-labelledby', headingId)}
        >
          {title}
          <div className={styles.artwork}>{art}</div>
          {explanation}
        </div>
      )}
      {receipt.length > 0 && (
        <div className={styles.receipt} style={{ background: token.colorFillTertiary }}>
          {receipt.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
      )}
      {!art && explanation}
      {!hardware && showResumeHint && <div className={styles.pause}>{i18n.recent_errors.resume_hint}</div>}
      {help}
      {animation}
      {renderConnectionGuide()}
      {renderCustomLinks()}
      {!checkbox?.afterChildren && renderCheckbox()}
      {children}
      {checkbox?.afterChildren && renderCheckbox()}
      {hardware && event && (
        <div className={styles.handoff} style={{ borderColor: token.colorSplit }}>
          <Copy text={supportText(event, i18n).body} />
          <span style={{ color: token.colorTextSecondary }}>
            {unavailable ? t.session : [t.saved_in, i18n.topbar.menu.help + ' › ' + t.title].filter(Boolean).join(' ')}
          </span>
        </div>
      )}
      {!hardware && event && (
        <div className={styles.recovery} style={{ borderColor: token.colorSplit }}>
          <span
            style={{ color: token.colorTextSecondary }}
          >{`${i18n.topbar.menu.help} › ${i18n.recent_errors.title}`}</span>
          <EmailPreview event={event} />
        </div>
      )}
    </Modal>
  );
};

export default Alert;
