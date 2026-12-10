import type { ReactNode } from 'react';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { Button } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import { useIsMobile } from '@core/app/stores/screenStore';
import shortcuts from '@core/helpers/shortcuts';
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
 *
 * Skip tour / Back / Next (Done on the last card); Escape skips, the arrow keys move one card. While
 * it is open the tour owns the keyboard: it runs in its own shortcut scope, so no editor shortcut fires.
 */
const InterfaceTour = ({ onClose, steps }: Props): ReactNode => {
  const {
    buttons: tButtons,
    print_and_cut: { step_progress },
    topbar: { menu: tMenu },
    tutorial: lang,
  } = useI18n();
  const isMobile = useIsMobile();
  const [stepIndex, setStepIndex] = useState(0);
  // the card whose target has had time to show up; until then a missing target is waited for
  const [settledStep, setSettledStep] = useState<null | number>(null);
  const isSettling = settledStep !== stepIndex;
  const [layout, setLayout] = useState<Layout | null>(null);
  const [cardSize, setCardSize] = useState<null | Size>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const isClosedRef = useRef(false);
  const exitScopeRef = useRef<(() => void) | null>(null);

  /** every way out: leaves the shortcut scope before the caller opens anything else, exactly once */
  const close = useCallback(
    (outcome: TutorialOutcome, { showSkipped = false } = {}) => {
      if (isClosedRef.current) return;

      isClosedRef.current = true;
      exitScopeRef.current?.();

      if (showSkipped) {
        MessageCaller.openMessage({
          content: sprintf(lang.newInterface.skipped, { help: tMenu.help, tour: tMenu.show_ui_intro }),
          level: MessageLevel.INFO,
        });
      }

      onClose(outcome);
    },
    [lang, onClose, tMenu],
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
  const isFirstStep = stepNumber === 1;
  const isLastStep = stepNumber === stepCount;
  const progress = sprintf(step_progress, stepNumber, stepCount);

  /** moves one card; never past either end, so it can not finish the tour */
  const moveBy = (delta: -1 | 1) => {
    const target = layout?.available[stepNumber - 1 + delta];

    if (target !== undefined) setStepIndex(target);
  };
  const handleNext = () => {
    if (isLastStep) close('completed');
    else moveBy(1);
  };
  const handleSkip = () => close('skipped', { showSkipped: true });

  const keyActionsRef = useRef({ handleSkip, moveBy });

  keyActionsRef.current = { handleSkip, moveBy };

  useEffect(() => {
    const exitScope = shortcuts.enterScope();
    // blocking: outranks anything registered into this scope later (Modal re-registers Escape on unmount)
    const options = { isBlocking: true };

    exitScopeRef.current = exitScope;
    shortcuts.on(['Escape'], (e) => !e.repeat && keyActionsRef.current.handleSkip(), options);
    shortcuts.on(['ArrowRight'], (e) => !e.repeat && keyActionsRef.current.moveBy(1), options);
    shortcuts.on(['ArrowLeft'], (e) => !e.repeat && keyActionsRef.current.moveBy(-1), options);

    return exitScope;
  }, []);

  // first card: focus Next; later cards keep focus on the button used, or Next once Back is disabled
  useEffect(() => {
    if (!isCurrentShown) return;

    const { activeElement } = document;

    if (!cardRef.current?.contains(activeElement) || (isFirstStep && activeElement === backRef.current)) {
      nextRef.current?.focus();
    }
  }, [isCurrentShown, isFirstStep, stepIndex]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab') {
      // keep Tab / Shift+Tab on the card's enabled buttons
      const focusable = [...(cardRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
      const index = focusable.indexOf(document.activeElement as HTMLButtonElement);

      e.preventDefault();
      focusable[(index + (e.shiftKey ? -1 : 1) + focusable.length) % focusable.length]?.focus();

      return;
    }

    if (e.key === 'Enter' || e.key === ' ') {
      // a held key activates its button once
      if (e.repeat) e.preventDefault();

      // Space presses the button; it must not reach the editor's Space-to-pan handler on document
      if (e.key === ' ') e.stopPropagation();
    }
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
      <div
        aria-label={tMenu.show_ui_intro}
        aria-modal="true"
        className={styles.card}
        onKeyDown={handleKeyDown}
        ref={cardRef}
        role="dialog"
        // stays mounted between cards so focus stays put; until placed for this card it is
        // transparent and inert: never drawn at a stale or made-up position
        style={
          position ? { left: position.left, top: position.top } : { left: 0, opacity: 0, pointerEvents: 'none', top: 0 }
        }
      >
        {position && <div className={classNames(styles.arrow, styles[arrowSide])} style={arrowStyle} />}
        <div className={styles.progress}>{progress}</div>
        <div className={styles.text}>{step.text}</div>
        <div className={styles.footer}>
          <Button className={styles.skip} onClick={handleSkip} type="text">
            {lang.newInterface.skip}
          </Button>
          <div className={styles.nav}>
            <Button className={styles.back} disabled={isFirstStep} ghost onClick={() => moveBy(-1)} ref={backRef}>
              {tButtons.back}
            </Button>
            <Button className={styles.next} onClick={handleNext} ref={nextRef}>
              {isLastStep ? tButtons.done : lang.next}
            </Button>
          </div>
        </div>
      </div>
      <div aria-live="polite" className={styles['sr-only']}>
        {isCurrentShown ? `${progress} ${step.text}` : ''}
      </div>
    </div>
  );
};

export default InterfaceTour;
