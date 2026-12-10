import type { KeyboardEvent } from 'react';
import React, { useEffect, useRef } from 'react';

import classNames from 'classnames';

import { getSectionPanelId, getSectionTabId } from './sections';
import styles from './SectionTabs.module.scss';

interface SectionTabsProps {
  activeKey: string;
  items: Array<{ key: string; label: string }>;
  label: string;
  onChange: (key: string) => void;
}

/** Tabs over the drawer's sections. Arrow keys, Home and End move between them and select. */
const SectionTabs = ({ activeKey, items, label, onChange }: SectionTabsProps): React.JSX.Element => {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>('[aria-selected="true"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [activeKey]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const index = items.findIndex(({ key }) => key === activeKey);
    const next = {
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      ArrowUp: index - 1,
      End: items.length - 1,
      Home: 0,
    }[e.key];

    if (next === undefined) return;

    e.preventDefault();

    const { key } = items[(next + items.length) % items.length];

    onChange(key);
    listRef.current?.querySelector<HTMLElement>(`#${getSectionTabId(key)}`)?.focus();
  };

  return (
    <div aria-label={label} className={styles.tabs} onKeyDown={onKeyDown} ref={listRef} role="tablist">
      {items.map(({ key, label: tabLabel }) => (
        <button
          aria-controls={getSectionPanelId(key)}
          aria-selected={key === activeKey}
          className={classNames(styles.tab, { [styles.active]: key === activeKey })}
          id={getSectionTabId(key)}
          key={key}
          onClick={() => onChange(key)}
          role="tab"
          tabIndex={key === activeKey ? 0 : -1}
          type="button"
        >
          <span>{tabLabel}</span>
          <span aria-hidden="true">{tabLabel}</span>
        </button>
      ))}
    </div>
  );
};

export default SectionTabs;
