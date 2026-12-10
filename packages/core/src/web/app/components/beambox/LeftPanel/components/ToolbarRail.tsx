import type { ReactNode } from 'react';
import React, { useCallback, useRef } from 'react';

import useScrollEdges from '../hooks/useScrollEdges';
import styles from '../index.module.scss';

interface ToolbarRailProps {
  children: ReactNode;
  /** Class of the scrolling button column (the LeftPanel `.container`). */
  className: string;
}

/**
 * The left toolbar's scrolling column inside a non-scrolling wrapper, which draws a soft shadow at
 * whichever edge has more buttons beyond it.
 */
const ToolbarRail = ({ children, className }: ToolbarRailProps): React.JSX.Element => {
  const ref = useRef<HTMLDivElement>(null);
  const { bottom, top } = useScrollEdges(ref);

  // Bring a button reached by Tab fully into view, focus ring included.
  const handleFocus = useCallback((e: React.FocusEvent) => {
    // Popover rows (portalled) bubble here through React too; only the rail's own buttons count.
    if (e.target instanceof HTMLElement && ref.current?.contains(e.target)) {
      e.target.scrollIntoView?.({ block: 'nearest' });
    }
  }, []);

  return (
    <div className={styles.rail}>
      <div className={className} onFocus={handleFocus} ref={ref}>
        {children}
      </div>
      {top && <div aria-hidden="true" className={styles.shadowTop} />}
      {bottom && <div aria-hidden="true" className={styles.shadowBottom} />}
    </div>
  );
};

export default ToolbarRail;
