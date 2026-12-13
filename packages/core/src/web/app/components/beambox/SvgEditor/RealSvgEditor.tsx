import type { ReactNode } from 'react';
import React, { memo, useEffect, useRef } from 'react';

import { observeTextGuides } from '@core/app/svgedit/text/curve/sync';
import workareaManager from '@core/app/svgedit/workarea';
import { notifySVGEditorAttached } from '@core/helpers/svg-editor-helper';

import styles from './RealSvgEditor.module.scss';

const moveEditor = (from: HTMLElement, to: HTMLElement) => {
  while (from.children.length > 0) {
    to.appendChild(from.children[0]);
  }
};

const moveEditorIn = (real: HTMLDivElement) => {
  const safe = document.getElementById('safe-editor-container');

  if (!safe) return;

  moveEditor(safe!, real!);
  workareaManager.resetView();
  notifySVGEditorAttached();
};

const moveEditorOut = (real: HTMLDivElement) => {
  const safe = document.getElementById('safe-editor-container');

  if (!safe) return;

  moveEditor(real!, safe!);
};

const SvgEditor = (): ReactNode => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const elem = ref.current!;

    moveEditorIn(elem);

    const stopObserving = observeTextGuides(elem);

    return () => {
      stopObserving();
      moveEditorOut(elem);
    };
  }, []);

  return <div className={styles.container} id="real-editor-container" ref={ref} />;
};

export default memo(SvgEditor);
