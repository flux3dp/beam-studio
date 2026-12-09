import type { KeyboardEvent, ReactNode } from 'react';
import React, { useEffect, useRef } from 'react';

import { LeftOutlined } from '@ant-design/icons';
import classNames from 'classnames';

import useI18n from '@core/helpers/useI18n';

import { exitSetup, isFirstRun } from '../utils/exitSetup';

import styles from './SetupPageLayout.module.scss';
import type { SetupStep } from './SetupSteps';
import SetupSteps from './SetupSteps';
import TopBarPlaceHolder from './TopBarPlaceHolder';

export interface SetupPageButtonConfig {
  disabled?: boolean;
  label: string;
  onClick: () => void;
  primary?: boolean;
}

interface SetupPageLayoutProps {
  buttons?: SetupPageButtonConfig[];
  children: ReactNode;
  /** Names the dialog for assistive technology. Only used with `isDialog`. */
  dialogLabel?: string;
  /** Covers the page beneath: gets dialog semantics, keeps Tab inside and returns focus when it closes. */
  isDialog?: boolean;
  /** Shows a "Back" control at the bottom left. It always sits there, so it is never mistaken for skip. */
  onBack?: () => void;
  /** Called on Escape. Only used with `isDialog`. */
  onClose?: () => void;
  /** Shows the way out of setup next to the main button: "Set Up Later" on first run, "Cancel" afterwards. */
  showExit?: boolean;
  /** Stage to highlight in the step indicator. Omit to hide the indicator (dialogs, Promark pages). */
  step?: SetupStep;
}

const SetupPageLayout = ({
  buttons,
  children,
  dialogLabel,
  isDialog,
  onBack,
  onClose,
  showExit,
  step,
}: SetupPageLayoutProps): React.JSX.Element => {
  const t = useI18n().initialize;
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // Each setup page is a new view: start keyboard and screen reader users at its heading, unless the
  // page already placed focus itself (e.g. the IP input). A dialog without a heading takes focus as a
  // whole, and hands it back to what opened it when it closes.
  useEffect(() => {
    const content = contentRef.current;
    const opener = isDialog && document.activeElement instanceof HTMLElement ? document.activeElement : null;

    if (content && !content.contains(document.activeElement)) {
      const heading = content.querySelector('h1');

      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      } else if (isDialog) {
        containerRef.current?.focus({ preventScroll: true });
      }
    }

    return () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);

  const handleDialogKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const container = containerRef.current;

    if (!container) return;

    if (e.key === 'Escape' && onClose) {
      e.stopPropagation();
      onClose();

      return;
    }

    if (e.key !== 'Tab') return;

    // The page beneath is still in the document: keep Tab from wandering into it
    const focusable = Array.from(
      container.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])',
      ),
    );
    const first = focusable[0];
    const last = focusable.at(-1);
    const active = document.activeElement;

    if (!first || !last) {
      e.preventDefault();
    } else if (e.shiftKey && (active === first || active === container)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const hasFooter = Boolean(onBack || showExit || buttons?.length);

  return (
    <div
      aria-label={isDialog ? dialogLabel : undefined}
      aria-modal={isDialog || undefined}
      className={classNames(styles.container, { [styles.dialog]: isDialog, [styles['with-steps']]: step })}
      onKeyDown={isDialog ? handleDialogKeyDown : undefined}
      ref={containerRef}
      role={isDialog ? 'dialog' : undefined}
      tabIndex={isDialog ? -1 : undefined}
    >
      <TopBarPlaceHolder />
      {step && <SetupSteps className={styles.steps} current={step} />}
      <div className={styles.content} ref={contentRef}>
        {children}
      </div>
      {hasFooter && (
        <div className={styles.footer}>
          <div className={styles.side}>
            {onBack && (
              <button className={classNames(styles.btn, styles.back)} onClick={onBack} type="button">
                <LeftOutlined aria-hidden className={styles.arrow} />
                {t.back}
              </button>
            )}
          </div>
          <div className={styles.btns}>
            {showExit && (
              <button className={styles.btn} onClick={exitSetup} type="button">
                {isFirstRun() ? t.set_up_later : t.cancel}
              </button>
            )}
            {buttons?.map(({ disabled, label, onClick, primary }) => (
              <button
                className={classNames(styles.btn, { [styles.disabled]: disabled, [styles.primary]: primary })}
                disabled={disabled}
                key={label}
                onClick={disabled ? undefined : onClick}
                type="button"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default SetupPageLayout;
