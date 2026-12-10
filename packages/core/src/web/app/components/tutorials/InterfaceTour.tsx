import type { ReactNode } from 'react';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import classNames from 'classnames';

import Alert from '@core/app/actions/alert-caller';
import AlertConstants from '@core/app/constants/alert-constants';
import { useIsMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';
import type { ITutorialDialog, TutorialOutcome } from '@core/interfaces/ITutorial';

import styles from './InterfaceTour.module.scss';
import type { Rect, Size } from './utils/tourGeometry';
import {
  ARROW_SIZE,
  computeCardPosition,
  isTargetShown,
  measureUnion,
  oppositeSide,
  RING_GAP,
} from './utils/tourGeometry';

/** how long a card waits for its target (e.g. a panel its onEnter brings up) before it is left out */
export const SETTLE_MS = 300;

interface Props {
  endAlert: string;
  onClose: (outcome: TutorialOutcome) => void;
  steps: ITutorialDialog[];
}

type Layout = { available: number[]; ring: null | Rect; step: number; target: null | Rect; viewport: Size };

const getTargetIds = ({ highlightElementIds, refElementId }: ITutorialDialog) => ({
  ring: highlightElementIds ?? [refElementId!],
  target: [refElementId!],
});

/**
 * The interface tour: read-only cards pointing at real controls. Clicks anywhere but the card's
 * own buttons are swallowed by the overlay, so the highlighted controls cannot be used meanwhile.
 * Each card is placed from its control's measured bounds, re-measured on resize and scroll; a card
 * whose control is missing or hidden is left out and the rest renumbered.
 */
const InterfaceTour = ({ endAlert, onClose, steps }: Props): ReactNode => {
  const { buttons: tButtons, tutorial: lang } = useI18n();
  const isMobile = useIsMobile();
  const [stepIndex, setStepIndex] = useState(0);
  // the card whose target has had time to show up; until then a missing target is waited for
  const [settledStep, setSettledStep] = useState<null | number>(null);
  const isSettling = settledStep !== stepIndex;
  const [layout, setLayout] = useState<Layout | null>(null);
  const [cardSize, setCardSize] = useState<null | Size>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const isClosedRef = useRef(false);

  const close = useCallback(
    (outcome: TutorialOutcome) => {
      if (isClosedRef.current) return;

      isClosedRef.current = true;
      onClose(outcome);
    },
    [onClose],
  );

  const isMissing = useCallback(
    (index: number): boolean => {
      const step = steps[index];

      // the current card's target may still be on its way (onEnter, layout); other cards that
      // reveal their own target are only judged once they are shown
      if (index === stepIndex ? isSettling : !!step.onEnter) return false;

      return !isTargetShown(document.getElementById(step.refElementId!));
    },
    [isSettling, stepIndex, steps],
  );

  const refresh = useCallback(() => {
    if (isClosedRef.current) return;

    const available = steps.map((_, index) => index).filter((index) => !isMissing(index));

    if (!available.length) {
      // nothing left to show: leave as Skip does, without the completion message
      close('skipped');

      return;
    }

    if (!available.includes(stepIndex)) {
      // show the next available card, or the previous one when this was the last
      setStepIndex(available.find((index) => index > stepIndex) ?? available[available.length - 1]);

      return;
    }

    const ids = getTargetIds(steps[stepIndex]);

    setLayout({
      available,
      ring: measureUnion(ids.ring),
      step: stepIndex,
      target: measureUnion(ids.target),
      viewport: { height: window.innerHeight, width: window.innerWidth },
    });
  }, [close, isMissing, stepIndex, steps]);

  const refreshRef = useRef(refresh);
  const hasTarget = layout?.step === stepIndex && !!layout.target;

  refreshRef.current = refresh;

  // entering a card, in either direction: reveal its target, then measure once layout has settled
  useLayoutEffect(() => {
    const { onEnter, refElementId } = steps[stepIndex];
    const reveal = () =>
      document.getElementById(refElementId!)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });

    onEnter?.();
    reveal();

    const frame = requestAnimationFrame(() => refreshRef.current());
    const timeout = setTimeout(() => {
      reveal();
      setSettledStep(stepIndex);
    }, SETTLE_MS);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timeout);
    };
  }, [stepIndex, steps]);

  useEffect(() => {
    if (!isSettling) refresh();
  }, [isSettling, refresh]);

  // re-measure on window resize, on any scroll (capture: panels scroll, not the window) and when
  // the target or the dock around it changes size
  useEffect(() => {
    const handleChange = () => refreshRef.current();

    window.addEventListener('resize', handleChange);
    document.addEventListener('scroll', handleChange, true);

    return () => {
      window.removeEventListener('resize', handleChange);
      document.removeEventListener('scroll', handleChange, true);
    };
  }, []);

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined;

    const observer = new ResizeObserver(() => refreshRef.current());
    const target = document.getElementById(steps[stepIndex].refElementId!);

    // the card too: its text can reflow (font load, window width) without a render of ours
    [target, target?.parentElement, cardRef.current].forEach((element) => element && observer.observe(element));

    return () => observer.disconnect();
  }, [hasTarget, stepIndex, steps]);

  // the card's own size, checked after every render; it only sets state when the size changed
  // eslint-disable-next-line hooks/exhaustive-deps
  useLayoutEffect(() => {
    const card = cardRef.current;

    if (!card) return;

    const { offsetHeight: height, offsetWidth: width } = card;

    if (cardSize?.height !== height || cardSize?.width !== width) setCardSize({ height, width });
  });

  useEffect(() => {
    if (isMobile) close('skipped');
  }, [close, isMobile]);

  // measured for this very card: a ring or card from the previous one is never drawn
  const isCurrentShown = layout?.step === stepIndex && !!layout.target;
  const step = steps[stepIndex];
  const position =
    isCurrentShown && cardSize
      ? computeCardPosition(layout.target!, cardSize, step.placement ?? 'right', layout.viewport)
      : null;
  const stepNumber = layout ? layout.available.indexOf(stepIndex) + 1 : 1;
  const stepCount = layout?.available.length ?? steps.length;
  const isLastStep = stepNumber === stepCount;

  const handleNext = () => {
    if (!layout) return;

    if (isLastStep) close('completed');
    else setStepIndex(layout.available[stepNumber]);
  };

  const handleEnd = () => {
    Alert.popUp({
      buttonType: AlertConstants.YES_NO,
      id: 'end-tutorial',
      message: endAlert,
      onYes: () => close('skipped'),
    });
  };

  const arrowSide = position ? oppositeSide[position.side] : 'left';
  const arrowStyle =
    arrowSide === 'left' || arrowSide === 'right'
      ? { top: (position?.arrowOffset ?? 0) - ARROW_SIZE }
      : { left: (position?.arrowOffset ?? 0) - ARROW_SIZE };

  return (
    <div className={styles.tour}>
      <div className={styles.overlay} />
      {isCurrentShown && layout.ring && (
        <div
          className={styles.ring}
          style={{
            height: layout.ring.height + RING_GAP * 2,
            left: layout.ring.left - RING_GAP,
            top: layout.ring.top - RING_GAP,
            width: layout.ring.width + RING_GAP * 2,
          }}
        />
      )}
      {isCurrentShown && (
        <div
          className={styles.card}
          ref={cardRef}
          // measured once hidden, then placed: never drawn at a stale or made-up position
          style={position ? { left: position.left, top: position.top } : { left: 0, top: 0, visibility: 'hidden' }}
        >
          <div className={classNames(styles.arrow, styles[arrowSide])} style={arrowStyle} />
          <button aria-label={endAlert} className={styles.close} onClick={handleEnd} type="button" />
          <div className={styles.progress}>{`${stepNumber}/${stepCount}`}</div>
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
