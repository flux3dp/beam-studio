import React, { useEffect, useRef, useState } from 'react';

import { Button } from 'antd';
import classNames from 'classnames';

import progressCaller from '@core/app/actions/progress-caller';
import useI18n from '@core/helpers/useI18n';
import type { IProgressDialog } from '@core/interfaces/IProgress';

import styles from './HideProgress.module.scss';

/** A progress dialog that cannot be cancelled offers Hide Progress this long after opening */
export const AUTO_REVEAL_DELAY = 30000;

interface HideProgressState {
  /** False when the caller can cancel: its Cancel button and Esc stay as they are, with no Hide */
  canHide: boolean;
  /** Esc on a dialog that cannot be cancelled: reveal Hide Progress once, never close */
  handleEscape: () => void;
  revealed: boolean;
  revealedByEsc: boolean;
}

/**
 * When Hide Progress is offered on a progress dialog without onCancel: on the first Esc (unless
 * revealOnEsc is false) or by itself after 30 s, or, with stallRevealMs, only once the percentage
 * has not changed for that long. Once offered it stays until the dialog goes away.
 */
export const useHideProgress = ({
  onCancel,
  percentage,
  revealOnEsc = true,
  stallRevealMs,
}: IProgressDialog): HideProgressState => {
  const canHide = !onCancel;
  const [revealedBy, setRevealedBy] = useState<'esc' | 'timer' | null>(null);
  const revealed = revealedBy !== null;
  // With stallRevealMs the timer starts over whenever the percentage moves
  const stallKey = stallRevealMs ? percentage : null;

  useEffect(() => {
    if (!canHide || revealed) return undefined;

    const timer = setTimeout(() => setRevealedBy('timer'), stallRevealMs ?? AUTO_REVEAL_DELAY);

    return () => clearTimeout(timer);
  }, [canHide, revealed, stallRevealMs, stallKey]);

  const handleEscape = (): void => {
    if (canHide && revealOnEsc && !revealed) setRevealedBy('esc');
  };

  return { canHide, handleEscape, revealed, revealedByEsc: revealedBy === 'esc' };
};

interface HideProgressBlockProps {
  align: 'center' | 'end';
  data: IProgressDialog;
  /** Only the topmost dialog of the stack announces the newly offered action */
  isTopmost: boolean;
  state: HideProgressState;
}

/** The explanation and the Hide Progress button, rendered under the bar or spinner */
export const HideProgressBlock = ({
  align,
  data: { hideHint, id, onHide },
  isTopmost,
  state: { canHide, revealed, revealedByEsc },
}: HideProgressBlockProps): null | React.JSX.Element => {
  const lang = useI18n();
  const hintRef = useRef<HTMLDivElement>(null);

  // An explicit Esc may take focus to the explanation, with the button next in Tab order; the timer never moves focus
  useEffect(() => {
    if (revealedByEsc) hintRef.current?.focus();
  }, [revealedByEsc]);

  if (!canHide) return null;

  return (
    <div className={classNames(styles.container, styles[align], { [styles.revealed]: revealed })}>
      {/* present from the start so that the text put in it is announced */}
      <div
        aria-live={isTopmost ? 'polite' : 'off'}
        className={styles.hint}
        ref={hintRef}
        tabIndex={revealedByEsc ? -1 : undefined}
      >
        {revealed ? (hideHint ?? lang.alert.hide_progress_hint) : null}
      </div>
      {revealed && (
        <Button
          className={styles.button}
          onClick={() => {
            progressCaller.hideById(id!);
            onHide?.();
          }}
        >
          {lang.alert.hide_progress}
        </Button>
      )}
    </div>
  );
};
