import React, { useEffect, useRef, useState } from 'react';

import { createPortal } from 'react-dom';

import styles from './FirstProjectGuide.module.scss';

interface ControlSpotlightProps {
  /**
   * called when the control is used (clicked or activated from the keyboard); the ring goes away
   * unless it answers false (a use that did nothing, e.g. on an unavailable control)
   */
  onUse?: () => boolean | void;
  /** the id of the ordinary editor control to point at */
  targetId: string;
}

type Box = Pick<DOMRect, 'height' | 'left' | 'top' | 'width'>;

const RING_GAP = 4;
const sameBox = (a: Box | null, b: Box | null) =>
  a === b || (!!a && !!b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height);

/**
 * Points at an ordinary editor control the moment a page needs it: a soft blue ring drawn around it
 * from outside (the control keeps its own markup, focus and behaviour; nothing is pressed for the
 * user). It follows the control as the layout moves and goes away once the control is used or the
 * page changes. A gentle pulse draws the eye; with reduced motion the ring stays still.
 */
const ControlSpotlight = ({ onUse, targetId }: ControlSpotlightProps): React.ReactNode => {
  const [box, setBox] = useState<Box | null>(null);
  const [isUsed, setIsUsed] = useState(false);
  const onUseRef = useRef(onUse);

  onUseRef.current = onUse;

  useEffect(() => {
    let target: HTMLElement | null = null;
    const handleUse = () => {
      if (onUseRef.current?.() !== false) setIsUsed(true);
    };
    const update = () => {
      const element = document.getElementById(targetId);

      if (element !== target) {
        target?.removeEventListener('click', handleUse, true);
        target = element;
        target?.addEventListener('click', handleUse, true);
      }

      const rect = element?.getBoundingClientRect();
      const next = rect && rect.width > 0 && rect.height > 0 ? rect : null;

      setBox((previous) => (sameBox(previous, next) ? previous : next));
    };
    // the toolbar and top bar re-layout freely (panels, window size, mode): follow them
    const timer = setInterval(update, 300);

    setIsUsed(false);
    update();
    window.addEventListener('resize', update);

    return () => {
      clearInterval(timer);
      window.removeEventListener('resize', update);
      target?.removeEventListener('click', handleUse, true);
    };
  }, [targetId]);

  if (isUsed || !box) return null;

  return createPortal(
    <span
      aria-hidden
      className={styles.spotlight}
      data-testid="control-spotlight"
      style={{
        height: box.height + RING_GAP * 2,
        left: box.left - RING_GAP,
        top: box.top - RING_GAP,
        width: box.width + RING_GAP * 2,
      }}
    />,
    document.body,
  );
};

export default ControlSpotlight;
