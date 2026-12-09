import type { ReactNode } from 'react';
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
  isDialog?: boolean;
  /** Shows a "Back" control at the bottom left. It always sits there, so it is never mistaken for skip. */
  onBack?: () => void;
  /** Shows the way out of setup next to the main button: "Set Up Later" on first run, "Cancel" afterwards. */
  showExit?: boolean;
  /** Stage to highlight in the step indicator. Omit to hide the indicator (dialogs, Promark pages). */
  step?: SetupStep;
}

const SetupPageLayout = ({
  buttons,
  children,
  isDialog,
  onBack,
  showExit,
  step,
}: SetupPageLayoutProps): React.JSX.Element => {
  const t = useI18n().initialize;
  const contentRef = useRef<HTMLDivElement>(null);

  // Each setup page is a new view: start keyboard and screen reader users at its heading,
  // unless the page already placed focus itself (e.g. the IP input).
  useEffect(() => {
    const content = contentRef.current;

    if (!content || content.contains(document.activeElement)) return;

    const heading = content.querySelector('h1');

    if (!heading) return;

    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
  }, []);

  const hasFooter = Boolean(onBack || showExit || buttons?.length);

  return (
    <div className={classNames(styles.container, { [styles.dialog]: isDialog, [styles['with-steps']]: step })}>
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
