import type { KeyboardEvent, ReactNode } from 'react';
import React, { useEffect, useRef } from 'react';

import { LeftOutlined } from '@ant-design/icons';
import classNames from 'classnames';

import useScrollEdges from '@core/app/components/beambox/LeftPanel/hooks/useScrollEdges';
import useI18n from '@core/helpers/useI18n';

import { useEditorSetupFlow } from '../flow/SetupFlowContext';
import { exitSetup, isFirstRun } from '../utils/exitSetup';

import styles from './SetupPageLayout.module.scss';
import type { SetupStep } from './SetupSteps';
import SetupSteps from './SetupSteps';
import TopBarPlaceHolder from './TopBarPlaceHolder';

export interface SetupPageButtonConfig {
  /** Alternative labels that must fit this action throughout a connection test. */
  actionSlot?: string[];
  disabled?: boolean;
  label: string;
  onClick: () => void;
  primary?: boolean;
  variant?: 'secondary';
}

interface SetupPageLayoutProps {
  /** Replaces "Back" and its arrow with this text, for a first page whose way back is leaving. */
  backLabel?: string;
  buttons?: SetupPageButtonConfig[];
  children: ReactNode;
  /** Names the dialog for assistive technology. Only used with `isDialog`. */
  dialogLabel?: string;
  /** Adds the "Promark Settings" stage to the step indicator: Promark has pages of its own after connecting. */
  hasPromarkStep?: boolean;
  /** A row across the top, under the title bar and above the content (e.g. a step counter and a close button). */
  headerRow?: ReactNode;
  /** Covers the page beneath: gets dialog semantics, keeps Tab inside and returns focus when it closes. */
  isDialog?: boolean;
  /** Shows a "Back" control at the bottom left. It always sits there, so it is never mistaken for skip. */
  onBack?: () => void;
  /** Called on Escape. Only used with `isDialog`. */
  onClose?: () => void;
  /** Shows the way out of setup next to the main button: "Set Up Later" on first run, "Cancel" afterwards. */
  showExit?: boolean;
  /** Stage to highlight in the step indicator. Omit to hide the indicator (dialogs, camera calibration). */
  step?: SetupStep;
}

const getFocusable = (container: HTMLElement): HTMLElement[] =>
  Array.from(
    container.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])',
    ),
  );

const SetupPageLayout = ({
  backLabel,
  buttons,
  children,
  dialogLabel,
  hasPromarkStep,
  headerRow,
  isDialog: isOwnDialog,
  onBack,
  onClose: onOwnClose,
  showExit,
  step,
}: SetupPageLayoutProps): React.JSX.Element => {
  const { buttons: tButtons, initialize: t, topbar } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const { bottom } = useScrollEdges(contentRef);
  // Over the editor every setup page is a step of one dialog: Escape and "Cancel" close it, and the
  // overlay itself hands focus back once it closes (not each step as it is replaced by the next)
  const editorFlow = useEditorSetupFlow();
  const isEditorStep = Boolean(editorFlow) && !isOwnDialog;
  const isDialog = isOwnDialog || isEditorStep;
  const onClose = isEditorStep ? editorFlow!.cancel : onOwnClose;

  // Each setup page is a new view: start keyboard and screen reader users at its heading, unless the
  // page already placed focus itself (e.g. the IP input). A dialog without a heading takes focus as a
  // whole, and hands it back to what opened it when it closes.
  useEffect(() => {
    const content = contentRef.current;
    const opener = isOwnDialog && document.activeElement instanceof HTMLElement ? document.activeElement : null;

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

  const onCloseRef = useRef(onClose);

  onCloseRef.current = onClose;

  // Focus can drop out of the dialog to the document (the focused button got disabled while a test
  // runs, for one). Escape and Tab still have to work from there, so they are also heard on the document.
  useEffect(() => {
    if (!isDialog) return undefined;

    const handleStrayKey = (e: globalThis.KeyboardEvent) => {
      const container = containerRef.current;
      const active = document.activeElement;

      // Only when nothing has focus: another dialog on top handles its own keys
      if (!container || (active && active !== document.body)) return;

      if (e.key === 'Escape') {
        onCloseRef.current?.();
      } else if (e.key === 'Tab') {
        const focusable = getFocusable(container);

        e.preventDefault();
        (focusable.at(e.shiftKey ? -1 : 0) ?? container).focus();
      }
    };

    document.addEventListener('keydown', handleStrayKey);

    return () => document.removeEventListener('keydown', handleStrayKey);
  }, [isDialog]);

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
    const focusable = getFocusable(container);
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
      aria-label={isDialog ? (isEditorStep ? topbar.menu.add_new_machine : dialogLabel) : undefined}
      aria-modal={isDialog || undefined}
      className={classNames(styles.container, {
        [styles.bounded]: isEditorStep,
        [styles.dialog]: isDialog,
        [styles.review]: isEditorStep && step === 'done',
        [styles['with-steps']]: step,
      })}
      onKeyDown={isDialog ? handleDialogKeyDown : undefined}
      ref={containerRef}
      role={isDialog ? 'dialog' : undefined}
      tabIndex={isDialog ? -1 : undefined}
    >
      {/* the window's drag bar; a dialog over the editor leaves the editor's own bar uncovered */}
      {!isEditorStep && <TopBarPlaceHolder />}
      <div className={styles.frame}>
        {headerRow && <div className={styles['header-row']}>{headerRow}</div>}
        {step && <SetupSteps className={styles.steps} current={step} hasPromarkStep={hasPromarkStep} />}
        <div className={classNames(styles.track, { [styles.more]: bottom })}>
          <div className={styles.content} ref={contentRef}>
            {children}
          </div>
        </div>
        {hasFooter && (
          <div className={styles.footer}>
            <div className={styles.side}>
              {onBack && (
                <button
                  className={classNames(styles.btn, { [styles.back]: !backLabel || step })}
                  onClick={onBack}
                  type="button"
                >
                  {backLabel && !step ? (
                    backLabel
                  ) : (
                    <>
                      <LeftOutlined aria-hidden className={styles.arrow} />
                      {backLabel ?? tButtons.back}
                    </>
                  )}
                </button>
              )}
            </div>
            <div className={styles.btns}>
              {showExit && (
                <button className={styles.btn} onClick={editorFlow ? editorFlow.cancel : exitSetup} type="button">
                  {!editorFlow && isFirstRun() ? t.set_up_later : t.cancel}
                </button>
              )}
              {buttons?.map(({ actionSlot, disabled, label, onClick, primary, variant }, index) => {
                // Count from the right so changing another action keeps focus on this one.
                const key = buttons.length - 1 - index;
                const button = (
                  <button
                    className={classNames(styles.btn, {
                      [styles.disabled]: disabled,
                      [styles.primary]: primary,
                      [styles.secondary]: variant === 'secondary',
                    })}
                    disabled={disabled}
                    key={key}
                    onClick={disabled ? undefined : onClick}
                    type="button"
                  >
                    {label}
                  </button>
                );

                return actionSlot ? (
                  <div className={styles['action-slot']} key={key}>
                    {actionSlot.map((text, index) => (
                      <span aria-hidden className={styles.btn} data-label={text} inert key={index} />
                    ))}
                    {button}
                  </div>
                ) : (
                  button
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SetupPageLayout;
