import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';

import { DownOutlined, UpOutlined } from '@ant-design/icons';

import { useStorageStore } from '@core/app/stores/storageStore';
import useI18n from '@core/helpers/useI18n';

import styles from './MoreArrange.module.scss';

const Controls = lazy(() => import('./Controls'));

export default function MoreArrange({ group }: { group: Element }) {
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const t = useI18n().beambox.right_panel.object_panel.arrange;
  const isInch = useStorageStore((state) => state.isInch);
  const close = () => {
    setExpanded(false);
    toggle.current?.focus();
  };

  // Shift-click can change the children of a temporary selection without replacing its element.
  useEffect(() => {
    if (!expanded) return;

    const observer = new MutationObserver(() => setExpanded(false));

    observer.observe(group, { childList: true });

    return () => observer.disconnect();
  }, [expanded, group]);

  return (
    <div
      className={styles.container}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && expanded) {
          event.stopPropagation();
          close();
        }
      }}
      role="group"
    >
      <button
        aria-expanded={expanded}
        className={styles.toggle}
        onClick={() => setExpanded(!expanded)}
        ref={toggle}
        type="button"
      >
        {t.more}
        {expanded ? <UpOutlined aria-hidden /> : <DownOutlined aria-hidden />}
      </button>
      {expanded && (
        <Suspense fallback={null}>
          <Controls group={group} isInch={isInch} key={String(isInch)} onClose={close} />
        </Suspense>
      )}
    </div>
  );
}
