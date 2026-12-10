import type { ReactNode } from 'react';
import React, { useLayoutEffect, useState } from 'react';

import classNames from 'classnames';

import Alert from '@core/app/actions/alert-caller';
import AlertConstants from '@core/app/constants/alert-constants';
import useI18n from '@core/helpers/useI18n';
import type { ITutorialDialog } from '@core/interfaces/ITutorial';

import styles from './InterfaceTour.module.scss';

export type Rect = { bottom: number; height: number; left: number; right: number; top: number; width: number };
type Side = NonNullable<ITutorialDialog['placement']>;

/** the ring is drawn this far outside the measured control */
export const RING_GAP = 4;

const ARROW_SIZE = 12;
/** distance between the control and the card: the ring, its 2 px stroke, then the arrow */
const CARD_GAP = RING_GAP + 2 + ARROW_SIZE;

const toRect = ({ bottom, height, left, right, top, width }: DOMRect): Rect => ({
  bottom,
  height,
  left,
  right,
  top,
  width,
});

export const measureUnion = (ids: string[]): null | Rect => {
  const rects = ids
    .map((id) => document.getElementById(id)?.getBoundingClientRect())
    .filter((rect): rect is DOMRect => !!rect)
    .map(toRect);

  if (!rects.length) return null;

  const left = Math.min(...rects.map((r) => r.left));
  const top = Math.min(...rects.map((r) => r.top));
  const right = Math.max(...rects.map((r) => r.right));
  const bottom = Math.max(...rects.map((r) => r.bottom));

  return { bottom, height: bottom - top, left, right, top, width: right - left };
};

/** Where the card goes on `side` of the target; the arrow points at the target's middle. */
export const computeCardPosition = (
  target: Rect,
  side: Side,
): { arrowSide: Side; left?: number; top?: number; transform: string } =>
  ({
    bottom: {
      arrowSide: 'top' as Side,
      left: target.left + target.width / 2,
      top: target.bottom + CARD_GAP,
      transform: 'translateX(-50%)',
    },
    left: {
      arrowSide: 'right' as Side,
      left: target.left - CARD_GAP,
      top: target.top + target.height / 2,
      transform: 'translate(-100%, -50%)',
    },
    right: {
      arrowSide: 'left' as Side,
      left: target.right + CARD_GAP,
      top: target.top + target.height / 2,
      transform: 'translateY(-50%)',
    },
    top: {
      arrowSide: 'bottom' as Side,
      left: target.left + target.width / 2,
      top: target.top - CARD_GAP,
      transform: 'translate(-50%, -100%)',
    },
  })[side];

interface Props {
  endAlert: string;
  onClose: () => void;
  steps: ITutorialDialog[];
}

/**
 * The interface tour: read-only cards pointing at real controls. Clicks anywhere but the card's
 * own buttons are swallowed by the overlay, so the highlighted controls cannot be used meanwhile.
 */
const InterfaceTour = ({ endAlert, onClose, steps }: Props): ReactNode => {
  const { buttons: tButtons, tutorial: lang } = useI18n();
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<null | Rect>(null);
  const [ringRect, setRingRect] = useState<null | Rect>(null);
  const step = steps[stepIndex];
  const isLastStep = stepIndex === steps.length - 1;

  useLayoutEffect(() => {
    const { highlightElementIds, onEnter, refElementId } = steps[stepIndex];

    onEnter?.();
    setTargetRect(measureUnion([refElementId!]));
    setRingRect(measureUnion(highlightElementIds ?? [refElementId!]));
  }, [stepIndex, steps]);

  const handleNext = () => {
    if (isLastStep) onClose();
    else setStepIndex(stepIndex + 1);
  };

  const handleEnd = () => {
    Alert.popUp({ buttonType: AlertConstants.YES_NO, id: 'end-tutorial', message: endAlert, onYes: onClose });
  };

  const side = step.placement ?? 'right';
  const position = targetRect ? computeCardPosition(targetRect, side) : null;

  return (
    <div className={styles.tour}>
      <div className={styles.overlay} />
      {ringRect && (
        <div
          className={styles.ring}
          style={{
            height: ringRect.height + RING_GAP * 2,
            left: ringRect.left - RING_GAP,
            top: ringRect.top - RING_GAP,
            width: ringRect.width + RING_GAP * 2,
          }}
        />
      )}
      {position && (
        <div className={styles.card} style={{ left: position.left, top: position.top, transform: position.transform }}>
          <div className={classNames(styles.arrow, styles[position.arrowSide])} />
          <button aria-label={lang.newInterface.end_alert} className={styles.close} onClick={handleEnd} type="button" />
          <div className={styles.progress}>{`${stepIndex + 1}/${steps.length}`}</div>
          <div className={styles.text}>{step.text}</div>
          <button className={styles.next} onClick={handleNext} type="button">
            {isLastStep ? tButtons.done : lang.next}
          </button>
        </div>
      )}
    </div>
  );
};

export default InterfaceTour;
