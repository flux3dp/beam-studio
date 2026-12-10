import React, { useEffect, useRef, useState } from 'react';

import type { TabsProps } from 'antd';
import { Tabs } from 'antd';

import styles from './ScrollableTabBar.module.scss';

function ScrollableTabBar({ children }: { children: React.ReactNode }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ end: false, start: false });

  useEffect(() => {
    const viewport = scroller.current;
    const list = viewport?.querySelector<HTMLElement>('[role="tablist"]');

    if (!viewport || !list) return undefined;

    const update = () => {
      setEdges({
        end: viewport.scrollLeft + viewport.clientWidth < viewport.scrollWidth - 1,
        start: viewport.scrollLeft > 1,
      });
    };
    const reveal = (event: Event) => {
      if (event.target instanceof Element) {
        event.target.closest('[role="tab"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      }
    };

    update();

    const observer = new ResizeObserver(update);

    observer.observe(viewport);
    observer.observe(list);
    document.fonts?.addEventListener('loadingdone', update);
    viewport.addEventListener('scroll', update);
    viewport.addEventListener('focusin', reveal);
    viewport.addEventListener('click', reveal);

    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener('loadingdone', update);
      viewport.removeEventListener('scroll', update);
      viewport.removeEventListener('focusin', reveal);
      viewport.removeEventListener('click', reveal);
    };
  }, []);

  return (
    <div className={styles.bar} data-end={edges.end} data-start={edges.start}>
      <div className={styles.scroller} ref={scroller}>
        {children}
      </div>
    </div>
  );
}

const renderTabBar: NonNullable<TabsProps['renderTabBar']> = (props, DefaultTabBar) => (
  <ScrollableTabBar>
    <DefaultTabBar {...props} />
  </ScrollableTabBar>
);

export default function ScrollableTabs(props: TabsProps) {
  return <Tabs {...props} renderTabBar={renderTabBar} tabBarGutter={16} />;
}
