import React, { useLayoutEffect, useRef, useState } from 'react';

import classNames from 'classnames';

import styles from './MobileToolStrip.module.scss';

interface MobileToolStripProps {
  children: React.ReactNode;
  className?: string;
}

export default function MobileToolStrip({ children, className }: MobileToolStripProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ end: false, start: false });

  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    const content = contentRef.current;

    if (!scroller || !content) return;

    const measure = () => {
      const start = scroller.scrollLeft > 1;
      const end = scroller.scrollWidth - scroller.clientWidth - scroller.scrollLeft > 1;

      setEdges((prev) => (prev.start === start && prev.end === end ? prev : { end, start }));
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);

    observer?.observe(scroller);
    observer?.observe(content);
    scroller.addEventListener('scroll', measure, { passive: true });
    measure();

    return () => {
      observer?.disconnect();
      scroller.removeEventListener('scroll', measure);
    };
  }, []);

  return (
    <div className={classNames(styles.strip, className)} data-end={edges.end} data-start={edges.start}>
      <div className={styles.scroll} ref={scrollRef}>
        <div className={styles.content} ref={contentRef}>
          {children}
        </div>
      </div>
    </div>
  );
}
